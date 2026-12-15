import { beforeAll,afterAll,describe,it,expect } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
const db=new PGlite();
const B='20000000-0000-4000-8000-000000000001',B2='20000000-0000-4000-8000-000000000002';
const cash='50000000-0000-4000-8000-000000000001',waiter='50000000-0000-4000-8000-000000000002',admin='50000000-0000-4000-8000-000000000003';
let order:string,sale:string,shift:string,note:string,doc:string;
const items=[{product_id:'40000000-0000-4000-8000-000000000010',quantity:2,note:'Sin cebolla'},{product_id:'40000000-0000-4000-8000-000000000007',quantity:1},{product_id:'40000000-0000-4000-8000-000000000032',quantity:1}];
const receiver={tipoDocumento:'0',numeroDocumento:'',denominacion:'Cliente varios'};
const paid=[{method:'Efectivo',amount_cents:4200,received_cents:5000}];
async function user(id:string,role='authenticated'){await db.exec('reset role');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec(`set role ${role}`);}
async function root(){await db.exec('reset role');}
async function rpc(name:string,args:any[]=[]){const r=await db.query<{v:any}>(`select public.${name}(${args.map((_,i)=>`$${i+1}`).join(',')}) as v`,args.map(a=>typeof a==='object'&&a!==null?JSON.stringify(a):a));return r.rows[0].v;}
beforeAll(async()=>{
 await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;grant usage on schema auth to public;grant execute on function auth.uid() to public;create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(id uuid default gen_random_uuid(),bucket_id text,name text);alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select on storage.objects to authenticated;");
 for(const file of ['202612090001_core.sql','202612090002_fiscal.sql','202612090003_storage_realtime.sql','202612100001_receiver_threshold.sql','202612150001_production_support.sql'])await db.exec(readFileSync('supabase/migrations/'+file,'utf8').replace('create extension if not exists pgcrypto;','-- built-in gen_random_uuid available in PostgreSQL'));
 await db.exec(readFileSync('supabase/seed.sql','utf8'));
 await db.exec(`insert into auth.users values('${cash}'),('${waiter}'),('${admin}');insert into public.profiles values('${cash}','Caja A'),('${waiter}','Mozo A'),('${admin}','Admin');insert into public.user_branches values('${cash}','${B}','cashier'),('${waiter}','${B}','waiter'),('${admin}','${B}','admin'),('${admin}','${B2}','admin');`);
});
afterAll(()=>db.close());
it('servidor exige documento sobre S/700 y protege también conversión sin duplicar pagos',async()=>{
 await root();await db.exec('begin');
 try{
  await db.query('update public.products set price_cents=70000 where id=$1',[items[0].product_id]);
  await user(cash);await rpc('open_cash_shift',[B,0]);
  const make=async()=>{const id=await rpc('open_order',[B,null]);await rpc('submit_command',[id,crypto.randomUUID(),[{...items[0],quantity:1}]]);return id;};
  const exact=await make();const exactSale=await rpc('checkout_sale',[exact,crypto.randomUUID(),[{method:'Yape',amount_cents:70000,received_cents:70000}],'03',receiver,'accepted']);
  expect((await db.query<{receiver:any}>('select receiver from public.fiscal_documents where sale_id=$1',[exactSale])).rows[0].receiver.numeroDocumento).toBe('0');
  await root();await db.query('update public.products set price_cents=70001 where id=$1',[items[0].product_id]);await user(cash);
  const high=await make();const key=crypto.randomUUID();const payments=[{method:'Yape',amount_cents:70001,received_cents:70001}];
  await db.exec('savepoint rejected_checkout');
  await expect(rpc('checkout_sale',[high,key,payments,'03',receiver,'accepted'])).rejects.toThrow(/700/);
  await db.exec('rollback to savepoint rejected_checkout');
  expect((await db.query('select id from public.sales where id=$1',[key])).rows).toHaveLength(0);
  expect((await db.query('select * from public.payments where sale_id=$1',[key])).rows).toHaveLength(0);
  const internal=await rpc('checkout_sale',[high,key,payments,'NV',{},'accepted']);
  await db.exec('savepoint rejected_conversion');
  await expect(rpc('convert_internal_note',[internal,'03',receiver])).rejects.toThrow(/700/);
  await db.exec('rollback to savepoint rejected_conversion');
  await rpc('convert_internal_note',[internal,'03',{tipoDocumento:'1',numeroDocumento:'12345678',denominacion:'Cliente prueba'}]);
  expect((await db.query('select * from public.payments where sale_id=$1',[key])).rows).toHaveLength(1);
 }finally{await root();await db.exec('rollback');}
});
describe('PostgreSQL real embebido: RLS y transacciones (no Supabase remoto)',()=>{
 it('activa RLS en todas las tablas públicas',async()=>{const r=await db.query("select relname from pg_class join pg_namespace n on n.oid=relnamespace where n.nspname='public' and relkind='r' and not relrowsecurity");expect(r.rows).toEqual([]);});
 it('el catálogo seed es reproducible',async()=>{await db.exec(readFileSync('supabase/seed.sql','utf8'));expect((await db.query<{c:number}>('select count(*)::int c from public.products')).rows[0].c).toBe(35);});
 it('anónimo no puede leer ventas ni abrir cuentas',async()=>{await user('', 'anon');await expect(db.query('select * from public.sales')).rejects.toThrow();await expect(rpc('open_order',[B,null])).rejects.toThrow();});
 it('cajero ve exclusivamente su sede y la configuración de su empresa',async()=>{await user(cash);const r=await db.query<{id:string}>('select id from public.branches');expect(r.rows.map(r=>r.id)).toEqual([B]);expect((await db.query('select * from public.companies')).rows).toHaveLength(1);await expect(rpc('open_order',[B2,null])).rejects.toThrow(/permiso/);});
 it('no permite asignarse roles ni manipular estados fiscales',async()=>{await expect(db.query("update public.user_branches set role='admin' where user_id=$1",[cash])).rejects.toThrow();await expect(db.query("update public.fiscal_documents set state='ACCEPTED'")).rejects.toThrow();await expect(rpc('claim_fiscal_jobs',[2])).rejects.toThrow();});
 it('una sola cuenta activa por mesa y comanda idempotente',async()=>{await user(waiter);const table='30000000-0000-4000-8000-000000000101';order=await rpc('open_order',[B,table]);expect(await rpc('open_order',[B,table])).toBe(order);const key=crypto.randomUUID();await rpc('submit_command',[order,key,items]);await rpc('submit_command',[order,key,items]);const r=await db.query<{c:number}>('select count(*)::int c from public.order_items where order_id=$1',[order]);expect(r.rows[0].c).toBe(3);await expect(rpc('submit_command',[order,key,[items[0]]])).rejects.toThrow(/reutilizada/);});
 it('mozo no puede cobrar ni consultar datos tributarios',async()=>{await expect(rpc('checkout_sale',[order,crypto.randomUUID(),paid,'03',receiver,'accepted'])).rejects.toThrow(/permiso/);expect((await db.query('select * from public.sales')).rows).toEqual([]);await expect(rpc('open_cash_shift',[B,0])).rejects.toThrow(/permiso/);});
 it('servidor ignora precios manipulados y rechaza cantidad negativa',async()=>{const other=await rpc('open_order',[B,null]);await rpc('submit_command',[other,crypto.randomUUID(),[{...items[0],quantity:1,price_cents:1}]]);const r=await db.query<{price_cents:number}>('select price_cents from public.order_items where order_id=$1',[other]);expect(r.rows[0].price_cents).toBe(1300);await expect(rpc('submit_command',[other,crypto.randomUUID(),[{...items[0],quantity:-1}]])).rejects.toThrow();});
 it('cobro fallido revierte venta, pago e intención',async()=>{await user(cash);shift=await rpc('open_cash_shift',[B,10000]);await expect(rpc('checkout_sale',[order,crypto.randomUUID(),[{...paid[0],amount_cents:4199}],'03',receiver,'accepted'])).rejects.toThrow(/exactamente/);expect((await db.query('select * from public.sales')).rows).toHaveLength(0);});
 it('cobro + pago + outbox atómicos, repetición con misma clave devuelve la misma venta',async()=>{sale=crypto.randomUUID();expect(await rpc('checkout_sale',[order,sale,paid,'03',receiver,'timeout'])).toBe(sale);expect(await rpc('checkout_sale',[order,sale,paid,'03',receiver,'timeout'])).toBe(sale);expect((await db.query<{total_cents:number}>('select total_cents from public.sales where id=$1',[sale])).rows[0].total_cents).toBe(4200);await root();expect((await db.query('select * from public.outbox_jobs')).rows).toHaveLength(1);doc=(await db.query<{id:string}>('select id from public.fiscal_documents where sale_id=$1',[sale])).rows[0].id;});
 it('segundo cajero o clave distinta no cobra una cuenta pagada',async()=>{await user(cash);await expect(rpc('checkout_sale',[order,crypto.randomUUID(),paid,'03',receiver,'accepted'])).rejects.toThrow(/ya tiene un cobro/);await expect(rpc('checkout_sale',[order,sale,paid,'NV',receiver,'timeout'])).rejects.toThrow(/reutilizada/);});
 it('nota interna no crea outbox y conversión no duplica ingresos',async()=>{const o=await rpc('open_order',[B,null]);await rpc('submit_command',[o,crypto.randomUUID(),items]);note=await rpc('checkout_sale',[o,crypto.randomUUID(),paid,'NV',{},'accepted']);await root();expect((await db.query('select * from public.outbox_jobs')).rows).toHaveLength(1);await user(cash);await rpc('convert_internal_note',[note,'03',receiver]);await expect(rpc('convert_internal_note',[note,'01',{tipoDocumento:'6',numeroDocumento:'20123456789',denominacion:'DEMO SAC'}])).rejects.toThrow(/ya se convirtió/);expect((await db.query('select * from public.sales')).rows).toHaveLength(2);expect((await db.query('select * from public.payments')).rows).toHaveLength(2);});
 it('no permite manipular ni borrar comprobantes y pagos',async()=>{await expect(db.query('delete from public.fiscal_documents where id=$1',[doc])).rejects.toThrow();await expect(db.query('insert into public.payments(sale_id,branch_id,method,amount_cents,received_cents) values($1,$2,\'Yape\',4200,4200)',[sale,B])).rejects.toThrow();});
 it('lease expirado recupera un envío como incierto y rechaza worker anterior',async()=>{await root();const jobs=await rpc('claim_fiscal_jobs',[2]);const j=jobs.find((j:any)=>j.document.id===doc);await rpc('freeze_fiscal_payload',[j.job.id,j.job.lease_token,{documento:{fechaEmision:'2026-12-09'}}]);expect(await rpc('freeze_fiscal_payload',[j.job.id,j.job.lease_token,{different:true}])).toEqual({documento:{fechaEmision:'2026-12-09'}});await db.query("update public.outbox_jobs set lease_until=now()-interval '1 minute' where id=$1",[j.job.id]);const second=(await rpc('claim_fiscal_jobs',[2])).find((j:any)=>j.document.id===doc);expect(second.document.state).toBe('UNKNOWN');expect(await rpc('finish_fiscal_job',[j.job.id,j.job.lease_token,{state:'ACCEPTED',evidence:{simulated:true}},5])).toBe(false);await rpc('finish_fiscal_job',[second.job.id,second.job.lease_token,{state:'ACCEPTED',provider_id:'provider-doc',evidence:{simulated:true}},5]);});
 it('webhooks duplicados se deduplican y no degradan aceptación',async()=>{await db.query("update public.fiscal_documents set mode='demo' where id=$1",[doc]);expect(await rpc('receive_fiscal_webhook',['event-1','provider-doc','sha256'])).toBe(true);expect(await rpc('receive_fiscal_webhook',['event-1','provider-doc','sha256'])).toBe(false);const j=(await rpc('claim_fiscal_jobs',[2])).find((j:any)=>j.document.id===doc);await rpc('finish_fiscal_job',[j.job.id,j.job.lease_token,{state:'PENDING'},5]);expect((await db.query<{state:string}>('select state from public.fiscal_documents where id=$1',[doc])).rows[0].state).toBe('ACCEPTED');});
 it('archivos privados: mozo no accede, cajero no lee otra sede',async()=>{await db.exec(`insert into storage.objects(bucket_id,name) values('fiscal-documents','${B}/doc/pdf'),('fiscal-documents','${B2}/doc/pdf')`);await user(waiter);expect((await db.query('select * from storage.objects')).rows).toHaveLength(0);await user(cash);expect((await db.query('select * from storage.objects')).rows).toHaveLength(1);});
 it('solo admin autoriza nota de crédito, mantiene la venta y el pago',async()=>{await expect(rpc('request_credit_note',[doc,'Anulación de operación demo'])).rejects.toThrow(/permiso/);await user(admin);await rpc('request_credit_note',[doc,'Anulación de operación demo']);await expect(rpc('request_credit_note',[doc,'Duplicado de nota'])).rejects.toThrow();expect((await db.query('select * from public.sales')).rows).toHaveLength(2);});
 it('historial cuenta ventas únicas con notas y conversiones y respeta filtros',async()=>{await user(cash);const today=new Date(Date.now()-5*3600000).toISOString().slice(0,10);const f={from:today,to:today,branch_id:B,page:0};const h=await rpc('sales_history',[f,false]);expect(h.summary.count).toBe(2);expect(h.summary.total).toBe(8400);const b=await rpc('sales_history',[{...f,branch_id:B2},false]);expect(b.rows).toHaveLength(0);const x=await rpc('sales_history',[{...f,method:'Yape'},true]);expect(x.count).toBe(0);});
 it('cierre conserva fiscal pendiente y calcula diferencia con efectivo',async()=>{const result=await rpc('close_cash_shift',[shift,18400]);expect(result.expected_cents).toBe(18400);expect(result.difference_cents).toBe(0);expect((await db.query('select * from public.fiscal_documents')).rows.length).toBeGreaterThan(2);});
 it('aplica IGV 10.5% (1050 bps) y aisla webhooks de producción y demo',async()=>{
  await root();await db.exec('begin');
  try{
   expect((await db.query<{tax_bps:number}>('select tax_bps from public.companies')).rows[0]).toEqual({tax_bps:1050});
   await db.query("update public.companies set fiscal_mode='production', tax_confirmed=true");
   await user(cash);await rpc('open_cash_shift',[B,0]);
   const o=await rpc('open_order',[B,null]);
   await rpc('submit_command',[o,crypto.randomUUID(),[{product_id:items[0].product_id,quantity:1}]]);
   const prodSale=await rpc('checkout_sale',[o,crypto.randomUUID(),[{method:'Visa',amount_cents:1300,received_cents:1300}],'01',{tipoDocumento:'6',numeroDocumento:'10449326615',denominacion:'CLIENTE PRUEBA'},'accepted']);
   await root();
   expect((await db.query<{tax_cents:number;tax_bps:number}>('select tax_cents,tax_bps from public.sale_items where sale_id=$1',[prodSale])).rows[0]).toEqual({tax_cents:124,tax_bps:1050});
   const jobs=await rpc('claim_fiscal_jobs',[2]);
   const prodJob=jobs.find((j:any)=>j.document.sale_id===prodSale);
   expect(prodJob.document.mode).toBe('production');
   await rpc('finish_fiscal_job',[prodJob.job.id,prodJob.job.lease_token,{state:'ACCEPTED',provider_id:'prod-doc-1',number:'F011-00000001',evidence:{environment:'prod'},files:{pdf:'p/pdf',xml:'p/xml'}},5]);
   expect((await db.query<{status:string}>('select status from public.outbox_jobs where id=$1',[prodJob.job.id])).rows[0].status).toBe('ready');
   await db.exec('savepoint webhook_mismatch');
   await expect(rpc('receive_fiscal_webhook',['ev-prod-mismatch','prod-doc-1','hash1','demo'])).rejects.toThrow();
   await db.exec('rollback to savepoint webhook_mismatch');
   expect(await rpc('receive_fiscal_webhook',['ev-prod-ok','prod-doc-1','hash1','production'])).toBe(true);
  }finally{await root();await db.exec('rollback');}
 });
});
