-- Run only when switching Edge FISCAL_MODE to demo in the same maintenance window.
-- Leaves Cron paused until its secret has been updated.
BEGIN;
LOCK TABLE public.outbox_jobs IN SHARE ROW EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM public.outbox_jobs WHERE status IN ('ready','leased')) THEN
  RAISE EXCEPTION 'Hay trabajos pendientes: no cambiar el modo';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.companies WHERE id='10000000-0000-4000-8000-000000000001' AND tax_confirmed AND tax_bps=1800) THEN
  RAISE EXCEPTION 'Falta confirmar la tasa de prueba';
 END IF;
END $$;
SELECT cron.alter_job(jobid, active := false) FROM cron.job WHERE jobname='sabrosito-fiscal-reconcile';
UPDATE public.companies SET fiscal_mode='demo' WHERE id='10000000-0000-4000-8000-000000000001';
COMMIT;
