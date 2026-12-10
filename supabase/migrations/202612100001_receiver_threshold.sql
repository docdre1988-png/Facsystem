-- Boleta: identification required strictly above S/700. Applies to checkout and note conversion.
BEGIN;
create or replace function private.create_document(s public.sales,k text,r jsonb,scenario text default 'accepted') returns uuid
language plpgsql security definer set search_path='' as $$ declare v uuid; m text; n bigint; begin
 perform private.validate_receiver(k,r);
 if k='03' and s.total_cents>70000 and r->>'tipoDocumento'='0' then
  raise exception 'Por superar S/ 700, completa el documento y nombre del cliente.';
 end if;
 if k='03' and r->>'tipoDocumento'='0' then
  r=jsonb_set(r,'{numeroDocumento}','"0"'::jsonb);
 end if;
 select c.fiscal_mode into m from public.companies c join public.branches b on b.company_id=c.id where b.id=s.branch_id;
 if k='NV' then
 insert into public.internal_notes(sale_id,branch_id) values(s.id,s.branch_id) returning number into n;
 end if;
 insert into public.fiscal_documents(sale_id,branch_id,kind,mode,receiver,state,number,mock_scenario)
 values(s.id,s.branch_id,k,m,r,case when k='NV' then 'NOT_REQUIRED' else 'QUEUED' end,case when k='NV' then 'NV-'||lpad(n::text,8,'0') end,case when m='mock' then scenario else 'accepted' end) returning id into v;
 if k<>'NV' then insert into public.outbox_jobs(document_id) values(v); end if;
 return v;
end $$;

COMMIT;
