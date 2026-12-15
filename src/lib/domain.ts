export type Role = 'admin' | 'cashier' | 'waiter' | 'accountant';
export type FiscalState = 'NOT_REQUIRED'|'QUEUED'|'SENDING'|'PENDING'|'UNKNOWN'|'ACCEPTED'|'REJECTED'|'ACTION_REQUIRED';
export type DocumentKind = '03'|'01'|'NV'|'07';
export type FiscalMode = 'mock'|'demo'|'production';
export type Product = {id:string;category:string;name:string;price_cents:number;active:boolean};
export type Branch = {id:string;name:string;code:string;role:Role};
export type Table = {id:string;branch_id:string;label:string;seats:number};
export type Line = {id:string;product_id:string;name:string;quantity:number;price_cents:number;note:string;batch_id?:string;tax_bps?:number;tax_cents?:number};
export type Order = {id:string;branch_id:string;table_id:string|null;table_label:string;waiter_name:string;created_at:string;status:string;items:Line[]};
export type Receiver = {tipoDocumento:string;numeroDocumento:string;denominacion:string;direccion?:string};
export type FiscalDocument = {id:string;sale_id:string;branch_id:string;kind:DocumentKind;number:string|null;state:FiscalState;mode:FiscalMode;receiver:Receiver;created_at:string;updated_at:string;evidence:Record<string,unknown>|null;error_message:string|null;reference_id:string|null;files:Record<string,string>;mock_scenario?:string};
export type Payment = {method:string;amount_cents:number;received_cents:number};
export type Sale = {id:string;branch_id:string;order_id:string;shift_id:string;total_cents:number;payment_state:'PAID'|'REFUNDED';created_at:string;items:Line[];payments:Payment[];documents:FiscalDocument[];cashier_name:string;table_label:string};
export type Shift = {id:string;branch_id:string;opened_at:string;closed_at:string|null;opening_cents:number;expected_cents?:number;counted_cents?:number;difference_cents?:number;totals?:Record<string,number>};
export type Workspace = {tables:Table[];orders:Order[];products:Product[];shift:Shift|null;mode:FiscalMode};
export type Filters = {from:string;to:string;branch_id:string;kind:string;state:string;payment_state:string;method:string;query:string;page:number};
export type History = {rows:Sale[];count:number;summary:{total:number;count:number;accepted:number;pending:number;attention:number}};
export const METHODS = ['Efectivo','Yape','Plin','Visa','Mastercard','Izipay','Otros'];
export const documentLabel:Record<DocumentKind,string> = {'03':'Boleta','01':'Factura',NV:'Nota de venta','07':'Nota de crédito'};
export const stateLabel:Record<FiscalState,string> = {NOT_REQUIRED:'No aplica · interno',QUEUED:'En cola',SENDING:'Enviando',PENDING:'Pendiente de confirmación',UNKNOWN:'Resultado incierto',ACCEPTED:'Aceptado',REJECTED:'Rechazado',ACTION_REQUIRED:'Requiere atención'};
export const roleLabel:Record<Role,string> = {admin:'Administración',cashier:'Caja',waiter:'Mozo',accountant:'Contabilidad'};
export const money = (cents:number) => new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN'}).format(cents/100);
export function cents(input:string):number {
  if(!/^\d+(?:\.\d{1,2})?$/.test(input.trim())) throw new Error('Ingresa un importe válido con máximo dos decimales.');
  const [whole,decimal='']=input.trim().split('.'); const n=Number(whole)*100+Number(decimal.padEnd(2,'0'));
  if(!Number.isSafeInteger(n)||n>100000000) throw new Error('Importe fuera de rango.'); return n;
}
export const total = (lines:Line[]) => lines.reduce((sum,l)=>sum+l.quantity*l.price_cents,0);
export const limaDate = (date=new Date()) => new Intl.DateTimeFormat('en-CA',{timeZone:'America/Lima',year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
export const time = (value:string) => new Intl.DateTimeFormat('es-PE',{timeZone:'America/Lima',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(value));
export const dateTime = (value:string) => new Intl.DateTimeFormat('es-PE',{timeZone:'America/Lima',day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(value));
export const needsIdentification = (kind:DocumentKind,amount:number) => kind==='01'||(kind==='03'&&amount>70000);
export function initialReceiver(kind:DocumentKind,amount:number):Receiver {
 return kind==='01'?{tipoDocumento:'6',numeroDocumento:'',denominacion:''}:needsIdentification(kind,amount)?{tipoDocumento:'1',numeroDocumento:'',denominacion:''}:{tipoDocumento:'0',numeroDocumento:'',denominacion:'Cliente varios'};
}
export function validateReceiver(kind:DocumentKind,r:Receiver,amount=0) {
  if(kind==='NV') return;
  if(!['0','1','6'].includes(r.tipoDocumento))throw new Error('Selecciona un tipo de identificación válido.');
  if(kind==='03'&&amount>70000&&r.tipoDocumento==='0')throw new Error('Por superar S/ 700, completa el documento y nombre del cliente.');
  if(kind==='01'&&(r.tipoDocumento!=='6'||!/^\d{11}$/.test(r.numeroDocumento)||r.denominacion.trim().length<3)) throw new Error('La factura necesita RUC de 11 dígitos y razón social.');
  if(r.tipoDocumento==='1'&&(!/^\d{8}$/.test(r.numeroDocumento)||r.denominacion.trim().length<3)) throw new Error('Completa el DNI de 8 dígitos y el nombre.');
  if(r.tipoDocumento==='6'&&(!/^\d{11}$/.test(r.numeroDocumento)||r.denominacion.trim().length<3)) throw new Error('Completa el RUC y la razón social.');
}
export const csvSafe = (value:unknown) => {const s=String(value??'');return /^[\s]*[=+@\-\t\r\n]/.test(s)?`'${s}`:s;};
