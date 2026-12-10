import type { SupabaseClient } from '@supabase/supabase-js';

// RLS filters each subscription to the user's authorized rows, including
// all authorized branches for the administrator's consolidated dashboard.
export const liveTables=['orders','command_batches','order_items','sales','payments','cash_shifts','fiscal_documents','products','restaurant_tables','branches','companies','user_branches','profiles'] as const;

export function refreshScheduler(refresh:()=>Promise<void>,onError:(e:Error)=>void,delay=120){
 let stopped=false,running=false,pending=false,timer:ReturnType<typeof setTimeout>|undefined;
 async function run(){
  timer=undefined;if(stopped)return;if(running){pending=true;return;}
  running=true;
  try{await refresh();}catch(e){if(!stopped)onError(e instanceof Error?e:new Error(String(e)));}
  finally{running=false;if(pending&&!stopped){pending=false;trigger();}}
 }
 function trigger(){if(stopped)return;if(running){pending=true;return;}if(!timer)timer=setTimeout(()=>void run(),delay);}
 return {trigger,stop(){stopped=true;pending=false;clearTimeout(timer);}};
}

export function subscribeWorkspace(client:SupabaseClient,refresh:()=>Promise<void>,status:(s:string)=>void,onError:(e:Error)=>void){
 const queue=refreshScheduler(refresh,onError);
 const channel=client.channel(`workspace:${crypto.randomUUID()}`);
 for(const table of liveTables)channel.on('postgres_changes',{event:'*',schema:'public',table},queue.trigger);
 channel.subscribe(s=>{status(s);if(s==='SUBSCRIBED')queue.trigger();});
 const visible=()=>{if(document.visibilityState==='visible')queue.trigger();};
 window.addEventListener('online',queue.trigger);
 window.addEventListener('focus',queue.trigger);
 document.addEventListener('visibilitychange',visible);
 // Reconcile missed events after interruptions; never depend solely on a socket.
 const poll=setInterval(()=>{if(navigator.onLine)queue.trigger();},15000);
 return()=>{queue.stop();clearInterval(poll);window.removeEventListener('online',queue.trigger);window.removeEventListener('focus',queue.trigger);document.removeEventListener('visibilitychange',visible);void client.removeChannel(channel);};
}
