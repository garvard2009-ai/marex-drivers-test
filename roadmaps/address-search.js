import {geoFetch} from './services.js?v=13';
const cache=new Map();
let available=0;

export function decodePlace(feature,provider){
 const p=feature?.properties||{}, xy=feature?.geometry?.coordinates;
 if(feature?.geometry?.type!=='Point'||!Array.isArray(xy))return null;
 const [lng,lat]=xy;
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return null;
 const clean=v=>String(v??'').replace(/[\r\n]/g,' ').trim().slice(0,350);
 const city=clean(p.city||p.town||p.village||p.municipality||(['city','village','town'].includes(p.type)?p.name:''));
 const street=clean(p.street||(p.type==='street'?p.name:''));
 const name=clean(p.name),house=clean(p.housenumber),country=clean(p.country),postcode=clean(p.postcode);
 const line=[street,house].filter(Boolean).join(' ');
 const formatted=clean(p.formatted||[line,postcode,city,p.state,country].filter(Boolean).join(', '));
 if(!formatted&&!name)return null;
 const address={country,city,street,house,postcode,formatted:formatted||name,source:provider,status:'Предложен'};
 return {lat,lng,address,name:(name||[line,city].filter(Boolean).join(', ')||formatted).slice(0,160)};
}
export async function searchAddress(text,key,signal){
 const q=text.trim().replace(/\s+/g,' ');
 if(q.length<3||q.length>200)throw Error('Введите город и улицу (от 3 до 200 символов).');
 const provider=key?'Geoapify':'Photon',hash=provider+':'+q.toLowerCase();
 if(cache.has(hash))return cache.get(hash);
 if(Date.now()<available)throw Error('Подождите немного перед повторным поиском.');
 available=Date.now()+1500;
 const url=new URL(key?'https://api.geoapify.com/v1/geocode/search':'https://photon.komoot.io/api/');
 url.search=new URLSearchParams(key?{text:q,apiKey:key,format:'geojson',limit:6}:{q,limit:6});
 const r=await (key?geoFetch:fetch)(url,{signal,credentials:'omit',referrerPolicy:key?'strict-origin-when-cross-origin':'no-referrer'});
 if(r.status===429){available=Date.now()+60000;throw Error('Лимит поиска. Попробуйте через минуту.')}
 if(!r.ok)throw Error('Поиск недоступен. Выберите место на карте или введите координаты.');
 const results=(await r.json()).features?.map(x=>decodePlace(x,provider)).filter(Boolean)||[];
 if(results.length){if(cache.size>=30)cache.delete(cache.keys().next().value);cache.set(hash,results)}
 return results;
}
export function clearAddressSearch(){cache.clear()}
