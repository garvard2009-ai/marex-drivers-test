import {unpack,schemeSummary} from './scheme.js?v=23';
import {normalizeAnswers,questions,display,answer} from './fields.js?v=24';
export const LAYERS = [
  ['Парковки', '🅿', '#2563eb'],
  ['Парковки Jenty', '🅿', '#7c3aed'],
  ['Выгрузка', '↓', '#ea580c'],
  ['Загрузка рефрижераторы', '❄', '#0891b2'],
  ['Загрузка тент', '↑', '#16a34a'],
  ['Таможня', '▣', '#b45309'],
  ['Покупки', '🛒', '#db2777'],
  ['Промзоны', '▤', '#64748b'],
  ['E100', '⛽', '#dc2626'],
].map(([name, icon, color]) => ({ name, icon, color }));
export const LAYER_NAMES = LAYERS.map((x) => x.name);
export const FACILITIES = ['Туалет', 'Душ', 'Вода', 'Стирка', 'Wi-Fi'];
export const TRI = ['unknown', 'yes', 'no'];
export const TRI_LABEL = { unknown: 'Неизвестно', yes: 'Есть', no: 'Нет' };
export const FEE_MODES = ['Неизвестно', 'Бесплатно', 'Платно'];
export const CURRENCIES = [
  'EUR',
  'PLN',
  'BYN',
  'CZK',
  'HUF',
  'RON',
  'BGN',
  'UAH',
  'GBP',
  'CHF',
  'DKK',
  'SEK',
  'NOK',
  'USD',
];
export const RADII = [5, 10, 25, 50, 100];
export const PERMISSIONS = ['users', 'moderate', 'transfer'];
export const ROLE_LABEL = {
  owner: 'Суперадминистратор',
  admin: 'Администратор',
  contributor: 'Водитель',
  viewer: 'Только просмотр',
  blocked: 'Заблокирован',
};
export const emptyPerm = () => ({ users: false, moderate: false, transfer: false });
export function rights(m) {
  const owner = m?.role === 'owner',
    admin = m?.role === 'admin',
    p = m?.permissions || {};
  const active = owner || (['admin', 'contributor', 'viewer'].includes(m?.role) && !(p.until > Date.now()));
  const can = (k) => owner || (active && admin && p[k] === true);
  const add = owner || (active && (p.add ?? (admin || m.role === 'contributor'))),
    edit = owner || (active && (p.edit ?? (admin || m.role === 'contributor')));
  return {
    owner,
    active,
    add,
    edit,
    write: add || edit,
    manager: owner || (admin && active),
    users: can('users'),
    moderate: can('moderate'),
    transfer: can('transfer'),
    remove: can('remove'),
    publish: can('publish'),
    stats: owner || (active && admin && (p.stats ?? true)),
    copy: active && (owner || p.copy !== false),
    share: active && (owner || p.share !== false),
  };
}
const base = structuredClone(LAYERS);
export function applyLayers(entries) {
  const rows = entries || base.map((l) => ({ key: l.name, title: l.name }));
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    new Set(rows.map((r) => r.key)).size !== rows.length ||
    rows.some((r) => !r.key || typeof r.title !== 'string' || !r.title.trim())
  )
    throw Error('Проверьте список слоёв');
  LAYERS.splice(
    0,
    LAYERS.length,
    ...rows.map(({ key, title, image,icon,color,fields,rules,archived }) => ({
      ...(validImage(image,true)?{image}:{}),
      ...(base.find((l) => l.name === key) || { name: key, icon: '◆', color: '#386ddc' }),
      title,
      ...(typeof color==='string'&&/^#[a-fA-F0-9]{6}$/.test(color)?{color}:{}),
      ...(typeof icon==='string'&&icon&&!/[<>&"']/.test(icon)?{icon:icon.slice(0,8)}:{}),
      fields:Array.isArray(fields)?fields.filter(f=>f&&/^f_[a-zA-Z0-9_-]+$/.test(f.id)&&typeof f.title==='string'&&Array.isArray(f.options)):[],
      rules:rules||{},archived:archived===true,
    })),
  );
  LAYER_NAMES.splice(0, LAYER_NAMES.length, ...LAYERS.map((l) => l.name));
}

export const isParking = (c) => ['Парковки', 'Парковки Jenty'].includes(c);
export const isLoading = (c) => ['Выгрузка', 'Загрузка рефрижераторы', 'Загрузка тент'].includes(c);
// A full midnight-to-midnight cycle uses the existing pair of HH:mm fields.
export const allDay=c=>c?.opens==='00:00'&&c?.closes==='00:00';
export const hoursLabel=c=>allDay(c)?'Круглосуточно · 24/7':(c?.opens||'—')+'–'+(c?.closes||'—');
export const hasHours = (c) => isLoading(c) || c === 'Таможня';
export const categoryFields = (c) => (isParking(c) ? FACILITIES : hasHours(c) ? ['Душ', 'Туалет'] : []);
export const defaultFacilities = () => Object.fromEntries(FACILITIES.map((k) => [k, 'unknown']));
export const id = () =>
  crypto.randomUUID?.().replaceAll('-', '') || Date.now().toString(36) + Math.random().toString(36).slice(2);
export const now = () => new Date().toISOString();
export const emailKey = (s) =>
  String(s ?? '')
    .trim()
    .toLowerCase();
export const validEmail = (s) => s.length <= 254 && /^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(s);
export const validId = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(s);
export function validCoordinates(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}
const decimal = (s) =>
  String(s ?? '').trim() !== '' && /^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(String(s).trim()) ? Number(s) : NaN;
export function parseCoordinates(s) {
  const parts = String(s ?? '')
    .trim()
    .split(/\s*,\s*/);
  if (parts.length !== 2) throw Error('Введите координаты в формате 52.2297, 21.0122');
  const lat = decimal(parts[0]),
    lng = decimal(parts[1]);
  if (!validCoordinates(lat, lng)) throw Error('Координаты вне диапазона (широта ±90, долгота ±180)');
  return { lat, lng };
}
export const formatCoordinates = (p) => p.lat + ', ' + p.lng;
export function distance(a, b) {
  const r = (x) => (x * Math.PI) / 180,
    dl = r(b.lat - a.lat),
    dg = r(b.lng - a.lng);
  const z = Math.sin(dl / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dg / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(z), Math.sqrt(Math.max(0, 1 - z)));
}
export function normalizeCategory(c) {
  return LAYER_NAMES.includes(c)
    ? c
    : LAYERS.some((l) => l.title === c && c)
      ? LAYERS.find((l) => l.title === c).name
      : String(c ?? '')
            .trim()
            .replace(/\s+/g, ' ') === 'Парковки Jenty'
        ? 'Парковки Jenty'
        : null;
}
export function validImage(s,icon=false){
 return typeof s==='string'&&s.length<=(icon?16000:54000)&&
 (icon?/^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+=*$/:/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/).test(s);
}
export function normalizeContent(input, { imported = false } = {}) {
  const name = String(input.name ?? '').trim(),
    category = normalizeCategory(input.category),
    lat = decimal(input.lat),
    lng = decimal(input.lng);
  if (!name || name.length > 160) throw Error('Введите название (до 160 символов)');
  if (!category) throw Error('Неизвестный слой');
  if (!validCoordinates(lat, lng)) throw Error('Проверьте координаты');
  const notes = String(input.notes ?? '');
  if (notes.length > 200000) throw Error('Примечание слишком длинное для базы (до 200 000 символов)');
  if(input.photos!=null&&(!Array.isArray(input.photos)||input.photos.length>3||input.photos.some(x=>!validImage(x))))throw Error('Недопустимый формат фото');
  if(input.scheme!=null)unpack(input.scheme);
  const facilityStatus = defaultFacilities();
  for (const k of categoryFields(category)) {
    const x = input.facilityStatus?.[k];
    facilityStatus[k] = TRI.includes(x)
      ? x
      : Array.isArray(input.facilities) && input.facilities.includes(k)
        ? 'yes'
        : 'unknown';
  }
  const parkingFeeMode =
      isParking(category) && FEE_MODES.includes(input.parkingFeeMode) ? input.parkingFeeMode : 'Неизвестно',
    parkingAmount =
      parkingFeeMode === 'Платно'
        ? String(input.parkingAmount ?? '')
            .trim()
            .replace(',', '.')
        : '';
  if (parkingAmount && !/^\d{1,8}(?:\.\d{1,2})?$/.test(parkingAmount))
    throw Error('Проверьте стоимость парковки');
  const parkingCurrency = CURRENCIES.includes(input.parkingCurrency) ? input.parkingCurrency : 'EUR',
    time = (x) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x ?? '')) ? String(x) : '');
  return {
    ...(typeof input.checkedAt==='string'&&Number.isFinite(Date.parse(input.checkedAt))?{checkedAt:new Date(input.checkedAt).toISOString()}:{}),
    ...(input.scheme?{scheme:input.scheme}:{}),
    ...(input.photos?.length?{photos:[...input.photos]}:{}),
    ...(input.roadNew===true?{roadNew:true}:{}),
    ...(input.answers&&Object.keys(input.answers).length?{answers:normalizeAnswers(input.answers)}:{}),
    ...(Array.isArray(input.mutedFields)&&input.mutedFields.length?{mutedFields:input.mutedFields.filter(x=>typeof x==='string'&&x.length<100)}:{}),
    ...(input.taskMuted===true?{taskMuted:true}:{}),
    name,
    category,
    lat,
    lng,
    notes,
    facilityStatus,
    parkingFeeMode,
    parkingAmount,
    parkingCurrency,
    opens: hasHours(category) ? time(input.opens) : '',
    closes: hasHours(category) ? time(input.closes) : '',
    referenceRequired:
      isLoading(category) && TRI.includes(input.referenceRequired) ? input.referenceRequired : 'unknown',
  };
}
export const CONTENT_KEYS = [
  'name',
  'category',
  'lat',
  'lng',
  'notes',
  'facilityStatus',
  'parkingFeeMode',
  'parkingAmount',
  'parkingCurrency',
  'opens',
  'closes',
  'referenceRequired',
];
export const toContent = (p) => normalizeContent(p.content ?? p);
export const contentEquals = (a, b) => JSON.stringify(toContent(a)) === JSON.stringify(toContent(b));
export function normalizeSource(s = {}, p = {}) {
  const meta = { ...(s.meta ?? p.sourceMeta ?? {}) };
  const result = {
    id: String(s.id ?? p.sourceId ?? meta.originalId ?? ''),
    layer: String(s.layer ?? p.sourceLayer ?? p.category ?? ''),
    originalText: String(s.originalText ?? p.originalText ?? p.notes ?? ''),
    meta,
    legacy:
      s.legacy ??
      p.legacy ??
      Object.fromEntries(
        [
          'hoursMode',
          'truckAccess',
          'loadingMethod',
          'registrationMode',
          'entryOrder',
          'cmrRequired',
          'rampAvailable',
          'selfUnload',
          'queue',
          'requiredDocs',
          'parkingPeriod',
          'showerFeeMode',
          'showerAmount',
          'showerCurrency',
          'toiletFeeMode',
          'toiletAmount',
          'toiletCurrency',
          'voucherAmount',
          'voucherCurrency',
          'payments',
          'checkDate',
          'waiting',
          'access',
        ]
          .filter((k) => p[k] !== undefined)
          .map((k) => [k, p[k]]),
      ),
  };
  if (
    result.id.length > 200 ||
    result.layer.length > 400 ||
    result.originalText.length > 200000 ||
    new TextEncoder().encode(JSON.stringify(result)).length > 700000
  )
    throw Error('Исходные метаданные слишком велики: запись не обрезается');
  return result;
}
export function normalizePoint(p) {
  const content = toContent(p);
  return {
    id: String(p.id ?? ''),
    content,
    version: Number(p.version ?? 1),
    authorUid: String(p.authorUid ?? ''),
    authorEmail: String(p.authorEmail ?? ''),
    authorName: String(p.authorName ?? p.author ?? 'Импорт'),
    createdAt: p.createdAt ?? '',
    updatedByUid: String(p.updatedByUid ?? ''),
    updatedByName: String(p.updatedByName ?? p.updatedBy ?? ''),
    updatedAt: p.updatedAt ?? '',
    imported: p.imported === true || Boolean(p.sourceId),
    source: normalizeSource(p.source, p),
    lastEventId: String(p.lastEventId ?? ''),
  };
}
export function blankContent(category = 'Парковки', pos) {
  return {
    name: '',
    category,
    lat: pos?.lat ?? '',
    lng: pos?.lng ?? '',
    facilityStatus: defaultFacilities(),
    notes: '',
    parkingFeeMode: 'Неизвестно',
    parkingAmount: '',
    parkingCurrency: 'EUR',
    opens: '',
    closes: '',
    referenceRequired: 'unknown',
  };
}
export const ADDRESS_FIELDS = [
  ['country','Страна'],['city','Город'],['street','Улица'],['house','Дом'],['postcode','Индекс'],['formatted','Адрес строкой']
];
const ADDRESS_LABELS = [...ADDRESS_FIELDS,['status','Статус адреса'],['source','Источник адреса']];
const tidyAddress = v => String(v ?? '').replace(/[\r\n]/g,' ').trim().slice(0,350);
export function splitAddressNote(notes) {
  const raw = String(notes ?? ''), match = raw.match(/^Адрес \(MPoint\):\r?\n((?:[^\r\n]+\r?\n)+)\r?\n/);
  if (!match) return { address: {}, note: raw };
  const kv = {};
  for (const line of match[1].trimEnd().split(/\r?\n/)) {
    const pair = ADDRESS_LABELS.find(([,label]) => line.startsWith(label+': '));
    if (!pair) return {address:{},note:raw};
    kv[pair[0]]=tidyAddress(line.slice(pair[1].length+2));
  }
  return {address:kv,note:raw.slice(match[0].length)};
}
export function parseReadableAddress(raw) {
  const clean=clearNoteMarkup(raw),lines=clean.split(/\r?\n/),start=lines.findIndex(x=>x.trim()==='Адрес (MPoint):');
  if(start<0)return null;
  const a={};let end=start+1;
  for(;end<lines.length;end++){
    const line=lines[end].trim(),pair=ADDRESS_LABELS.find(([,label])=>line.startsWith(label+': '));
    if(!pair)break;
    a[pair[0]]=tidyAddress(line.slice(pair[1].length+2));
  }
  if(!addressText(a))return null;
  const notesStart=lines.findIndex((x,i)=>i>=end&&x.startsWith('Примечание:'));
  let note=notesStart>=0?([lines[notesStart].slice('Примечание:'.length).trimStart(),...lines.slice(notesStart+1)].join('\n')):[...lines.slice(0,start),...lines.slice(end)].join('\n');
  const photos=notePhotoURLs(raw);
  if(photos.length)note=photos.map(u=>'<img src="'+u.replace(/[&"<>]/g,c=>({'&':'&amp;','"':'&quot;','<':'&lt;','>':'&gt;'}[c]))+'" /><br/>').join('')+note;
  return {address:a,note};
}
export function addressText(a={}) {
  return [a.country,a.city,[a.street,a.house].filter(Boolean).join(' '),a.postcode].filter(Boolean).join(', ') || a.formatted || '';
}
export function composeAddressNote(address,note) {
  const a=Object.fromEntries(ADDRESS_LABELS.map(([key])=>[key,tidyAddress(address?.[key])]));
  const raw=String(note??'');
  if (!addressText(a)) return raw;
  return 'Адрес (MPoint):\n'+ADDRESS_LABELS.filter(([key])=>a[key]).map(([key,label])=>label+': '+a[key]).join('\n')+'\n\n'+raw;
}
export function clearNoteMarkup(input) {
  const raw=String(input??'');
  if (!/<\/?(?:img|br|div|p|span|b|strong|a|html|body|script|style|table|li|ul|ol|font|hr)\b/i.test(raw)) return raw;
  if (typeof document !== 'undefined') {
    const t=document.createElement('template'); t.innerHTML=raw;
    const out=[];
    const block=new Set(['BR','P','DIV','LI','TR','HR','H1','H2','H3','BLOCKQUOTE']);
    const skip=new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','MATH','TEMPLATE','NOSCRIPT']);
    function walk(node){
      if(node.nodeType===3){out.push(node.nodeValue);return;}
      if(node.nodeType!==1&&node.nodeType!==11)return;
      if(skip.has(node.tagName)||node.tagName==='IMG')return;
      if(block.has(node.tagName))out.push('\n');
      for(const c of node.childNodes)walk(c);
      if(block.has(node.tagName)&&node.tagName!=='BR')out.push('\n');
    }
    walk(t.content);
    return out.join('').replace(/[ \t]+\n/g,'\n').replace(/\n{3,}/g,'\n\n').trim();
  }
  return raw.replace(/<(script|style|iframe|object|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'')
    .replace(/<img\b[^>]*>/gi,'').replace(/<br\s*\/?\s*>|<\/?(?:p|div|li|tr|hr)\b[^>]*>/gi,'\n')
    .replace(/<[^>]+>/g,'').replace(/&nbsp;/gi,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&amp;/g,'&').replace(/\n{3,}/g,'\n\n').trim();
}
export function notePhotoURLs(input) {
  if(typeof document==='undefined')return [];
  const t=document.createElement('template'); t.innerHTML=String(input??'');
  return [...new Set([...t.content.querySelectorAll('img[src]')].map(img=>{
    try {
      const u=new URL(img.getAttribute('src'));
      if(u.protocol==='https:' && !u.username && !u.password &&
        (u.hostname==='mymaps.usercontent.google.com'||u.hostname==='googleusercontent.com'||u.hostname.endsWith('.googleusercontent.com')))return u.href;
    } catch {}
    return '';
  }).filter(Boolean))].slice(0,30);
}
export function filterPoints(
  points,
  { pos = null, radius = null, layer = '', query = '', facility = '' } = {},
) {
  const norm = (v) => v.toLowerCase().replaceAll('ł', 'l').normalize('NFD').replace(/\p{M}/gu, '');
  const q = norm(query).trim().split(/\s+/);
  return points
    .flatMap((p) => {
      const c = p.content,
        d = pos ? distance(pos, c) : null;
      if (
        (layer && c.category !== layer) ||
        !q.every((t) =>
          norm(
            [
              c.name,
              c.notes, addressText(splitAddressNote(c.notes).address),
              c.category,
              LAYERS.find((l) => l.name === c.category)?.title,
              c.lat,
              c.lng,
            ].join(' '),
          ).includes(t),
        ) ||
        (facility && c.facilityStatus[facility] !== 'yes') ||
        (d !== null && radius !== null && d > radius)
      )
        return [];
      return [{ p, d }];
    })
    .sort((a, b) => (pos ? a.d - b.d : a.p.content.name.localeCompare(b.p.content.name, 'ru')));
}
export function description(c, { coordinates = false } = {}) {
  const out = [c.name];
  if (coordinates) out.push(formatCoordinates(c));
  out.push(LAYERS.find((l) => l.name === c.category)?.title || c.category);
  if (isParking(c.category))
    out.push(
      'Парковка: ' +
        c.parkingFeeMode.toLowerCase() +
        (c.parkingAmount ? ' · ' + c.parkingAmount + ' ' + c.parkingCurrency : ''),
    );
  if (hasHours(c.category)) out.push('Время работы: ' + hoursLabel(c));
  for (const k of categoryFields(c.category))
    out.push(k + ': ' + TRI_LABEL[c.facilityStatus[k]].toLowerCase());
  if (isLoading(c.category))
    out.push(
      'Референс-номер: ' + { yes: 'нужен', no: 'не нужен', unknown: 'неизвестно' }[c.referenceRequired],
    );
  for(const f of LAYERS.find(l=>l.name===c.category)?.fields||[]){
    const value=answer(c,f);if(!f.archived&&value)out.push(f.title+': '+display(f,value));
  }
  const {address,note}=splitAddressNote(c.notes);
  if(address.city)out.push(address.city);
  if (note) out.push('Примечание: ' + clearNoteMarkup(note));
  return out.join('\n');
}
export function diffContent(a, b) {
  const labels = {
    name: 'Название',
    category: 'Слой',
    lat: 'Широта',
    lng: 'Долгота',
    notes: 'Примечание',
    parkingFeeMode: 'Парковка',
    parkingAmount: 'Стоимость',
    parkingCurrency: 'Валюта',
    opens: 'Начало работы',
    closes: 'Конец работы',
    referenceRequired: 'Референс-номер',
  };
  const out = [];
  for(const f of LAYERS.find(l=>l.name===b?.category)?.fields||[]){
    const before=display(f,answer(a||{},f)),after=display(f,answer(b||{},f));
    if(before!==after)out.push({label:f.title,before,after});
  }
  if(a?.scheme!==b?.scheme)out.push({label:'Схема территории',before:schemeSummary(a?.scheme),after:schemeSummary(b?.scheme)+(a?.scheme&&b?.scheme?' · изменена':'')});
  if(a?.checkedAt!==b?.checkedAt)out.push({label:'Подтверждение места',before:a?.checkedAt,after:b?.checkedAt});
  if(JSON.stringify(a?.photos||[])!==JSON.stringify(b?.photos||[]))out.push({label:'Фотографии',before:String(a?.photos?.length||0),after:String(b?.photos?.length||0)});
  if(!!a?.taskMuted!==!!b?.taskMuted)out.push({label:'Уточнение',before:'Активно',after:'Закрыто'});
  const cycleChanged=allDay(a)!==allDay(b);
  if(cycleChanged)out.push({label:'Время работы',before:hoursLabel(a),after:hoursLabel(b)});
  for (const k of CONTENT_KEYS) {
    if(cycleChanged&&['opens','closes'].includes(k))continue;
    if (k === 'facilityStatus') {
      for (const f of FACILITIES) {
        const x = a?.facilityStatus?.[f] ?? 'unknown',
          y = b?.facilityStatus?.[f] ?? 'unknown';
        if (x !== y) out.push({ label: f, before: TRI_LABEL[x], after: TRI_LABEL[y] });
      }
    } else if (a?.[k] !== b?.[k])
      out.push({
        label: labels[k],
        before: k === 'referenceRequired' ? TRI_LABEL[a?.[k]] : a?.[k],
        after: k === 'referenceRequired' ? TRI_LABEL[b?.[k]] : b?.[k],
      });
  }
  return out;
}
export function statistics(requests, points, history = []) {
  const m = new Map();
  const get = (uid, name, email) => {
    const k = email || uid || 'unknown';
    if (!m.has(k))
      m.set(k, {
        uid,
        name: name || email || 'Неизвестный',
        email,
        added: 0,
        newPending: 0,
        newApproved: 0,
        newRejected: 0,
        edits: 0,
        editApproved: 0,
        editPending: 0,
        editRejected: 0,
        direct: 0,
        decisions: 0,
      });
    return m.get(k);
  };
  for (const r of requests) {
    const s = get(r.authorUid, r.authorName, r.authorEmail);
    if (r.kind === 'new') {
      s.added++;
      s[{ pending: 'newPending', approved: 'newApproved', rejected: 'newRejected' }[r.status]]++;
    } else {
      s.edits++;
      s[{ pending: 'editPending', approved: 'editApproved', rejected: 'editRejected' }[r.status]]++;
    }
  }
  for (const h of history) {
    if (h.kind === 'create') {
      const s = get(h.actorUid, h.actorName, h.actorEmail);
      s.direct++;
      s.added++;
      s.newApproved++;
    }
    if (['approve', 'reject'].includes(h.kind)) get(h.actorUid, h.actorName, h.actorEmail).decisions++;
  }
  return {
    imported: points.filter((p) => p.imported).length,
    people: [...m.values()].sort((a, b) => b.added - a.added || b.edits - a.edits),
  };
}
export function makeBackup(points, unlocated = []) {
  return JSON.stringify(
    {
      format: 'marex-map-backup',
      version: 2,
      createdAt: now(),
      layers: LAYERS.map(({name,...l}) => ({...l,key:name,title:l.title||name})),
      points,
      unlocated,
    },
    null,
    2,
  );
}
const xml = (x) =>
  String(x ?? '').replace(
    /[<>&"']/g,
    (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c],
  );
const ext = (k, v) => '<Data name="' + xml(k) + '"><value>' + xml(v) + '</value></Data>';
const serial = (p) =>
  JSON.stringify({
    id: p.id,
    content: p.content,
    version: p.version,
    authorUid: p.authorUid,
    authorEmail: p.authorEmail,
    authorName: p.authorName,
    createdAt: p.createdAt,
    updatedByUid: p.updatedByUid,
    updatedByName: p.updatedByName,
    updatedAt: p.updatedAt,
    imported: p.imported,
    source: p.source,
    lastEventId: p.lastEventId,
  });
function kmlReadableDescription(c) {
  const {note}=splitAddressNote(c.notes);
  const photos=notePhotoURLs(note).map(u=>'<img src="'+xml(u)+'" height="200" /><br/>').join('');
  return photos+xml(description(c,{coordinates:true})).replace(/\n/g,'<br/>');
}
export function makeKML(points) {
  return (
    '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>RoadMaps — экспорт</name>' +
    LAYERS.map(
      (l) =>
        '<Folder><name>' +
        xml(l.title || l.name) +
        '</name>' +
        points
          .filter((p) => p.content.category === l.name)
          .map(
            (p) =>
              '<Placemark id="p_' +
              xml(p.id) +
              '"><name>' +
              xml(p.content.name) +
              '</name><description>' +
              xml(kmlReadableDescription(p.content)) +
              '</description>' +
              (addressText(splitAddressNote(p.content.notes).address) ? '<address>'+xml(addressText(splitAddressNote(p.content.notes).address))+'</address>' : '')+
              '<ExtendedData>' +
              ext('mpoint.address',JSON.stringify(splitAddressNote(p.content.notes).address)) +
              ext('marex.v2', serial(p)) +
              ext('sourceId', p.source.id) +
              ext('sourceLayer', p.source.layer) +
              '</ExtendedData><Point><coordinates>' +
              p.content.lng +
              ',' +
              p.content.lat +
              ',0</coordinates></Point></Placemark>',
          )
          .join('') +
        '</Folder>',
    ).join('') +
    '</Document></kml>'
  );
}
function direct(el, n) {
  return Array.from(el?.children ?? el?.childNodes ?? []).find((x) => x.nodeType === 1 && x.localName === n);
}
function value(el, n) {
  return direct(el, n)?.textContent ?? '';
}
function safeJson(s, def = {}) {
  try {
    return typeof s === 'string' ? JSON.parse(s) : (s ?? def);
  } catch {
    return def;
  }
}
export function parseKML(s, Parser = DOMParser, Serializer = XMLSerializer) {
  if (/<!DOCTYPE|<!ENTITY/i.test(s)) throw Error('DTD / ENTITY в KML не поддерживаются');
  const doc = new Parser().parseFromString(s, 'application/xml');
  if (doc.getElementsByTagNameNS('*', 'parsererror').length || doc.documentElement?.localName !== 'kml')
    throw Error('Повреждённый или неверный KML');
  const serializer = new Serializer();
  const rows = [],
    unlocated = [];
  let ordinal = 0;
  for (const pm of Array.from(doc.getElementsByTagNameNS('*', 'Placemark'))) {
    ordinal++;
    const extData = Object.fromEntries(
      Array.from(pm.getElementsByTagNameNS('*', 'Data')).map((e) => [
        e.getAttribute('name'),
        value(e, 'value'),
      ]),
    );
    const rawCoordinates =
      pm
        .getElementsByTagNameNS('*', 'Point')[0]
        ?.getElementsByTagNameNS('*', 'coordinates')[0]
        ?.textContent?.trim() || '';
    const [lng, lat] = rawCoordinates.split(',');
    let sourceLayer = '',
      category = null;
    for (
      let n = pm.parentElement ?? pm.parentNode;
      n && n.nodeType === 1;
      n = n.parentElement ?? n.parentNode
    ) {
      if (n.localName === 'Folder') {
        const folder = value(n, 'name').trim();
        if (!sourceLayer) sourceLayer = folder;
        if (!category) category = normalizeCategory(folder);
      }
    }
    if (extData['marex.v2']) {
      try {
        const p = JSON.parse(extData['marex.v2']);
        rows.push(p);
        continue;
      } catch {
        rows.push({
          _invalid: 'Повреждённая запись MAREX v2',
          name: value(pm, 'name'),
          category: category ?? sourceLayer,
        });
        continue;
      }
    }
    const rawXml = serializer.serializeToString(pm),
      originalText = value(pm, 'description');
    const sourceId = extData.sourceId || pm.getAttribute('id') || 'ordinal-' + ordinal;
    const sourceMeta = {
      ...safeJson(extData.sourceMeta),
      originalName: value(pm, 'name'),
      originalCategory: sourceLayer,
      originalId: sourceId,
      sourceOrdinal: String(ordinal),
      coordinatesRaw: rawCoordinates,
      styleUrl: value(pm, 'styleUrl'),
      extendedDataXml: direct(pm, 'ExtendedData')
        ? serializer.serializeToString(direct(pm, 'ExtendedData'))
        : '',
      kmlPlacemarkXml: rawXml,
    };
    if (!rawCoordinates || !validCoordinates(decimal(lat), decimal(lng))) {
      unlocated.push({
        name: value(pm, 'name'),
        category: category ?? sourceLayer,
        sourceId,
        sourceLayer,
        originalText,
        sourceMeta,
      });
      continue;
    }
    let c = {
      name: value(pm, 'name').trim() || 'Без названия',
      category: normalizeCategory(extData.category) || category || sourceLayer,
      lat,
      lng,
      notes: extData.notes ?? originalText,
      facilityStatus: safeJson(extData.facilityStatus),
      parkingFeeMode: extData.parkingFeeMode,
      parkingAmount: extData.parkingAmount,
      parkingCurrency: extData.parkingCurrency,
      opens: extData.opens,
      closes: extData.closes,
      referenceRequired: extData.referenceRequired,
    };
    const match = originalText.match(/\[MAREX v[12]\]\s*([\s\S]*?)\s*\[\/MAREX v[12]\]/);
    if (match) {
      const parsed = safeJson(match[1], null);
      if (parsed && typeof parsed === 'object') c = { ...c, ...parsed, lat, lng };
    }
    const existingAddress=splitAddressNote(c.notes).address;
    if(!addressText(existingAddress)){
      const readable=parseReadableAddress(c.notes);
      if(readable)c.notes=composeAddressNote(readable.address,readable.note);
      const supplied=safeJson(extData['mpoint.address'],{}),importedAddress=supplied&&typeof supplied==='object'?supplied:{};
      if(!addressText(importedAddress)&&value(pm,'address').trim()) {
        importedAddress.formatted=value(pm,'address').trim();
        importedAddress.status='Требует проверки'; importedAddress.source='Импорт';
      }
      if(!readable&&addressText(importedAddress))c.notes=composeAddressNote(importedAddress,c.notes);
    }
    rows.push({
      ...c,
      id: extData.id ?? '',
      sourceId,
      sourceLayer: extData.sourceLayer || sourceLayer || c.category,
      originalText: extData.originalText ?? originalText,
      sourceMeta,
      author: extData.author,
      createdAt: extData.createdAt,
      updatedBy: extData.updatedBy,
      updatedAt: extData.updatedAt,
      legacy: Object.fromEntries(
        Object.entries(extData).filter(
          ([k]) =>
            ![
              'sourceId',
              'sourceLayer',
              'sourceMeta',
              'id',
              'notes',
              'originalText',
              'facilityStatus',
            ].includes(k),
        ),
      ),
    });
  }
  return { rows, unlocated };
}
export function parseCSV(s) {
  s = s.replace(/^\ufeff/, '');
  let rows = [],
    r = [],
    v = '',
    q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"') {
      if (q && s[i + 1] === '"') {
        v += '"';
        i++;
      } else q = !q;
    } else if (c === ',' && !q) {
      r.push(v);
      v = '';
    } else if ((c === '\n' || c === '\r') && !q) {
      if (c === '\r' && s[i + 1] === '\n') i++;
      r.push(v);
      if (r.some(Boolean)) rows.push(r);
      r = [];
      v = '';
    } else v += c;
  }
  if (q) throw Error('Незакрытые кавычки CSV');
  r.push(v);
  if (r.some(Boolean)) rows.push(r);
  const h = rows.shift()?.map((x) => x.trim()) ?? [];
  if (!['name', 'category', 'lat', 'lng'].every((x) => h.includes(x)))
    throw Error('CSV должен содержать name,category,lat,lng');
  return rows.map((r) => {const item=Object.fromEntries(
      h.map((k, i) => [
        k,
        ['facilityStatus', 'sourceMeta', 'legacy'].includes(k) ? safeJson(r[i]) : (r[i] ?? ''),
      ]),
    );
    const a=Object.fromEntries(ADDRESS_FIELDS.map(([key])=>[key,item['address_'+key]||'']));
    a.status=item.address_status||'Требует проверки';a.source=item.address_source||'Импорт';
    if(!addressText(splitAddressNote(item.notes).address)&&addressText(a)) item.notes=composeAddressNote(a,item.notes);
    return item;
  });
}
export function parseImport(text, fileName) {
  if (fileName.endsWith('.kml')) return parseKML(text);
  if (fileName.endsWith('.csv')) return { rows: parseCSV(text), unlocated: [] };
  if (fileName.endsWith('.json')) {
    const b = JSON.parse(text);
    if (
      !['marex-map-backup', 'marex-map-demo'].includes(b.format) ||
      ![1, 2].includes(b.version) ||
      !Array.isArray(b.points)
    )
      throw Error('Неверный формат резервной копии');
    return { rows: b.points, unlocated: Array.isArray(b.unlocated) ? b.unlocated : [] };
  }
  throw Error('Выберите KML, JSON или CSV (для KMZ извлеките doc.kml)');
}
const coordkey = (p) =>
  JSON.stringify([
    p.content.category,
    p.content.name.trim().toLowerCase(),
    p.content.lat.toFixed(7),
    p.content.lng.toFixed(7),
  ]);
const srckey = (p) =>
  p.source.id ? JSON.stringify([p.source.layer || p.content.category, p.source.id]) : '';
export async function stableImportId(p) {
  if (validId(p.id)) return p.id;
  let k = srckey(p) || coordkey(p);
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(k));
  return 'imp_' + Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}
export async function prepareImport(raw, existing) {
  const byId = new Map(existing.map((p) => [p.id, p])),
    bySource = new Map(existing.filter(srckey).map((p) => [srckey(p), p])),
    byCoord = new Map(existing.map((p) => [coordkey(p), p]));
  const summary = {},
    next = [],
    invalid = [],
    duplicates = [],
    conflicts = [];
  for (const r of raw) {
    let layer = normalizeCategory(r.content?.category ?? r.category) || 'Неизвестный слой';
    const count = (summary[layer] ??= { new: 0, duplicate: 0, invalid: 0, conflict: 0 });
    try {
      if (r._invalid) throw Error(r._invalid);
      const p = normalizePoint(r);
      p.id = await stableImportId(p);
      const prior =
        byId.get(p.id) || bySource.get(srckey(p)) || (!srckey(p) ? byCoord.get(coordkey(p)) : null);
      if (prior) {
        const same = contentEquals(prior, p);
        count[same ? 'duplicate' : 'conflict']++;
        (same ? duplicates : conflicts).push({ name: p.content.name, id: p.id, layer });
        continue;
      }
      count.new++;
      next.push(p);
      byId.set(p.id, p);
      if (srckey(p)) bySource.set(srckey(p), p);
      byCoord.set(coordkey(p), p);
    } catch (e) {
      count.invalid++;
      invalid.push({ name: String(r?.content?.name ?? r?.name ?? 'Без названия'), reason: e.message, layer });
    }
  }
  return { next, summary, invalid, duplicates, conflicts };
}
