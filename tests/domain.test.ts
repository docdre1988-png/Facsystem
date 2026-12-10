import { describe,it,expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { unzipSync,strFromU8 } from 'fflate';
import catalog from '../src/data/catalog.json';
import { cents,csvSafe,limaDate,validateReceiver,initialReceiver } from '../src/lib/domain';
it('boleta permite sin documento hasta S/700 y exige identificación por encima',()=>{
 const blank=initialReceiver('03',70000);
 for(const amount of [69999,70000])expect(()=>validateReceiver('03',blank,amount)).not.toThrow();
 expect(()=>validateReceiver('03',blank,70001)).toThrow(/700/);
 expect(initialReceiver('03',70001).tipoDocumento).toBe('1');
 expect(()=>validateReceiver('03',{tipoDocumento:'1',numeroDocumento:'12345678',denominacion:'Cliente prueba'},70001)).not.toThrow();
 expect(()=>validateReceiver('03',{tipoDocumento:'1',numeroDocumento:'0',denominacion:'Cliente prueba'},1300)).toThrow();
});
import { xlsxBytes } from '../src/lib/xlsx';
describe('dinero y catálogo',()=>{
 it('preserva los 35 productos y precios exactos del plan',()=>{const rows=[...readFileSync('PLAN_MAESTRO_EL_SABROSITO_V3.md','utf8').matchAll(/^\| (Chifa|Caldo|Broaster|Gaseosas) \| (.+?) \| (\d+) \|$/gm)];expect(catalog).toHaveLength(35);expect(catalog.map(p=>[p.category,p.name,p.price_cents])).toEqual(rows.map(m=>[m[1],m[2],+m[3]*100]));});
 it('2 chaufa + sopa + gaseosa son S/42 y el vuelto de S/50 es S/8',()=>{const names=['Arroz chaufa','Arroz chaufa','Sopa de pollo','Coca Cola 600 ml'];const amount=names.reduce((s,n)=>s+catalog.find(p=>p.name===n)!.price_cents,0);expect(amount).toBe(4200);expect(cents('50')-amount).toBe(800);});
 it('rechaza decimales inválidos, negativos e importes inseguros',()=>{for(const n of ['-1','1.001','NaN','Infinity','1e3','99999999999'])expect(()=>cents(n)).toThrow();expect(cents('0.29')).toBe(29);});
 it('usa fecha comercial Lima en el cambio de día UTC',()=>expect(limaDate(new Date('2026-12-10T03:59:00Z'))).toBe('2026-12-09'));
 it('exige RUC y razón social en factura',()=>{expect(()=>validateReceiver('01',{tipoDocumento:'0',numeroDocumento:'',denominacion:''})).toThrow();expect(()=>validateReceiver('01',{tipoDocumento:'6',numeroDocumento:'20123456789',denominacion:'EMPRESA DEMO'})).not.toThrow();});
});
describe('exportaciones seguras',()=>{
 it('neutraliza fórmulas CSV y conserva contenido ordinario',()=>{for(const s of ['=1+1',' +SUM(A1)','@cmd','\t=2','-1'])expect(csvSafe(s).startsWith("'")).toBe(true);expect(csvSafe('Huaylas')).toBe('Huaylas');});
 it('genera XLSX con texto inline y sin celdas de fórmula',()=>{const files=unzipSync(xlsxBytes([['Nombre','Total'],['=HYPERLINK("evil")',42],['A&B <C>',1]]));const sheet=strFromU8(files['xl/worksheets/sheet1.xml']);expect(sheet).toContain('inlineStr');expect(sheet).not.toContain('<f>');expect(sheet).toContain('A&amp;B &lt;C&gt;');expect(sheet).toContain('<v>42</v>');expect(files['[Content_Types].xml']).toBeDefined();});
});
