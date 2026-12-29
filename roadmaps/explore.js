// Independent map workspace. Every edit still goes through the normal point form.
export function exploreView({root,trip,fieldFilter,changeRule,leaflet,tiles,searchBox,layers,getItems,position,esc,label,place,summary,details,share,resolve,changed,hint,isCity,notify,locate,allowed,rights,edit,add,placePin,glyph,visit,favoritesButton,visitButton,memory,arrival,remember}){
 let placing=false,awaitingId='',gpsToken=0;
 let observer,map,pins,chosen='',rows=[],layer=memory?.layers?new Set(memory.layers):null,value=memory?.query||'',limit=8,focusIndex=-1,closed=false,me=position;
 root.innerHTML='<section class="near-shell explorer"><div id="map" class="map-box">Загружаем карту…</div>'+
 '<div class="explore-top">'+searchBox('explore-search',value)+
 '<div class="explore-results" hidden></div></div>'+
 '<button class="layer-toggle" aria-label="Слои карты" aria-expanded="false"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 7 12 2 22 7 12 12Z M2 12 12 17 22 12 M2 17 12 22 22 17"/></svg><small></small></button><section class="road-picker" hidden><div class="request-head"><strong>Слои карты</strong><button class="blue done">Готово</button></div><div class="base-picker"></div><div class="road-chips"></div><div class="rule-filter"></div></section>'+
 '<div class="explore-bottom"><div class="explore-buttons"><button class="exp-locate" aria-label="Моя позиция">◎</button>'+(rights().add?'<button class="exp-add" aria-label="Добавить точку">＋</button>':'')+'</div><div class="visit-hint" hidden><button class="visit-link"><strong></strong><small></small></button><button class="visit-hide" aria-label="Скрыть напоминание">×</button></div><div class="exp-place" hidden></div></div></section>';
 const el=s=>root.querySelector(s),field=el('#explore-search'),list=el('.explore-results'),card=el('.exp-place'),chips=el('.road-chips'),target=el('#map');
 let nearby;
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
   list.innerHTML=matches.slice(0,limit).map(({p})=>'<button class="exp-row" data-pick="'+esc(p.id)+'"><span style="background:'+label(p).color+'">'+glyph(label(p))+'</span><span><strong>'+esc(p.content.name)+'</strong><small>'+esc(place(p,value))+'</small></span></button>').join('')||
     '<p class="tiny">'+(isCity(value)?'В границах города нет точек в выбранном слое.':'По тексту точек не найдено. Проверьте город или слой.')+'</p>';
   if(!matches.length&&layer){
     const n=getItems(value,'').length;
     if(n){
       list.innerHTML='<p class="tiny">В других слоях найдено точек · '+n+'</p>';
       const reset=document.createElement('button');reset.className='primary wide';
       reset.textContent='Показать все слои';
       reset.onclick=()=>{changeRule('layer','');layer=null;drawChips();chips.scrollLeft=0;limit=8;refresh(true)};
       list.append(reset);
     }
   }
   if(value.trim()&&rights().add){
    const find=document.createElement('button');find.className='blue wide new-from-search';
    find.textContent='＋ Добавить точку';find.onclick=()=>add(value);list.append(find);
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
     const icon=L.divIcon({className:'mp-map-pin '+(active?'picked':''),iconSize:[40,42],iconAnchor:[20,36],html:'<span style="background:'+(active?'#ce332b':many?'#175d81':l.color)+'">'+(many?group.length:glyph(l))+'</span>'});
     L.marker(p.content,{icon,title:many?group.length+' точек':p.content.name,zIndexOffset:active?1000:0}).addTo(pins).on('click',()=>{
       if(many){limit=8;showList(group);paint()}else pick(p.id);
     });
   }
 }
 function pick(id,center=true){
   const p=rows.find(x=>x.p.id===id)?.p;if(!p)return hideCard();
   if(center)visit(id);chosen=id;closeList();field.blur();card.hidden=false;
   const c=p.content;
   card.innerHTML='<div class="near-card"><div class="near-card-head"><div class="fill"><strong>'+esc(c.name)+'</strong><small>'+esc(place(p,value))+'</small></div>'+favoritesButton(id)+'<button class="modal-close" aria-label="Закрыть">×</button></div>'+
     '<p class="tiny">'+esc(summary(p))+'</p>'+visitButton(p)+trip(p)+'<div class="exp-actions"><button class="ghost">Подробнее</button></div></div>';
   card.querySelector('.modal-close').onclick=()=>{hideCard();paint()};
   card.querySelector('.exp-actions .ghost').onclick=()=>details(id);
   if(rights().edit){
     const change=document.createElement('button');change.className='ghost edit-place';
     change.textContent=rights().publish?'Изменить':'Предложить правку';
     change.onclick=()=>edit(p);card.querySelector('.exp-actions').append(change);
   }
   if(rights().remove){
     const del=document.createElement('button');
     del.type='button';del.className='ghost danger delete-place';
     del.textContent='Удалить';del.dataset.delete=id;
     card.querySelector('.exp-actions').append(del);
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
 function refresh(adjust=false,keepView=false){
   if(closed||!target.isConnected)return;
   if(layer){
     const available=new Set(layers().map(l=>l.name));
     for(const key of layer)if(!available.has(key))layer.delete(key);
     if(!layer.size){layer=null;changeRule('layer','')}
   }
   const empty=!rows.length;rows=getItems(value,layer);if(!keepView&&empty&&rows.length&&map&&!me&&!memory?.center&&!value&&!placing)fit();hint(value);
   drawChips();nearby?.refresh();
   if(awaitingId&&rows.some(r=>r.p.id===awaitingId)){chosen=awaitingId;awaitingId=''}
   if(adjust&&!placing)fit();
   if(chosen)pick(chosen,false);else if(!list.hidden||(adjust&&isCity(value)&&!placing))showList();
   paint();
 }
 const picker=el('.road-picker'),toggle=el('.layer-toggle');
 function menu(open){
   picker.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
   if(open){field.blur();closeList();hideCard();paint();drawChips()}
 }
 function drawChips(){
   toggle.querySelector('small').textContent=layer?String(layer.size):'';
   chips.innerHTML=[{name:'',title:'Все слои',icon:'✓',color:'#3767bd'},...layers()].map(l=>{
     const on=!!(l.name?layer?.has(l.name):!layer);
     return '<button aria-pressed="'+on+'" data-filter="'+esc(l.name)+'"><span class="layer-icon" style="background:'+l.color+'">'+glyph(l)+'</span><span>'+esc(l.title||l.name)+'</span><b>'+(on?'✓':'')+'</b></button>'
   }).join('');
 }
 const extra=el('.rule-filter');
 function fillFilters(){extra.innerHTML=fieldFilter()}
 extra.onchange=e=>{
   const t=e.target;
   if(t.dataset.rule==='layer'){
     changeRule('layer',t.value);layer=t.value?new Set([t.value]):null;fillFilters();
   }else if(t.name?.startsWith('filter-'))changeRule(t.name.slice(7),t.value);
   hideCard();closeList();drawChips();refresh();
 };
 extra.onclick=e=>{if(e.target.closest('[data-clear-rules]')){changeRule('layer','');layer=null;fillFilters();drawChips();refresh()}};
 toggle.onclick=()=>{fillFilters();menu(picker.hidden)};
 el('.done').onclick=()=>menu(false);
 chips.onclick=e=>{
   const b=e.target.closest('button');if(!b)return;
   const key=b.dataset.filter;changeRule('layer','');fillFilters();
   if(!key)layer=null;
   else{
    layer??=new Set();
    if(layer.has(key))layer.delete(key);else layer.add(key);
    if(!layer.size)layer=null;
   }
   hideCard();limit=8;refresh();
 };
 el('.clear-map-search').onclick=()=>{
   field.blur();field.value='';field.oninput();
 };
 field.oninput=()=>{value=field.value;limit=8;changed(value);hideCard();list.scrollTop=0;if(!value.trim()){closeList();refresh(false,true);return}refresh(isCity(value));showList()};
 field.onfocus=()=>{menu(false);keyboard();if(value.trim()){limit=8;showList()}};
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
 el('.exp-locate').onclick=()=>{
   const ticket=++gpsToken;
   if(!navigator.geolocation)return notify('Геолокация недоступна');
   navigator.geolocation.getCurrentPosition(r=>{if(closed||ticket!==gpsToken)return;me={lat:r.coords.latitude,lng:r.coords.longitude};locate(me);nearby?.manual(r.coords);closeList();hideCard();menu(false);if(map){const level=Math.max(17,map.getZoom());map.flyTo(me,level,{duration:.7})}paint()},()=>{if(!closed)notify('Нет доступа к GPS. Поиск работает без него.')},{timeout:12000,enableHighAccuracy:true,maximumAge:0});
 };
 nearby=arrival?.(el('.visit-hint'),()=>rows.map(r=>r.p),()=>!closed&&!placing&&!chosen&&!value&&list.hidden&&picker.hidden&&document.activeElement!==field);
 refresh();
 leaflet().then(()=>{
   if(closed||!target.isConnected)return;
   target.replaceChildren();map=L.map(target,{zoomControl:false,preferCanvas:true,maxZoom:19}).setView([51,16],5);
   if(window.ResizeObserver){observer=new ResizeObserver(()=>map?.invalidateSize({pan:false}));observer.observe(target)}
   tiles(map,el(".base-picker"));pins=L.layerGroup().addTo(map);
   map.on('moveend',paint);map.on('click',e=>{
    menu(false);if(placing){map.panTo(e.latlng,{animate:false});return}
    field.blur();closeList();hideCard();paint();
   });
   if(chosen)pick(chosen);else if(memory?.center)map.setView(memory.center,memory.zoom);else if(me)map.setView(me,17);else fit();paint();
   map.on("moveend",()=>remember?.(map));
 }).catch(()=>{if(!closed){notify('Карта недоступна. Выберите точку из списка.');showList()}});
 if(el('.exp-add'))el('.exp-add').onclick=()=>add(value);
 function endPin(){
   placing=false;el('.explorer').classList.remove('placing');el('.pin-confirm')?.remove();el('.fixed-pin')?.remove();
 }
 function pinMode(){
   if(!map){notify('Карта ещё загружается');return false}
   if(!rights().add||closed)return false;
   if(placing)return true;
   menu(false);gpsToken++;placing=true;closeList();hideCard();paint();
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
   if(created||!getItems(value,layer).some(r=>r.p.id===id)){changeRule('layer','');
      changed('');value='';field.value='';closeList();hideCard();
      if(layer){layer.add(c.category);drawChips()}
   }
   awaitingId=id;refresh();
   if(map){map.setView(c,Math.max(map.getZoom(),15),{animate:false});if(chosen===id)pick(id)}
 }
 function go(id){
   if(!rows.some(r=>r.p.id===id)){changeRule('layer','');layer=null;value='';field.value='';changed('');refresh()}
   menu(false);pick(id);
 }
 return {memory:()=>({center:map?.getCenter(),zoom:map?.getZoom(),layers:layer?[...layer]:null,query:value}),reloadTiles(){map?.eachLayer(l=>{if(l instanceof L.TileLayer)l.redraw()})},go,refresh,pinMode,saved,markMe(point){me=point;paint()},layer:()=>layer?.size===1?[...layer][0]:'',value:()=>value,destroy(){closed=true;nearby?.destroy();viewport?.removeEventListener("resize",keyboard);observer?.disconnect();map?.remove();map=null}};
}
