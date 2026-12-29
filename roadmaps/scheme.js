// Fixed order: entrance, office, exit. Integer microdegrees keep the drawing independent of screen zoom.
const names=['Въезд','Офис','Выезд'],colors=['#0963bb','#7943b1','#b84c10'];
function coord(s){
 if(!/^-?\d{1,8},-?\d{1,9}$/.test(s))throw Error('Неверные координаты схемы');
 const [a,b]=s.split(',').map(Number);
 if(Math.abs(a)>90000000||Math.abs(b)>180000000)throw Error('Координаты вне карты');
 return [a/1e6,b/1e6];
}
export function unpack(s){
 if(s==null||s==='')return {pins:[null,null,null],lines:[]};
 if(typeof s!=='string'||s.length>12000)throw Error('Схема слишком большая. Сократите линию.');
 const a=s.split('|');
 if(a.length!==5||a[0]!=='1'||s==='1||||')throw Error('Проверьте схему территории');
 const lines=a[4]?a[4].split('/').map(l=>l.split(';').map(coord)):[];
 if(lines.some(l=>l.length<2))throw Error('Неполная линия');
 return {pins:a.slice(1,4).map(x=>x?coord(x):null),lines};
}
export function pack({pins,lines}){
 const pair=p=>p?p.map(x=>Math.round(x*1e6)).join(','):'';
 const s=['1',...pins.map(pair),lines.map(l=>l.map(pair).join(';')).join('/')].join('|');
 if(s==='1||||')return '';
 unpack(s);return s;
}
export function schemeSummary(s){
 if(!s)return 'Нет схемы';
 const {pins,lines}=unpack(s);
 return [...names.filter((_,i)=>pins[i]),...(lines.length?['Линий · '+lines.length]:[])].join(' · ');
}
export function schemeMap({c,tiles,me,save,drive}){
 const orig=c.scheme||'',dlg=document.createElement('dialog'),edit=!!save;
 let model=unpack(orig),mode=-1,stroke,selected=model.pins.findIndex(Boolean),observer;
 const undo=[];
 const q=sel=>dlg.querySelector(sel);
 dlg.className='scheme-map';
 dlg.setAttribute('aria-label','Схема территории');
 dlg.innerHTML='<header><button class="blue leave">‹ Назад</button><strong>Схема территории</strong><button class="blue fit" aria-label="Показать всю схему">Обзор</button></header>'+
 '<div class="scheme-stage"><div class="scheme-base"></div><div class="scheme-sat"></div><div class="ink" hidden></div><button class="scheme-gps" aria-label="Моя позиция" title="Моя позиция">◎</button></div>'+
 '<footer><strong class="company"></strong><div class="scheme-tabs"></div>'+
 (edit?'<div class="scheme-tools"><button data-mode="-1">Карта</button><button data-mode="3">✎ Линия</button><button class="undo">↶ Отмена</button></div>':'')+
 '<div role="status" class="scheme-tip"></div>'+
 (edit?'<div class="scheme-actions"><button class="blue erase"></button><button class="primary commit">Сохранить схему</button></div>':'<div class="scheme-actions"><button class="primary drive-pin">Поехать</button><button class="ghost copy-pin">Скопировать</button></div>')+'</footer>';
 document.body.append(dlg);dlg.showModal();
 q('.company').textContent=c.name||'Новая точка';
 const tip=q('.scheme-tip'),ink=q('.ink'),base=q('.scheme-base');
 const map=L.map(base,{zoomControl:true,maxZoom:19,zoomAnimation:false,worldCopyJump:true}).setView([c.lat,c.lng],17);
 tiles(map,q('.scheme-sat'));
 const layer=L.layerGroup().addTo(map);
 function fit(){
   const pts=[[c.lat,c.lng],...model.pins.filter(Boolean),...model.lines.flat()];
   map.invalidateSize();map.fitBounds(pts,{padding:[38,46],maxZoom:18,animate:false});
 }
 function finish(){observer?.disconnect();map.remove();dlg.remove()}
 dlg.onclose=finish;
 dlg.oncancel=e=>{e.preventDefault();leave()};
 dlg.onclick=e=>e.stopPropagation();
 function leave(){
   if(edit&&pack(model)!==orig){
     if(!confirm('Выйти без сохранения изменений схемы?'))return;
     save(orig);
   }
   dlg.close();
 }
 const gps=q('.scheme-gps');
 gps.onclick=()=>{
   if(!navigator.geolocation){tip.textContent='GPS недоступен';return}
   gps.disabled=true;
   const target=mode;
   navigator.geolocation.getCurrentPosition(({coords})=>{
     gps.disabled=false;if(!dlg.open)return;
     const pt=[coords.latitude,coords.longitude];
     if(coords.accuracy>50){tip.textContent='Низкая точность GPS. Укажите место на карте.';return}
     if(map.distance(c,pt)>3000){tip.textContent='Вы далеко от предприятия. Укажите место на карте.';return}
     me={lat:pt[0],lng:pt[1]};map.setView(pt,18);draw();
     if(edit&&mode===target&&target>=0&&target<3&&confirm('Поставить метку «'+names[target]+'» по GPS? Точность около '+Math.ceil(coords.accuracy)+' м.')){
       const next=structuredClone(model);next.pins[target]=pt;mode=-1;update(next);
     }
   },()=>{gps.disabled=false;tip.textContent='Нет доступа к GPS. Выберите место на карте.'},{enableHighAccuracy:true,maximumAge:0,timeout:14000});
 };
 q('.leave').onclick=leave;q('.fit').onclick=fit;
 function draw(){
   layer.clearLayers();
   L.circleMarker(c,{radius:5,color:'white',fillColor:'#485565',fillOpacity:1,weight:2,interactive:false}).addTo(layer);
   if(me&&map.distance(c,me)<=3000)L.circleMarker(me,{radius:8,color:'white',fillColor:'#287cf1',fillOpacity:1,interactive:false}).addTo(layer);
   for(const l of model.lines){
     L.polyline(l,{color:'white',weight:8,interactive:false}).addTo(layer);
     L.polyline(l,{color:'#135bd3',weight:4.5,interactive:false}).addTo(layer);
   }
   const tabs=q('.scheme-tabs');tabs.replaceChildren();
   names.forEach((name,i)=>{
     const pt=model.pins[i];if(!edit&&!pt)return;
     const choose=()=>{selected=i;mode=edit&&mode!==i?i:-1;if(pt&&!edit)map.panTo(pt);draw()};
     const b=document.createElement('button');b.textContent=(pt?'✓ ':'＋ ')+name;b.style.setProperty('--pin',colors[i]);
     b.setAttribute('aria-pressed',String((edit?mode:selected)===i));b.onclick=choose;tabs.append(b);
     if(pt){
       const marker=L.circleMarker(pt,{radius:(edit?mode:selected)===i?11:8,weight:3,color:'white',fillColor:colors[i],fillOpacity:1,bubblingMouseEvents:false,interactive:!edit}).addTo(layer);
       marker.bindTooltip(name,{permanent:true,direction:'top',offset:[0,-10],className:'scheme-label'});
       if(!edit)marker.on('click',choose);
     }
   });
   ink.hidden=mode!==3;
   if(edit){
     for(const b of dlg.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(+b.dataset.mode===mode));
     q('.undo').disabled=!undo.length;
     q('.erase').hidden=mode>=0&&mode<3?!model.pins[mode]:!model.lines.length;
     q('.erase').textContent=mode>=0&&mode<3?'Убрать метку':'Стереть линии';
     tip.textContent=mode===3?'Рисуйте пальцем. Для сдвига выберите «Карта».':mode<0?'Двигайте карту или выберите метку и коснитесь карты.':'Коснитесь карты, чтобы поставить метку «'+names[mode]+'».';
   }else{
     const pt=model.pins[selected];
     tip.textContent=pt?names[selected]+' · '+pt.join(', '):'Схема проезда по территории';
     q('.drive-pin').hidden=!pt||!drive;
     q('.drive-pin').onclick=()=>drive({lat:pt[0],lng:pt[1]});
     q('.copy-pin').hidden=!pt||!c.canCopy;
     q('.copy-pin').onclick=async()=>{try{await navigator.clipboard.writeText(pt.join(', '));tip.textContent='Координаты скопированы'}catch{tip.textContent='Скопируйте вручную · '+pt.join(', ')}};
   }
 }
 function update(next,back=false){
   let raw;
   try{raw=pack(next)}catch(e){draw();tip.textContent=e.message;return}
   if(!back){undo.push(model);if(undo.length>40)undo.shift()}
   model=unpack(raw);draw();
   if(save(raw)===false)tip.textContent='Не удалось записать черновик. Проверьте память устройства.';
 }
 if(edit){
   for(const b of dlg.querySelectorAll('[data-mode]'))b.onclick=()=>{mode=+b.dataset.mode;draw()};
   map.on('click',e=>{
     if(mode<0||mode>=3)return;
     const p=e.latlng.wrap(),next=structuredClone(model);
     next.pins[mode]=[p.lat,p.lng];mode=-1;update(next);
   });
   q('.undo').onclick=()=>{if(undo.length)update(undo.pop(),true)};
   q('.erase').onclick=()=>{
     const next=structuredClone(model);
     if(mode>=0&&mode<3)next.pins[mode]=null;
     else if(confirm('Стереть все линии на схеме?'))next.lines=[];else return;
     update(next);
   };
   q('.commit').onclick=()=>{if(save(pack(model))===false){tip.textContent='Не удалось сохранить черновик. Проверьте память устройства.';return}dlg.close()};
   function append(e){
     if(stroke?.id!==e.pointerId)return;
     const p=map.mouseEventToContainerPoint(e);
     if(stroke.last&&stroke.last.distanceTo(p)<3)return;
     const ll=map.containerPointToLatLng(p).wrap();
     stroke.last=p;stroke.pts.push([ll.lat,ll.lng]);stroke.path.addLatLng(ll);
   }
   ink.onpointerdown=e=>{
     if(stroke||e.button!==0||!e.isPrimary)return;
     map.stop();ink.setPointerCapture(e.pointerId);
     stroke={id:e.pointerId,pts:[],path:L.polyline([],{color:'#135bd3',weight:5,interactive:false}).addTo(layer)};append(e);
   };
   ink.onpointermove=append;
   ink.onpointerup=e=>{
     if(stroke?.id!==e.pointerId)return;
     append(e);const pts=stroke.pts;stroke=null;
     if(pts.length<2){draw();tip.textContent='Проведите линию по карте.';return}
     const line=L.LineUtil.simplify(pts.map(p=>map.project(p)),1.3).map(p=>{const v=map.unproject(p).wrap();return [v.lat,v.lng]});
     update({...model,lines:[...model.lines,line]});
   };
   ink.onpointercancel=ink.onlostpointercapture=e=>{if(e.pointerId===stroke?.id){stroke=null;draw()}};
 }
 draw();fit();
 if(window.ResizeObserver){observer=new ResizeObserver(()=>map.invalidateSize());observer.observe(base)}
}
