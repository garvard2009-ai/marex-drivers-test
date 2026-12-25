export const LAYERS=[
 ['Парковки','🅿','#2563eb'],['Парковки Jenty','🅿','#7c3aed'],['Выгрузка','↓','#ea580c'],['Загрузка рефрижераторы','❄','#0891b2'],['Загрузка тент','↑','#16a34a'],['Таможня','▣','#b45309'],['Покупки','🛒','#db2777'],['Промзоны','▤','#64748b'],['E100','⛽','#dc2626']
].map(([name,icon,color])=>({name,icon,color}));
export const LAYER_NAMES=LAYERS.map(x=>x.name);
export const FACILITIES=['Туалет','Душ','Вода','Стирка','Wi-Fi'];
export const TRI=['unknown','yes','no'];
export const TRI_LABEL={unknown:'Неизвестно',yes:'Есть',no:'Нет'};
export const FEE_MODES=['Неизвестно','Бесплатно','Платно'];
export const CURRENCIES=['EUR','PLN','BYN','CZK','HUF','RON','BGN','UAH','GBP','CHF','DKK','SEK','NOK','USD'];
export const RADII=[5,10,25,50,100];
export const PERMISSIONS=['users','moderate','transfer'];
export const ROLE_LABEL={owner:'Владелец',admin:'Администратор',contributor:'Водитель',viewer:'Только просмотр',blocked:'Заблокирован'};
export const emptyPerm=()=>({users:false,moderate:false,transfer:false});
export function rights(member){const role=member?.role;return {active:['owner','admin','contributor','viewer'].includes(role),owner:role==='owner',manager:['owner','admin'].includes(role),write:['owner','admin','contributor'].includes(role),users:role==='owner'||role==='admin'&&member.permissions?.users===true,moderate:role==='owner'||role==='admin'&&member.permissions?.moderate===true,transfer:role==='owner'||role==='admin'&&member.permissions?.transfer===true};}
export const isParking=c=>['Парковки','Парковки Jenty'].includes(c);
export const isLoading=c=>['Выгрузка','Загрузка рефрижераторы','Загрузка тент'].includes(c);
export const hasHours=c=>isLoading(c)||c==='Таможня';
export const categoryFields=c=>isParking(c)?FACILITIES:hasHours(c)?['Душ','Туалет']:[];
export const defaultFacilities=()=>Object.fromEntries(FACILITIES.map(k=>[k,'unknown']));
export const id=()=>crypto.randomUUID?.().replaceAll('-','')||Date.now().toString(36)+Math.random().toString(36).slice(2);
export const now=()=>new Date().toISOString();
export const emailKey=s=>String(s??'').trim().toLowerCase();
export const validEmail=s=>s.length<=254&&/^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(s);
export const validId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,200}$/.test(s);
export function validCoordinates(lat,lng){return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180}
const decimal=s=>String(s??'').trim()!==''&&/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(String(s).trim())?Number(s):NaN;
export function parseCoordinates(s){const parts=String(s??'').trim().split(/\s*,\s*/);if(parts.length!==2)throw Error('Введите координаты в формате 52.2297, 21.0122');const lat=decimal(parts[0]),lng=decimal(parts[1]);if(!validCoordinates(lat,lng))throw Error('Координаты вне диапазона (широта ±90, долгота ±180)');return {lat,lng}}
export const formatCoordinates=p=>p.lat+', '+p.lng;
export function distance(a,b){const r=x=>x*Math.PI/180,dl=r(b.lat-a.lat),dg=r(b.lng-a.lng);const z=Math.sin(dl/2)**2+Math.cos(r(a.lat))*Math.cos(r(b.lat))*Math.sin(dg/2)**2;return 6371*2*Math.atan2(Math.sqrt(z),Math.sqrt(Math.max(0,1-z)))}
export function normalizeCategory(c){return LAYER_NAMES.includes(c)?c:String(c??'').trim().replace(/\s+/g,' ')==='Парковки Jenty'?'Парковки Jenty':null}
export function normalizeContent(input,{imported=false}={}){
 const name=String(input.name??'').trim(),category=normalizeCategory(input.category),lat=decimal(input.lat),lng=decimal(input.lng);
 if(!name||name.length>160)throw Error('Введите название (до 160 символов)');if(!category)throw Error('Неизвестный слой');if(!validCoordinates(lat,lng))throw Error('Проверьте координаты');
 const notes=String(input.notes??'');if(notes.length>200000)throw Error('Примечание слишком длинное для базы (до 200 000 символов)');
 const facilityStatus=defaultFacilities();for(const k of categoryFields(category)){const x=input.facilityStatus?.[k];facilityStatus[k]=TRI.includes(x)?x:(Array.isArray(input.facilities)&&input.facilities.includes(k)?'yes':'unknown')}
 const parkingFeeMode=isParking(category)&&FEE_MODES.includes(input.parkingFeeMode)?input.parkingFeeMode:'Неизвестно',parkingAmount=parkingFeeMode==='Платно'?String(input.parkingAmount??'').trim().replace(',','.'):'';
 if(parkingAmount&&!/^\d{1,8}(?:\.\d{1,2})?$/.test(parkingAmount))throw Error('Проверьте стоимость парковки');
 const parkingCurrency=CURRENCIES.includes(input.parkingCurrency)?input.parkingCurrency:'EUR',time=x=>/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x??''))?String(x):'';
 return {name,category,lat,lng,notes,facilityStatus,parkingFeeMode,parkingAmount,parkingCurrency,opens:hasHours(category)?time(input.opens):'',closes:hasHours(category)?time(input.closes):'',referenceRequired:isLoading(category)&&TRI.includes(input.referenceRequired)?input.referenceRequired:'unknown'};
}
export const CONTENT_KEYS=['name','category','lat','lng','notes','facilityStatus','parkingFeeMode','parkingAmount','parkingCurrency','opens','closes','referenceRequired'];
export const toContent=p=>normalizeContent(p.content??p);
export const contentEquals=(a,b)=>JSON.stringify(toContent(a))===JSON.stringify(toContent(b));
export function normalizeSource(s={},p={}){
 const meta={...(s.meta??p.sourceMeta??{})};const result={id:String(s.id??p.sourceId??meta.originalId??''),layer:String(s.layer??p.sourceLayer??p.category??''),originalText:String(s.originalText??p.originalText??p.notes??''),meta,legacy:s.legacy??p.legacy??Object.fromEntries(['hoursMode','truckAccess','loadingMethod','registrationMode','entryOrder','cmrRequired','rampAvailable','selfUnload','queue','requiredDocs','parkingPeriod','showerFeeMode','showerAmount','showerCurrency','toiletFeeMode','toiletAmount','toiletCurrency','voucherAmount','voucherCurrency','payments','checkDate','waiting','access'].filter(k=>p[k]!==undefined).map(k=>[k,p[k]]))};
 if(result.id.length>200||result.layer.length>400||result.originalText.length>200000||new TextEncoder().encode(JSON.stringify(result)).length>700000)throw Error('Исходные метаданные слишком велики: запись не обрезается');
 return result;
}
export function normalizePoint(p){const content=toContent(p);return {id:String(p.id??''),content,version:Number(p.version??1),authorUid:String(p.authorUid??''),authorEmail:String(p.authorEmail??''),authorName:String(p.authorName??p.author??'Импорт'),createdAt:p.createdAt??'',updatedByUid:String(p.updatedByUid??''),updatedByName:String(p.updatedByName??p.updatedBy??''),updatedAt:p.updatedAt??'',imported:p.imported===true||Boolean(p.sourceId),source:normalizeSource(p.source,p),lastEventId:String(p.lastEventId??'')}}
export function blankContent(category='Парковки',pos){return {name:'',category,lat:pos?.lat??'',lng:pos?.lng??'',facilityStatus:defaultFacilities(),notes:'',parkingFeeMode:'Неизвестно',parkingAmount:'',parkingCurrency:'EUR',opens:'',closes:'',referenceRequired:'unknown'}}
export function filterPoints(points,{pos=null,radius=null,layer='',query='',facility=''}={}){const q=query.trim().toLocaleLowerCase('ru');return points.flatMap(p=>{const c=p.content,d=pos?distance(pos,c):null;if(layer&&c.category!==layer||q&&!([c.name,c.notes].join('\n').toLocaleLowerCase('ru').includes(q))||facility&&c.facilityStatus[facility]!=='yes'||d!==null&&radius!==null&&d>radius)return [];return [{p,d}] }).sort((a,b)=>pos?a.d-b.d:a.p.content.name.localeCompare(b.p.content.name,'ru'))}
export function description(c,{coordinates=false}={}){const out=[c.name];if(coordinates)out.push(formatCoordinates(c));out.push(c.category);if(isParking(c.category))out.push('Парковка: '+c.parkingFeeMode.toLowerCase()+(c.parkingAmount?' · '+c.parkingAmount+' '+c.parkingCurrency:''));if(hasHours(c.category))out.push('Время работы: '+(c.opens||'—')+'–'+(c.closes||'—'));for(const k of categoryFields(c.category))out.push(k+': '+TRI_LABEL[c.facilityStatus[k]].toLowerCase());if(isLoading(c.category))out.push('Референс-номер: '+({yes:'нужен',no:'не нужен',unknown:'неизвестно'}[c.referenceRequired]));if(c.notes)out.push('Примечание: '+c.notes);return out.join('\n')}
export function diffContent(a,b){const labels={name:'Название',category:'Слой',lat:'Широта',lng:'Долгота',notes:'Примечание',parkingFeeMode:'Парковка',parkingAmount:'Стоимость',parkingCurrency:'Валюта',opens:'Начало работы',closes:'Конец работы',referenceRequired:'Референс-номер'};const out=[];for(const k of CONTENT_KEYS){if(k==='facilityStatus'){for(const f of FACILITIES){const x=a?.facilityStatus?.[f]??'unknown',y=b?.facilityStatus?.[f]??'unknown';if(x!==y)out.push({label:f,before:TRI_LABEL[x],after:TRI_LABEL[y]})}}else if(a?.[k]!==b?.[k])out.push({label:labels[k],before:k==='referenceRequired'?TRI_LABEL[a?.[k]]:a?.[k],after:k==='referenceRequired'?TRI_LABEL[b?.[k]]:b?.[k]})}return out}
export function statistics(requests,points,history=[]){const m=new Map();const get=(uid,name,email)=>{const k=email||uid||'unknown';if(!m.has(k))m.set(k,{uid,name:name||email||'Неизвестный',email,added:0,newPending:0,newApproved:0,newRejected:0,edits:0,editApproved:0,editPending:0,editRejected:0,direct:0,decisions:0});return m.get(k)};for(const r of requests){const s=get(r.authorUid,r.authorName,r.authorEmail);if(r.kind==='new'){s.added++;s[{pending:'newPending',approved:'newApproved',rejected:'newRejected'}[r.status]]++}else {s.edits++;s[{pending:'editPending',approved:'editApproved',rejected:'editRejected'}[r.status]]++}}for(const h of history){if(h.kind==='create'){const s=get(h.actorUid,h.actorName,h.actorEmail);s.direct++;s.added++;s.newApproved++}if(['approve','reject'].includes(h.kind))get(h.actorUid,h.actorName,h.actorEmail).decisions++}return{imported:points.filter(p=>p.imported).length,people:[...m.values()].sort((a,b)=>b.added-a.added||b.edits-a.edits)}}
export function makeBackup(points,unlocated=[]){return JSON.stringify({format:'marex-map-backup',version:2,createdAt:now(),points,unlocated},null,2)}
const xml=x=>String(x??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]));
const ext=(k,v)=>'<Data name="'+xml(k)+'"><value>'+xml(v)+'</value></Data>';
const serial=p=>JSON.stringify({id:p.id,content:p.content,version:p.version,authorUid:p.authorUid,authorEmail:p.authorEmail,authorName:p.authorName,createdAt:p.createdAt,updatedByUid:p.updatedByUid,updatedByName:p.updatedByName,updatedAt:p.updatedAt,imported:p.imported,source:p.source,lastEventId:p.lastEventId});
export function makeKML(points){return '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>MAREX — экспорт</name>'+LAYERS.map(l=>'<Folder><name>'+xml(l.name)+'</name>'+points.filter(p=>p.content.category===l.name).map(p=>'<Placemark id="p_'+xml(p.id)+'"><name>'+xml(p.content.name)+'</name><description>'+xml(description(p.content,{coordinates:true})+'\n\n[MAREX v2]\n'+JSON.stringify(p.content)+'\n[/MAREX v2]')+'</description><ExtendedData>'+ext('marex.v2',serial(p))+ext('sourceId',p.source.id)+ext('sourceLayer',p.source.layer)+'</ExtendedData><Point><coordinates>'+p.content.lng+','+p.content.lat+',0</coordinates></Point></Placemark>').join('')+'</Folder>').join('')+'</Document></kml>'}
function direct(el,n){return Array.from(el?.children??el?.childNodes??[]).find(x=>x.nodeType===1&&x.localName===n)}
function value(el,n){return direct(el,n)?.textContent??''}
function safeJson(s,def={}){try{return typeof s==='string'?JSON.parse(s):s??def}catch{return def}}
export function parseKML(s,Parser=DOMParser,Serializer=XMLSerializer){
 if(/<!DOCTYPE|<!ENTITY/i.test(s))throw Error('DTD / ENTITY в KML не поддерживаются');
 const doc=new Parser().parseFromString(s,'application/xml');if(doc.getElementsByTagNameNS('*','parsererror').length||doc.documentElement?.localName!=='kml')throw Error('Повреждённый или неверный KML');
 const serializer=new Serializer();const rows=[],unlocated=[];let ordinal=0;
 for(const pm of Array.from(doc.getElementsByTagNameNS('*','Placemark'))){
  ordinal++;const extData=Object.fromEntries(Array.from(pm.getElementsByTagNameNS('*','Data')).map(e=>[e.getAttribute('name'),value(e,'value')]));const rawCoordinates=pm.getElementsByTagNameNS('*','Point')[0]?.getElementsByTagNameNS('*','coordinates')[0]?.textContent?.trim()||'';
  const [lng,lat]=rawCoordinates.split(',');let sourceLayer='',category=null;for(let n=pm.parentElement??pm.parentNode;n&&n.nodeType===1;n=n.parentElement??n.parentNode){if(n.localName==='Folder'){const folder=value(n,'name').trim();if(!sourceLayer)sourceLayer=folder;if(!category)category=normalizeCategory(folder)}}if(extData['marex.v2']){try{const p=JSON.parse(extData['marex.v2']);rows.push(p);continue}catch{rows.push({_invalid:'Повреждённая запись MAREX v2',name:value(pm,'name'),category:category??sourceLayer});continue}}
  const rawXml=serializer.serializeToString(pm),originalText=value(pm,'description');const sourceId=extData.sourceId||pm.getAttribute('id')||'ordinal-'+ordinal;
  const sourceMeta={...safeJson(extData.sourceMeta),originalName:value(pm,'name'),originalCategory:sourceLayer,originalId:sourceId,sourceOrdinal:String(ordinal),coordinatesRaw:rawCoordinates,styleUrl:value(pm,'styleUrl'),extendedDataXml:direct(pm,'ExtendedData')?serializer.serializeToString(direct(pm,'ExtendedData')):'',kmlPlacemarkXml:rawXml};
  if(!rawCoordinates||!validCoordinates(decimal(lat),decimal(lng))){unlocated.push({name:value(pm,'name'),category:category??sourceLayer,sourceId,sourceLayer,originalText,sourceMeta});continue}
  let c={name:value(pm,'name').trim()||'Без названия',category:normalizeCategory(extData.category)||category||sourceLayer,lat,lng,notes:extData.notes??originalText,facilityStatus:safeJson(extData.facilityStatus),parkingFeeMode:extData.parkingFeeMode,parkingAmount:extData.parkingAmount,parkingCurrency:extData.parkingCurrency,opens:extData.opens,closes:extData.closes,referenceRequired:extData.referenceRequired};
  const match=originalText.match(/\[MAREX v[12]\]\s*([\s\S]*?)\s*\[\/MAREX v[12]\]/);if(match){const parsed=safeJson(match[1],null);if(parsed&&typeof parsed==='object')c={...c,...parsed,lat,lng}}
  rows.push({...c,id:extData.id??'',sourceId,sourceLayer:extData.sourceLayer||sourceLayer||c.category,originalText:extData.originalText??originalText,sourceMeta,author:extData.author,createdAt:extData.createdAt,updatedBy:extData.updatedBy,updatedAt:extData.updatedAt,legacy:Object.fromEntries(Object.entries(extData).filter(([k])=>!['sourceId','sourceLayer','sourceMeta','id','notes','originalText','facilityStatus'].includes(k)))});
 }
 return {rows,unlocated};
}
export function parseCSV(s){s=s.replace(/^\ufeff/,'');let rows=[],r=[],v='',q=false;for(let i=0;i<s.length;i++){const c=s[i];if(c==='"'){if(q&&s[i+1]==='"'){v+='"';i++}else q=!q}else if(c===','&&!q){r.push(v);v=''}else if((c==='\n'||c==='\r')&&!q){if(c==='\r'&&s[i+1]==='\n')i++;r.push(v);if(r.some(Boolean))rows.push(r);r=[];v=''}else v+=c}if(q)throw Error('Незакрытые кавычки CSV');r.push(v);if(r.some(Boolean))rows.push(r);const h=rows.shift()?.map(x=>x.trim())??[];if(!['name','category','lat','lng'].every(x=>h.includes(x)))throw Error('CSV должен содержать name,category,lat,lng');return rows.map(r=>Object.fromEntries(h.map((k,i)=>[k,['facilityStatus','sourceMeta','legacy'].includes(k)?safeJson(r[i]):r[i]??''])))}
export function parseImport(text,fileName){if(fileName.endsWith('.kml'))return parseKML(text);if(fileName.endsWith('.csv'))return{rows:parseCSV(text),unlocated:[]};if(fileName.endsWith('.json')){const b=JSON.parse(text);if(!['marex-map-backup','marex-map-demo'].includes(b.format)||![1,2].includes(b.version)||!Array.isArray(b.points))throw Error('Неверный формат резервной копии');return{rows:b.points,unlocated:Array.isArray(b.unlocated)?b.unlocated:[]}}throw Error('Выберите KML, JSON или CSV (для KMZ извлеките doc.kml)')}
const coordkey=p=>JSON.stringify([p.content.category,p.content.name.trim().toLowerCase(),p.content.lat.toFixed(7),p.content.lng.toFixed(7)]);
const srckey=p=>p.source.id?JSON.stringify([p.source.layer||p.content.category,p.source.id]):'';
export async function stableImportId(p){if(validId(p.id))return p.id;let k=srckey(p)||coordkey(p);const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(k));return 'imp_'+Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')}
export async function prepareImport(raw,existing){const byId=new Map(existing.map(p=>[p.id,p])),bySource=new Map(existing.filter(srckey).map(p=>[srckey(p),p])),byCoord=new Map(existing.map(p=>[coordkey(p),p]));const summary={},next=[],invalid=[],duplicates=[],conflicts=[];for(const r of raw){let layer=normalizeCategory(r.content?.category??r.category)||'Неизвестный слой';const count=summary[layer]??={new:0,duplicate:0,invalid:0,conflict:0};try{if(r._invalid)throw Error(r._invalid);const p=normalizePoint(r);p.id=await stableImportId(p);const prior=byId.get(p.id)||bySource.get(srckey(p))||(!srckey(p)?byCoord.get(coordkey(p)):null);if(prior){const same=contentEquals(prior,p);count[same?'duplicate':'conflict']++;(same?duplicates:conflicts).push({name:p.content.name,id:p.id,layer});continue}count.new++;next.push(p);byId.set(p.id,p);if(srckey(p))bySource.set(srckey(p),p);byCoord.set(coordkey(p),p)}catch(e){count.invalid++;invalid.push({name:String(r?.content?.name??r?.name??'Без названия'),reason:e.message,layer})}}return{next,summary,invalid,duplicates,conflicts}}

// Temporary owner-only migration planning, entirely local/in-memory.
export const canonicalValue=x=>Array.isArray(x)?x.map(canonicalValue):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonicalValue(x[k])])):x;
export const canonical=x=>JSON.stringify(canonicalValue(x));
export async function digest(x){const h=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(x)));return Array.from(new Uint8Array(h),b=>b.toString(16).padStart(2,'0')).join('')}
export function exactTimestamp(t){return t&&typeof t.seconds==='number'&&typeof t.nanoseconds==='number'?{seconds:t.seconds,nanoseconds:t.nanoseconds}:null}
export function localCopy(x){if(x===null||x===undefined)return x;if(x?.toDate&&typeof x.toDate==='function')return x.toDate().toISOString();if(Array.isArray(x))return x.map(localCopy);if(typeof x==='object')return Object.fromEntries(Object.entries(x).map(([k,v])=>[k,localCopy(v)]));return x}
export function v1PointRow(docId,raw){const p=localCopy(raw);return {...p,id:docId,author:p.authorName,updatedBy:p.updatedByName,facilities:Object.entries(p.facilityStatus||{}).filter(([,v])=>v==='yes').map(([k])=>k),migrationV1Timestamps:{createdAt:exactTimestamp(raw.createdAt),updatedAt:exactTimestamp(raw.updatedAt)}}}
export function v1InviteRow(docId,raw){return {...localCopy(raw),id:docId,migrationV1Timestamps:{updatedAt:exactTimestamp(raw.updatedAt)}}}
export const sortedRows=rows=>[...rows].sort((a,b)=>a.id.localeCompare(b.id));
export async function v1Fingerprint(points,invites){return digest({points:sortedRows(points),invites:sortedRows(invites)})}
export function expectedV2(row){
 if(!validId(row.id))throw Error('Некорректный ID V1');
 const p=normalizePoint(row),old=p.source.meta||{};
 const source=normalizeSource({...p.source,meta:{...old,
  originalCreatedAt:old.originalCreatedAt??p.createdAt,originalAuthor:old.originalAuthor??p.authorName,
  originalUpdatedAt:old.originalUpdatedAt??p.updatedAt,originalUpdatedBy:old.originalUpdatedBy??p.updatedByName,
  originalDocId:old.originalDocId??p.id,originalVersion:old.originalVersion??p.version,
  originalAuthorUid:old.originalAuthorUid??p.authorUid,originalAuthorEmail:old.originalAuthorEmail??p.authorEmail,
  originalUpdatedByUid:old.originalUpdatedByUid??p.updatedByUid,
  // Preserve actual latest V1 author/time separately, even if sourceMeta already contains historical values.
  migrationV1:{docId:p.id,authorUid:p.authorUid,authorName:p.authorName,createdAt:p.createdAt,
   updatedByUid:p.updatedByUid,updatedByName:p.updatedByName,updatedAt:p.updatedAt,exact:row.migrationV1Timestamps??null}
 }});
 if(new TextEncoder().encode(JSON.stringify({content:p.content,source})).length>850000)throw Error('Документ превышает безопасный размер Firestore');
 return{id:p.id,content:p.content,source,imported:true,version:1}
}
const sourceKey=p=>p.source?.id?canonical([p.source.layer||p.content?.category,p.source.id]):'';
export const sameV2Point=(actual,expected)=>actual&&actual.imported===true&&actual.version===1&&canonical(actual.content)===canonical(expected.content)&&canonical(actual.source)===canonical(expected.source);
export async function planV2Migration({v1Points,v1Invites,v2Points,v2Invites,unlocated=[],v2Unlocated=[]}){
 const plan={pointNew:[],pointSame:[],inviteNew:[],inviteSame:[],unlocatedNew:[],unlocatedSame:[],invalid:[],conflicts:[],extras:{points:[],invites:[],unlocated:[]},layers:{},expectedPoints:[],expectedInvites:[],expectedUnlocated:[]};
 const v1Ids=new Set(v1Points.map(p=>p.id)),seenIds=new Set(),existingById=new Map(v2Points.map(p=>[p.id,p])),existingBySource=new Map();
 for(const p of v2Points){const k=sourceKey(p);if(k){if(!existingBySource.has(k))existingBySource.set(k,[]);existingBySource.get(k).push(p)}if(!v1Ids.has(p.id))plan.extras.points.push(p.id)}
 for(const row of sortedRows(v1Points)){try{if(seenIds.has(row.id))throw Error('Повтор ID V1');seenIds.add(row.id);const p=expectedV2(row);plan.expectedPoints.push(p);const l=plan.layers[p.content.category]??={total:0,new:0,identical:0,conflict:0};l.total++;const old=existingById.get(p.id),foreign=(existingBySource.get(sourceKey(p))||[]).find(x=>x.id!==p.id&&!v1Ids.has(x.id));
  if(foreign||old&&!sameV2Point(old,p)){l.conflict++;plan.conflicts.push({type:'point',id:p.id,reason:foreign?'Такой источник существует под другим V2 ID':'V2 запись отличается от ожидаемой'});continue}
  if(old){l.identical++;plan.pointSame.push(p)}else{l.new++;plan.pointNew.push(p)}
 }catch(e){plan.invalid.push({type:'point',id:row.id,reason:e.message})}}
 const ivIds=new Set(v1Invites.map(x=>emailKey(x.email))),ivSeen=new Set(),ivMap=new Map(v2Invites.map(x=>[x.email,x]));
 for(const old of v2Invites)if(!ivIds.has(old.email))plan.extras.invites.push(old.email);
 for(const row of v1Invites){try{const email=emailKey(row.email);if(!validEmail(email)||email!==row.id||ivSeen.has(email)||!['admin','contributor','viewer','blocked'].includes(row.role))throw Error('Некорректная запись доступа V1');ivSeen.add(email);const expected={email,role:row.role,permissions:emptyPerm()};plan.expectedInvites.push(expected);const old=ivMap.get(email);if(old){if(old.role===expected.role&&canonical(old.permissions)===canonical(expected.permissions))plan.inviteSame.push(expected);else plan.conflicts.push({type:'invite',id:email,reason:'Существующая V2 роль или разрешения отличаются; не перезаписываю'})}else plan.inviteNew.push(expected)
 }catch(e){plan.invalid.push({type:'invite',id:row.id,reason:e.message})}}
 const seenUnlocated=new Set(),existingUnlocated=new Map(v2Unlocated.map(x=>[canonical(x.raw),x.id]));
 for(const raw of unlocated){try{if(!raw||Array.isArray(raw)||typeof raw!=='object'||new TextEncoder().encode(JSON.stringify(raw)).length>700000)throw Error('Недопустимая запись без GPS');const k=canonical(raw);if(seenUnlocated.has(k))throw Error('Повтор безкоординатной записи');seenUnlocated.add(k);const expected={id:'u_'+await digest(raw),raw};plan.expectedUnlocated.push(expected);if(existingUnlocated.has(k))plan.unlocatedSame.push(expected);else if(v2Unlocated.some(x=>x.id===expected.id))plan.conflicts.push({type:'unlocated',id:expected.id,reason:'Конфликт ID записи без GPS'});else plan.unlocatedNew.push(expected)
 }catch(e){plan.invalid.push({type:'unlocated',id:'',reason:e.message})}}
 for(const x of v2Unlocated)if(!seenUnlocated.has(canonical(x.raw)))plan.extras.unlocated.push(x.id);
 return plan
}
export function parseUnlocatedFile(text,name){if(/\.kml$/i.test(name))return parseKML(text).unlocated;if(/\.json$/i.test(name)){const x=JSON.parse(text);return Array.isArray(x)?x:Array.isArray(x.unlocated)?x.unlocated:(()=>{throw Error('JSON должен содержать массив unlocated')})()}throw Error('Выберите исходный doc.kml (из KMZ) или JSON с массивом unlocated')}
export const migrationSafe=p=>p.invalid.length===0&&p.conflicts.length===0&&Object.values(p.extras).every(x=>x.length===0);
export function v1Backup(points,invites,fingerprint,unlocated=[]){return JSON.stringify({format:'marex-map-backup',version:1,createdAt:now(),migrationFingerprint:fingerprint,points:sortedRows(points),invites:sortedRows(invites),unlocated},null,2)}
