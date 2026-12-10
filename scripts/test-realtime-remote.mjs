// Explicit opt-in. Creates isolated, temporary users/branches; only internal notes.
// Never logs credentials. Finally removes only records owned by this run.
import {createClient} from '@supabase/supabase-js';
import {chromium,expect} from '@playwright/test';
import {randomUUID,randomBytes} from 'node:crypto';
import {mkdir,writeFile,unlink} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import assert from 'node:assert/strict';
const exec=promisify(execFile);
if(!process.argv.includes('--run'))throw new Error('Use --run to authorize disposable remote fixtures.');
const ref='hehapuucrxabmmxkephi',url=process.env.VITE_SUPABASE_URL,key=process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
assert.equal(url,`https://${ref}.supabase.co`);
const company=randomUUID(),branch=randomUUID(),other=randomUUID(),tables=Array.from({length:4},()=>randomUUID());
const password=randomBytes(24).toString('hex');
const users=Array.from({length:7},(_,i)=>({id:randomUUID(),email:`rt-${randomUUID()}@example.invalid`,role:i<4?'waiter':i===4?'cashier':i===5?'admin':'waiter'}));
const ids=users.map(u=>`'${u.id}'`).join(','),branches=`'${branch}','${other}'`;
const folder='.supabase';await mkdir(folder,{recursive:true});
async function sql(query){
 const file=`${folder}/rt-${randomUUID()}.sql`;await writeFile(file,query);
 try{const {stdout}=await exec('cmd.exe',['/d','/s','/c',`npx.cmd --yes supabase db query --remote=${ref} --file ${file} --yes`],{timeout:60000,maxBuffer:1024*1024});return JSON.parse(stdout.slice(stdout.indexOf('{'))).rows;}
 catch(e){const detail=String((e.stdout||'')+' '+(e.stderr||'')+' '+e.message).replaceAll(password,'[redacted]');throw new Error('Remote fixture SQL failed: '+detail.slice(0,1800));}
 finally{await unlink(file);}
}
const clients=[];let browser;const started=Date.now();
async function rpc(c,name,args){const {data,error}=await c.rpc(name,args);if(error)throw new Error(`${name}: ${error.message}`);return data;}
const cleanup=`begin;
delete from public.fiscal_attempts where branch_id in (${branches});
delete from public.outbox_jobs where document_id in(select id from public.fiscal_documents where branch_id in (${branches}));
delete from public.internal_notes where branch_id in (${branches});
delete from public.fiscal_documents where branch_id in (${branches});
delete from public.payments where branch_id in (${branches});delete from public.sale_items where branch_id in (${branches});delete from public.sales where branch_id in (${branches});
delete from public.order_items where branch_id in (${branches});delete from public.command_batches where branch_id in (${branches});delete from public.orders where branch_id in (${branches});
delete from public.cash_shifts where branch_id in (${branches});delete from public.restaurant_tables where branch_id in (${branches});delete from public.audit_log where branch_id in (${branches});
delete from public.user_branches where branch_id in (${branches});delete from public.branches where id in (${branches});delete from public.companies where id='${company}';
delete from public.profiles where id in (${ids});delete from auth.users where id in (${ids});commit;`;
// Retained until successful cleanup so interrupted runs can be recovered.
const recovery=`${folder}/realtime-cleanup-${company}.sql`;await writeFile(recovery,cleanup);
try{
 await sql(`begin;
 insert into public.companies(id,name,fiscal_mode) values('${company}','QA temporal ${company}','mock');
 insert into public.branches(id,company_id,name,code) values('${branch}','${company}','QA compartida','QA-${branch}'),('${other}','${company}','QA aislada','QA-${other}');
 ${users.map((u,i)=>`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change) values('00000000-0000-0000-0000-000000000000','${u.id}','authenticated','authenticated','${u.email}',extensions.crypt('${password}',extensions.gen_salt('bf')),now(),'{"provider":"email","providers":["email"]}','{}',now(),now(),'','','','');
 insert into public.profiles(id,display_name) values('${u.id}','QA ${u.role} ${i}') on conflict(id) do nothing;
 insert into public.user_branches(user_id,branch_id,role) values('${u.id}','${i===6?other:branch}','${u.role}');`).join('\n')}
 insert into public.user_branches(user_id,branch_id,role) values('${users[5].id}','${other}','admin');
 ${tables.map((t,i)=>`insert into public.restaurant_tables(id,branch_id,label) values('${t}','${branch}','QA${i+1}');`).join('\n')}
 commit;`);
 for(const u of users){const c=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});const {data,error}=await c.auth.signInWithPassword({email:u.email,password});if(error)throw new Error('Temporary test login failed');clients.push(c);u.session=data.session;}
 console.log('Seven temporary authenticated sessions ready; fixtures isolated.');
 browser=await chromium.launch({channel:'chrome',headless:true});
 async function pageFor(index){const context=await browser.newContext();await context.addInitScript(({storageKey,session})=>globalThis.localStorage.setItem(storageKey,JSON.stringify(session)),{storageKey:`sb-${ref}-auth-token`,session:users[index].session});const page=await context.newPage();await page.goto('http://127.0.0.1:5173');await expect(page.getByText('Conectado en tiempo real',{exact:true})).toBeVisible({timeout:25000});return page;}
 const waiterPage=await pageFor(0),cashPage=await pageFor(4),adminPage=await pageFor(5);
 const shift=await rpc(clients[4],'open_cash_shift',{p_branch:branch,p_opening:0});assert.ok(shift);
 const {data:products,error:productError}=await clients[0].from('products').select('id,price_cents').eq('active',true).order('id').limit(1);assert.ifError(productError);const product=products[0];
 const item={product_id:product.id,quantity:1,note:'QA concurrencia temporal'};
 const orders=await Promise.all(clients.slice(0,4).map((c,i)=>rpc(c,'open_order',{p_branch:branch,p_table:tables[i]})));
 await Promise.all(clients.slice(0,4).map((c,i)=>rpc(c,'submit_command',{p_order:orders[i],p_key:randomUUID(),p_items:[item]})));
 await expect(cashPage.locator('.account-card')).toHaveCount(4,{timeout:10000});
 await expect(waiterPage.locator('.table-card.occupied')).toHaveCount(4,{timeout:10000});
 // Concurrent appends to the same order must not overwrite one another.
 await Promise.all(clients.slice(0,4).map(c=>rpc(c,'submit_command',{p_order:orders[0],p_key:randomUUID(),p_items:[item]})));
 const {data:lines,error:lineError}=await clients[4].from('order_items').select('id').eq('order_id',orders[0]);assert.ifError(lineError);assert.equal(lines.length,5);
 await cashPage.getByRole('button',{name:/^Mesa QA1,/}).click();
 await cashPage.getByRole('button',{name:'Cobrar cuenta',exact:true}).click();
 await expect(cashPage.getByRole('dialog')).toBeVisible();
 await rpc(clients[1],'submit_command',{p_order:orders[0],p_key:randomUUID(),p_items:[item]});
 await expect(cashPage.getByText('La cuenta cambió o ya fue cobrada.',{exact:false})).toBeVisible({timeout:10000});
 await expect(cashPage.getByRole('button',{name:'Registrar cobro y emitir'})).toBeDisabled();
 await cashPage.getByRole('button',{name:'Cerrar ventana',exact:true}).click();
 const amount=product.price_cents*6,sale=randomUUID();
 const pay={p_order:orders[0],p_key:sale,p_payments:[{method:'Efectivo',amount_cents:amount,received_cents:amount}],p_kind:'NV',p_receiver:{},p_scenario:'accepted'};
 const results=await Promise.all(Array.from({length:4},()=>rpc(clients[4],'checkout_sale',pay)));assert.ok(results.every(id=>id===sale));
 await expect(cashPage.locator('.account-card')).toHaveCount(3,{timeout:10000});
 await expect(waiterPage.locator('.table-card.occupied')).toHaveCount(3,{timeout:10000});
 const money=n=>new Intl.NumberFormat('es-PE',{style:'currency',currency:'PEN'}).format(n/100);
 await expect(adminPage.locator('.admin-banner strong')).toHaveText(money(amount),{timeout:10000});
 const duplicate=await clients[4].rpc('checkout_sale',{...pay,p_key:randomUUID()});assert.ok(duplicate.error);
 const payments=await clients[4].from('payments').select('id').eq('sale_id',sale);assert.equal(payments.data.length,1);
 const unauthorized=await clients[6].from('orders').select('id').eq('branch_id',branch);assert.deepEqual(unauthorized.data,[]);
 const denied=await clients[6].rpc('submit_command',{p_order:orders[1],p_key:randomUUID(),p_items:[item]});assert.ok(denied.error);
 // Administrator is watching the other branch: consolidated totals must still move.
 await adminPage.getByLabel('Sede activa').selectOption(other);
 const second=randomUUID();await rpc(clients[4],'checkout_sale',{...pay,p_order:orders[1],p_key:second,p_payments:[{method:'Efectivo',amount_cents:product.price_cents,received_cents:product.price_cents}]});
 await expect(adminPage.locator('.admin-banner strong')).toHaveText(money(amount+product.price_cents),{timeout:10000});
 // Restore changes missed while the cashier's browser was offline.
 await cashPage.context().setOffline(true);
 await rpc(clients[2],'submit_command',{p_order:orders[2],p_key:randomUUID(),p_items:[item]});
 await cashPage.context().setOffline(false);
 await expect(cashPage.getByRole('button',{name:`Mesa QA3, ${money(product.price_cents*2)}`,exact:true})).toBeVisible({timeout:25000});
 await cashPage.screenshot({path:'docs/screenshots/realtime-caja.png',fullPage:true});
 await adminPage.screenshot({path:'docs/screenshots/realtime-admin.png',fullPage:true});
 const evidence=await sql(`select (select count(*) from public.sales where branch_id='${branch}') as sales,(select count(*) from public.payments where branch_id='${branch}') as payments,(select count(*) from public.outbox_jobs j join public.fiscal_documents d on d.id=j.document_id where d.branch_id='${branch}') as fiscal_jobs;`);
 assert.equal(Number(evidence[0].sales),2);assert.equal(Number(evidence[0].payments),2);assert.equal(Number(evidence[0].fiscal_jobs),0);
 console.log(JSON.stringify({passed:true,concurrentWaiters:4,browserRoles:3,duplicatePaymentAttempts:4,distinctPayments:2,fiscalSends:0,rls:true,reconnect:true,crossBranchAdmin:true,elapsedSeconds:Math.round((Date.now()-started)/1000)}));
}finally{
 await browser?.close();for(const c of clients)await c.removeAllChannels();
 await sql(cleanup);await unlink(recovery);console.log('Temporary test users, orders, payments and branches removed.');
}

// Supabase clients can keep auth timers alive after browser teardown.
process.exit(0);
