// Provider-independent fiscal engine. No imports from the browser.
export type State='PENDING'|'UNKNOWN'|'ACCEPTED'|'REJECTED'|'ACTION_REQUIRED';
export type FiscalEnv='demo'|'production';
export type FiscalResult={state:State;provider_id?:string;number?:string;evidence?:Record<string,unknown>;message?:string;http_status?:number;request_id?:string;links?:Record<string,string>;files?:Record<string,string>;retry_after?:number};
export type Intent={id:string;mode:string;kind:string;state:string;provider_id?:string;payload?:Record<string,any>;mock_scenario?:string};
export interface FiscalProvider { send(intent:Intent,payload:Record<string,unknown>):Promise<FiscalResult>; reconcile(intent:Intent,payload:Record<string,unknown>):Promise<FiscalResult> }
export function validateMode(mode:string,token='') {
 if(!['mock','demo','production'].includes(mode)) throw new Error('Modo fiscal no válido.');
 if(mode==='demo'&&!token.startsWith('sk_test_')) throw new Error('DEMO requiere exclusivamente sk_test_.');
 if(mode==='production'&&!token.startsWith('sk_live_')) throw new Error('Producción requiere exclusivamente sk_live_.');
 if(mode!=='production'&&token.startsWith('sk_live_')) throw new Error('Token live no permitido fuera de producción.');
 if(mode==='production'&&token.startsWith('sk_test_')) throw new Error('Token demo no permitido en producción.');
}
export function isExpectedEnvironment(entorno:unknown,expectedMode:FiscalEnv) {
 return expectedMode==='demo'?entorno==='demo':typeof entorno==='string'&&['prod','produccion'].includes(entorno);
}
export function mapResponse(body:any,status=200,expectedMode:FiscalEnv='demo'):FiscalResult {
 const data=body?.data; const id=data?.documento?.id;
 const base={http_status:status,request_id:body?.requestId,provider_id:typeof id==='string'?id:undefined,number:data?.documento?.serie&&data?.documento?.correlativo?`${data.documento.serie}-${data.documento.correlativo}`:undefined};
 if(status===402||status===403||status===401||status===422||status===409) {
  const errors=body?.errors;
  const detail=status===422&&errors&&typeof errors==='object'&&!Array.isArray(errors)
   ?Object.entries(errors).slice(0,3).map(([field,messages])=>`${field}: ${(Array.isArray(messages)?messages:[messages]).filter(m=>typeof m==='string').slice(0,2).join(' ')}`).join(' · '):'';
  const message=`${body?.code??status}: ${detail||body?.message||'Revisar configuración o datos.'}`.replace(/sk_(test|live)_[A-Za-z0-9_-]+/g,'[token oculto]').slice(0,500);
  return {...base,state:'ACTION_REQUIRED',message};
 }
 if(status>=500||status===429) return {...base,state:'UNKNOWN',message:`Proveedor no confirmó la operación (HTTP ${status}). Consultar antes de reenviar.`};
 if(!data||!isExpectedEnvironment(data.entorno,expectedMode)||!id) return {...base,state:'UNKNOWN',message:'Respuesta sin identidad o entorno verificable.'};
 const evidence={environment:data.entorno,mode:expectedMode,provider_id:id,provider_state:data.estado,sunat:data.sunat??null,verified_at:new Date().toISOString(),source:'Facturalo API'};
 const result={...base,evidence,links:data.enlaces??{}};
 if(data.estado==='ACEPTADA'&&['ACEPTADA','OBSERVADA'].includes(data.sunat?.estado)&&typeof data.sunat?.codigo==='string'&&typeof data.sunat?.mensaje==='string') return {...result,state:'ACCEPTED',message:data.sunat.notas?.length?'Aceptado con observaciones. Revisar evidencia.':undefined};
 if(data.estado==='RECHAZADA'&&data.sunat?.estado==='RECHAZADA') return {...result,state:'REJECTED',message:`${data.sunat.codigo??''}: ${data.sunat.mensaje??'Rechazo del proveedor'}`};
 if(['EN_PROCESO','PENDIENTE_RESUMEN'].includes(data.estado)) return {...result,state:'PENDING',message:'El proveedor aún no confirma aceptación.'};
 if(['NO_ENVIADA','ANULADA','BAJA_RECHAZADA'].includes(data.estado)) return {...result,state:'ACTION_REQUIRED',message:`Estado ${data.estado}. ${data.sunat?.mensaje??'Revisión administrativa necesaria.'}`};
 return {...result,state:'UNKNOWN',message:'Estado desconocido o evidencia incompleta; no se considera aceptado.'};
}
export class MockProvider implements FiscalProvider {
 async send(i:Intent):Promise<FiscalResult> {
  if(i.mock_scenario==='timeout') return {state:'UNKNOWN',message:'MOCK: timeout después del envío. El cobro permanece registrado.'};
  if(i.mock_scenario==='pending') return {state:'PENDING',provider_id:`mock-${i.id}`,message:'MOCK: esperando confirmación.'};
  if(i.mock_scenario==='rejected') return {state:'REJECTED',provider_id:`mock-${i.id}`,message:'MOCK: rechazo simulado para demostrar la atención de errores.'};
  if(i.mock_scenario==='quota') return {state:'ACTION_REQUIRED',message:'MOCK: cupo no disponible (402 simulado).'};
  return this.accept(i);
 }
 async reconcile(i:Intent):Promise<FiscalResult> {return this.accept(i);}
 private accept(i:Intent):FiscalResult {return {state:'ACCEPTED',provider_id:`mock-${i.id}`,number:`MOCK-${i.kind}-${i.id}`,evidence:{source:'SIMULACIÓN LOCAL',simulated:true,environment:'mock',verified_at:new Date().toISOString()},message:'Simulación completada. Sin envío ni aceptación real de SUNAT.'};}
}
export class FacturaloProvider implements FiscalProvider {
 constructor(private token:string,private mode:FiscalEnv='demo',private http:typeof fetch=fetch) {validateMode(mode,token);}
 private async request(path:string,init:RequestInit={}) {
  const response=await this.http(`https://api.facturalo.pe/api/v3${path}`,{...init,headers:{Authorization:this.token,'Content-Type':'application/json',...init.headers},redirect:'error',signal:AbortSignal.timeout(18000)});
  const body=await response.json(); return {response,body};
 }
 async verifyCompany(expectedRuc:string) {
  if(!/^\d{11}$/.test(expectedRuc)) throw new Error('Configura FACTURALO_COMPANY_RUC.');
  const {response,body}=await this.request('/empresa');
  if(!response.ok||!isExpectedEnvironment(body?.data?.entorno,this.mode)||body?.data?.ruc!==expectedRuc) throw new Error('La empresa o el entorno del token no coincide.');
  if(this.mode==='production'&&body?.data?.firma?.listaParaProduccion!==true) throw new Error('Alta PSE aún no está lista para producción en Facturalo.');
 }
 async send(i:Intent,payload:Record<string,unknown>):Promise<FiscalResult> {
  try {
   const {response,body}=await this.request('/documentos/enviar',{method:'POST',headers:{'Idempotency-Key':i.id,'X-Request-Id':i.id},body:JSON.stringify(payload)});
   const result=mapResponse(body,response.status,this.mode); const retry=response.headers.get('Retry-After');
   return {...result,request_id:response.headers.get('X-Request-Id')??result.request_id,retry_after:retry?(/^\d+$/.test(retry)?Number(retry):Math.max(5,Math.ceil((Date.parse(retry)-Date.now())/1000))):undefined};
  } catch {return {state:'UNKNOWN',message:'Timeout o fallo de conexión. La próxima ejecución consultará la petición antes de reenviar.'};}
 }
 async reconcile(i:Intent,payload:Record<string,unknown>):Promise<FiscalResult> {
  try {
   let id=i.provider_id;
   if(!id) {
    const query=await this.request(`/peticiones/${encodeURIComponent(i.id)}`);
    id=query.body?.data?.documento?.id;
    // A rejected request caused solely by missing API numbering may be retried
    // after configuration is corrected, with the identical payload and key.
    const p=query.body?.data?.peticion;
    const missingSeries=query.response.ok&&query.body?.data?.documento===null&&p?.status===422
     &&p.correlationId===i.id&&p.idempotencyKey===i.id&&p.metodo==='POST'&&p.ruta==='/api/v3/documentos/enviar'
     &&Array.isArray(p.camposConError)&&p.camposConError.length===1&&p.camposConError[0]==='documento.serie';
    if(missingSeries) return this.send(i,payload);
    // DEMO-only, administratively corrected payload: the provider explicitly
    // reports a failed insert, not a timeout or an issued document. Keep key.
    const client=(payload.documento as any)?.cliente;
    const failedClientInsert=this.mode==='demo'&&i.mode==='demo'&&query.response.ok&&query.body?.data?.documento===null
     &&p?.status===500&&p.correlationId===i.id&&p.idempotencyKey===i.id
     &&p.metodo==='POST'&&p.ruta==='/api/v3/documentos/enviar'
     &&client?.tipoDocumento==='0'&&client?.numeroDocumento==='0'
     &&Array.isArray(query.body?.data?.eventos)
     &&query.body.data.eventos.some((e:any)=>e.tipo==='documento.error'&&typeof e.error==='string'&&e.error.includes("Column 'client_document_number' cannot be null"));
    if(failedClientInsert) return this.send(i,payload);
    // The documented 404 also permits idempotent recovery.
    if(query.response.status===404) return this.send(i,payload);
    if(!query.response.ok||!id) return {state:'UNKNOWN',message:'La consulta de la petición aún no identifica el documento. No se reenvía.'};
   }
   const {response,body}=await this.request(`/documentos/${encodeURIComponent(id!)}`);
   const result=mapResponse(body,response.status,this.mode);
   if(result.provider_id&&result.provider_id!==id) return {state:'ACTION_REQUIRED',message:'La identidad de la respuesta no coincide.'};
   return result;
  } catch {return {state:'UNKNOWN',message:'No se pudo consultar el resultado. No se realizó otro envío.'};}
 }
}
export class FacturaloDemoProvider extends FacturaloProvider {
 constructor(token:string,http:typeof fetch=fetch) {super(token,'demo',http);}
}
export function buildPayload(context:any,defaultBranchId?:string):Record<string,unknown> {
 const {document:d,sale,branch,company,reference}=context;
 if(d.kind==='NV') throw new Error('Las notas internas nunca se envían al proveedor.');
 if(d.kind==='03'&&sale.items.reduce((sum:number,i:any)=>sum+i.price_cents*i.quantity,0)>70000&&d.receiver?.tipoDocumento==='0')throw new Error('Por superar S/ 700, completa el documento y nombre del cliente.');
 const useDefault=!!defaultBranchId&&branch.id===defaultBranchId;
 if(['demo','production'].includes(d.mode)&&(!company.tax_confirmed||(!branch.provider_establishment&&!useDefault))) throw new Error('Confirma la tasa fiscal y configura el establecimiento antes de emitir.');
 const date=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(d.created_at));
 const taxRates=[...new Set(sale.items.map((i:any)=>i.tax_bps))];
 if(taxRates.length!==1) throw new Error('La venta mezcla tasas; requiere revisión.');
 const doc:Record<string,unknown>={sunatTransaccion:'0101',tipoComprobante:d.kind,fechaEmision:date,formaPago:'CONTADO',moneda:'PEN',porcentajeIgv:Number(taxRates[0])/100,enviarCorreo:false,
 cliente:d.receiver?.tipoDocumento==='0'&&!d.receiver.numeroDocumento?{...d.receiver,numeroDocumento:'0'}:d.receiver,items:sale.items.map((i:any)=>({unidadMedida:'NIU',descripcion:i.name,cantidad:i.quantity,precioUnitario:i.price_cents/100,tipoIgv:'10'}))};
 if(d.kind==='07') {
  if(!reference||reference.state!=='ACCEPTED') throw new Error('Falta comprobante original aceptado.');
  if(d.mode!=='mock') {
   const parts=reference.number?.match(/^([BF][A-Z0-9]{3})-(\d{1,8})$/);
   if(!parts) throw new Error('La serie y correlativo original no son verificables.');
   doc.nota={documentoQueSeModifica:reference.kind==='01'?'FACTURA':'BOLETA',documentoQueSeModificaSerie:parts[1],documentoQueSeModificaCorrelativo:parts[2],tipoDeNotaDeCredito:'01',sustento:d.reason};
  } else doc.observaciones=`MOCK corrección total de ${reference.number}: ${d.reason}`;
 }
 return {webhook:false,...(branch.provider_establishment?{establecimiento:branch.provider_establishment}:{}),documento:doc};
}
export async function verifySignature(raw:string,signature:string|null,secret:string) {
 if(!secret||!signature||! /^[a-fA-F0-9]{64}$/.test(signature)) return false;
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const bytes=new Uint8Array(signature.match(/.{2}/g)!.map(h=>parseInt(h,16)));
 return crypto.subtle.verify('HMAC',key,bytes,new TextEncoder().encode(raw));
}
export function retryDelay(attempt:number,retryAfter?:number,random=Math.random) {return Math.min(86400,Math.max(retryAfter??0,Math.min(3600,15*2**Math.min(attempt,8))+Math.floor(random()*15)));}
