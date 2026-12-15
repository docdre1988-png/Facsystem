import { useEffect,useRef,type ReactNode } from 'react';
import { AlertCircle,Check,Clock,LoaderCircle,ReceiptText,ShieldCheck,X } from 'lucide-react';
import { type FiscalDocument,stateLabel } from '../lib/domain';
export function Badge({doc}:{doc:FiscalDocument}){const ok=doc.state==='ACCEPTED';const Icon=ok?Check:['UNKNOWN','ACTION_REQUIRED','REJECTED'].includes(doc.state)?AlertCircle:doc.state==='NOT_REQUIRED'?ReceiptText:Clock;const okLabel=doc.mode==='mock'?'Aceptación simulada':doc.mode==='demo'?'Aceptado · DEMO':'Aceptado · SUNAT';return <span className={`badge status-${doc.state.toLowerCase()}`}><Icon size={13}/>{ok?okLabel:stateLabel[doc.state]}</span>;}
export function Empty({title,children}:{title:string;children?:ReactNode}){return <div className="empty"><span className="empty-icon"><ReceiptText size={30}/></span><h3>{title}</h3><p>{children}</p></div>;}
export function Loading(){return <div className="loading" role="status"><LoaderCircle className="spin" size={24}/> Cargando información…</div>;}
export function Mode({practice,mode}:{practice:boolean;mode:string}){return <span className={`mode ${practice?'practice':''}`}><ShieldCheck size={14}/>{practice?'PRÁCTICA · SIN GUARDAR':mode==='mock'?'FISCAL MOCK':mode==='demo'?'FACTURALO DEMO':'PRODUCCIÓN SUNAT'}</span>;}
export function Dialog({title,children,onClose,wide=false}:{title:string;children:ReactNode;onClose:()=>void;wide?:boolean}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=ref.current!;d.showModal();return()=>d.close();},[]);
 return <dialog ref={ref} className={wide?'dialog wide':'dialog'} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)onClose();}}} aria-labelledby="dialog-title"><div className="dialog-head"><h2 id="dialog-title">{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Cerrar ventana"><X size={20}/></button></div>{children}</dialog>;
}
export function ErrorNotice({message}:{message:string}){return <div className="error-notice" role="alert"><AlertCircle size={18}/><span>{message}</span></div>;}
