// Device-only diagnostics. Counts are not billing data.
const today=()=>new Date().toISOString().slice(0,10);
let stats={day:today()},pauseUntil=0;
try{const old=JSON.parse(localStorage.getItem('rm-meters'));if(old?.day===today())stats=old}catch{}
export function usage(){if(stats.day!==today())stats={day:today()};return stats}
export function count(k,n=1){
 const s=usage();s[k]=(Number(s[k])||0)+n;
 try{localStorage.setItem('rm-meters',JSON.stringify(s))}catch{}
}
export const quota=e=>/resource-exhausted|quota exceeded|quota-exceeded/i.test(String(e?.code)+' '+String(e?.message||e));
export function explain(e){
 if(e?.name==='QuotaExceededError')return 'Недостаточно места на устройстве для сохранения.';
 if(quota(e)){
   count('limit');
   return 'Достигнут лимит базы. Повторите попытку позже. Новую заявку создавать не нужно.';
 }
 if(e?.code==='permission-denied')return 'Сервер отклонил запрос. Проверьте права доступа.';
 if(e?.code==='unavailable')return 'Нет связи с базой. Проверьте интернет и повторите позже.';
 return e?.message||String(e);
}
export const geoLimit='Поиск мест временно ограничен. Доступны координаты и поиск по загруженным точкам.';
export async function geoFetch(url,options){
 if(Date.now()<pauseUntil)throw Error(geoLimit);
 count('geo');
 const response=await fetch(url,options);
 if(response.status===429){
   count('geoLimit');
   pauseUntil=Date.now()+1000*Math.max(60,Number(response.headers?.get('Retry-After'))||0);
   throw Error(geoLimit);
 }
 return response;
}
export function monitor(state){
 const s=usage(),fmt=v=>Number(v||0).toLocaleString('ru-RU');
 const warning=(s.read>=40000||s.geo>=2400)?'<p class="note">Высокая нагрузка на этом устройстве. Проверьте расход всего проекта в кабинетах сервисов.</p>':'';
 return '<div class="card pad"><strong>Сервисы и лимиты</strong><p class="tiny">За сегодня на этом устройстве · UTC</p>'+warning+
 '<p>Документов из подписок Firebase · '+fmt(s.read)+'<br>Запросов Geoapify · '+fmt(s.geo)+'<br>Ошибок загрузки тайлов · '+fmt(s.tiles)+'</p>'+
 '<p class="tiny">Ошибки лимита базы · '+fmt(s.limit)+' · Ограничения поиска · '+fmt(s.geoLimit)+'</p>'+
 '<p class="tiny">'+(state.cacheFailed?'Кеш недоступен. Используется сервер.':state.delta?'Загружены сохранённые данные. Обновляются изменения.':'Синхронизация с сервером')+'</p>'+
 '<p class="tiny">Это локальные счётчики, а не расход проекта. На бесплатном тарифе Firebase доступно 50 000 чтений и 20 000 записей в сутки. Geoapify — 3 000 кредитов в сутки. Запросы могут стоить разное количество кредитов.</p>'+
 '<div class="split"><a class="ghost" target="_blank" rel="noopener" href="https://console.firebase.google.com/project/marex-drivers-test/firestore/usage">Firebase ↗</a><a class="ghost" target="_blank" rel="noopener" href="https://myprojects.geoapify.com/">Geoapify ↗</a></div></div>';
}
