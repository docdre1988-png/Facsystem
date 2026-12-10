-- Only RLS-authorized rows are delivered to authenticated subscribers.
do $$ declare t text; begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
 foreach t in array array['orders','command_batches','order_items','sales','payments','cash_shifts','fiscal_documents','products','restaurant_tables','branches','companies','user_branches','profiles'] loop
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
 execute format('alter publication supabase_realtime add table public.%I',t);
 end if;
 end loop;
 end if;
end $$;
