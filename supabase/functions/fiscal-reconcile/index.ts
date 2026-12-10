import { json,processJobs } from '../_shared/runtime.ts';
Deno.serve(async(req:Request)=>{
 if(req.method!=='POST') return json({error:'Método no permitido'},405);
 const secret=Deno.env.get('FISCAL_CRON_SECRET');
 if(!secret||secret.length<32||req.headers.get('X-Cron-Secret')!==secret) return json({error:'No autorizado'},401);
 try {return json(await processJobs());} catch {return json({error:'No se completó la reconciliación. Revisar configuración; los trabajos mantienen su lease recuperable.'},503);}
});
