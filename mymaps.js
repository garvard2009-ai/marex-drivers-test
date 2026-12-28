import { LAYERS, isParking, hasHours, isLoading, categoryFields, FACILITIES, TRI_LABEL,
  splitAddressNote, addressText, clearNoteMarkup, notePhotoURLs, formatCoordinates } from './core.js?v=mpoint4';

const words = {
  'Туалет': /(?:^|[^\p{L}])(?:wc|туалет(?:а|ы|ом|ов)?|сануз(?:ел|ла))(?=$|[^\p{L}])/iu,
  'Душ': /(?:^|[^\p{L}])(?:душ(?:а|и|ем|евая|евые)?|shower)(?=$|[^\p{L}])/iu,
  'Вода': /(?:^|[^\p{L}])вод(?:а|ы|у|ой)(?=$|[^\p{L}])/iu,
  'Стирка': /стирк[аиу]|стиралк[аиу]|стиральн\p{L}* машин/iu,
  'Wi-Fi': /wi[- ]?fi|вай[- ]?фай/iu,
};
const maybe = /[?]|вроде|наверно|возможно|уточн|не знаю|неизвест|раньше|иногда|кажется|говорят|не уверен|не провер|не факт|не всегда|не наш/iu;
const neg = /(?:^|\s)(нет|нету|без|отсутству\p{L}*|не работает|не нужен|закрыт\p{L}*|нельзя|no)(?=$|[\s!])/iu;
const yes = /(?:^|\s)(есть|имеется|имеются|бесплатно|платно|работает|доступен|доступна|можно набрать|можно постирать|да|yes)(?=$|[\s!])/iu;

// Rules only suggest changes. Unknown, contradictory and already filled fields stay untouched.
export function recognize(c) {
  const raw=clearNoteMarkup(splitAddressNote(c.notes).note).toLowerCase().replace(/ё/g,'е');
  const phrases=raw.split(/[\n;!]|(?<!\d)[.,]|[.,](?!\d)|\s+(?:но|зато|а)\s+/u)
    .map(x=>x.replace(/\s+/g,' ').replace(/:\s+(?!\d)|\s+[—–-]\s+/g,' ').trim()).filter(Boolean);
  const changes=[],uncertain=[];
  function suggest(label,key,value,excerpt) {
    changes.push({label,key,value,excerpt:excerpt.slice(0,160)});
  }
  for(const k of categoryFields(c.category)){
    if(c.facilityStatus?.[k]!=='unknown')continue;
    const matches=phrases.filter(t=>words[k].test(t));
    if(!matches.length)continue;
    const signs=new Set(matches.map(t=>{
      if(maybe.test(t)||t.length>140)return '?';
      const no=neg.test(t), ok=yes.test(t)||/душ платный|туалет платный|питьевая вода|можно набрать воду/.test(t);
      if(no&&ok||/не только|нет проблем|не дают|не пуст|не дают|нет доступа|не для|не доступ|не было|кроме|только для|без оплаты|не питьевая|не бесплат/.test(t))return '?';
      return no?'no':ok?'yes':'?';
    }));
    if(signs.size===1&&!signs.has('?'))suggest(k,'facility-'+k,[...signs][0],matches[0]);
    else uncertain.push(k);
  }
  if(isLoading(c.category)&&c.referenceRequired==='unknown'){
    const refs=phrases.filter(t=>/реф(?:еренс)?(?:а| номер|-номер)?(?:\s|$)/.test(t));
    const states=new Set(refs.map(t=>maybe.test(t)?'?':/без реф(?:еренс)?а не (?:за|вы)груз|нужен реф|обязателен реф|референс обязателен/.test(t)&&!t.includes('не нужен')?'yes':/не нужен реф|референс не нужен|без референса можно/.test(t)?'no':'?'));
    if(refs.length&&states.size===1&&!states.has('?'))suggest('Референс','referenceRequired',[...states][0],refs[0]);
    else if(refs.length)uncertain.push('Референс');
  }
  if(isParking(c.category)&&c.parkingFeeMode==='Неизвестно'){
    const fees=phrases.filter(t=>/стоянк[аи]|парковк[аи]|parking/.test(t));
    if(fees.length===1&&!maybe.test(fees[0])&&!/душ|туалет|магазин|покупк|если|кроме|после|первые|не плат|не бесплат|бесплатн.*\d/.test(fees[0])){
      const t=fees[0], price=t.match(/(?:стоянка|парковка|parking)(?: платная| стоит)?\s+(\d{1,6}(?:[.,]\d{1,2})?)\s*(€|евро|eur|pln|злотых|zł|czk|usd|gbp|byn|huf|ron|bgn|uah|chf|dkk|sek|nok)(?!\p{L})/u);
      if(price){
        const currency=/€|евро/.test(price[2])?'EUR':/злотых|zł/.test(price[2])?'PLN':price[2].toUpperCase();
        suggest('Парковка','fee',['Платно',price[1].replace(',','.'),currency],t);
      }else if(/(?:стоянка|парковка) бесплатная|бесплатная (?:стоянка|парковка)/.test(t))suggest('Парковка','fee',['Бесплатно','','EUR'],t);
      else if(/(?:стоянка|парковка) платная|(?:^| )платная (?:стоянка|парковка)/.test(t))suggest('Парковка','fee',['Платно','','EUR'],t);
    }
  }
  if(hasHours(c.category)&&!c.opens&&!c.closes){
    const periods=phrases.filter(t=>/работ|график|открыт|прием|выгрузка|загрузка/.test(t)&&/\d/.test(t));
    if(periods.length===1&&!maybe.test(periods[0])&&!/перерыв|выходн|обед|кроме|по будням/.test(periods[0])){
      const hours=[...periods[0].matchAll(/(?:^|\s)([01]?\d|2[0-3]):([0-5]\d)\s*(?:до|[-–—])\s*([01]?\d|2[0-3]):([0-5]\d)(?!\d)/g)];
      if(hours.length===1){
        const [,h,m,h2,m2]=hours[0];
        suggest('Часы','hours',[h.padStart(2,'0')+':'+m,h2.padStart(2,'0')+':'+m2],periods[0]);
      }
    }
  }
  return {changes,uncertain};
}
export function applySuggestions(c,changes){
  const next=structuredClone(c);
  for(const {key,value} of changes){
    if(key==='fee')[next.parkingFeeMode,next.parkingAmount,next.parkingCurrency]=value;
    else if(key==='hours')[next.opens,next.closes]=value;
    else if(key==='referenceRequired')next.referenceRequired=value;
    else next.facilityStatus[key.slice(9)]=value;
  }
  return next;
}
export function showSuggestion({label,key,value}){
  return label+' · '+(Array.isArray(value)?(key==='hours'?value.join('–'):value.slice(0,value[1]?3:1).join(' ')):key==='referenceRequired'?(value==='yes'?'Нужен':'Не нужен'):TRI_LABEL[value]);
}
const layerName=k=>LAYERS.find(l=>l.name===k)?.title||k;
export function mapDescription(p){
  const c=p.content,{address:a,note}=splitAddressNote(c.notes);
  const lines=[layerName(c.category),addressText(a)?'Адрес: '+addressText(a):'Адрес не указан'];
  if(addressText(a)&&a.status!=='Подтверждён')lines.push('Адрес требует проверки');
  lines.push('Координаты: '+formatCoordinates(c));
  if(isParking(c.category))lines.push('Парковка: '+c.parkingFeeMode+(c.parkingAmount?' · '+c.parkingAmount+' '+c.parkingCurrency:''));
  if(hasHours(c.category))lines.push('Часы работы: '+(c.opens||'…')+'–'+(c.closes||'…'));
  for(const k of categoryFields(c.category))lines.push(k+': '+TRI_LABEL[c.facilityStatus[k]]);
  if(isLoading(c.category))lines.push('Референс: '+({yes:'Нужен',no:'Не нужен',unknown:'Неизвестно'}[c.referenceRequired]));
  const text=clearNoteMarkup(note).trim();
  if(text)lines.push('','Примечание:',text);
  lines.push('','Palm Maps · ID '+p.id+' · версия '+p.version);
  return lines.join('\n');
}
function validate(points){
  const ids=new Set();
  for(const p of points){
    const {lat,lng,category}=p.content;
    if(!p.id||ids.has(p.id)||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||!LAYERS.some(l=>l.name===category))throw Error('Проверьте ID, координаты и слой точек.');
    ids.add(p.id);
  }
}
function csvCell(s){return '"'+String(s??'').replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"'}
export function mapsCSV(points){
  validate(points);
  if(!points.length||points.length>1999)throw Error('Для одного файла нужен слой от 1 до 1 999 точек.');
  const head=['ID','Версия','Название','Широта','Долгота','Слой','Страна','Город','Улица','Дом','Индекс','Адрес','Статус адреса','Парковка','Стоимость','Валюта',...FACILITIES,'Открытие','Закрытие','Референс','Примечание','Фото','Описание'];
  const rows=points.map(p=>{
    const c=p.content,{address:a,note}=splitAddressNote(c.notes);
    return [csvCell(p.id),p.version,csvCell(c.name),c.lat,c.lng,...[layerName(c.category),a.country,a.city,a.street,a.house,a.postcode,addressText(a),a.status,isParking(c.category)?c.parkingFeeMode:'',c.parkingAmount,c.parkingAmount?c.parkingCurrency:'',
      ...FACILITIES.map(k=>categoryFields(c.category).includes(k)?TRI_LABEL[c.facilityStatus[k]]:''),c.opens,c.closes,isLoading(c.category)?({yes:'Да',no:'Нет',unknown:'Неизвестно'}[c.referenceRequired]):'',clearNoteMarkup(note),notePhotoURLs(note).join('\n'),mapDescription(p)].map(csvCell)].join(',');
  });
  return '\ufeff'+[head.join(','),...rows].join('\r\n');
}
const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[<>&"']/g,x=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[x]));
export function mapsKML(points){
  validate(points);
  const body=LAYERS.map(l=>{
    const rows=points.filter(p=>p.content.category===l.name);
    if(!rows.length)return '';
    return '<Folder><name>'+xml(layerName(l.name))+'</name>'+rows.map(p=>{
      const c=p.content,{address,note}=splitAddressNote(c.notes);
      const html=xml(mapDescription(p)).replace(/\n/g,'<br/>')+notePhotoURLs(note).map(u=>'<br/><img src="'+xml(u)+'" width="300"/>').join('');
      return '<Placemark id="mp_'+xml(p.id)+'"><name>'+xml(c.name)+'</name><description>'+xml(html)+'</description>'+
        (addressText(address)?'<address>'+xml(addressText(address))+'</address>':'')+
        '<ExtendedData><Data name="ID"><value>'+xml(p.id)+'</value></Data><Data name="Версия"><value>'+xml(p.version)+'</value></Data></ExtendedData>'+
        '<Point><coordinates>'+c.lng+','+c.lat+',0</coordinates></Point></Placemark>';
    }).join('')+'</Folder>';
  }).join('');
  const file='<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>Palm Maps</name>'+body+'</Document></kml>';
  if(new TextEncoder().encode(file).length>5000000)throw Error('KML больше 5 МБ. Выгрузите слои отдельно в CSV.');
  return file;
}
