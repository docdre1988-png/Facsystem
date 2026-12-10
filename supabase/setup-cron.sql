-- Run after deploying fiscal-reconcile and setting the SAME FISCAL_CRON_SECRET in Edge secrets.
-- Enable pg_cron and pg_net through Supabase Database > Extensions first.
-- Create Vault secrets via dashboard: sabrosito_project_url and sabrosito_cron_secret.
do $$ begin
 if not exists(select 1 from vault.decrypted_secrets where name='sabrosito_project_url') or not exists(select 1 from vault.decrypted_secrets where name='sabrosito_cron_secret') then
 raise exception 'Configura los dos secretos Vault antes de programar Cron.'; end if;
end $$;
select cron.schedule('sabrosito-fiscal-reconcile','* * * * *',$job$
 select net.http_post(
 url:=(select decrypted_secret from vault.decrypted_secrets where name='sabrosito_project_url')||'/functions/v1/fiscal-reconcile',
 headers:=jsonb_build_object('Content-Type','application/json','X-Cron-Secret',(select decrypted_secret from vault.decrypted_secrets where name='sabrosito_cron_secret')),
 body:='{}'::jsonb,timeout_milliseconds:=55000
 );
$job$);
