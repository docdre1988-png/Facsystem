create function public.claim_fiscal_jobs(p_limit integer default 2) returns jsonb
language plpgsql security definer set search_path='' as $$ declare j public.outbox_jobs; d public.fiscal_documents; result jsonb='[]'; begin
 for j in select * from public.outbox_jobs where ((status='ready' and next_at<=now()) or (status='leased' and lease_until<now())) order by next_at for update skip locked limit least(greatest(p_limit,1),2) loop
 select * into d from public.fiscal_documents where id=j.document_id for update;
 if d.kind='NV' or d.state='REJECTED' then update public.outbox_jobs set status='done' where id=j.id; continue; end if;
 update public.outbox_jobs set status='leased',lease_token=gen_random_uuid(),lease_until=now()+interval '180 seconds',attempts=attempts+1 where id=j.id returning * into j;
 if d.state='SENDING' then d.state='UNKNOWN'; end if;
 insert into public.fiscal_attempts(document_id,branch_id,action) values(d.id,d.branch_id,case when j.attempts=1 then 'SEND' else 'RECONCILE' end);
 update public.fiscal_documents set state=case when state='QUEUED' then 'SENDING' when state='SENDING' then 'UNKNOWN' else state end,updated_at=now() where id=d.id;
 result=result||jsonb_build_array(jsonb_build_object('job',to_jsonb(j),'document',to_jsonb(d),
 'sale',(select to_jsonb(s) from public.sale_details s where s.id=d.sale_id),
 'branch',(select to_jsonb(b) from public.branches b where b.id=d.branch_id),
 'company',(select to_jsonb(c) from public.companies c join public.branches b on b.company_id=c.id where b.id=d.branch_id),
 'reference',(select to_jsonb(r) from public.fiscal_documents r where r.id=d.reference_id)));
 end loop; return result;
end $$;
create function public.freeze_fiscal_payload(p_job uuid,p_lease uuid,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$ declare j public.outbox_jobs; payload jsonb; begin
 select * into j from public.outbox_jobs where id=p_job and lease_token=p_lease and status='leased' and lease_until>now() for update;
 if not found then raise exception 'Lease vencido.'; end if;
 update public.fiscal_documents set payload=coalesce(fiscal_documents.payload,p_payload) where id=j.document_id returning fiscal_documents.payload into payload;
 return payload;
end $$;
create function public.finish_fiscal_job(p_job uuid,p_lease uuid,p_result jsonb,p_delay integer default 30) returns boolean
language plpgsql security definer set search_path='' as $$ declare j public.outbox_jobs; d public.fiscal_documents; nextstate text; missing boolean; begin
 select * into j from public.outbox_jobs where id=p_job and lease_token=p_lease and status='leased' and lease_until>now() for update;
 if not found then return false; end if;
 select * into d from public.fiscal_documents where id=j.document_id for update;
 nextstate=p_result->>'state';
 if nextstate not in ('PENDING','UNKNOWN','ACCEPTED','REJECTED','ACTION_REQUIRED') then raise exception 'Estado fiscal no permitido.'; end if;
 if nextstate='ACCEPTED' and (p_result->'evidence' is null or p_result->'evidence'='null'::jsonb) then raise exception 'Falta evidencia.'; end if;
 -- Never downgrade an accepted result on a stale notification or a failed file download.
 if d.state='ACCEPTED' then nextstate='ACCEPTED'; end if;
 update public.fiscal_documents set state=nextstate,provider_id=coalesce(p_result->>'provider_id',provider_id),
 number=coalesce(p_result->>'number',number),evidence=case when d.state='ACCEPTED' and p_result->>'state'<>'ACCEPTED' then d.evidence else coalesce(nullif(p_result->'evidence','null'::jsonb),evidence) end,
 files=files||coalesce(p_result->'files','{}'),error_message=nullif(p_result->>'message',''),updated_at=now() where id=d.id returning * into d;
 update public.fiscal_attempts set result=nextstate,http_status=(p_result->>'http_status')::integer,request_id=p_result->>'request_id',message=left(p_result->>'message',500)
 where id=(select id from public.fiscal_attempts where document_id=d.id order by created_at desc limit 1);
 missing=d.mode='demo' and d.state='ACCEPTED' and not(d.files ?& array['pdf','xml','cdr']);
 update public.outbox_jobs set status=case when nextstate in ('ACTION_REQUIRED','REJECTED') then 'attention' when nextstate='ACCEPTED' and not missing then 'done' when attempts>=12 then 'attention' else 'ready' end,
 next_at=now()+make_interval(secs=>least(greatest(p_delay,5),86400)),lease_until=null,lease_token=null where id=j.id;
 if j.attempts>=12 and nextstate not in ('ACCEPTED','REJECTED') then update public.fiscal_documents set state='ACTION_REQUIRED',error_message='Límite de consultas alcanzado. Revisar proveedor sin volver a cobrar.' where id=d.id; end if;
 insert into public.audit_log(branch_id,action,entity_id,detail) values(d.branch_id,'fiscal.result',d.id,jsonb_build_object('state',nextstate,'mode',d.mode)); return true;
end $$;

create function public.wake_fiscal_document(p_document uuid) returns void language plpgsql security definer set search_path='' as $$ declare d public.fiscal_documents; begin
 select * into d from public.fiscal_documents where id=p_document;
 perform private.require_role(d.branch_id,array['admin','cashier','accountant']);
 if d.kind='NV' then raise exception 'Las notas internas no se consultan en SUNAT.'; end if;
 if d.state in ('REJECTED','ACTION_REQUIRED') then raise exception 'Requiere revisión administrativa. No se reenvía automáticamente.'; end if;
 update public.outbox_jobs set status='ready',next_at=now() where document_id=d.id and status<>'leased' and (status<>'attention' or d.state='ACCEPTED');
 perform private.audit(d.branch_id,'fiscal.check_requested',d.id);
end $$;

create function public.receive_fiscal_webhook(p_id text,p_provider_id text,p_hash text) returns boolean
language plpgsql security definer set search_path='' as $$ declare d public.fiscal_documents; begin
 select * into d from public.fiscal_documents where provider_id=p_provider_id and mode='demo';
 if not found then raise exception 'Documento aún no vinculado.'; end if;
 insert into public.webhook_events(id,document_id,body_hash) values(p_id,d.id,p_hash) on conflict do nothing;
 if not found then return false; end if;
 -- Notification is a hint; authenticate again via provider GET. No state from webhook is trusted.
 update public.outbox_jobs set status='ready',next_at=now() where document_id=d.id and status<>'leased' and d.state not in ('REJECTED','ACTION_REQUIRED');
 return true;
end $$;
revoke all on function public.claim_fiscal_jobs(integer),public.freeze_fiscal_payload(uuid,uuid,jsonb),public.finish_fiscal_job(uuid,uuid,jsonb,integer),public.receive_fiscal_webhook(text,text,text) from public,anon,authenticated;
grant execute on function public.claim_fiscal_jobs(integer),public.freeze_fiscal_payload(uuid,uuid,jsonb),public.finish_fiscal_job(uuid,uuid,jsonb,integer),public.receive_fiscal_webhook(text,text,text) to service_role;
revoke all on function public.wake_fiscal_document(uuid) from public,anon;
grant execute on function public.wake_fiscal_document(uuid) to authenticated;
