import {normalizeContent} from './core.js?v=24';
import {duplicates} from './driver-tools.js?v=24';
export function candidates(points){
 const buckets=new Map(),pairs=[];
 for(const p of points){
   const key=p.content.category;
   if(!buckets.has(key))buckets.set(key,[]);
   const seen=buckets.get(key);
   for(const {p:other,m} of duplicates(seen.filter(x=>Math.abs(x.content.lat-p.content.lat)<.002),p.content,p.id))
     pairs.push({keep:other,drop:p,m});
   seen.push(p);
 }
 return pairs.sort((a,b)=>a.m-b.m);
}
export function moveContent(c,category){
 const next=normalizeContent({...c,category});
 const loses=Object.keys(c).some(k=>k!=='category'&&JSON.stringify(c[k])!==JSON.stringify(next[k]));
 if(loses||Object.keys(c.answers||{}).length)throw Error('Проверьте поля вручную · '+c.name);
 return next;
}
// Merge only compatible records. Name and position are explicitly chosen in the preview.
export function combine(a,b){
 if(a.category!==b.category)throw Error('Выберите один слой');
 const c=structuredClone(a);
 function fill(to,from,key,empty=''){
   const v=from[key],w=to[key];
   if(v==null||v===empty||v==='')return;
   if(w==null||w===empty||w==='')to[key]=v;
   else if(JSON.stringify(w)!==JSON.stringify(v))throw Error('Есть разные ответы. Сначала исправьте их в карточках.');
 }
 for(const k of ['scheme','opens','closes'])fill(c,b,k);
 fill(c,b,'referenceRequired','unknown');
 if(a.parkingFeeMode==='Неизвестно'){for(const k of ['parkingFeeMode','parkingAmount','parkingCurrency'])c[k]=b[k]}
 else if(b.parkingFeeMode!=='Неизвестно')for(const k of ['parkingFeeMode','parkingAmount','parkingCurrency'])fill(c,b,k);
 for(const k of Object.keys(b.facilityStatus))fill(c.facilityStatus,b.facilityStatus,k,'unknown');
 for(const k of Object.keys(b.answers||{}))fill(c.answers??={},b.answers,k);
 c.notes=[...new Set([a.notes,b.notes].filter(Boolean))].join('\n\n');
 c.photos=[...new Set([...(a.photos||[]),...(b.photos||[])])];
 if(c.photos.length>3)throw Error('Больше трёх фото. Выберите нужные фото вручную.');
 return normalizeContent(c);
}
