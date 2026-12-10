import { createClient } from '@supabase/supabase-js';
import { practice,practiceBranches } from './practice';
import type { Branch,DocumentKind,Filters,History,Line,Payment,Receiver,Role,Sale,Workspace } from './domain';
const url=import.meta.env.VITE_SUPABASE_URL;const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const supabase=url&&key?createClient(url,key):null;
let training=false;
export const isPractice=()=>training;
export function startPractice(role:Role){training=true;practice.setRole(role);return practiceBranches.map(b=>({...b,role}));}
export function stopPractice(){training=false;}
export async function rpc<T=any>(name:string,args:Record<string,unknown>={}):Promise<T>{if(!supabase)throw new Error('Configura Supabase para guardar datos.');const {data,error}=await supabase.rpc(name,args);if(error)throw new Error(error.message);return data;}
export async function memberships():Promise<{branches:Branch[];name:string}> {
 if(!supabase)throw new Error('Supabase no está configurado.');
 const {data:{user},error}=await supabase.auth.getUser();if(error||!user)throw new Error('Inicia sesión de nuevo.');
 const [roles,profile]=await Promise.all([supabase.from('user_branches').select('role,branches(id,name,code)').eq('user_id',user.id),supabase.from('profiles').select('display_name').eq('id',user.id).single()]);
 if(roles.error||profile.error)throw new Error('No se pudieron cargar tus permisos.');
 return {branches:(roles.data??[]).map((r:any)=>({...r.branches,role:r.role})),name:profile.data.display_name};
}
export async function workspace(branch:string):Promise<Workspace>{
 if(training)return practice.workspace(branch);
 if(!supabase)throw new Error('Configura Supabase.');
 const results=await Promise.all([supabase.from('restaurant_tables').select('*').eq('branch_id',branch).order('label'),supabase.from('order_details').select('*').eq('branch_id',branch).neq('status','PAID').order('created_at'),supabase.from('products').select('*').order('name'),supabase.from('cash_shifts').select('*').eq('branch_id',branch).is('closed_at',null).maybeSingle(),supabase.from('companies').select('fiscal_mode').limit(1).single()]);
 for(const r of results)if(r.error)throw new Error(r.error.message);
 return {tables:results[0].data as any,orders:results[1].data as any,products:results[2].data as any,shift:results[3].data as any,mode:results[4].data!.fiscal_mode};
}
export const openOrder=(branch:string,table:string|null)=>training?Promise.resolve(practice.openOrder(branch,table)):rpc<string>('open_order',{p_branch:branch,p_table:table});
export const submitCommand=(order:string,key:string,items:Line[])=>training?Promise.resolve(practice.submit(order,key,items)):rpc('submit_command',{p_order:order,p_key:key,p_items:items.map(i=>({product_id:i.product_id,quantity:i.quantity,note:i.note}))});
export const requestBill=(order:string)=>training?Promise.resolve(practice.requestBill(order)):rpc('request_bill',{p_order:order});
export const checkout=(order:string,key:string,payments:Payment[],kind:DocumentKind,receiver:Receiver,scenario:string)=>training?practice.checkout(order,key,payments,kind,receiver,scenario):rpc<string>('checkout_sale',{p_order:order,p_key:key,p_payments:payments,p_kind:kind,p_receiver:receiver,p_scenario:scenario});
export const history=(filters:Filters,all=false)=>training?Promise.resolve(practice.history(filters,all)):rpc<History>('sales_history',{p_filters:filters,p_export:all});
export async function getSale(id:string):Promise<Sale>{if(training)return practice.sale(id);const {data,error}=await supabase!.from('sale_details').select('*').eq('id',id).single();if(error)throw error;return data as Sale;}
export const convert=(id:string,kind:DocumentKind,receiver:Receiver)=>training?practice.convert(id,kind,receiver):rpc('convert_internal_note',{p_sale:id,p_kind:kind,p_receiver:receiver});
export const credit=(id:string,reason:string)=>training?practice.credit(id,reason):rpc('request_credit_note',{p_document:id,p_reason:reason});
export async function reconcile(id:string){if(training)return practice.reconcile(id);const {error}=await supabase!.functions.invoke('fiscal-process',{body:{document_id:id}});if(error)throw error;}
export const openShift=(branch:string,opening:number)=>training?Promise.resolve(practice.openShift(branch,opening)):rpc('open_cash_shift',{p_branch:branch,p_opening:opening});
export const closeShift=(id:string,counted:number)=>training?Promise.resolve(practice.closeShift(id,counted)):rpc('close_cash_shift',{p_shift:id,p_counted:counted});
export async function shiftTotals(id:string){if(training)return practice.shiftTotals(id);const {data,error}=await supabase!.from('sale_details').select('payments').eq('shift_id',id);if(error)throw error;return (data??[]).flatMap(s=>s.payments as Payment[]).reduce((a,p)=>({...a,[p.method]:(a[p.method]??0)+p.amount_cents}),{} as Record<string,number>);}
export const updateProduct=(id:string,name:string,price:number,active:boolean)=>training?Promise.resolve(practice.updateProduct(id,name,price,active)):rpc('update_product',{p_id:id,p_name:name,p_price:price,p_active:active});
export async function downloadFile(path:string){if(training)throw new Error('Los archivos fiscales no se fabrican en práctica.');const {data,error}=await supabase!.storage.from('fiscal-documents').createSignedUrl(path,60,{download:true});if(error)throw error;window.open(data.signedUrl,'_blank','noopener,noreferrer');}
export async function attempts(id:string){if(training)return [];const {data,error}=await supabase!.from('fiscal_attempts').select('created_at,action,result,message').eq('document_id',id).order('created_at');if(error)throw error;return data??[];}
export async function exportSales(filters:Filters,format:'csv'|'xlsx',branches:Branch[]) {
 const result=await history(filters,true);
 const headings=['Venta','Fecha Lima','Sede','Documento','Referencia','Receptor fiscal','Importe PEN','Medios de pago','Estado de pago','Estado fiscal','Última verificación','Modo'];
 const {csvSafe,dateTime}=await import('./domain');
 const rows=result.rows.map(s=>{const d=[...s.documents].reverse().find(d=>d.kind!=='07')!;return [s.id,dateTime(s.created_at),branches.find(b=>b.id===s.branch_id)?.name??'',d.number??d.id,d.reference_id??'',d.receiver.numeroDocumento??'',s.payment_state==='PAID'?s.total_cents/100:0,s.payments.map(p=>p.method).join(' + '),s.payment_state,s.documents.map(d=>`${d.kind}:${d.state}`).join(' / '),dateTime(d.updated_at),d.mode.toUpperCase()];});
 if(!training)await rpc('audit_export',{p_branch:filters.branch_id||null,p_filters:filters});
 let blob:Blob;
 if(format==='csv'){const data=[headings,...rows].map(row=>row.map(v=>`"${csvSafe(v).replaceAll('"','""')}"`).join(',')).join('\r\n');blob=new Blob(['\uFEFF',data],{type:'text/csv;charset=utf-8;'});}
 else {const {xlsxBytes}=await import('./xlsx');const buffer=xlsxBytes([headings,...rows]);blob=new Blob([buffer as BlobPart],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});}
 const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`sabrosito-${filters.from}-${filters.to}.${format}`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
