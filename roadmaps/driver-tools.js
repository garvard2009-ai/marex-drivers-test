import {distance,rights,validEmail,emailKey} from './core.js?v=road2';
import {fold} from './finder.js?v=road2';
export function duplicates(points,c,except){
 const name=fold(c.name);
 return points.filter(p=>p.id!==except).map(p=>({p,m:distance(c,p.content)*1000}))
 .filter(({p,m})=>m<=30||(m<=200&&name&&fold(p.content.name)===name)).sort((a,b)=>a.m-b.m);
}
export function localList(uid,kind,transform){
 const key='roadmaps:'+uid+':'+kind;
 let ids=[];
 try{const data=JSON.parse(localStorage.getItem(key));if(Array.isArray(data))ids=data.filter(id=>typeof id==='string')}catch{}
 if(transform){ids=transform(ids);localStorage.setItem(key,JSON.stringify(ids))}
 return ids;
}
export function permit(member,self,target,oldRole,role){
 const email=emailKey(target),r=rights(member);
 if(!validEmail(email))throw Error('Проверьте email');
 if(!r.users||email===emailKey(self)||oldRole==='owner'||(role&& !['admin','contributor','viewer','blocked'].includes(role)))throw Error('Изменение этого доступа запрещено');
 if(!r.owner&&(oldRole==='admin'||role==='admin'))throw Error('Назначать и менять администраторов может только владелец');
 return email;
}
export function gpsPosition(){
 return new Promise((ok,no)=>{
  if(!navigator.geolocation)return no(Error('GPS недоступен'));
  navigator.geolocation.getCurrentPosition(({coords})=>ok({lat:coords.latitude,lng:coords.longitude,accuracy:coords.accuracy}),
   e=>no(Error(e.code===1?'Разрешите доступ к геопозиции':'Не удалось определить позицию. Попробуйте ещё раз.')),
   {enableHighAccuracy:true,maximumAge:0,timeout:14000});
 });
}
export function checkVisit(place,position,now=Date.now()){
 if(!Number.isFinite(position.accuracy)||position.accuracy>100)throw Error('Точность GPS недостаточна. Повторите на открытом месте.');
 if(!(distance(place,position)<=.25))throw Error('Подтверждать можно в пределах 250 м от точки');
 if(now-Date.parse(place.checkedAt)<86400000)throw Error('Эту точку уже подтвердили за последние сутки');
 return {...place,checkedAt:new Date(now).toISOString()};
}
