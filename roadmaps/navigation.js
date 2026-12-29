export const navigators={ask:'Спрашивать каждый раз',google:'Google Карты',apple:'Apple Карты',waze:'Waze',system:'Навигатор Android',clipboard:'Копировать для Sygic Truck'};
export function routeLink(kind,{lat,lng}){
 const pair=lat+','+lng;
 switch(kind){
 case 'apple':return 'https://maps.apple.com/?daddr='+pair+'&dirflg=d';
 case 'google':return 'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(pair)+'&travelmode=driving&dir_action=navigate';
 case 'waze':return 'https://waze.com/ul?ll='+pair+'&navigate=yes';
 case 'system':return 'geo:0,0?q='+pair;
 default:return '';
 }
}
export function navPref(uid){
 try{const x=localStorage.getItem('rm-nav:'+uid);if(Object.hasOwn(navigators,x))return x}catch{}
 return 'ask';
}
export function navChoices(uid,canCopy){
 const active=navPref(uid);
 return '<div class="field"><label for="rm-nav">Навигатор по умолчанию</label><select id="rm-nav">'+Object.entries(navigators).filter(([k])=>k!=='clipboard'||canCopy).map(([k,v])=>'<option value="'+k+'" '+(k===active?'selected':'')+'>'+v+'</option>').join('')+'</select><small>Проверяйте ограничения для грузовика в навигаторе.</small></div>';
}
export function tripButtons(p,r,uid,esc,mini=false){
 const id=esc(p.id),url=routeLink(navPref(uid),p.content);
 const route=mini?'Маршрут':'Поехать';
 return '<div class="trip">'+(url?'<a class="primary" rel="noopener noreferrer" target="_blank" href="'+esc(url)+'">'+route+'</a>':'<button type="button" class="primary" data-drive="'+id+'">'+route+'</button>')+
 (r.copy?'<button type="button" class="ghost" data-clone-coord="'+id+'">Скопировать</button>':'')+
 (mini?'<button type="button" class="ghost" data-point="'+id+'">Подробнее</button>':r.share?'<button type="button" class="ghost" data-send-coord="'+id+'">Отправить</button>':'')+'</div>';
}
export function tripAction(d,{points,user},r,copy,notify,esc){
 const key=d.drive||d.cloneCoord||d.sendCoord;
 if(!key)return false;
 const p=points.find(x=>x.id===key);
 if(!p||!r.active){notify('Точка недоступна');return true}
 const c=p.content,text=c.lat+', '+c.lng;
 if(d.cloneCoord||d.drive&&navPref(user.uid)==='clipboard'&&r.copy){
   if(r.copy)copy(text);
 }else if(d.sendCoord){
   if(!r.share)return true;
   const fallback=()=>r.copy?copy(text):notify('Отправка недоступна на этом устройстве');
   if(navigator.share)navigator.share({text}).catch(err=>{if(err.name!=='AbortError')fallback()});else fallback();
 }else{
   const box=document.createElement('dialog');box.className='nav-sheet';
   box.innerHTML='<form method="dialog"><div class="request-head"><strong>Поехать</strong><button class="ghost" aria-label="Закрыть">×</button></div><p>'+esc(text)+'</p><div class="stack">'+
     Object.entries(navigators).map(([k,v])=>{const url=routeLink(k,c);return url?'<a class="ghost" data-kind="'+k+'" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+v+' ↗</a>':''}).join('')+
     (r.copy?'<button data-kind="clipboard" value="copy" class="ghost">Копировать для Sygic Truck</button>':'')+'</div><label class="my-layer"><input type="checkbox">Запомнить выбор</label><p class="tiny">Проверьте ограничения для грузовика. Выбор по умолчанию доступен в профиле.</p></form>';
   document.body.append(box);box.onclose=()=>box.remove();
   box.onclick=e=>{
     const kind=e.target.closest('[data-kind]')?.dataset.kind;
     if(kind&&box.querySelector('input').checked){
       try{localStorage.setItem('rm-nav:'+user.uid,kind)}catch{notify('Выбор не сохранён')}
     }
     if(e.target.closest('a,button[aria-label]')){if(!e.target.closest('a'))e.preventDefault();box.close()}if(e.target.value==='copy'){e.preventDefault();box.close();copy(text)}};
   box.showModal();
 }
 return true;
}
