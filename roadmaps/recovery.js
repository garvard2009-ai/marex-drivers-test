import {storage} from './sync.js?v=13';
import {listDrafts,listQueue} from './drafts.js?v=17';
import {normalizeContent,makeBackup} from './core.js?v=23';
const format='RoadMaps-personal-1';
export function pack(uid){
 return JSON.stringify({format,uid,items:[...listDrafts(uid),...listQueue(uid)]});
}
export function unpackPersonal(uid,text){
 const data=JSON.parse(text);
 if(data?.format!==format||data.uid!==uid||!Array.isArray(data.items))throw Error('Нужен файл личной копии этого аккаунта.');
 let added=0,skipped=0,invalid=0,queued=0;
 for(const d of data.items){
   let key,next;
   try{
     if(!/^[a-f0-9-]{36}$/i.test(d.id)||typeof d.id!=='string')throw Error();
     key='roadmaps:draft:1:'+encodeURIComponent(uid)+':'+d.id;
     const c=d.c;
     if(typeof c.name!=='string'||typeof c.notes!=='string'||typeof c.category!=='string')throw Error();
     const valid=normalizeContent({...c,name:c.name.trim()||'—',lat:1,lng:1,parkingAmount:''});
     if(d.base&&(!/^[\w.-]{1,180}$/.test(d.base.id)||!Number.isInteger(d.base.version)))throw Error();
     const base=d.base?{id:String(d.base.id),version:d.base.version,lastEventId:String(d.base.lastEventId),content:normalizeContent(d.base.content)}:null;
     next={id:d.id,revision:crypto.randomUUID(),updated:Date.now(),base,coords:String(d.coords??''),confirmed:d.confirmed===true,comment:String(d.comment??''),suggestions:Array.isArray(d.suggestions)?d.suggestions.filter(v=>typeof v==='string'):[],
       c:{...valid,name:c.name,parkingAmount:String(c.parkingAmount??''),lat:Number.isFinite(c.lat)?c.lat:'',lng:Number.isFinite(c.lng)?c.lng:''}};
     if(d.outbox){
       next.c=normalizeContent(c);
       next.outbox={publish:d.outbox.publish===true,attempt:1,next:null,issue:'Восстановлено из файла. Проверьте и нажмите «Повторить»'};
     }
   }catch{invalid++;continue}
   if(localStorage.getItem(key)!==null){skipped++;continue}
   localStorage.setItem(key,JSON.stringify(next));added++;if(next.outbox)queued++;
 }
 return {added,skipped,invalid,queued};
}
const day=86400000;
export const slot=uid=>'roadmaps:auto:'+uid+':';
let writing=false,checked='';
export async function snapshot(state){
 const uid=state.user.uid,t=Date.now(),today=Math.floor(t/day),key=slot(uid)+today%3;
 if(writing||checked===uid+':'+today)return;
 writing=true;
 try{
   const prev=await storage(key);
   if(!prev||Math.floor(prev.at/day)!==today){
     await storage(key,'put',{at:t,size:state.points.length,data:makeBackup(state.points,state.unlocated)});
   }
   checked=uid+':'+today;
 }finally{writing=false}
}
export async function copies(uid){
 return (await Promise.all([0,1,2].map(n=>storage(slot(uid)+n)))).filter(Boolean).sort((a,b)=>b.at-a.at);
}
