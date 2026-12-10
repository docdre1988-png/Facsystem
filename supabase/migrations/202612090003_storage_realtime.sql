insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('fiscal-documents','fiscal-documents',false,10485760,array['application/pdf','application/xml','text/xml','application/zip','application/octet-stream']) on conflict(id) do nothing;
create policy fiscal_files_read on storage.objects for select to authenticated using (
 bucket_id='fiscal-documents' and exists(select 1 from public.branches b where b.id::text=split_part(storage.objects.name,'/',1) and private.has_role(b.id,array['admin','cashier','accountant']))
);
-- Service-role writer only. No client upload/delete policies.
do $$ declare t text; begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
 foreach t in array array['orders','command_batches','fiscal_documents'] loop
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then execute format('alter publication supabase_realtime add table public.%I',t); end if;
 end loop;
 end if;
end $$;
