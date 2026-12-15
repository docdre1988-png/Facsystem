import { createClient } from 'npm:@supabase/supabase-js@2';
import { buildPayload, FacturaloProvider, MockProvider, retryDelay, validateMode, type FiscalEnv, type FiscalResult } from './fiscal.ts';
export const admin=()=>createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
export const cors={'Access-Control-Allow-Origin':Deno.env.get('APP_ORIGIN')??'http://localhost:5173','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin'};
export const json=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,'Content-Type':'application/json'}});
export async function userClient(req:Request) {
 const authorization=req.headers.get('Authorization'); if(!authorization?.startsWith('Bearer ')) throw new Error('No autorizado.');
 const client=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:authorization}},auth:{persistSession:false}});
 const {data,error}=await client.auth.getUser(); if(error||!data.user) throw new Error('Sesión no válida.');
 return {client,user:data.user};
}
export async function archiveFiles(db:ReturnType<typeof admin>,ctx:any,result:FiscalResult) {
 const files:Record<string,string>={};
 if(ctx.document.mode==='mock') return files;
 const hosts=new Set(['api.facturalo.pe',...(Deno.env.get('FISCAL_FILE_HOSTS')??'').split(',').map(x=>x.trim()).filter(Boolean)]);
 for(const kind of ['pdf','xml','cdr']) {
  if(ctx.document.files?.[kind]||!result.links?.[kind]) continue;
  const url=new URL(result.links[kind]);
  if(url.protocol!=='https:'||!hosts.has(url.hostname)||url.port||url.username||url.password) throw new Error('Host de archivo no autorizado.');
  // Never send API credentials to arbitrary file hosts; no redirects.
  const headers:Record<string,string>=url.hostname==='api.facturalo.pe'?{Authorization:Deno.env.get('FACTURALO_TOKEN')??''}:{};
  const response=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!response.ok) throw new Error(`Archivo ${kind} no disponible (${response.status}).`);
  if(Number(response.headers.get('content-length')??0)>10485760) throw new Error('Archivo demasiado grande.');
  const reader=response.body?.getReader(); if(!reader) throw new Error('Archivo vacío.');
  const chunks:Uint8Array[]=[]; let size=0;
  while(true) {const {value,done}=await reader.read();if(done) break;size+=value.length;if(size>10485760){await reader.cancel();throw new Error('Archivo demasiado grande.');}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  if(size===0) throw new Error('Archivo vacío.');
  const path=`${ctx.document.branch_id}/${ctx.document.id}/${kind}`;
  const contentType=kind==='pdf'?'application/pdf':kind==='xml'?'application/xml':'application/octet-stream';
  const {error}=await db.storage.from('fiscal-documents').upload(path,bytes,{contentType,upsert:true}); if(error) throw error;
  files[kind]=path;
 }
 return files;
}
export async function processJobs() {
 const db=admin(); const mode=Deno.env.get('FISCAL_MODE')??'mock'; const token=Deno.env.get('FACTURALO_TOKEN')??'';
 validateMode(mode,token);
 const provider=mode==='mock'?new MockProvider():new FacturaloProvider(token,mode as FiscalEnv);
 if(provider instanceof FacturaloProvider) await provider.verifyCompany(Deno.env.get('FACTURALO_COMPANY_RUC')??'');
 const {data:jobs,error}=await db.rpc('claim_fiscal_jobs',{p_limit:2}); if(error) throw error;
 const outcomes=await Promise.all((jobs??[]).map(async (ctx:any)=>{
  let result:FiscalResult;
  try {
   if(ctx.document.mode!==mode) throw new Error('Modo de intención y procesador distintos. No se envió.');
   const proposed=ctx.document.payload??buildPayload(ctx,Deno.env.get('FACTURALO_DEFAULT_BRANCH_ID'));
   const {data:payload,error:freezeError}=await db.rpc('freeze_fiscal_payload',{p_job:ctx.job.id,p_lease:ctx.job.lease_token,p_payload:proposed}); if(freezeError) throw freezeError;
   result=ctx.job.attempts===1&&ctx.document.state==='QUEUED'?await provider.send(ctx.document,payload):await provider.reconcile(ctx.document,payload);
   try {result.files=await archiveFiles(db,ctx,result);} catch {result.message=(result.message??'')+' Archivos pendientes de recuperación; no se reemitirá.';}
  } catch(e) {result={state:'ACTION_REQUIRED',message:e instanceof Error?e.message:'Configuración fiscal no válida.'};}
  // Persist only sanitized evidence and private paths; provider URLs are never exposed to clients/logs.
  const safe={...result}; const retry_after=safe.retry_after; delete safe.links; delete safe.retry_after;
  const {data:done,error:saveError}=await db.rpc('finish_fiscal_job',{p_job:ctx.job.id,p_lease:ctx.job.lease_token,p_result:safe,p_delay:retryDelay(ctx.job.attempts,retry_after)});
  if(saveError) throw saveError; return {id:ctx.document.id,saved:done,state:result.state};
 }));
 return {processed:outcomes.length};
}
