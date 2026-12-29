// The last viewport belongs to a single account and stays on this device.
const key=uid=>'rm-view:'+uid;
export function rememberView(uid){
 try{return !!uid&&localStorage.getItem(key(uid))!=='off'}catch{return false}
}
export function setMemory(uid,on){
 if(on)localStorage.removeItem(key(uid));else localStorage.setItem(key(uid),'off');
}
export function readView(uid){
 try{
   const {center,zoom}=JSON.parse(localStorage.getItem(key(uid)));
   if(Array.isArray(center)&&center.length===2&&center.every(Number.isFinite)&&Math.abs(center[0])<=85.052&&Math.abs(center[1])<=180&&Number.isInteger(zoom)&&zoom>=0&&zoom<=19)return {center,zoom};
 }catch{}
 return null;
}
export function saveView(uid,map){
 if(!rememberView(uid))return;
 const {lat,lng}=map.getCenter();
 try{localStorage.setItem(key(uid),JSON.stringify({center:[lat,((lng+540)%360+360)%360-180],zoom:map.getZoom()}))}catch{}
}
const regions=[
 ['https://www.wms.nrw.de/geobasis/wms_nw_dop','nw_dop_rgb',[[50.30,5.86],[52.54,9.47]],'© Geobasis NRW · dl-de/zero-2-0'],
 ['https://geo.api.vlaanderen.be/omw/wms','OMWRGB25VL',[[50.67,2.52],[51.52,5.94]],'© Digitaal Vlaanderen · 2025']
];
const credit='<a href="https://cloudless.eox.at/">EOxCloudless</a> by <a href="https://eox.at/">EOX IT Services GmbH</a> (Contains modified Copernicus Sentinel data 2016 &amp; 2017) · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>';
export function imagery(map,host,notify,count){
 if(!host)return;
 host.innerHTML='<div class="base-switch" role="group" aria-label="Фон карты"><button type="button" aria-pressed="true">Карта</button><button type="button" aria-pressed="false">Спутник</button></div><small>Обзор 2016–17 · Детальные снимки в части Германии и Бельгии</small>';
 const [street,sat]=host.querySelectorAll('button');
 let active=false,world,details=[],timer,ready=false,warned=false;
 const opts={maxZoom:19,updateWhenIdle:true,updateWhenZooming:false,keepBuffer:1};
 function paint(){
   street.setAttribute('aria-pressed',String(!active));sat.setAttribute('aria-pressed',String(active));
 }
 function stop(){
   active=false;clearTimeout(timer);
   for(const l of [world,...details])l?.remove();
   world=null;details=[];paint();
 }
 function fallback(){
   if(!active)return;
   stop();notify('Снимки недоступны. Оставили обычную карту.');
 }
 function hit(){ready=true;clearTimeout(timer)}
 function missed(){
   count('tiles');
   if(!warned&&ready){warned=true;notify('Часть снимков недоступна. Видна обзорная или обычная карта.')}
 }
 function region(){
   if(!active)return;
   regions.forEach(([url,layers,bounds,attribution],i)=>{
     const show=map.getZoom()>=14&&map.getBounds().intersects(bounds);
     if(show&&!details[i]){
       const l=L.tileLayer.wms(url,{...opts,bounds,attribution,layers,version:'1.3.0',format:'image/png',transparent:true,zIndex:4});
       details[i]=l;l.on('tileload',hit).on('tileerror',missed).addTo(map);
     }else if(!show&&details[i]){details[i].remove();details[i]=null}
   });
 }
 street.onclick=stop;
 sat.onclick=()=>{
   if(active)return;
   active=true;ready=warned=false;paint();
   // Keep the road layer below the imagery so missing tiles never hide the map.
   world=L.tileLayer('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',{...opts,maxNativeZoom:14,zIndex:3,attribution:credit});
   timer=setTimeout(()=>{if(!ready)fallback()},12000);
   world.on('tileload',hit).on('tileerror',missed).on('load',()=>{if(!ready&&!details.some(Boolean))fallback()}).addTo(map);
   region();
 };
 map.on('moveend',region);map.on('unload',()=>{active=false;clearTimeout(timer)});
}
