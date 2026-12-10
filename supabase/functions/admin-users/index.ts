import { admin,cors,json,userClient } from '../_shared/runtime.ts';
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response(null,{headers:cors});
 if(req.method!=='POST')return json({error:'Método no permitido'},405);
 try {
 const {client}=await userClient(req);const body=await req.json();
 const {data:memberships,error:roleError}=await client.from('user_branches').select('branch_id,role').eq('user_id',(await client.auth.getUser()).data.user!.id);
 const allowed=new Set((memberships??[]).filter(m=>m.role==='admin').map(m=>m.branch_id));
 if(roleError||!Array.isArray(body.branches)||!body.branches.length||body.branches.some((b:string)=>!allowed.has(b)))return json({error:'Sin permiso para esas sedes'},403);
 if(!['admin','cashier','waiter','accountant'].includes(body.role)||typeof body.password!=='string'||body.password.length<12||typeof body.name!=='string'||body.name.length<2||body.name.length>100)return json({error:'Datos inválidos; contraseña mínima de 12 caracteres'},400);
 const db=admin();const {data,error}=await db.auth.admin.createUser({email:body.email,password:body.password,email_confirm:true});if(error||!data.user)return json({error:'No se pudo crear el usuario; revisa el correo y su existencia.'},400);
 const {error:p}=await db.from('profiles').insert({id:data.user.id,display_name:body.name});
 const {error:m}=p?{error:p}:await db.from('user_branches').insert(body.branches.map((b:string)=>({user_id:data.user!.id,branch_id:b,role:body.role})));
 if(m){await db.auth.admin.deleteUser(data.user.id);return json({error:'No se pudieron asignar los permisos.'},500);}
 return json({id:data.user.id});
 }catch{return json({error:'No autorizado o solicitud inválida'},401);}
});
