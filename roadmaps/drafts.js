// One entry per point. Drafts never enter shared points, history or exports.
const prefix=uid=>'roadmaps:draft:1:'+encodeURIComponent(uid)+':';
const failure='Не удалось сохранить черновик. Проверьте свободное место и доступ к хранилищу браузера.';
export function listDrafts(uid){
 const key=prefix(uid),out=[];
 for(let i=0;i<localStorage.length;i++){
   const k=localStorage.key(i);
   if(!k?.startsWith(key))continue;
   try{
     const d=JSON.parse(localStorage.getItem(k));
     if(d?.id&&k===key+d.id&&d.c&&typeof d.c.category==='string')out.push(d);
   }catch{}
 }
 return out.sort((a,b)=>b.updated-a.updated);
}
export function removeDraft(uid,d){
 const key=prefix(uid)+d.id,current=JSON.parse(localStorage.getItem(key));
 if(!current)return;
 if(current.revision!==d.revision)throw Error('Черновик изменён в другой вкладке. Откройте его заново.');
 localStorage.removeItem(key);
}
export function draftSession(uid,record,snapshot,status){
 let saved=record,timer,dirty=false,done=false;
 function flush(){
   clearTimeout(timer);
   if(done||!dirty)return true;
   try{
     const data=snapshot();
     const id=saved?.id||crypto.randomUUID(),key=prefix(uid)+id;
     const previous=JSON.parse(localStorage.getItem(key));
     if(saved&&saved.revision!==previous?.revision){
       status('Черновик изменён в другой вкладке. Откройте его заново.',true);
       return false;
     }
     const next={...data,id,updated:Date.now(),revision:crypto.randomUUID()};
     localStorage.setItem(key,JSON.stringify(next));
     saved=next;dirty=false;
     status('Черновик сохранён на устройстве');
     return true;
   }catch{status(failure,true);return false}
 }
 function change(){
   if(done)return;
   dirty=true;clearTimeout(timer);
   status('Сохраняем…');
   timer=setTimeout(flush,350);
 }
 function finish(sent=false){
   done=true;clearTimeout(timer);
   if(sent&&saved)removeDraft(uid,saved);
 }
 return {change,flush,finish,get saved(){return saved},get uid(){return uid}};
}
