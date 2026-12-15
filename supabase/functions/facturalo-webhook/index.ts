import { admin,json } from '../_shared/runtime.ts';
import { isExpectedEnvironment, verifySignature, type FiscalEnv } from '../_shared/fiscal.ts';
Deno.serve(async(req:Request)=>{
 if(req.method!=='POST') return json({error:'Método no permitido'},405);
 const mode=Deno.env.get('FISCAL_MODE')??'mock';
 if(!['demo','production'].includes(mode)) return json({error:'Webhook deshabilitado fuera de DEMO o Producción'},403);
 if(Number(req.headers.get('content-length')??0)>65536)return json({error:'Cuerpo demasiado grande'},413);
 const raw=await req.text();if(raw.length>65536)return json({error:'Cuerpo demasiado grande'},413);
 if(!await verifySignature(raw,req.headers.get('X-Facturalo-Firma'),Deno.env.get('FACTURALO_WEBHOOK_SECRET')??'')) return json({error:'Firma inválida'},401);
 try {
 const body=JSON.parse(raw);
 if(!isExpectedEnvironment(body.entorno,mode as FiscalEnv)||typeof body.id!=='string'||body.id.length>100||!body.documento?.id||!['documento.sunat.respuesta','documento.error','documento.anulado'].includes(body.evento)) return json({error:'Evento no aplicable'},400);
 if(req.headers.has('X-Facturalo-Evento-Id')&&req.headers.get('X-Facturalo-Evento-Id')!==body.id) return json({error:'Identidad de evento inválida'},400);
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw)))).map(b=>b.toString(16).padStart(2,'0')).join('');
 const {data,error}=await admin().rpc('receive_fiscal_webhook',{p_id:body.id,p_provider_id:body.documento.id,p_hash:hash,p_mode:mode});
 if(error)return json({error:'Documento aún no disponible; reintentar'},503);
 return json({received:true,duplicate:!data});
 } catch {return json({error:'Evento inválido'},400);}
});
