// Independent map workspace. Every edit still goes through the normal point form.
export function exploreView({root,leaflet,tiles,searchBox,layers,getItems,position,esc,label,place,summary,details,share,resolve,changed,hint,isCity,notify,locate,allowed,rights,edit,add,placePin}){
 let placing=false,awaitingId='',gpsToken=0;
 let observer,map,pins,chosen='',rows=[],layer='',value='',limit=8,focusIndex=-1,closed=false,me=position;
 root.innerHTML='<section class="near-shell explorer"><div id="map" class="map-box">Загружаем карту…</div>'+
 '<div class="explore-top">'+searchBox('explore-search','')+
 '<div class="explore-chips" aria-label="Слои"></div><div class="explore-results" hidden></div></div>'+
 '<div class="explore-bottom"><div class="explore-buttons"><button class="exp-list">Список</button>'+(rights().add?'<button class="exp-add" aria-label="Добавить точку">＋ Точка</button>':'')+'<button class="exp-locate"  aria-label="Моя позиция">◎ GPS</button></div><div class="exp-place" hidden></div></div></section>';
 const el=s=>root.querySelector(s),field=el('#explore-search'),list=el('.explore-results'),card=el('.exp-place'),chips=el('.explore-chips'),target=el('#map');
 const viewport=window.visualViewport;
 function keyboard(){
   if(closed)return;
   const top=el('.explore-top');
   if(document.activeElement===field&&viewport&&viewport.width<740){
     const y=top.getBoundingClientRect().top-viewport.offsetTop;
     top.style.maxHeight=Math.max(132,viewport.height-y-10)+'px';
     top.classList.toggle('compact-input',viewport.height-y<325);
   }else{top.style.maxHeight='';top.classList.remove('compact-input')}
 }
 viewport?.addEventListener('resize',keyboard);
 field.onblur=()=>keyboard();
 function closeList(){list.hidden=true;focusIndex=-1;field.setAttribute('aria-expanded','false')}
 function hideCard(){chosen='';card.hidden=true;card.replaceChildren()}
 function showList(matches=rows){
   closeList();hideCard();list.hidden=false;field.setAttribute('aria-expanded','true');
   list.innerHTML=matches.slice(0,limit).map(({p})=>'<button class="exp-row" data-pick="'+esc(p.id)+'"><span style="background:'+label(p).color+'">'+esc(label(p).icon)+'</span><span><strong>'+esc(p.content.name)+'</strong><small>'+esc(place(p,value))+'</small></span></button>').join('')||
     '<p class="tiny">'+(isCity(value)?'В границах города нет точек в выбранном слое.':'По тексту точек не найдено. Проверьте город или слой.')+'</p>';
   if(!matches.length&&layer){
     const n=getItems(value,'').length;
     if(n){
       list.innerHTML='<p class="tiny">В других слоях найдено точек · '+n+'</p>';
       const reset=document.createElement('button');reset.className='primary wide';
       reset.textContent='Показать все слои';
       reset.onclick=()=>{layer='';drawChips();chips.scrollLeft=0;limit=8;refresh(true)};
       list.append(reset);
     }
   }
   if(value.trim()&&rights().add){
    const find=document.createElement('button');find.className='blue wide new-from-search';
    find.textContent='＋ Добавить по этому адресу';find.onclick=()=>add(value);list.append(find);
   }
   if(matches.length>limit){
     const more=document.createElement('button');more.className='blue wide';more.textContent='Ещё · '+(matches.length-limit);
     more.onclick=()=>{const y=list.scrollTop;limit+=12;showList(matches);list.scrollTop=y};list.append(more);
   }
 }
 function paint(){
   if(closed||!pins)return;
   pins.clearLayers();
   if(me)L.circleMarker(me,{radius:8,color:'white',fillColor:'#1474ed',fillOpacity:1,weight:3,interactive:false}).addTo(pins);
   const area=map.getBounds().pad(.1),groups=new Map();
   for(const row of rows){
     const c=row.p.content;
     if(!area.contains(c))continue;
     const pt=map.project(c),key=Math.floor(pt.x/46)+','+Math.floor(pt.y/46);
     if(!groups.has(key))groups.set(key,[]);
     groups.get(key).push(row);
   }
   for(const group of groups.values()){
     const {p}=group.find(x=>x.p.id===chosen)||group[0],active=p.id===chosen,many=group.length>1&&!active,l=label(p);
     const icon=L.divIcon({className:'mp-map-pin '+(active?'picked':''),iconSize:[40,42],iconAnchor:[20,36],html:'<span style="background:'+(active?'#ce332b':many?'#175d81':l.color)+'">'+(many?group.length:esc(l.icon))+'</span>'});
     L.marker(p.content,{icon,title:many?group.length+' точек':p.content.name,zIndexOffset:active?1000:0}).addTo(pins).on('click',()=>{
       if(many){limit=8;showList(group);paint()}else pick(p.id);
     });
   }
 }
 function pick(id,center=true){
   const p=rows.find(x=>x.p.id===id)?.p;if(!p)return hideCard();
   chosen=id;closeList();field.blur();card.hidden=false;
   const c=p.content;
   card.innerHTML='<div class="near-card"><div class="near-card-head"><div class="fill"><strong>'+esc(c.name)+'</strong><small>'+esc(place(p,value))+'</small></div><button class="modal-close" aria-label="Закрыть">×</button></div>'+
     '<p class="tiny">'+esc(summary(p))+'</p><div class="exp-actions"><a class="primary" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?api=1&amp;destination='+encodeURIComponent(c.lat+','+c.lng)+'">Маршрут</a><button class="ghost">Описание</button>'+(allowed()?'<button class="ghost">Поделиться</button>':'')+'</div></div>';
   card.querySelector('.modal-close').onclick=()=>{hideCard();paint()};
   const buttons=card.querySelectorAll('.ghost');buttons[0].onclick=()=>details(id);if(buttons[1])buttons[1].onclick=()=>share(p);
   if(rights().edit){
     const change=document.createElement('button');change.className='ghost edit-place';
     change.textContent=rights().publish?'Изменить':'Предложить правку';
     change.onclick=()=>edit(p);card.querySelector('.exp-actions').append(change);
   }
   if(center&&map){
     map.setView(c,Math.max(map.getZoom(),15),{animate:false});
     map.panBy([0,Math.max(0,Math.min(85,(card.offsetHeight-60)/2))],{animate:false});
   }
   paint();
 }
 function fit(){
   if(!map||!rows.length)return;
   map.fitBounds(rows.map(({p})=>[p.content.lat,p.content.lng]),{paddingTopLeft:[25,Math.min(155,target.clientHeight*.34)],paddingBottomRight:[25,Math.min(85,target.clientHeight*.23)],maxZoom:15,animate:false});
 }
 function refresh(adjust=false){
   if(closed||!target.isConnected)return;
   rows=getItems(value,layer);hint(value);
   el('.exp-list').textContent='☰ Список · '+rows.length;
   if(awaitingId&&rows.some(r=>r.p.id===awaitingId)){chosen=awaitingId;awaitingId=''}
   if(adjust&&!placing)fit();
   if(chosen)pick(chosen,false);else if(!list.hidden||(adjust&&isCity(value)&&!placing))showList();
   paint();
 }
 function drawChips(){
   chips.innerHTML=[{name:'',title:'Все слои'},...layers].map(l=>'<button aria-pressed="'+(l.name===layer)+'" data-filter="'+esc(l.name)+'">'+(l.name?'<i style="background:'+l.color+'"></i>':'')+esc(l.title||l.name)+'</button>').join('');
 }
 drawChips();
 chips.onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   layer=b.dataset.filter;hideCard();limit=8;
   for(const chip of chips.querySelectorAll('button'))chip.setAttribute('aria-pressed',String(chip===b));
   b.scrollIntoView({block:'nearest',inline:'nearest'});refresh(true);
 };
 field.oninput=()=>{value=field.value;limit=8;changed(value);hideCard();list.scrollTop=0;refresh(isCity(value));if(value.trim())showList();else closeList()};
 field.onfocus=()=>{keyboard();if(value.trim()){limit=8;showList()}};
 field.onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='Escape'){e.preventDefault();closeList();field.blur();return}
  const choices=list.querySelectorAll('[data-pick]');
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();focusIndex=Math.max(0,Math.min(choices.length-1,focusIndex+(e.key==='ArrowUp'?-1:1)));
    choices.forEach((b,i)=>b.classList.toggle('selected',i===focusIndex));choices[focusIndex]?.scrollIntoView({block:'nearest'});
  }
  if(e.key==='Enter'){e.preventDefault();if(!list.hidden&&choices[focusIndex])pick(choices[focusIndex].dataset.pick);else if(rows.length===1)pick(rows[0].p.id);else{closeList();field.blur();if(!rows.length)showList();if(!rows.length&&!isCity(value)&&!layer&&/^[\p{L} .,’'-]{3,76}$/u.test(value))resolve(value);else fit()}}
 };
 list.onpointerdown=e=>{if(e.pointerType==='mouse')e.preventDefault()};
 list.onclick=e=>{const b=e.target.closest('[data-pick]');if(b)pick(b.dataset.pick)};
 el('.exp-list').onclick=()=>{if(list.hidden){limit=8;showList()}else closeList()};
 el('.exp-locate').onclick=()=>{
   const ticket=++gpsToken;
   if(!navigator.geolocation)return notify('Геолокация недоступна');
   navigator.geolocation.getCurrentPosition(r=>{if(closed||ticket!==gpsToken)return;me={lat:r.coords.latitude,lng:r.coords.longitude};locate(me);closeList();hideCard();map?.setView(me,14);paint()},()=>{if(!closed)notify('Нет доступа к GPS. Поиск работает без него.')},{timeout:12000});
 };
 refresh();
 leaflet().then(()=>{
   if(closed||!target.isConnected)return;
   target.replaceChildren();map=L.map(target,{zoomControl:false,preferCanvas:true,maxZoom:19}).setView([51,16],5);
   if(window.ResizeObserver){observer=new ResizeObserver(()=>map?.invalidateSize({pan:false}));observer.observe(target)}
   tiles(map);pins=L.layerGroup().addTo(map);
   map.on('moveend',paint);map.on('click',e=>{
    if(placing){map.panTo(e.latlng,{animate:false});return}
    field.blur();closeList();hideCard();paint();
   });
   if(me)map.setView(me,10);else fit();paint();
 }).catch(()=>{if(!closed){notify('Карта недоступна. Выберите точку из списка.');showList()}});
 if(el('.exp-add'))el('.exp-add').onclick=()=>add('');
 function endPin(){
   placing=false;el('.explorer').classList.remove('placing');el('.pin-confirm')?.remove();el('.fixed-pin')?.remove();
 }
 function pinMode(){
   if(!map){notify('Карта ещё загружается');return false}
   if(!rights().add||closed)return false;
   if(placing)return true;
   gpsToken++;placing=true;closeList();hideCard();paint();
   el('.explorer').classList.add('placing');
   el('.explorer').insertAdjacentHTML('beforeend','<div class="fixed-pin" aria-hidden="true"></div><div class="pin-confirm"><strong>Переместите карту под метку</strong><small>Можно нажать на нужное место</small><div class="split"><button class="ghost">Отмена</button><button class="primary">Выбрать</button></div></div>');
   el('.pin-confirm .ghost').onclick=endPin;
   el('.pin-confirm .primary').onclick=()=>{
      map.stop();const point=map.getCenter().wrap();endPin();
      if(rights().add)placePin({lat:+point.lat.toFixed(7),lng:+point.lng.toFixed(7)});
   };
   return true;
 }
 function saved(id,c,created){
   if(closed)return;
   if(created){
      changed('');value='';field.value='';closeList();hideCard();
      if(layer&&layer!==c.category){layer=c.category;drawChips()}
   }
   awaitingId=id;refresh();
   if(map){map.setView(c,Math.max(map.getZoom(),15),{animate:false});if(chosen===id)pick(id)}
 }
 return {refresh,pinMode,saved,markMe(point){me=point;paint()},layer:()=>layer,value:()=>value,destroy(){closed=true;viewport?.removeEventListener("resize",keyboard);observer?.disconnect();map?.remove();map=null}};
}
