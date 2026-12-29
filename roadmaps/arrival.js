import {distance} from './core.js?v=22';
import {unpack} from './scheme.js?v=22';

export function stopSample(prev,coords,now){
 const {latitude:lat,longitude:lng,accuracy,speed}=coords;
 if(![lat,lng,accuracy].every(Number.isFinite)||accuracy>50||accuracy<0||speed>1)return null;
 const pt={lat,lng};
 if(!prev||now-prev.time>95000||distance(pt,prev.origin)>.045)return {origin:pt,start:now,time:now,pt,ready:false};
 return {...prev,time:now,pt,ready:now-prev.start>=120000};
}
export function closest(rows,pt){
 let best=null,km=.25;
 for(const p of rows){
   const c=p.content;
   let d=distance(pt,c);
   if(c.scheme)for(const pin of unpack(c.scheme).pins)if(pin)d=Math.min(d,distance(pt,{lat:pin[0],lng:pin[1]}));
   if(d<=km){km=d;best=p}
 }
 return best;
}
export function arrival({box,uid,points,questions,open,available}){
 const key='rm-visit:'+uid+':';
 let timer,prev,closed=false,automatic=false,generation=0,displayed='',busy=false;
 function hide(){box.hidden=true;displayed=''}
 function reset(){clearTimeout(timer);generation++;busy=false;prev=null;hide()}
 function refresh(){
   if(closed||!prev?.ready||document.hidden||!available()){hide();return}
   const p=closest(points(),prev.pt);
   if(!p){hide();return}
   if(displayed!==p.id){
     try{if(Date.now()-Number(localStorage.getItem(key+p.id))<30*86400000){hide();return}}catch{}
     displayed=p.id;
   }
   const missing=questions(p);
   box.hidden=false;
   box.querySelector('strong').textContent='Вы рядом · '+p.content.name;
   box.querySelector('small').textContent=missing.length?'Нужно уточнить · '+missing.join(' · '):'Проверьте, актуальны ли данные в карточке.';
   const dismiss=()=>{try{localStorage.setItem(key+p.id,String(Date.now()))}catch{}hide()};
   box.querySelector('.visit-hide').onclick=dismiss;
   box.querySelector('.visit-link').onclick=()=>{dismiss();open(p.id)};
 }
 function later(){clearTimeout(timer);if(!closed&&!document.hidden)timer=setTimeout(poll,60000)}
 function sample(coords){if(closed||document.hidden)return;prev=stopSample(prev,coords,Date.now());refresh();later()}
 async function poll(){
   if(closed||busy||document.hidden||!navigator.geolocation)return;
   const ticket=generation;busy=true;
   try{
     if(navigator.permissions?.query){
       const perm=await navigator.permissions.query({name:'geolocation'});
       if(perm.state!=='granted'){if(ticket===generation)reset();return}
       automatic=true;
     }
   }catch{}
   if(ticket!==generation||closed)return;
   if(!automatic){busy=false;return}
   navigator.geolocation.getCurrentPosition(r=>{if(ticket===generation){busy=false;sample(r.coords)}},err=>{
     if(ticket!==generation)return;
     busy=false;prev=null;hide();if(err.code!==1)later();
   },{enableHighAccuracy:true,maximumAge:0,timeout:14000});
 }
 function visibility(){reset();if(!document.hidden)poll()}
 document.addEventListener('visibilitychange',visibility);
 poll();
 return {refresh,manual(coords){automatic=true;sample(coords)},destroy(){closed=true;reset();document.removeEventListener('visibilitychange',visibility)}};
}
