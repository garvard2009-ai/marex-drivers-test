// Independent map workspace. Every edit still goes through the normal point form.
export function exploreView({root,leaflet,tiles,searchBox,layers,getItems,position,esc,label,place,summary,details,share,resolve,changed,hint,notify,locate,allowed}){
 let map,pins,chosen='',rows=[],layer='',value='',limit=8,focusIndex=-1,closed=false,me=position;
 root.innerHTML='<section class="near-shell explorer"><div id="map" class="map-box">Загружаем карту…</div>'+
 '<div class="explore-top">'+searchBox('explore-search','')+
 '<div class="explore-chips" aria-label="Слои"></div><div class="explore-results" hidden></div></div>'+
 '<div class="explore-bottom"><div class="explore-buttons"><button class="exp-list">Список</button><button class="exp-locate" aria-label="Моя позиция">◎ Моя позиция</button></div><div class="exp-place" hidden></div></div></section>';
 const el=s=>root.querySelector(s),field=el('#explore-search'),list=el('.explore-results'),card=el('.exp-place'),chips=el('.explore-chips'),target=el('#map');
 function closeList(){list.hidden=true;focusIndex=-1;field.setAttribute('aria-expanded','false')}
 function hideCard(){chosen='';card.hidden=true;card.replaceChildren()}
 function showList(matches=rows){
   closeList();hideCard();list.hidden=false;field.setAttribute('aria-expanded','true');
   list.innerHTML=matches.slice(0,limit).map(({p})=>'<button class="exp-row" data-pick="'+esc(p.id)+'"><span style="background:'+label(p).color+'">'+esc(label(p).icon)+'</span><span><strong>'+esc(p.content.name)+'</strong><small>'+esc(place(p,value))+'</small></span></button>').join('')||
     '<p class="tiny">Совпадений нет. Измените запрос или слой.</p>';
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
   if(adjust)fit();
   if(chosen)pick(chosen,false);else if(!list.hidden)showList();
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
   refresh(true);
 };
 field.oninput=()=>{value=field.value;limit=8;changed(value);hideCard();refresh(true);if(value.trim())showList();else closeList()};
 field.onfocus=()=>{if(value.trim()){limit=8;showList()}};
 field.onkeydown=e=>{
  if(e.isComposing)return;
  if(e.key==='Escape'){e.preventDefault();closeList();field.blur();return}
  const choices=list.querySelectorAll('[data-pick]');
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();focusIndex=Math.max(0,Math.min(choices.length-1,focusIndex+(e.key==='ArrowUp'?-1:1)));
    choices.forEach((b,i)=>b.classList.toggle('selected',i===focusIndex));choices[focusIndex]?.scrollIntoView({block:'nearest'});
  }
  if(e.key==='Enter'){e.preventDefault();if(!list.hidden&&choices[focusIndex])pick(choices[focusIndex].dataset.pick);else if(rows.length===1)pick(rows[0].p.id);else{closeList();field.blur();if(!rows.length&&/^[\p{L} .,’'-]{3,76}$/u.test(value))resolve(value);else fit()}}
 };
 list.onpointerdown=e=>{if(e.pointerType==='mouse')e.preventDefault()};
 list.onclick=e=>{const b=e.target.closest('[data-pick]');if(b)pick(b.dataset.pick)};
 el('.exp-list').onclick=()=>{if(list.hidden){limit=8;showList()}else closeList()};
 el('.exp-locate').onclick=()=>{
   if(!navigator.geolocation)return notify('Геолокация недоступна');
   navigator.geolocation.getCurrentPosition(r=>{if(closed)return;me={lat:r.coords.latitude,lng:r.coords.longitude};locate(me);closeList();hideCard();map?.setView(me,14);paint()},()=>{if(!closed)notify('Нет доступа к GPS. Поиск работает без него.')},{timeout:12000});
 };
 refresh();
 leaflet().then(()=>{
   if(closed||!target.isConnected)return;
   target.replaceChildren();map=L.map(target,{zoomControl:false,preferCanvas:true,maxZoom:19}).setView([51,16],5);
   tiles(map);pins=L.layerGroup().addTo(map);
   map.on('moveend',paint);map.on('click',()=>{field.blur();closeList();hideCard();paint()});
   if(me)map.setView(me,10);else fit();paint();
 }).catch(()=>{if(!closed){notify('Карта недоступна. Выберите точку из списка.');showList()}});
 return {refresh,layer:()=>layer,value:()=>value,destroy(){closed=true;map?.remove();map=null}};
}
