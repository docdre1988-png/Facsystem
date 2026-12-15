-- Ejecutar ÚNICAMENTE en la ventana de mantenimiento en que pases Edge Secrets a:
-- FISCAL_MODE=production, FACTURALO_TOKEN=sk_live_..., FACTURALO_WEBHOOK_SECRET=whsec_live_..., FACTURALO_COMPANY_RUC=20613461851
-- Verifica antes que:
-- 1) Alta PSE esté vigente en SUNAT para el RUC.
-- 2) Las 3 sedes tengan su provider_establishment UUID (o FACTURALO_DEFAULT_BRANCH_ID asignado).
-- 3) Las series Live estén configuradas en Facturalo Numeración API.
BEGIN;
LOCK TABLE public.outbox_jobs IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM public.outbox_jobs WHERE status IN ('ready', 'leased')) THEN
    RAISE EXCEPTION 'Hay trabajos fiscales pendientes en cola: esperar o resolver antes de cambiar a producción.';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.companies WHERE id = '10000000-0000-4000-8000-000000000001' AND tax_confirmed AND tax_bps IN (1050, 1800)) THEN
    RAISE EXCEPTION 'Falta confirmar la tasa IGV (1050 para 10.5% o 1800 para 18%) antes de activar producción.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.branches WHERE active AND provider_establishment IS NULL) THEN
    RAISE EXCEPTION 'Falta asignar provider_establishment UUID en una o más sedes activas.';
  END IF;
END $$;
SELECT cron.alter_job(jobid, active := false) FROM cron.job WHERE jobname = 'sabrosito-fiscal-reconcile';
UPDATE public.companies
SET fiscal_mode = 'production',
    name = 'El Sabrosón · SBOO HJ S.A.C.S'
WHERE id = '10000000-0000-4000-8000-000000000001';
COMMIT;
-- Luego actualiza los Edge Secrets en Supabase y reactiva Cron:
-- SELECT cron.alter_job(jobid, active := true) FROM cron.job WHERE jobname = 'sabrosito-fiscal-reconcile';
