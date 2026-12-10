import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const plan = readFileSync('PLAN_MAESTRO_EL_SABROSITO_V3.md','utf8');
const products = [...plan.matchAll(/^\| (Chifa|Caldo|Broaster|Gaseosas) \| (.+?) \| (\d+) \|$/gm)].map((m,i)=>({id:`40000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`,category:m[1],name:m[2],price_cents:Number(m[3])*100,active:true}));
if(products.length!==35) throw new Error('El catálogo debe contener exactamente 35 productos');
mkdirSync('src/data',{recursive:true}); mkdirSync('supabase',{recursive:true});
writeFileSync('src/data/catalog.json', JSON.stringify(products,null,2)+'\n');
const q=s=>`'${s.replaceAll("'","''")}'`;
writeFileSync('supabase/seed.sql',`-- Reproducible catalog from master plan V3. Fictitious branches and tables. No auth users/passwords.\ninsert into public.companies(id,name) values ('10000000-0000-4000-8000-000000000001','El Sabrosito · DEMO') on conflict do nothing;\ninsert into public.branches(id,company_id,name,code) values\n${['Huaylas','Fatima','Tupac'].map((n,i)=>`('20000000-0000-4000-8000-00000000000${i+1}','10000000-0000-4000-8000-000000000001',${q(n)},'S0${i+1}')`).join(',\n')} on conflict do nothing;\ninsert into public.products(id,category,name,price_cents) values\n${products.map(p=>`('${p.id}',${q(p.category)},${q(p.name)},${p.price_cents})`).join(',\n')} on conflict do nothing;\ninsert into public.restaurant_tables(id,branch_id,label,seats) select ('30000000-0000-4000-8000-' || lpad((b*100+t)::text,12,'0'))::uuid, ('20000000-0000-4000-8000-00000000000'||b)::uuid, lpad(t::text,2,'0'), case when t>8 then 6 else 4 end from generate_series(1,3) b cross join generate_series(1,12) t on conflict do nothing;\n`);
console.log(`Catálogo: ${products.length} productos verificados contra el plan.`);
