-- Instalación inicial: ejecutar una vez en proyecto vacío.
BEGIN;
-- Fuente: supabase/migrations/202612090001_core.sql
-- El Sabrosito: amounts are integer PEN cents; UTC timestamps, Lima business dates.
create extension if not exists pgcrypto;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

create table public.companies (
 id uuid primary key default gen_random_uuid(), name text not null,
 fiscal_mode text not null default 'mock' check(fiscal_mode in ('mock','demo')),
 tax_bps integer not null default 1800 check(tax_bps between 0 and 2500),
 tax_confirmed boolean not null default false
);
create table public.branches (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.companies,
 name text not null, code text not null unique, provider_establishment uuid,
 active boolean not null default true
);
create table public.profiles (
 id uuid primary key references auth.users(id), display_name text not null check(length(display_name) between 2 and 100)
);
create table public.user_branches (
 user_id uuid not null references public.profiles, branch_id uuid not null references public.branches,
 role text not null check(role in ('admin','cashier','waiter','accountant')), primary key(user_id,branch_id)
);
create table public.products (
 id uuid primary key default gen_random_uuid(), category text not null check(category in ('Chifa','Caldo','Broaster','Gaseosas')),
 name text not null unique, price_cents integer not null check(price_cents>0 and price_cents<=1000000), active boolean not null default true
);
create table public.restaurant_tables (
 id uuid primary key default gen_random_uuid(), branch_id uuid not null references public.branches,
 label text not null, seats integer not null default 4 check(seats>0), unique(branch_id,label), unique(id,branch_id)
);
create table public.orders (
 id uuid primary key default gen_random_uuid(), branch_id uuid not null references public.branches,
 table_id uuid, opened_by uuid not null references public.profiles, created_at timestamptz not null default now(),
 status text not null default 'OPEN' check(status in ('OPEN','BILL_REQUESTED','PAID')),
 foreign key(table_id,branch_id) references public.restaurant_tables(id,branch_id), unique(id,branch_id)
);
create unique index one_open_order_per_table on public.orders(table_id) where status<>'PAID' and table_id is not null;
create index orders_branch_status on public.orders(branch_id,status);
create table public.command_batches (
 id uuid primary key, order_id uuid not null, branch_id uuid not null, created_by uuid not null references public.profiles,
 created_at timestamptz not null default now(), request jsonb not null,
 foreign key(order_id,branch_id) references public.orders(id,branch_id), unique(id,branch_id)
);
create table public.order_items (
 id uuid primary key default gen_random_uuid(), order_id uuid not null, batch_id uuid not null, branch_id uuid not null,
 product_id uuid not null references public.products, name text not null, quantity integer not null check(quantity between 1 and 99),
 price_cents integer not null check(price_cents>0), tax_bps integer not null, note text not null default '' check(length(note)<=250),
 foreign key(order_id,branch_id) references public.orders(id,branch_id), foreign key(batch_id,branch_id) references public.command_batches(id,branch_id)
);
create table public.cash_shifts (
 id uuid primary key default gen_random_uuid(), branch_id uuid not null references public.branches, opened_by uuid not null references public.profiles,
 opened_at timestamptz not null default now(), closed_at timestamptz, opening_cents integer not null check(opening_cents>=0),
 counted_cents integer check(counted_cents>=0), expected_cents integer, difference_cents integer, closed_by uuid references public.profiles,
 unique(id,branch_id)
);
create unique index one_open_shift on public.cash_shifts(branch_id) where closed_at is null;
create table public.sales (
 id uuid primary key, order_id uuid not null unique, branch_id uuid not null, shift_id uuid not null,
 cashier_id uuid not null references public.profiles, total_cents integer not null check(total_cents>0),
 payment_state text not null default 'PAID' check(payment_state in ('PAID','REFUNDED')),
 created_at timestamptz not null default now(), request jsonb not null,
 foreign key(order_id,branch_id) references public.orders(id,branch_id), foreign key(shift_id,branch_id) references public.cash_shifts(id,branch_id), unique(id,branch_id)
);
create index sales_branch_date on public.sales(branch_id,created_at desc);
create table public.sale_items (
 id uuid primary key default gen_random_uuid(), sale_id uuid not null, branch_id uuid not null, product_id uuid not null references public.products,
 name text not null, quantity integer not null, price_cents integer not null, tax_bps integer not null, tax_cents integer not null, note text not null,
 foreign key(sale_id,branch_id) references public.sales(id,branch_id)
);
create table public.payments (
 id uuid primary key default gen_random_uuid(), sale_id uuid not null, branch_id uuid not null,
 method text not null check(method in ('Efectivo','Yape','Plin','Visa','Mastercard','Izipay','Otros')),
 amount_cents integer not null check(amount_cents>0), received_cents integer not null check(received_cents>=amount_cents),
 foreign key(sale_id,branch_id) references public.sales(id,branch_id), unique(sale_id,method)
);
create table public.internal_notes (
 id uuid primary key default gen_random_uuid(), sale_id uuid not null unique, branch_id uuid not null,
 number bigint generated always as identity unique, converted_document_id uuid,
 foreign key(sale_id,branch_id) references public.sales(id,branch_id)
);
create table public.fiscal_documents (
 id uuid primary key default gen_random_uuid(), sale_id uuid not null, branch_id uuid not null,
 kind text not null check(kind in ('01','03','07','NV')), number text,
 mode text not null check(mode in ('mock','demo')), state text not null default 'QUEUED' check(state in ('NOT_REQUIRED','QUEUED','SENDING','PENDING','UNKNOWN','ACCEPTED','REJECTED','ACTION_REQUIRED')),
 receiver jsonb not null default '{}', reference_id uuid references public.fiscal_documents, reason text,
 provider_id text, payload jsonb, evidence jsonb, files jsonb not null default '{}',
 error_message text, mock_scenario text not null default 'accepted' check(mock_scenario in ('accepted','pending','timeout','rejected','quota')),
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 foreign key(sale_id,branch_id) references public.sales(id,branch_id), unique(id,branch_id), unique(mode,provider_id),
 check(kind<>'NV' or state='NOT_REQUIRED'), check(state<>'ACCEPTED' or evidence is not null)
);
create unique index one_primary_cpe on public.fiscal_documents(sale_id) where kind in ('01','03');
create unique index one_internal_document on public.fiscal_documents(sale_id) where kind='NV';
create unique index one_credit_per_original on public.fiscal_documents(reference_id) where kind='07';
create unique index unique_fiscal_number on public.fiscal_documents(mode,kind,number) where number is not null;
alter table public.internal_notes add foreign key(converted_document_id) references public.fiscal_documents;
create table public.fiscal_attempts (
 id uuid primary key default gen_random_uuid(), document_id uuid not null, branch_id uuid not null,
 created_at timestamptz not null default now(), action text not null, result text, http_status integer,
 request_id text, message text, foreign key(document_id,branch_id) references public.fiscal_documents(id,branch_id)
);
create table public.outbox_jobs (
 id uuid primary key default gen_random_uuid(), document_id uuid not null unique references public.fiscal_documents,
 status text not null default 'ready' check(status in ('ready','leased','done','attention')),
 next_at timestamptz not null default now(), lease_until timestamptz, lease_token uuid, attempts integer not null default 0
);
create index outbox_due on public.outbox_jobs(next_at) where status in ('ready','leased');
create table public.webhook_events (
 id text primary key, document_id uuid not null references public.fiscal_documents, received_at timestamptz not null default now(), body_hash text not null
);
create table public.audit_log (
 id uuid primary key default gen_random_uuid(), branch_id uuid references public.branches, actor_id uuid references public.profiles,
 action text not null, entity_id uuid, detail jsonb not null default '{}', created_at timestamptz not null default now()
);

create function private.has_role(b uuid, roles text[] default array['admin','cashier','waiter','accountant']) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.user_branches u join public.branches br on br.id=u.branch_id where u.user_id=auth.uid() and u.branch_id=b and u.role=any(roles) and br.active);
$$;
create function private.require_role(b uuid, roles text[]) returns void
language plpgsql stable security definer set search_path='' as $$ begin
 if auth.uid() is null or not private.has_role(b,roles) then raise exception 'No tienes permiso para esta operación o sede.' using errcode='42501'; end if;
end $$;
create function private.audit(b uuid,a text,e uuid,d jsonb default '{}') returns void language sql security definer set search_path='' as $$
 insert into public.audit_log(branch_id,actor_id,action,entity_id,detail) values(b,auth.uid(),a,e,d);
$$;
revoke all on all functions in schema private from public;
grant execute on function private.has_role(uuid,text[]) to authenticated,service_role;

-- Deny all direct client writes. Validated RPCs are the only mutation surface.
do $$ declare t text; begin
 foreach t in array array['companies','branches','profiles','user_branches','products','restaurant_tables','orders','command_batches','order_items','cash_shifts','sales','sale_items','payments','internal_notes','fiscal_documents','fiscal_attempts','outbox_jobs','webhook_events','audit_log'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from anon, authenticated',t);
 execute format('grant select on public.%I to authenticated',t);
 execute format('grant all on public.%I to service_role',t);
 end loop;
 foreach t in array array['restaurant_tables','orders','command_batches','order_items'] loop
 execute format('create policy branch_read on public.%I for select to authenticated using (private.has_role(branch_id))',t);
 end loop;
 foreach t in array array['cash_shifts','sales','sale_items','payments','internal_notes','fiscal_documents','fiscal_attempts'] loop
 execute format('create policy fiscal_read on public.%I for select to authenticated using (private.has_role(branch_id,array[''admin'',''cashier'',''accountant'']))',t);
 end loop;
end $$;
create policy company_read on public.companies for select to authenticated using(exists(select 1 from public.branches b where b.company_id=companies.id and private.has_role(b.id)));
create policy branch_read on public.branches for select to authenticated using(private.has_role(id));
create policy profile_read on public.profiles for select to authenticated using(id=auth.uid() or exists(select 1 from public.user_branches u where u.user_id=profiles.id and private.has_role(u.branch_id,array['admin'])));
create policy membership_read on public.user_branches for select to authenticated using(user_id=auth.uid() or private.has_role(branch_id,array['admin']));
create policy catalog_read on public.products for select to authenticated using(exists(select 1 from public.user_branches where user_id=auth.uid()));
create policy audit_read on public.audit_log for select to authenticated using(private.has_role(branch_id,array['admin']));
grant usage,select on all sequences in schema public to service_role;

create function public.open_order(p_branch uuid,p_table uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$ declare v uuid; begin
 perform private.require_role(p_branch,array['admin','cashier','waiter']);
 if p_table is not null then
 perform 1 from public.restaurant_tables where id=p_table and branch_id=p_branch for update;
 if not found then raise exception 'Mesa no válida.'; end if;
 select id into v from public.orders where table_id=p_table and status<>'PAID';
 if v is not null then return v; end if;
 end if;
 insert into public.orders(branch_id,table_id,opened_by) values(p_branch,p_table,auth.uid()) returning id into v;
 perform private.audit(p_branch,'order.open',v); return v;
end $$;

create function public.submit_command(p_order uuid,p_key uuid,p_items jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare o public.orders; old public.command_batches; i jsonb; p public.products; rate integer; begin
 select * into o from public.orders where id=p_order for update;
 perform private.require_role(o.branch_id,array['admin','cashier','waiter']);
 select * into old from public.command_batches where id=p_key;
 if found then
 if old.order_id<>p_order or old.request<>p_items then raise exception 'Clave de comanda reutilizada con otros datos.'; end if; return old.id;
 end if;
 if o.status='PAID' then raise exception 'La cuenta ya fue cobrada.'; end if;
 if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 100 then raise exception 'Agrega entre 1 y 100 líneas.'; end if;
 select c.tax_bps into rate from public.companies c join public.branches b on b.company_id=c.id where b.id=o.branch_id;
 insert into public.command_batches(id,order_id,branch_id,created_by,request) values(p_key,o.id,o.branch_id,auth.uid(),p_items);
 for i in select * from jsonb_array_elements(p_items) loop
 select * into p from public.products where id=(i->>'product_id')::uuid and active;
 if not found then raise exception 'Producto no disponible.'; end if;
 if (i->>'quantity') is null or (i->>'quantity')!~'^\d+$' then raise exception 'Cantidad inválida.'; end if;
 insert into public.order_items(order_id,batch_id,branch_id,product_id,name,quantity,price_cents,tax_bps,note)
 values(o.id,p_key,o.branch_id,p.id,p.name,(i->>'quantity')::integer,p.price_cents,rate,coalesce(i->>'note',''));
 end loop;
 update public.orders set status='OPEN' where id=o.id;
 perform private.audit(o.branch_id,'command.submit',p_key); return p_key;
end $$;
create function public.request_bill(p_order uuid) returns void language plpgsql security definer set search_path='' as $$ declare b uuid; begin
 select branch_id into b from public.orders where id=p_order and status<>'PAID' for update;
 perform private.require_role(b,array['admin','cashier','waiter']);
 update public.orders set status='BILL_REQUESTED' where id=p_order;
end $$;
create function public.open_cash_shift(p_branch uuid,p_opening integer) returns uuid language plpgsql security definer set search_path='' as $$ declare v uuid; begin
 perform private.require_role(p_branch,array['admin','cashier']);
 perform 1 from public.branches where id=p_branch for update;
 select id into v from public.cash_shifts where branch_id=p_branch and closed_at is null;
 if v is not null then return v; end if;
 insert into public.cash_shifts(branch_id,opened_by,opening_cents) values(p_branch,auth.uid(),p_opening) returning id into v;
 perform private.audit(p_branch,'shift.open',v); return v;
end $$;

create function private.validate_receiver(k text,r jsonb) returns void language plpgsql set search_path='' as $$ begin
 if k='NV' then return; end if;
 if k not in ('01','03') then raise exception 'Tipo de documento no válido.'; end if;
 if jsonb_typeof(r)<>'object' or coalesce(r->>'tipoDocumento','') not in ('0','1','6') then raise exception 'Receptor no válido.'; end if;
 if k='01' and r->>'tipoDocumento'<>'6' then raise exception 'Factura requiere RUC.'; end if;
 if r->>'tipoDocumento'='6' and (coalesce(r->>'numeroDocumento','')!~'^\d{11}$' or length(trim(coalesce(r->>'denominacion','')))<3) then raise exception 'RUC o razón social no válidos.'; end if;
 if r->>'tipoDocumento'='1' and (coalesce(r->>'numeroDocumento','')!~'^\d{8}$' or length(trim(coalesce(r->>'denominacion','')))<3) then raise exception 'DNI o nombre no válidos.'; end if;
 if length(r::text)>2000 then raise exception 'Datos de receptor demasiado largos.'; end if;
end $$;
create function private.create_document(s public.sales,k text,r jsonb,scenario text default 'accepted') returns uuid
language plpgsql security definer set search_path='' as $$ declare v uuid; m text; n bigint; begin
 perform private.validate_receiver(k,r);
 select c.fiscal_mode into m from public.companies c join public.branches b on b.company_id=c.id where b.id=s.branch_id;
 if k='NV' then
 insert into public.internal_notes(sale_id,branch_id) values(s.id,s.branch_id) returning number into n;
 end if;
 insert into public.fiscal_documents(sale_id,branch_id,kind,mode,receiver,state,number,mock_scenario)
 values(s.id,s.branch_id,k,m,r,case when k='NV' then 'NOT_REQUIRED' else 'QUEUED' end,case when k='NV' then 'NV-'||lpad(n::text,8,'0') end,case when m='mock' then scenario else 'accepted' end) returning id into v;
 if k<>'NV' then insert into public.outbox_jobs(document_id) values(v); end if;
 return v;
end $$;

create function public.checkout_sale(p_order uuid,p_key uuid,p_payments jsonb,p_kind text,p_receiver jsonb default '{}',p_scenario text default 'accepted') returns uuid
language plpgsql security definer set search_path='' as $$
declare o public.orders; s public.sales; sh public.cash_shifts; amt integer; i jsonb; req jsonb; begin
 select * into o from public.orders where id=p_order for update;
 perform private.require_role(o.branch_id,array['admin','cashier']);
 req=jsonb_build_object('order',p_order,'payments',p_payments,'kind',p_kind,'receiver',p_receiver,'scenario',p_scenario);
 select * into s from public.sales where id=p_key;
 if found then if s.request<>req then raise exception 'Clave de cobro reutilizada con otros datos.'; end if; return s.id; end if;
 if o.status='PAID' then raise exception 'Esta cuenta ya tiene un cobro. Revisa el historial.'; end if;
 select * into sh from public.cash_shifts where branch_id=o.branch_id and closed_at is null for update;
 if not found then raise exception 'Abre un turno de caja antes de cobrar.'; end if;
 select sum(quantity*price_cents) into amt from public.order_items where order_id=p_order;
 if amt is null or amt<=0 then raise exception 'La cuenta está vacía.'; end if;
 if p_kind not in ('NV','01','03') then raise exception 'Documento no válido.'; end if;
 if jsonb_typeof(p_payments)<>'array' or jsonb_array_length(p_payments) not between 1 and 7 then raise exception 'Registra un medio de pago.'; end if;
 if (select sum((p->>'amount_cents')::integer) from jsonb_array_elements(p_payments) p)<>amt then raise exception 'El pago debe coincidir exactamente con la cuenta.'; end if;
 insert into public.sales(id,order_id,branch_id,shift_id,cashier_id,total_cents,request) values(p_key,p_order,o.branch_id,sh.id,auth.uid(),amt,req) returning * into s;
 insert into public.sale_items(sale_id,branch_id,product_id,name,quantity,price_cents,tax_bps,tax_cents,note)
 select s.id,branch_id,product_id,name,quantity,price_cents,tax_bps,round(quantity*price_cents::numeric*tax_bps/(10000+tax_bps))::integer,note from public.order_items where order_id=o.id;
 for i in select * from jsonb_array_elements(p_payments) loop
 insert into public.payments(sale_id,branch_id,method,amount_cents,received_cents) values(s.id,s.branch_id,i->>'method',(i->>'amount_cents')::integer,(i->>'received_cents')::integer);
 end loop;
 perform private.create_document(s,p_kind,p_receiver,p_scenario);
 update public.orders set status='PAID' where id=o.id;
 perform private.audit(s.branch_id,'sale.checkout',s.id,jsonb_build_object('total_cents',amt)); return s.id;
end $$;

create function public.convert_internal_note(p_sale uuid,p_kind text,p_receiver jsonb) returns uuid
language plpgsql security definer set search_path='' as $$ declare s public.sales; n public.internal_notes; v uuid; begin
 select * into s from public.sales where id=p_sale for update;
 perform private.require_role(s.branch_id,array['admin','cashier']);
 if p_kind not in ('01','03') then raise exception 'Selecciona boleta o factura.'; end if;
 select * into n from public.internal_notes where sale_id=s.id for update;
 if not found then raise exception 'No existe nota interna.'; end if;
 if n.converted_document_id is not null then raise exception 'Esta nota ya se convirtió. No se registró otro ingreso.'; end if;
 v=private.create_document(s,p_kind,p_receiver);
 update public.internal_notes set converted_document_id=v where id=n.id;
 perform private.audit(s.branch_id,'note.convert',v,jsonb_build_object('sale_id',s.id)); return v;
end $$;

create function public.close_cash_shift(p_shift uuid,p_counted integer) returns jsonb
language plpgsql security definer set search_path='' as $$ declare sh public.cash_shifts; expected integer; begin
 select * into sh from public.cash_shifts where id=p_shift for update;
 perform private.require_role(sh.branch_id,array['admin','cashier']);
 if sh.closed_at is not null then return to_jsonb(sh); end if;
 select sh.opening_cents+coalesce(sum(p.amount_cents),0) into expected from public.payments p join public.sales s on s.id=p.sale_id where s.shift_id=sh.id and p.method='Efectivo' and s.payment_state='PAID';
 update public.cash_shifts set closed_at=now(),closed_by=auth.uid(),counted_cents=p_counted,expected_cents=expected,difference_cents=p_counted-expected where id=sh.id returning * into sh;
 perform private.audit(sh.branch_id,'shift.close',sh.id,jsonb_build_object('difference_cents',sh.difference_cents)); return to_jsonb(sh);
end $$;

create function public.request_credit_note(p_document uuid,p_reason text) returns uuid
language plpgsql security definer set search_path='' as $$ declare d public.fiscal_documents; v uuid; begin
 select * into d from public.fiscal_documents where id=p_document for update;
 perform private.require_role(d.branch_id,array['admin']);
 if d.kind not in ('01','03') or d.state<>'ACCEPTED' then raise exception 'Solo se corrige un CPE aceptado.'; end if;
 if length(trim(p_reason)) not between 5 and 250 then raise exception 'Indica un motivo de 5 a 250 caracteres.'; end if;
 insert into public.fiscal_documents(sale_id,branch_id,kind,mode,receiver,reference_id,reason) values(d.sale_id,d.branch_id,'07',d.mode,d.receiver,d.id,p_reason) returning id into v;
 insert into public.outbox_jobs(document_id) values(v);
 perform private.audit(d.branch_id,'credit.request',v,jsonb_build_object('reference_id',d.id,'reason',p_reason)); return v;
end $$;

create function public.update_product(p_id uuid,p_name text,p_price integer,p_active boolean) returns void
language plpgsql security definer set search_path='' as $$ begin
 if not exists(select 1 from public.user_branches where user_id=auth.uid() and role='admin') then raise exception 'Solo administración.' using errcode='42501'; end if;
 if length(trim(p_name)) not between 2 and 100 then raise exception 'Nombre no válido.'; end if;
 update public.products set name=trim(p_name),price_cents=p_price,active=p_active where id=p_id;
 insert into public.audit_log(actor_id,action,entity_id,detail) values(auth.uid(),'product.update',p_id,jsonb_build_object('name',p_name,'price_cents',p_price,'active',p_active));
end $$;

-- Read models are invoker views: the underlying RLS remains effective.
create view public.order_details with (security_invoker=true) as
 select o.*,coalesce(t.label,'Mostrador') as table_label,
 coalesce((select p.display_name from public.profiles p where p.id=o.opened_by),'Equipo de salón') as waiter_name,
 coalesce((select jsonb_agg(to_jsonb(i) order by i.id) from public.order_items i where i.order_id=o.id),'[]') as items
 from public.orders o left join public.restaurant_tables t on t.id=o.table_id;
create view public.sale_details with (security_invoker=true) as
 select s.id,s.order_id,s.branch_id,s.shift_id,s.total_cents,s.payment_state,s.created_at,
 coalesce((select p.display_name from public.profiles p where p.id=s.cashier_id),'Caja') as cashier_name,
 coalesce(t.label,'Mostrador') as table_label,
 coalesce((select jsonb_agg(to_jsonb(i)) from public.sale_items i where i.sale_id=s.id),'[]') as items,
 coalesce((select jsonb_agg(to_jsonb(p)) from public.payments p where p.sale_id=s.id),'[]') as payments,
 coalesce((select jsonb_agg(to_jsonb(d)-'payload' order by d.created_at) from public.fiscal_documents d where d.sale_id=s.id),'[]') as documents
 from public.sales s join public.orders o on o.id=s.order_id left join public.restaurant_tables t on t.id=o.table_id;
grant select on public.order_details,public.sale_details to authenticated,service_role;

create function public.sales_history(p_filters jsonb,p_export boolean default false) returns jsonb
language plpgsql security invoker set search_path='' as $$ declare result jsonb; begin
 if p_filters->>'from' is null or p_filters->>'to' is null then raise exception 'El rango de fechas es obligatorio.'; end if;
 if (p_filters->>'to')::date < (p_filters->>'from')::date then raise exception 'Rango de fechas no válido.'; end if;
 with filtered as (
 select s.* from public.sale_details s
 where s.created_at >= ((p_filters->>'from')::date::timestamp at time zone 'America/Lima')
 and s.created_at < (((p_filters->>'to')::date+1)::timestamp at time zone 'America/Lima')
 and (coalesce(p_filters->>'branch_id','')='' or s.branch_id=(p_filters->>'branch_id')::uuid)
 and (coalesce(p_filters->>'payment_state','')='' or s.payment_state=p_filters->>'payment_state')
 and (coalesce(p_filters->>'method','')='' or exists(select 1 from jsonb_array_elements(s.payments) p where p->>'method'=p_filters->>'method'))
 and exists(select 1 from jsonb_array_elements(s.documents) d where
 (coalesce(p_filters->>'kind','')='' or d->>'kind'=p_filters->>'kind') and
 (coalesce(p_filters->>'state','')='' or d->>'state'=p_filters->>'state' or (p_filters->>'state'='ATTENTION' and (d->>'state' in ('UNKNOWN','REJECTED','ACTION_REQUIRED') or (d->>'state' in ('PENDING','QUEUED','SENDING') and (d->>'created_at')::timestamptz < now()-interval '15 minutes') or (d->>'state'='ACCEPTED' and d->>'mode'='demo' and not (d->'files' ? 'cdr'))))) and
 (coalesce(p_filters->>'query','')='' or strpos(lower(coalesce(d->>'number','')||s.id::text||coalesce(d->'receiver'->>'numeroDocumento','')),lower(p_filters->>'query'))>0))
 ), paged as (select * from filtered order by created_at desc,id limit case when p_export then 10001 else 10 end offset case when p_export then 0 else greatest(0,coalesce((p_filters->>'page')::integer,0))*10 end)
 select jsonb_build_object('rows',coalesce((select jsonb_agg(to_jsonb(p)) from paged p),'[]'),'count',(select count(*) from filtered),'summary',
 jsonb_build_object('total',(select coalesce(sum(case when payment_state='PAID' then total_cents else 0 end),0) from filtered),'count',(select count(*) from filtered),
 'accepted',(select count(*) from filtered f where exists(select 1 from jsonb_array_elements(f.documents) d where d->>'state'='ACCEPTED' and d->>'kind'<>'07')),
 'pending',(select count(*) from filtered f where exists(select 1 from jsonb_array_elements(f.documents) d where d->>'state' in ('QUEUED','SENDING','PENDING','UNKNOWN'))),
 'attention',(select count(*) from filtered f where exists(select 1 from jsonb_array_elements(f.documents) d where d->>'state' in ('REJECTED','ACTION_REQUIRED','UNKNOWN'))))) into result;
 if p_export and (result->>'count')::integer>10000 then raise exception 'Reduce el rango: máximo 10 000 ventas por exportación.'; end if;
 return result;
end $$;

create function public.audit_export(p_branch uuid,p_filters jsonb) returns void language plpgsql security definer set search_path='' as $$ begin
 if p_branch is null then
 if not exists(select 1 from public.user_branches where user_id=auth.uid() and role in ('admin','accountant')) then raise exception 'Sin permiso para exportar consolidado.'; end if;
 else perform private.require_role(p_branch,array['admin','cashier','accountant']); end if;
 perform private.audit(p_branch,'sales.export',null,p_filters-'query');
end $$;

-- Explicit allowlist. No accidental PUBLIC EXECUTE on security-definer helpers.
revoke all on all functions in schema public from public,anon,authenticated;
revoke all on all functions in schema private from public,anon,authenticated;
grant execute on function private.has_role(uuid,text[]) to authenticated,service_role;
grant execute on function public.open_order(uuid,uuid), public.submit_command(uuid,uuid,jsonb), public.request_bill(uuid), public.open_cash_shift(uuid,integer), public.checkout_sale(uuid,uuid,jsonb,text,jsonb,text), public.convert_internal_note(uuid,text,jsonb), public.close_cash_shift(uuid,integer), public.request_credit_note(uuid,text), public.update_product(uuid,text,integer,boolean), public.sales_history(jsonb,boolean), public.audit_export(uuid,jsonb) to authenticated;
grant execute on all functions in schema public to service_role;

-- Fuente: supabase/migrations/202612090002_fiscal.sql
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

-- Fuente: supabase/migrations/202612090003_storage_realtime.sql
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

-- Fuente: supabase/migrations/202612090004_branch_names.sql
-- Preserve branch IDs and their sales, tables and user assignments.
update public.branches set name = 'Huaylas' where id = '20000000-0000-4000-8000-000000000001';
update public.branches set name = 'Fatima' where id = '20000000-0000-4000-8000-000000000002';
update public.branches set name = 'Tupac' where id = '20000000-0000-4000-8000-000000000003';

-- Fuente: supabase/migrations/202612100001_receiver_threshold.sql
-- Boleta: identification required strictly above S/700. Applies to checkout and note conversion.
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


-- Fuente: supabase/migrations/202612100002_realtime.sql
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

-- Reproducible catalog from master plan V3. Fictitious branches and tables. No auth users/passwords.
insert into public.companies(id,name) values ('10000000-0000-4000-8000-000000000001','El Sabrosito · DEMO') on conflict do nothing;
insert into public.branches(id,company_id,name,code) values
('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Huaylas','S01'),
('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Fatima','S02'),
('20000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','Tupac','S03') on conflict do nothing;
insert into public.products(id,category,name,price_cents) values
('40000000-0000-4000-8000-000000000001','Chifa','Lomo saltado',1600),
('40000000-0000-4000-8000-000000000002','Chifa','Taper chifa',100),
('40000000-0000-4000-8000-000000000003','Chifa','Wantán media porción',600),
('40000000-0000-4000-8000-000000000004','Chifa','Chaufa en trozos',1600),
('40000000-0000-4000-8000-000000000005','Chifa','Tallarín en trozos',1600),
('40000000-0000-4000-8000-000000000006','Chifa','Tortilla con arroz blanco',1500),
('40000000-0000-4000-8000-000000000007','Chifa','Sopa de pollo',1200),
('40000000-0000-4000-8000-000000000008','Chifa','Sopa wantán',1200),
('40000000-0000-4000-8000-000000000009','Chifa','Wantán frito',1200),
('40000000-0000-4000-8000-000000000010','Chifa','Arroz chaufa',1300),
('40000000-0000-4000-8000-000000000011','Chifa','Aeropuerto',1400),
('40000000-0000-4000-8000-000000000012','Chifa','Salvaje',1400),
('40000000-0000-4000-8000-000000000013','Chifa','Combinado',1600),
('40000000-0000-4000-8000-000000000014','Chifa','Tallarín chifa',1500),
('40000000-0000-4000-8000-000000000015','Chifa','Chaufa con tortilla',1600),
('40000000-0000-4000-8000-000000000016','Chifa','Pollo con verduras',1600),
('40000000-0000-4000-8000-000000000017','Caldo','Taper',100),
('40000000-0000-4000-8000-000000000018','Caldo','Presa chica',1300),
('40000000-0000-4000-8000-000000000019','Caldo','Presa mediana',1500),
('40000000-0000-4000-8000-000000000020','Caldo','Presa grande',1700),
('40000000-0000-4000-8000-000000000021','Broaster','Pecho con chaufa',1700),
('40000000-0000-4000-8000-000000000022','Broaster','Ala con chaufa',1300),
('40000000-0000-4000-8000-000000000023','Broaster','Pierna con chaufa',1500),
('40000000-0000-4000-8000-000000000024','Gaseosas','Inka Kola gordita 625 ml',500),
('40000000-0000-4000-8000-000000000025','Gaseosas','Inka Kola mediana 296 ml',300),
('40000000-0000-4000-8000-000000000026','Gaseosas','Inka Kola litro',700),
('40000000-0000-4000-8000-000000000027','Gaseosas','Inka Kola 600 ml',400),
('40000000-0000-4000-8000-000000000028','Gaseosas','Inka Kola litro y medio',900),
('40000000-0000-4000-8000-000000000029','Gaseosas','Inka Kola 3.0 L',1400),
('40000000-0000-4000-8000-000000000030','Gaseosas','Coca Cola mediana 296 ml',300),
('40000000-0000-4000-8000-000000000031','Gaseosas','Coca Cola litro',700),
('40000000-0000-4000-8000-000000000032','Gaseosas','Coca Cola 600 ml',400),
('40000000-0000-4000-8000-000000000033','Gaseosas','Coca Cola litro y medio',900),
('40000000-0000-4000-8000-000000000034','Gaseosas','Coca Cola 3.0 L',1400),
('40000000-0000-4000-8000-000000000035','Gaseosas','San Luis sin gas 750 ml',300) on conflict do nothing;
insert into public.restaurant_tables(id,branch_id,label,seats) select ('30000000-0000-4000-8000-' || lpad((b*100+t)::text,12,'0'))::uuid, ('20000000-0000-4000-8000-00000000000'||b)::uuid, lpad(t::text,2,'0'), case when t>8 then 6 else 4 end from generate_series(1,3) b cross join generate_series(1,12) t on conflict do nothing;

COMMIT;
