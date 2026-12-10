import { describe,it,expect,vi } from 'vitest';
import { FacturaloDemoProvider,MockProvider,mapResponse,validateMode,verifySignature,retryDelay,buildPayload } from '../supabase/functions/_shared/fiscal';
const accepted={data:{estado:'ACEPTADA',entorno:'demo',documento:{id:'doc-1',serie:'B001',correlativo:'00000001'},sunat:{estado:'ACEPTADA',codigo:'0',mensaje:'Aceptado',notas:[]}}};
const intent={id:'stable-key',mode:'demo',kind:'03',state:'UNKNOWN'};
const response=(b:unknown,status=200,headers={})=>new Response(JSON.stringify(b),{status,headers});
describe('seguridad tributaria',()=>{
 it('recupera respuesta perdida y consulta temporalmente caída sin duplicar emisión',async()=>{
  const payload={documento:{tipoComprobante:'01'}};
  const http=vi.fn()
   .mockRejectedValueOnce(new Error('Respuesta perdida después de recibir la emisión'))
   .mockResolvedValueOnce(response({},503))
   .mockResolvedValueOnce(response({data:{documento:{id:'doc-1'}}}))
   .mockResolvedValueOnce(response(accepted));
  const provider=new FacturaloDemoProvider('sk_test_fake',http);
  expect((await provider.send(intent,payload)).state).toBe('UNKNOWN');
  expect((await provider.reconcile(intent,payload)).state).toBe('UNKNOWN');
  expect((await provider.reconcile(intent,payload)).state).toBe('ACCEPTED');
  expect(http.mock.calls.filter(c=>c[1].method==='POST')).toHaveLength(1);
  expect(http.mock.calls[0][1].headers['Idempotency-Key']).toBe(intent.id);
  expect(http.mock.calls[0][1].body).toBe(JSON.stringify(payload));
 });
 it('normaliza cliente sin documento sin modificar el receptor original',()=>{
  const receiver={tipoDocumento:'0',numeroDocumento:'',denominacion:'Cliente varios'};
  const ctx={document:{kind:'03',mode:'demo',created_at:'2026-12-10T12:00:00Z',receiver},branch:{id:'fatima'},company:{tax_confirmed:true},sale:{items:[{name:'Chaufa',quantity:1,price_cents:1300,tax_bps:1800}]}};
  expect((buildPayload(ctx,'fatima').documento as any).cliente.numeroDocumento).toBe('0');expect(receiver.numeroDocumento).toBe('');
 });
 it('recupera solo el fallo de inserción confirmado tras corregir cliente, con la misma clave',async()=>{
  const payload={documento:{cliente:{tipoDocumento:'0',numeroDocumento:'0'}}};
  const data={documento:null,peticion:{status:500,correlationId:intent.id,idempotencyKey:intent.id,metodo:'POST',ruta:'/api/v3/documentos/enviar'},eventos:[{tipo:'documento.error',error:"Column 'client_document_number' cannot be null"}]};
  const http=vi.fn().mockResolvedValueOnce(response({data})).mockResolvedValueOnce(response(accepted));
  expect((await new FacturaloDemoProvider('sk_test_fake',http).reconcile(intent,payload)).state).toBe('ACCEPTED');
  expect(http.mock.calls[1][1].headers['Idempotency-Key']).toBe(intent.id);
  const unknown=vi.fn().mockResolvedValue(response({data:{...data,eventos:[]}}));
  expect((await new FacturaloDemoProvider('sk_test_fake',unknown).reconcile(intent,payload)).state).toBe('UNKNOWN');expect(unknown).toHaveBeenCalledTimes(1);
 });
 it('recupera serie API corregida solo con petición 422 identificada y sin documento',async()=>{
  const peticion={status:422,correlationId:intent.id,idempotencyKey:intent.id,metodo:'POST',ruta:'/api/v3/documentos/enviar',camposConError:['documento.serie']};
  const payload={documento:{tipoComprobante:'03'}};
  const http=vi.fn().mockResolvedValueOnce(response({data:{peticion,documento:null}})).mockResolvedValueOnce(response(accepted));
  expect((await new FacturaloDemoProvider('sk_test_fake',http).reconcile(intent,payload)).state).toBe('ACCEPTED');
  expect(http.mock.calls[1][1].headers['Idempotency-Key']).toBe(intent.id);expect(http.mock.calls[1][1].body).toBe(JSON.stringify(payload));
 });
 it('no recupera 422 de otra petición ni errores de datos mediante reenvío',async()=>{
  for(const fields of [{correlationId:'other',camposConError:['documento.serie']},{correlationId:intent.id,camposConError:['documento.cliente']}]){
   const http=vi.fn().mockResolvedValue(response({data:{documento:null,peticion:{status:422,idempotencyKey:intent.id,metodo:'POST',ruta:'/api/v3/documentos/enviar',...fields}}}));
   expect((await new FacturaloDemoProvider('sk_test_fake',http).reconcile(intent,{})).state).toBe('UNKNOWN');expect(http).toHaveBeenCalledTimes(1);
  }
 });
 it('conserva el campo rechazado por validación sin presentar aceptación ni secretos',()=>{
  const result=mapResponse({message:'Datos no válidos',errors:{'documento.serie':['Configura la serie en Numeración API.']}},422);
  expect(result.state).toBe('ACTION_REQUIRED');expect(result.message).toContain('documento.serie');expect(result.message).toContain('Numeración API');
  expect(mapResponse({errors:{token:['sk_test_sensitive']}},422).message).not.toContain('sk_test_sensitive');
 });
 it('solo la sede configurada puede omitir el UUID para usar el local principal',()=>{
  const ctx={document:{kind:'03',mode:'demo',created_at:'2026-12-10T12:00:00Z',receiver:{}},branch:{id:'fatima',provider_establishment:null as string|null},company:{tax_confirmed:true},sale:{items:[{name:'Chaufa',quantity:1,price_cents:1300,tax_bps:1800}]}};
  expect(()=>buildPayload(ctx)).toThrow();
  expect(()=>buildPayload(ctx,'huaylas')).toThrow();
  expect(buildPayload(ctx,'fatima')).not.toHaveProperty('establecimiento');
  ctx.company.tax_confirmed=false;expect(()=>buildPayload(ctx,'fatima')).toThrow();
  ctx.company.tax_confirmed=true;ctx.branch.provider_establishment='provider-uuid';
  expect(buildPayload(ctx,'fatima')).toHaveProperty('establecimiento','provider-uuid');
 });
 it('bloquea producción y tokens live en demo',()=>{expect(()=>validateMode('production','sk_live_test')).toThrow();expect(()=>validateMode('demo','sk_live_test')).toThrow();expect(()=>validateMode('demo','sk_test_fake')).not.toThrow();});
 it('HTTP 200 sin evidencia no significa aceptación',()=>{expect(mapResponse({success:true},200).state).toBe('UNKNOWN');expect(mapResponse({data:{estado:'ACEPTADA',entorno:'demo',documento:{id:'1'}}}).state).toBe('UNKNOWN');});
 it('acepta solo con resultado y evidencia explícita del entorno correcto',()=>{expect(mapResponse(accepted).state).toBe('ACCEPTED');expect(mapResponse({data:{...accepted.data,entorno:'production'}}).state).toBe('UNKNOWN');});
 it('no exige inventar CDR para conservar evidencia de aceptación',()=>{expect(mapResponse(accepted).state).toBe('ACCEPTED');expect(mapResponse(accepted).links?.cdr).toBeUndefined();});
 it('mapea resumen y proceso a pendiente',()=>{for(const estado of ['EN_PROCESO','PENDIENTE_RESUMEN'])expect(mapResponse({data:{...accepted.data,estado,sunat:null}}).state).toBe('PENDING');});
 it('rechazo y código 1033 requieren atención sin reemisión ciega',()=>{expect(mapResponse({data:{...accepted.data,estado:'RECHAZADA',sunat:{estado:'RECHAZADA',codigo:'2800',mensaje:'Rechazo'}}}).state).toBe('REJECTED');expect(mapResponse({data:{...accepted.data,estado:'NO_ENVIADA',sunat:{codigo:'1033'}}}).state).toBe('ACTION_REQUIRED');});
 it('402/403/422/409 no destruyen ni aceptan la obligación',()=>{for(const status of [402,403,422,409])expect(mapResponse({message:'Revisar'},status).state).toBe('ACTION_REQUIRED');});
 it('429 y 500 permanecen inciertos',()=>{for(const status of [429,500])expect(mapResponse({},status).state).toBe('UNKNOWN');expect(retryDelay(1,120,()=>0)).toBe(120);});
 it('timeout de envío vuelve UNKNOWN',async()=>{const http=vi.fn().mockRejectedValue(new Error('timeout'));const p=new FacturaloDemoProvider('sk_test_fake',http);expect((await p.send(intent,{})).state).toBe('UNKNOWN');});
 it('consulta primero la petición incierta y luego el documento, sin POST',async()=>{const http=vi.fn().mockResolvedValueOnce(response({data:{documento:{id:'doc-1'}}})).mockResolvedValueOnce(response(accepted));const p=new FacturaloDemoProvider('sk_test_fake',http);expect((await p.reconcile(intent,{})).state).toBe('ACCEPTED');expect(http.mock.calls[0][0]).toContain('/peticiones/stable-key');expect(http.mock.calls[1][0]).toContain('/documentos/doc-1');expect(http.mock.calls.some(c=>c[1].method==='POST')).toBe(false);});
 it('solo recupera tras 404 documentado con misma clave y mismo JSON',async()=>{const http=vi.fn().mockResolvedValueOnce(response({},404)).mockResolvedValueOnce(response(accepted));const p=new FacturaloDemoProvider('sk_test_fake',http);const payload={documento:{fechaEmision:'2026-12-09'}};await p.reconcile(intent,payload);expect(http.mock.calls[1][1].headers['Idempotency-Key']).toBe(intent.id);expect(http.mock.calls[1][1].headers.Authorization).toBe('sk_test_fake');expect(http.mock.calls[1][1].body).toBe(JSON.stringify(payload));});
 it('no reenvía cuando la consulta falla ni confunde una identidad',async()=>{const http=vi.fn().mockResolvedValue(response({},503));const p=new FacturaloDemoProvider('sk_test_fake',http);expect((await p.reconcile(intent,{})).state).toBe('UNKNOWN');expect(http).toHaveBeenCalledTimes(1);});
 it('MOCK timeout recupera sin fabricar archivos ni evidencia SUNAT',async()=>{const p=new MockProvider();const i={...intent,mode:'mock',mock_scenario:'timeout'};expect((await p.send(i)).state).toBe('UNKNOWN');const r=await p.reconcile(i);expect(r.state).toBe('ACCEPTED');expect(r.evidence?.simulated).toBe(true);expect(r.links).toBeUndefined();});
 it('las notas internas no tienen payload fiscal',()=>expect(()=>buildPayload({document:{kind:'NV'}})).toThrow());
 it('verifica HMAC del cuerpo original y rechaza manipulación',async()=>{const secret='demo-test-secret';const raw='{"id":"event-1"}';const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);const signature=Buffer.from(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(raw))).toString('hex');expect(await verifySignature(raw,signature,secret)).toBe(true);expect(await verifySignature(raw+' ',signature,secret)).toBe(false);expect(await verifySignature(raw,null,secret)).toBe(false);});
});
