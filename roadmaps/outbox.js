import {listQueue,removeDraft,postpone} from './drafts.js?v=17';
import {quota} from './services.js?v=13';

export function deliveryQueue({account,send,updated,notify,allowed}){
 const running=new Set();
 const key=(uid,id)=>uid+':'+id;
 let ticking=false;
 async function attempt(uid,id,manual=false){
   const k=key(uid,id);
   if(running.has(k)||account()!==uid)return;
   running.add(k);
   try{
     const job=listQueue(uid).find(j=>j.id===id);
     if(!job)return;
     const q=job.outbox;
     if(!manual&&(q.next===null||q.next>Date.now()))return;
     updated();
     let result;
     try{
       if(!allowed(job))throw Object.assign(Error('Проверьте доступ и слой'),{code:'permission-denied'});
       if(navigator.onLine===false)throw Object.assign(Error('Нет сети'),{code:'offline'});
       result=await send(uid,job);
       if(!['pending','published'].includes(result?.status))throw Error('Нет подтверждения');
     }catch(e){
       const conflict=e.code==='edit-conflict',limited=quota(e),blocked=conflict||['permission-denied','invalid-argument'].includes(e.code);
       const issue=conflict?e.message:limited?'Лимит базы':blocked?'Проверьте права или доступность слоя':e.code==='offline'?'Нет сети':'Нет подтверждения сервера';
       const delay=blocked?null:limited?1800000:Math.min(900000,15000*2**Math.min(q.attempt,6));
       postpone(uid,job,issue,delay);
       if((manual||conflict)&&account()===uid)notify(issue+(conflict?' ':'. ')+(job.base?'Правка':'Точка')+' в «Ожидают отправки».');
       return limited?'quota':'wait';
     }
     removeDraft(uid,job);
     if(account()===uid)notify((result.status==='published'?'Опубликовано':'Отправлено на проверку')+' · '+job.c.name);
     return result;
   }catch{
     if(account()===uid)notify('Проверьте очередь и связь. Не создавайте вторую точку.');
   }finally{
     running.delete(k);
     if(account()===uid)updated();
   }
 }
 async function drain(online=false){
   const uid=account();
   if(!uid||ticking||navigator.onLine===false||document.hidden)return;
   ticking=true;
   try{
     const jobs=listQueue(uid).reverse();
     for(const job of jobs){
       if(account()!==uid||document.hidden)break;
       const q=job.outbox;
       if(q.next===null||q.next>Date.now()&&!(online&&q.issue==='Нет сети'))continue;
       if(await attempt(uid,job.id,online&&q.issue==='Нет сети')==='quota')break;
     }
   }catch{}finally{ticking=false}
 }
 return {attempt,drain,running:(uid,id)=>running.has(key(uid,id))};
}
