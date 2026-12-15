-- Enable production fiscal mode support (safe: keeps existing fiscal_mode unchanged until explicitly activated)
-- and set confirmed MYPE restaurant IGV rate to 10.5% (1050 bps).
BEGIN;

DO $$
DECLARE
  c_name text;
BEGIN
  FOR c_name IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.companies'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%fiscal_mode%'
  LOOP
    EXECUTE format('ALTER TABLE public.companies DROP CONSTRAINT %I', c_name);
  END LOOP;

  FOR c_name IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.fiscal_documents'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%mode%'
  LOOP
    EXECUTE format('ALTER TABLE public.fiscal_documents DROP CONSTRAINT %I', c_name);
  END LOOP;
END $$;

ALTER TABLE public.companies
  ADD CONSTRAINT companies_fiscal_mode_check
  CHECK (fiscal_mode IN ('mock', 'demo', 'production'));

ALTER TABLE public.companies
  ALTER COLUMN tax_bps SET DEFAULT 1050;

ALTER TABLE public.fiscal_documents
  ADD CONSTRAINT fiscal_documents_mode_check
  CHECK (mode IN ('mock', 'demo', 'production'));

UPDATE public.companies
SET tax_bps = 1050,
    tax_confirmed = true
WHERE id = '10000000-0000-4000-8000-000000000001';

CREATE OR REPLACE FUNCTION public.finish_fiscal_job(
  p_job uuid,
  p_lease uuid,
  p_result jsonb,
  p_delay integer default 30
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  j public.outbox_jobs;
  d public.fiscal_documents;
  nextstate text;
  missing boolean;
BEGIN
  SELECT * INTO j FROM public.outbox_jobs
  WHERE id = p_job AND lease_token = p_lease AND status = 'leased' AND lease_until > now()
  FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  SELECT * INTO d FROM public.fiscal_documents WHERE id = j.document_id FOR UPDATE;
  nextstate := p_result->>'state';
  IF nextstate NOT IN ('PENDING', 'UNKNOWN', 'ACCEPTED', 'REJECTED', 'ACTION_REQUIRED') THEN
    RAISE EXCEPTION 'Estado fiscal no permitido.';
  END IF;
  IF nextstate = 'ACCEPTED' AND (p_result->'evidence' IS NULL OR p_result->'evidence' = 'null'::jsonb) THEN
    RAISE EXCEPTION 'Falta evidencia.';
  END IF;

  -- Never downgrade an accepted result on a stale notification or a failed file download.
  IF d.state = 'ACCEPTED' THEN nextstate := 'ACCEPTED'; END IF;

  UPDATE public.fiscal_documents
  SET state = nextstate,
      provider_id = coalesce(p_result->>'provider_id', provider_id),
      number = coalesce(p_result->>'number', number),
      evidence = CASE
        WHEN d.state = 'ACCEPTED' AND p_result->>'state' <> 'ACCEPTED' THEN d.evidence
        ELSE coalesce(nullif(p_result->'evidence', 'null'::jsonb), evidence)
      END,
      files = files || coalesce(p_result->'files', '{}'),
      error_message = nullif(p_result->>'message', ''),
      updated_at = now()
  WHERE id = d.id
  RETURNING * INTO d;

  UPDATE public.fiscal_attempts
  SET result = nextstate,
      http_status = (p_result->>'http_status')::integer,
      request_id = p_result->>'request_id',
      message = left(p_result->>'message', 500)
  WHERE id = (
    SELECT id FROM public.fiscal_attempts
    WHERE document_id = d.id
    ORDER BY created_at DESC
    LIMIT 1
  );

  missing := d.mode IN ('demo', 'production')
    AND d.state = 'ACCEPTED'
    AND NOT (d.files ?& array['pdf', 'xml', 'cdr']);

  UPDATE public.outbox_jobs
  SET status = CASE
        WHEN nextstate IN ('ACTION_REQUIRED', 'REJECTED') THEN 'attention'
        WHEN nextstate = 'ACCEPTED' AND NOT missing THEN 'done'
        WHEN attempts >= 12 THEN 'attention'
        ELSE 'ready'
      END,
      next_at = now() + make_interval(secs => least(greatest(p_delay, 5), 86400)),
      lease_until = null,
      lease_token = null
  WHERE id = j.id;

  IF j.attempts >= 12 AND nextstate NOT IN ('ACCEPTED', 'REJECTED') THEN
    UPDATE public.fiscal_documents
    SET state = 'ACTION_REQUIRED',
        error_message = 'Límite de consultas alcanzado. Revisar proveedor sin volver a cobrar.'
    WHERE id = d.id;
  END IF;

  INSERT INTO public.audit_log(branch_id, action, entity_id, detail)
  VALUES (d.branch_id, 'fiscal.result', d.id, jsonb_build_object('state', nextstate, 'mode', d.mode));
  RETURN true;
END $$;

DROP FUNCTION IF EXISTS public.receive_fiscal_webhook(text, text, text);
CREATE FUNCTION public.receive_fiscal_webhook(
  p_id text,
  p_provider_id text,
  p_hash text,
  p_mode text default null
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
  d public.fiscal_documents;
BEGIN
  IF p_mode IS NOT NULL AND p_mode NOT IN ('demo', 'production') THEN
    RAISE EXCEPTION 'Modo de webhook no válido.';
  END IF;

  SELECT * INTO d FROM public.fiscal_documents
  WHERE provider_id = p_provider_id
    AND (
      (p_mode IS NULL AND mode IN ('demo', 'production'))
      OR mode = p_mode
    );
  IF NOT FOUND THEN RAISE EXCEPTION 'Documento aún no vinculado.'; END IF;

  INSERT INTO public.webhook_events(id, document_id, body_hash)
  VALUES (p_id, d.id, p_hash)
  ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;

  -- Notification is a hint; authenticate again via provider GET. No state from webhook is trusted.
  UPDATE public.outbox_jobs
  SET status = 'ready', next_at = now()
  WHERE document_id = d.id
    AND status <> 'leased'
    AND d.state NOT IN ('REJECTED', 'ACTION_REQUIRED');
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.receive_fiscal_webhook(text, text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.receive_fiscal_webhook(text, text, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.sales_history(p_filters jsonb, p_export boolean default false) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  result jsonb;
BEGIN
  IF p_filters->>'from' IS NULL OR p_filters->>'to' IS NULL THEN
    RAISE EXCEPTION 'El rango de fechas es obligatorio.';
  END IF;
  IF (p_filters->>'to')::date < (p_filters->>'from')::date THEN
    RAISE EXCEPTION 'Rango de fechas no válido.';
  END IF;

  WITH filtered AS (
    SELECT s.* FROM public.sale_details s
    WHERE s.created_at >= ((p_filters->>'from')::date::timestamp AT TIME ZONE 'America/Lima')
      AND s.created_at < (((p_filters->>'to')::date + 1)::timestamp AT TIME ZONE 'America/Lima')
      AND (coalesce(p_filters->>'branch_id', '') = '' OR s.branch_id = (p_filters->>'branch_id')::uuid)
      AND (coalesce(p_filters->>'payment_state', '') = '' OR s.payment_state = p_filters->>'payment_state')
      AND (coalesce(p_filters->>'method', '') = '' OR EXISTS (
        SELECT 1 FROM jsonb_array_elements(s.payments) p WHERE p->>'method' = p_filters->>'method'
      ))
      AND EXISTS (
        SELECT 1 FROM jsonb_array_elements(s.documents) d WHERE
          (coalesce(p_filters->>'kind', '') = '' OR d->>'kind' = p_filters->>'kind')
          AND (
            coalesce(p_filters->>'state', '') = ''
            OR d->>'state' = p_filters->>'state'
            OR (
              p_filters->>'state' = 'ATTENTION'
              AND (
                d->>'state' IN ('UNKNOWN', 'REJECTED', 'ACTION_REQUIRED')
                OR (d->>'state' IN ('PENDING', 'QUEUED', 'SENDING') AND (d->>'created_at')::timestamptz < now() - interval '15 minutes')
                OR (d->>'state' = 'ACCEPTED' AND d->>'mode' IN ('demo', 'production') AND NOT (d->'files' ? 'cdr'))
              )
            )
          )
          AND (
            coalesce(p_filters->>'query', '') = ''
            OR strpos(lower(coalesce(d->>'number', '') || s.id::text || coalesce(d->'receiver'->>'numeroDocumento', '')), lower(p_filters->>'query')) > 0
          )
      )
  ),
  paged AS (
    SELECT * FROM filtered
    ORDER BY created_at DESC, id
    LIMIT CASE WHEN p_export THEN 10001 ELSE 10 END
    OFFSET CASE WHEN p_export THEN 0 ELSE greatest(0, coalesce((p_filters->>'page')::integer, 0)) * 10 END
  )
  SELECT jsonb_build_object(
    'rows', coalesce((SELECT jsonb_agg(to_jsonb(p)) FROM paged p), '[]'),
    'count', (SELECT count(*) FROM filtered),
    'summary', jsonb_build_object(
      'total', (SELECT coalesce(sum(CASE WHEN payment_state = 'PAID' THEN total_cents ELSE 0 END), 0) FROM filtered),
      'count', (SELECT count(*) FROM filtered),
      'accepted', (SELECT count(*) FROM filtered f WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(f.documents) d WHERE d->>'state' = 'ACCEPTED' AND d->>'kind' <> '07')),
      'pending', (SELECT count(*) FROM filtered f WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(f.documents) d WHERE d->>'state' IN ('QUEUED', 'SENDING', 'PENDING', 'UNKNOWN'))),
      'attention', (SELECT count(*) FROM filtered f WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(f.documents) d WHERE d->>'state' IN ('REJECTED', 'ACTION_REQUIRED', 'UNKNOWN')))
    )
  ) INTO result;

  IF p_export AND (result->>'count')::integer > 10000 THEN
    RAISE EXCEPTION 'Reduce el rango: máximo 10 000 ventas por exportación.';
  END IF;
  RETURN result;
END $$;

COMMIT;
