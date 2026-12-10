import { cors,json,userClient } from '../_shared/runtime.ts';
// User endpoint only queues an authorized document. Cron is the sole worker entry point.
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS') return new Response(null,{headers:cors});
 if(req.method!=='POST') return json({error:'Método no permitido'},405);
 try {const {client}=await userClient(req);const {document_id}=await req.json();
 const {error}=await client.rpc('wake_fiscal_document',{p_document:document_id});if(error)return json({error:error.message},400);
 return json({queued:true,message:'La consulta se realizará en el próximo ciclo de reconciliación.'});
 } catch {return json({error:'No autorizado o solicitud inválida.'},401);}
});
