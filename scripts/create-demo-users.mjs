import {createClient} from '@supabase/supabase-js';
const url=process.env.VITE_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY,password=process.env.DEMO_USER_PASSWORD;
if(!url||!key||!password||password.length<12)throw new Error('Configura URL, SUPABASE_SERVICE_ROLE_KEY y DEMO_USER_PASSWORD (12+ caracteres) en .env.local, nunca VITE_ para secretos.');
if(process.env.CONFIRM_DEMO_PROJECT!=='yes')throw new Error('Confirma que es un proyecto DEMO con CONFIRM_DEMO_PROJECT=yes.');
const db=createClient(url,key,{auth:{persistSession:false}});
const branches=[1,2,3].map(n=>`20000000-0000-4000-8000-00000000000${n}`);
for(const [name,role,assigned] of [['admin','admin',branches],...branches.flatMap((b,i)=>[[`caja${i+1}`,'cashier',[b]],[`mozo${i+1}`,'waiter',[b]]])]){
 const email=`${name}@demo.elsabrosito.test`;const {data,error}=await db.auth.admin.createUser({email,password,email_confirm:true});
 if(error)throw new Error(`${email}: ${error.message}. No se modificaron usuarios existentes.`);
 const id=data.user.id;const p=await db.from('profiles').insert({id,display_name:`${name} · DEMO`});if(p.error)throw p.error;
 const m=await db.from('user_branches').insert(assigned.map(branch_id=>({user_id:id,branch_id,role})));if(m.error)throw m.error;
 console.log(`Creado: ${email} (${role})`);
}
