// One calendar and time zone for all participants, including trips across borders.
const clock=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const day=86400000;
export function stamp(t){
 const v=new Date(t);
 return Number.isFinite(+v)?clock.format(v):'';
}
export function days(n,now=Date.now()){
 const end=Date.parse(stamp(now).slice(0,10)+'T00:00:00Z');
 return Array.from({length:n},(_,i)=>new Date(end-(n-i-1)*day).toISOString().slice(0,10));
}
const pct=(a,b)=>b?Math.round(a*100/b)+'%':'—';
const metric=(title,v)=>'<div><b>'+v+'</b><small>'+title+'</small></div>';
const grid=(...items)=>'<div class="facts25">'+items.join('')+'</div>';
const card=(title,body)=>'<section class="card pad report25"><strong>'+title+'</strong>'+body+'</section>';
const fmtDay=d=>d.slice(8)+'.'+d.slice(5,7);
export function workReport(state,n,now=Date.now()){
 const range=new Set(days(n,now)),inRange=t=>t&&range.has(stamp(t).slice(0,10));
 const requests=state.requests.filter(x=>inRange(x.createdAt));
 const published=state.history.filter(h=>inRange(h.createdAt)&&['create','edit','approve'].includes(h.kind)&&h.after);
 const reviewed=state.requests.filter(r=>r.decision&&inRange(r.decision.createdAt));
 const times=reviewed.map(r=>(new Date(r.decision.createdAt)-new Date(r.createdAt))/60000).filter(t=>t>=0).sort((a,b)=>a-b);
 const i=Math.floor(times.length/2),median=times.length?(times[i]+times[Math.floor((times.length-1)/2)])/2:null;
 const delay=median==null?'—':median<60?Math.round(median)+' мин':(median/60).toFixed(1)+' ч';
 const edit=published.filter(h=>h.before).length;
 return card('Работа с картой',grid(metric('Новые точки',published.length-edit),metric('Правки',edit),metric('Заявки',requests.length),metric('Решения',reviewed.length),metric('Одобрено из решений',pct(reviewed.filter(r=>r.status==='approved').length,reviewed.length)),metric('Медиана ожидания',delay))+
 '<small>Заявки считаются по дате отправки, решения и публикации по дате проверки или записи на карту. Время ожидания рассчитано по рассмотренным заявкам.</small>');
}
export function periodBar(n){
 return '<div class="tabs24" aria-label="Период">'+[1,7,30].map(x=>'<button data-days="'+x+'" aria-pressed="'+(x===n)+'">'+(x===1?'Сегодня':x+' дней')+'</button>').join('')+'</div><p class="tiny">Календарные дни по Берлину, включая сегодня</p>';
}
export const actions={search:'Поиск',point:'Открытие точки',route:'Маршрут',copy:'Копирование',share:'Отправка',add:'Добавление',edit:'Редактирование',sat:'Спутник'};
export function summarize(records,n,now=Date.now()){
 const dates=days(n,now),daily=new Map(dates.map(date=>[date,{date,visits:0,users:new Set()}])),hours=Array(24).fill(0);
 const people=new Map(),events=Object.fromEntries(Object.keys(actions).map(k=>[k,0]));
 let visits=0,seconds=0,last='',first='';
 for(const r of records){
   const time=stamp(r.start),date=time.slice(0,10),bucket=daily.get(date);
   if(!bucket||!r.uid)continue;
   if(!first||time<first)first=time;
   if(time>last)last=time;
   bucket.visits++;bucket.users.add(r.uid);visits++;
   if(!people.has(r.uid))people.set(r.uid,new Set());
   people.get(r.uid).add(date);
   hours[Number(time.slice(11,13))]++;
   seconds+=Number(r.seconds)||0;
   for(const k of Object.keys(events))events[k]+=Number(r[k])||0;
 }
 return {daily:[...daily.values()].map(d=>({...d,users:d.users.size})),hours,visits,seconds,users:people.size,returning:[...people.values()].filter(s=>s.size>1).length,events,last,first};
}
function bars(values,labels,by){
 const max=Math.max(1,...values);
 return '<div class="bars25" aria-hidden="true">'+values.map((v,i)=>'<i title="'+by(i)+' · '+v+'" style="height:'+(v?Math.max(3,100*v/max):0)+'%"></i>').join('')+'</div><div class="axis25">'+labels.map(l=>'<span>'+l+'</span>').join('')+'</div>';
}
const line=(label,value)=>'<div class="row25"><span>'+label+'</span><b>'+value+'</b></div>';
export function visitsReport(data,n,now=Date.now()){
 const {daily,hours,visits,seconds,users,returning,events,last}=summarize(data.rows,n,now);
 const note=data.capped?'<p class="note">Загружены только последние 1 000 сеансов. Показатели неполные.</p>':'';
 const privacy='<small>Только участники, включившие статистику. Новый сеанс при открытии приложения или после 30 минут бездействия. Время активности приблизительное. Фоновые вкладки и долгие паузы исключаются. Это открытия приложения, а не количество авторизаций Google.</small>';
 const update='<div class="request-head"><small>Срез на '+stamp(data.at).slice(11)+'</small><button class="blue" data-load-visits>Обновить</button></div>';
 if(!visits)return card('Посещения',note+'<p>За период пока нет зарегистрированных сеансов.</p>'+privacy+update);
 const peak=hours.indexOf(Math.max(...hours)),high=Math.max(...hours);
 const peakLabel=String(peak).padStart(2,'0')+':00';
 const avg=Math.round(seconds/visits);
 const dates=daily.map(d=>fmtDay(d.date));
 return card('Посещения',note+grid(metric('Участники',users),metric('Сеансы',visits),metric('Сеансов на человека',(visits/users).toFixed(1)),metric('Среднее активное время',Math.floor(avg/60)+' мин '+avg%60+' с'))+
 (n>1?line('Заходили в разные дни',returning+' · '+pct(returning,users)):'')+
 line('Последний вход',fmtDay(last.slice(0,10))+' · '+last.slice(11))+privacy+update)+
 (n===1?'':card('Сеансы по дням',bars(daily.map(d=>d.visits),[dates[0],dates[Math.floor(n/2)],dates[n-1]],i=>dates[i])+
 '<details><summary>Числа по дням</summary><small>Дата · участников / сеансов</small>'+daily.slice().reverse().map(d=>line(fmtDay(d.date),d.users+' / '+d.visits)).join('')+'</details>'))+
 card('Часы входа',bars(hours,['00','06','12','18','23'],i=>i+':00')+
 '<small>Максимум за час · '+high+' в '+peakLabel+'</small><details><summary>Разбивка по часам</summary>'+hours.map((v,i)=>line(i+':00',v)).join('')+'</details>')+
 card('Какие функции используют',Object.entries(events).sort((a,b)=>b[1]-a[1]).map(([k,v])=>line(actions[k],v)).join('')+
 '<small>Считаются действия в приложении. Нажатие «Маршрут» не означает завершённую поездку.</small>');
}
