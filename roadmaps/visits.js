import {actions} from './analytics.js?v=25';
const key=uid=>'roadmaps:analytics:1:'+uid;
export function choice(uid){
 try{return localStorage.getItem(key(uid))}catch{return 'no'}
}
export function setChoice(uid,on){localStorage.setItem(key(uid),on?'yes':'no')}
export function tracker(send,now=Date.now){
 let uid='',record=null,busy=false,retry=0,dirty=false,visible=false,last=0,tick=0;
 const newSession=t=>{
   record={id:crypto.randomUUID(),uid,seconds:0,...Object.fromEntries(Object.keys(actions).map(k=>[k,0]))};
   last=t;tick=t;dirty=true;busy=false;retry=0;
 };
 function elapsed(t){
   if(!record||!visible)return;
   record.seconds=Math.min(86400,record.seconds+Math.max(0,(Math.min(t,last+60000)-tick)/1000));
   tick=t;
 }
 async function flush(){
   if(!uid||!record||!dirty||busy||navigator.onLine===false||now()<retry||choice(uid)!=='yes')return;
   const pending=record;
   busy=true;dirty=false;
   try{await send({...pending,seconds:Math.floor(pending.seconds)})}
   catch(e){if(record===pending){dirty=true;retry=now()+(/resource-exhausted|permission-denied/.test(e?.code)?1800000:120000)}}
   finally{if(record===pending)busy=false}
 }
 function interact(kind){
   if(!uid||!visible||choice(uid)!=='yes')return;
   const t=now();
   if(!record||t-last>=1800000){newSession(t);void flush()}
   elapsed(t);last=t;
   if(Object.hasOwn(actions,kind))record[kind]=Math.min(99999,record[kind]+1);
   dirty=true;
 }
 function visibility(on){
   if(!uid||visible===on)return;
   elapsed(now());visible=on;
   if(!on){if(record)dirty=true;void flush()}
   else{tick=now();interact()}
 }
 function account(id){
   const next=id&&choice(id)==='yes'?id:'';
   if(uid===next)return;
   uid=next;record=null;dirty=false;visible=false;
   if(uid)visibility(!document.hidden);
 }
 function pulse(){
   if(!uid||!visible||!record)return;
   const before=record.seconds;elapsed(now());
   if(before!==record.seconds)dirty=true;
   void flush();
 }
 return {account,interact,visibility,pulse};
}
