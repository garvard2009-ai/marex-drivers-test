import {LAYERS,clearNoteMarkup,splitAddressNote,formatCoordinates,distance,validCoordinates} from './core.js?v=road2';
import {localCity,cityIndex,cityPrefix,inKontich} from './cities.js?v=roadcities5';

export function pair(input){
 let s=String(input??'').trim().replace(/−/g,'-');
 try{s=decodeURIComponent(s)}catch{}
 const google=s.match(/!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/i)
   ||s.match(/(?:@|[?&](?:destination|query|q|ll)=|geo:)([-+]?\d+(?:\.\d+)?),\s*([-+]?\d+(?:\.\d+)?)/i);
 const dms=s.match(/^(\d+)°\s*(\d+)['′]\s*([\d.,]+)["″]?\s*([NS])[,;\s]+(\d+)°\s*(\d+)['′]\s*([\d.,]+)["″]?\s*([EW])$/i);
 if(dms){
 const value=i=>(Number(dms[i])+Number(dms[i+1])/60+Number(dms[i+2].replace(',','.'))/3600)*(/[SW]/i.test(dms[i+3])?-1:1);
 if([2,3,6,7].some(i=>Number(dms[i].replace(',','.'))>=60))return null;
 const lat=value(1),lng=value(5);
 return validCoordinates(lat,lng)?{lat,lng}:null;
 }
 const m=google||s.match(/^([+-]?\d{1,2}(?:[.,]\d+)?)\s*(?:[,;]|\s)\s*([+-]?\d{1,3}(?:[.,]\d+)?)$/);
 if(!m)return null;
 const lat=Number(m[1].replace(',','.')),lng=Number(m[2].replace(',','.'));
 return validCoordinates(lat,lng)?{lat,lng}:null;
}
export const fold=s=>String(s??'').toLowerCase().replace(/ł/g,'l').replace(/ß/g,'ss').replace(/ё/g,'е').normalize('NFD').replace(/\p{M}/gu,'').replace(/[^a-zа-я0-9\p{L}]+/gu,' ').trim();
const index=new WeakMap();
function searchable(c){
 let entry=index.get(c);
 if(!entry){
 const {address:a,note}=splitAddressNote(c.notes);
 const name=fold(c.name),city=fold(a.city),addr=fold([a.country,a.city,a.street,a.house,a.postcode,a.formatted].join(' '));
 const text=[name,addr,fold(clearNoteMarkup(note)),fold(formatCoordinates(c)),fold(c.category)].join(' ');
 entry={name,city,addr,text,compact:text.replaceAll(' ','')};index.set(c,entry);
 }
 return entry;
}
export function lookup(points,{query='',layer='',facility='',pos=null,radius=null,city=null}={}){
 const raw=query.trim(),q=fold(raw),coords=pair(raw),place=city||localCity(raw);
 const prefix=!place&&cityPrefix(raw);
 const inside=place?cityIndex(points,place):null;
 const words=q.split(' ').filter(x=>!['ул','улица','дом','г','город','индекс'].includes(x));
 const labels=new Map(LAYERS.map(l=>[l.name,fold(l.title||l.name)]));
 const out=[];
 for(const p of points){
 const c=p.content;
 if(layer&&c.category!==layer||facility&&c.facilityStatus[facility]!=='yes')continue;
 let score=0;
 if(inside){if(!inside.has(p.id))continue}
 else if(prefix&&inKontich(c))score=-1;
 else if(coords){
 const meters=distance(coords,c)*1000;
 if(meters>12)continue;
 score=meters;
 }else if(q){
 const v=searchable(c),label=labels.get(c.category)||'';
 if(!words.every(w=>v.text.includes(w)||label.includes(w))&&!v.compact.includes(q.replaceAll(' ','')))continue;
 score=v.name===q||v.city===q?0:v.name.startsWith(q)||v.addr.includes(q)?1:v.name.includes(q)?2:3;
 }
 const d=pos?distance(pos,c):null;
 if(d!==null&&radius!==null&&d>radius)continue;
 out.push({p,d,score});
 }
 return out.sort((a,b)=>(pos?a.d-b.d:a.score-b.score)||a.p.content.name.localeCompare(b.p.content.name,'ru'));
}
