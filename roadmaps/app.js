import {planPreview} from './plan-preview.js?v=25';
import {choice,setChoice,tracker} from './visits.js?v=25';
import {periodBar,workReport,visitsReport} from './analytics.js?v=25';
import {pack,unpackPersonal,snapshot,copies} from './recovery.js?v=24';
import {candidates,combine,moveContent} from './management.js?v=24';
import {imagery,rememberView,readView,saveView,setMemory} from './imagery.js?v=23';
import {schemeMap,schemeSummary} from './scheme.js?v=23';
import {arrival} from './arrival.js?v=24';
import {deliveryQueue} from './outbox.js?v=18';
import {allDay,hoursLabel} from './core.js?v=24';
import {listDrafts,draftSession,removeDraft,enqueue,listQueue} from './drafts.js?v=17';
import {builder} from './builder.js?v=24';
import {extended,customForm,readFields,answer,display,questions,input,matches} from './fields.js?v=24';
import {tripButtons,tripAction,navChoices,navigators,routeLink,navPref} from './navigation.js?v=24';
import {monitor,count,explain,geoLimit,usage} from './services.js?v=13';
import {duplicates,localList,permit,gpsPosition,checkVisit} from './driver-tools.js?v=24';
import {missingFields,gaps,activity,week,picture,publishContent} from './road.js?v=24';
import {searchAddress,clearAddressSearch} from './address-search.js?v=13';
import {exploreView} from './explore.js?v=28';
import names from './gazetteer.js?v=roadcities4';
import {lookup,pair,fold} from './finder.js?v=24';
import {belgianName,cityTest,cityPrefix,inKontich,localCity,cityOptions,cityShape} from './cities.js?v=13';
import {recognize,showSuggestion,applySuggestions,mapsCSV,mapsKML} from './mymaps.js?v=24';
import { firebaseConfig } from './firebase-config.js';
import { geoapifyBrowserKey } from './geo-config.js?v=roadcities4';
import {
  LAYERS,
  LAYER_NAMES,
  RADII,
  FACILITIES,
  TRI,
  TRI_LABEL,
  FEE_MODES,
  CURRENCIES,
  ROLE_LABEL,
  rights,
  emptyPerm,
  isParking,
  isLoading,
  hasHours,
  categoryFields,
  blankContent,
  normalizeContent,
  parseCoordinates as parseStrict,
  formatCoordinates,
  filterPoints,
  distance,
  description,
  diffContent,
  statistics,

  makeBackup,
  parseImport,
  prepareImport,
  contentEquals,
  validImage, splitAddressNote, composeAddressNote, addressText, clearNoteMarkup, notePhotoURLs,
} from './core.js?v=24';
const parseCoordinates=s=>pair(s)||parseStrict(s);
const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? '').replace(
      /[<>&"']/g,
      (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' })[c],
    ),
  html = esc;

let backend,
  state = {
    user: null,
    member: null,
    points: [],
    requests: [],
    history: [],
    invites: [],
    unlocated: [],
    loading: false,
  },
  page = 'explore',
  pos = null,
  nearLayer = '',
  listLayer = '',
  query = '',
  facility = '',
  nearMode = 'map',
  nearView = null, nearSelected = null, nearSearchOpen = false, refitNear = true, mapSeq = 0, gpsSeq = 0, gpsBusy = false,
  notePhotos = [],
  map = null,
  mapLayer = null,
  mapAllowed = true,
  modalPoint = null,
  editDraft = null,
  importDraft = null,
  toastTimer,
  bulkSelected = new Set(),
  busy = false;
const prefKey = 'roadmaps-user-preferences',
  pref = (() => {
    try {
      return JSON.parse(localStorage.getItem(prefKey)) || {};
    } catch {
      return {};
    }
  })();
let radius = RADII.includes(pref.radius) ? pref.radius : 25,
  theme = ['system', 'light', 'dark'].includes(
    pref.theme,
  )
    ? pref.theme
    : 'system';
const setTheme = () => {
  const t =
    theme === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme;
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#111318' : '#f2f2f7';
};
setTheme();
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', setTheme);
const savePref = () => {
  try {
    localStorage.setItem(prefKey, JSON.stringify({ ...pref, theme, radius: pref.radius ?? 25 }));
  } catch {}
};
const R = () => rights(state.member),
  layer = (c) => LAYERS.find((l) => l.name === c) || LAYERS[0],
  fmtDate = (v) => {
    if (!v) return '—';
    let d = new Date(v);
    return isNaN(d.getTime()) ? '—' : d.toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
  },
  fmtDist = (d) => (d === null ? '' : d < 1 ? Math.round(d * 1000) + ' м' : d.toFixed(1) + ' км');
const notify = (s) => {
  const el = $('#toast');const host=$('#dialog').open?$('#dialog'):document.body;if(el.parentElement!==host)host.append(el);
  el.textContent = String(s);
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 4300);
};
const fail = e => notify(explain(e));
function checkUsage(){
 const s=usage();
 if(!(s.read>=40000||s.geo>=2400))return;
 try{
  if(localStorage.getItem('rm-warned')===s.day)return;
  localStorage.setItem('rm-warned',s.day);
 }catch{return}
 notify('Высокая нагрузка на этом устройстве. Проверьте «Администрирование → Данные и безопасность».');
}
function renderLogin(error = '') {
  const r = R();
  $('#login').hidden = r.active;
  $('#workspace').hidden = !r.active;
  if (r.active) return;
  $('#login-message').textContent =
    error ||
    (state.user
      ? state.member
        ? 'Доступ к карте приостановлен. Обратитесь к администратору.'
        : 'Проверяем права через сервер…'
      : 'Войдите в свой аккаунт Google.');
  $('#login-actions').innerHTML = state.user
    ? (error?'<button class="primary" data-action="retrySync">Повторить подключение</button>':'')+'<button class="primary" data-action="logout">Другой аккаунт</button>'
    : '<button class="primary" id="google" data-action="signIn" ' +
      (error ? 'disabled' : '') +
      '><span class="google-g">G</span> Войти через Google</button>';
}
let backupFailed=false;
async function start() {
  bindMetrics();
  try {
    if (!firebaseConfig.projectId) {
      renderLogin('Нет подключения к базе.');
      return;
    }
    backend = await import('./firebase-backend.js?v=25');
    await backend.connect((s) => {
      const old = state,
        oldRole = JSON.stringify(old.member),
        newRole = JSON.stringify(s.member);
      state = s;
      syncConsent();
      if (s.error && s.error !== old.error) notify(s.error);
      if(R().manager&&s.user&&s.member&&s.ready?.points)checkUsage();
      const change = old.user?.uid !== s.user?.uid || oldRole !== newRole;
      if(R().transfer&&s.ready?.points&&s.ready.history&&s.ready.layers&&s.ready.unlocated&&!s.error&&s.points.length)
        snapshot(s).catch(()=>{if(!backupFailed){backupFailed=true;notify('Не удалось создать автокопию. Скачайте JSON вручную.')}});
      if(!change&&R().moderate&&old.ready?.requests&&s.ready?.requests&&s.requests.some(r=>r.status==='pending'&&!old.requests.some(x=>x.id===r.id)))notify('Новая заявка на проверку');
      if (change) {
        if(old.user?.uid!==s.user?.uid||s.member?.publicMap)page='explore';
        period=7;reportGeneration++;reportData=null;reportBusy=false;reportError='';disposeMap();placesTerm='';mapMemory=null;criteria={};taskGPS=null;pos=null;close(true);clearTimeout(toastTimer);$('#toast').classList.remove('show');$('#toast').textContent='';
        lastReview=[];clearAddressSearch();resetCity();homeValue='';trail = [];
        query = nearQuery = listLayer = nearLayer = '';

        if (!R().active) {
          disposeMap();
          skip = 0;
          $('#screen').replaceChildren();
          pos = null;
          mapAllowed = true; nearMode='map'; nearView=null; nearSelected=null; gpsSeq++; gpsBusy=false; refitNear=true;
          page = 'explore';
          bulkSelected.clear();
        }
        if (!R().manager && ['admin', 'users', 'stats', 'moderation', 'transfer', 'bulk'].includes(page))
          page = 'home';
      }
      renderLogin(s.error);
      if (R().active) {
        $('#profile').textContent = String(s.user?.name || 'Я').trim()[0] || 'Я';

        if(!change&&map&&['near','points'].includes(page))renderResults(page);else render();
        if(change||s.ready?.layers!==lastLayerState){
          lastLayerState=s.ready?.layers;
          retrySaved();
        }
      }
    });
  } catch (e) {
    renderLogin('Не удалось подключиться. Проверьте интернет.');
    $('#login-actions').innerHTML='<button class="primary" type="button" id="retry-login">Повторить</button>';
    $('#retry-login').onclick=()=>location.reload();
  }
}
function modal(title, body) {
  clearPreview();
  $('#dialog-content').innerHTML =
    '<div class="modal-top"><button class="blue" data-action="close">‹ Назад</button><h2>' +
    esc(title) +
    '</h2><button class="modal-close" data-action="close" aria-label="Закрыть">×</button></div><div class="modal-body">' +
    body +
    '</div>';
  if (!$('#dialog').open) $('#dialog').showModal();
  $('#dialog').scrollTop = 0;
}
function close(force=false) {
  if(force)document.querySelector('dialog.scheme-map[open]')?.close();
  const local=editDraft?.local;
  if(local){
    if(!force&&editDraft.sending){notify('Дождитесь окончания отправки');return}
    if(!force&&editDraft.processing){notify('Подождите, обрабатывается фото');return}
    const ok=local.flush();
    if(!ok&&!force&&!confirm('Последние изменения не сохранены. Всё равно закрыть?'))return;
    local.finish();
  }
  addAbort?.abort();
  clearPreview(); notePhotos=[];
  if ($('#dialog').open) $('#dialog').close();
  $('#dialog-content').innerHTML = '';
  modalPoint = null;
  editDraft = null;
  importDraft = null;
  if(local&&!force&&R().active&&['drafts','home'].includes(page))render();
}
$('#dialog').addEventListener('cancel', (e) => {
  e.preventDefault();
  close();
});
function nav(p) {
  if(p==='trash'&&!R().owner)return;
  if(p==='tasks')taskGPS=null;
  if(p==='changes'){
    const {jobs,drafts}=localRows(),mine=personalRequests();
    p=jobs.length?'outbox':drafts.length?'drafts':mine.some(r=>r.status==='pending')?'mine':mine.some(r=>r.status==='rejected')?'rejected':mine.length||state.history.some(h=>h.actorUid===state.user.uid&&h.after)?'published':'drafts';
  }
  if(p==='add'){
    if(!R().add)return;
    if(page!=='explore')nav('explore');
    if(explorer)addFromMap(explorer.value());return;
  }
  if (!R().active) return;
  if (['admin', 'users', 'stats', 'moderation', 'transfer', 'bulk'].includes(p) && !R().manager) return;
  if(p==='users'&&!R().users||p==='moderation'&&!R().moderate)return;
  if (p === 'transfer' && !R().transfer) return;
  if (p === 'stats' && !R().stats) return;
  if (p === 'bulk' && !R().remove) return;
  close();
  const enteringNear = page !== p && p === 'near';
  if(page!==p){cityRequest?.abort();clearTimeout(cityTimer);placeMessage='';moreCount=60;}
  if (page !== p) {
    if (page==='near'){gpsSeq++;gpsBusy=false;}
    if (p === 'explore') trail = [];
    else if(!(changePages.includes(page)&&changePages.includes(p))&&!(['stars','opened'].includes(page)&&['stars','opened'].includes(p)))trail.push(page);
    disposeMap();
    page = p;
    if(enteringNear){nearMode='map';nearSelected=null;refitNear=true;nearView=null;mapAllowed=true;}
    scrollTo(0, 0);
  }
  render();
  if(enteringNear)gps(false,true);
}
function row(icon, title, sub, navName, extra = '') {
  return (
    '<button class="row" data-nav="' +
    esc(navName) +
    '"><span class="thumb">' +
    icon +
    '</span><span class="fill"><strong>' +
    esc(title) +
    '</strong>' +
    (sub ? '<small>' + esc(sub) + '</small>' : '') +
    '</span>' +
    extra +
    '<span class="arrow">›</span></button>'
  );
}
function render() {
  if (!R().active) return;
  if(page==='admin'&&!canManage())page='home';
  connection();
  if(page==='explore'&&explorer){explorer.refresh();return}
  const focus = document.activeElement,
    restore = ['places-term','search', 'near-search', 'home-search', 'queue-search','trash-search'].includes(focus.id)
      ? { id: focus.id, v: focus.value, start: focus.selectionStart }
      : null;
  if (restore)
    queueMicrotask(() => {
      const input = document.getElementById(restore.id);
      if (input) {
        input.value = restore.v;
        input.focus({ preventScroll: true });
        input.setSelectionRange(restore.start, restore.start);
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
  if (
    (page === 'stats' && !R().stats) ||
    (page === 'transfer' && !R().transfer) ||
    (page === 'trash' && !R().owner) || (page === 'bulk' && !R().remove)
  )
    page = 'home';
  const openedGroups=Array.from(document.querySelectorAll('#screen .group24[open]'),el=>el.querySelector('summary')?.textContent);
  const back=$('#back');
  back.hidden=false;back.textContent=page==='explore'?'☰ Меню':'‹ Назад';
  back.setAttribute('aria-label',page==='explore'?'Открыть меню':'Назад');
  if((page==='users'&&!R().users)||(page==='moderation'&&!R().moderate))page='home';
  const out = $('#screen');
  out.classList.toggle('near-screen',page==='explore'||page==='near'&&nearMode==='map');
  if(page==='explore'){mountExplorer(out);return}
  if(page==='home')out.innerHTML=home();
  else if(['opened','stars'].includes(page))out.innerHTML=personalPage(page);
  else if(changePages.includes(page))out.innerHTML=changesView();
  else if(page==='tasks')out.innerHTML=taskPage();
  else if(page==='recent')out.innerHTML=recentPage();
  else if(page==='layerPage')out.innerHTML=layerPage();
  else if (page === 'near') {
    disposeMap();
    out.innerHTML = nearby();
    renderResults('near');
    if (nearMode === 'map') openMap();
  } else if (page === 'points') {
    disposeMap();
    out.innerHTML = allPoints();
    renderResults('points');
    if (listMode === 'map') catalogMap();
  } else if (page === 'settings') out.innerHTML = settings();
  else if(page==='trash')out.innerHTML=trashPage();
  else if (page === 'admin') out.innerHTML = admin();
  else if (page === 'moderation') out.innerHTML = moderation();

  else if (page === 'users') out.innerHTML = users();
  else if (page === 'stats') out.innerHTML = businessStats();
  else if (page === 'transfer') out.innerHTML = transfer();
  else if (page === 'bulk') out.innerHTML = bulk();
  else {
    page = 'home';
    out.innerHTML = home();
  }
  if(openedGroups.length)for(const group of document.querySelectorAll('#screen .group24'))if(openedGroups.includes(group.querySelector('summary')?.textContent))group.open=true;
}
function glyph(l){
 return validImage(l.image,true)?'<img alt="" class="road-icon" src="'+l.image+'">':esc(l.icon||'◆');
}
const mark=l=>'<span class="layer-icon" style="background:'+l.color+'">'+glyph(l)+'</span>';
let placesTerm='';
let taskGPS=null,taskKm=10,mapMemory=null;
function personal(kind,change){return localList(state.user.uid,kind,change)}
function savedPoints(kind){
 const byId=new Map(state.points.map(p=>[p.id,p]));
 return personal(kind).map(id=>byId.get(id)).filter(Boolean);
}
function visit(id){
 metrics.interact('point');
 try{personal('opened',items=>[id,...items.filter(x=>x!==id)].slice(0,30))}catch{}
}
function placeRows(kind){
 const rows=savedPoints(kind).filter(({content:c})=>fold([c.name,titleOf(c.category),c.notes,formatCoordinates(c),formatPlace(c,'')].join(' ')).includes(fold(placesTerm)));
 return rows.map(p=>pointRow(p,null)).join('')||'<p class="empty">'+(placesTerm?'Совпадений нет':kind==='stars'?'Нажмите звезду в карточке точки.':'Здесь появятся последние 30 открытых точек.')+'</p>';
}
function personalPage(kind){
 return '<h1>Мои места</h1>'+tabBar([['stars','Избранное'],['opened','Недавние']],kind)+
 '<input type="search" id="places-term" aria-label="Поиск в моих местах" placeholder="Поиск в моих местах" value="'+esc(placesTerm)+'">'+
 (kind==='opened'&&savedPoints(kind).length?'<button class="blue" data-clear-opened>Очистить недавние</button>':'')+'<div class="card" id="places-result">'+placeRows(kind)+'</div>';
}
function favoritesButton(id){
 const on=personal('stars').includes(id);
 return '<button type="button" aria-pressed="'+on+'" data-star="'+esc(id)+'" class="star-action" aria-label="'+(on?'Убрать из избранного':'В избранное')+'">'+(on?'★':'☆')+'</button>';
}
function planLink(c){
 if(!c.scheme)return '';
 return '<button type="button" class="scheme-link" data-plan="'+esc(c.scheme)+'" data-plat="'+esc(c.lat)+'" data-plng="'+esc(c.lng)+'" data-company="'+esc(c.name)+'">▧　Схема территории　›</button>';
}
function planEditor(){
 const f=$('#point-form'),model=editDraft,button=$('#scheme-edit');
 const label=()=>button.textContent=model.c.scheme?'▧　Изменить схему · '+schemeSummary(model.c.scheme):'＋  Добавить схему территории';
 function redraw(){
   if(editDraft!==model)return;
   const box=$('#editor-plan');
   let origin=model.c;
   try{origin=parseCoordinates(f.elements.coords.value)}catch{}
   box.innerHTML=model.c.scheme?planPreview({...origin,name:f.elements.name.value,scheme:model.c.scheme},esc):'';
 }
 model.previewPlan=redraw;
 label();redraw();
 button.onclick=async()=>{
   try{
    const origin=parseCoordinates(f.elements.coords.value);
    await loadLeaflet();if(editDraft!==model||!button.isConnected)return;
     schemeMap({c:{...origin,name:f.elements.name.value,scheme:model.c.scheme},me:pos,tiles,save:raw=>{
      if(model!==editDraft)return false;
      if(raw===(model.c.scheme||''))return model.local?.flush()??true;
      if(raw)model.c.scheme=raw;else delete model.c.scheme;
      label();model.local?.change();return model.local?.flush()??true;
    }});
    $('dialog.scheme-map[open]')?.addEventListener('close',redraw,{once:true});
   }catch(e){fail(e)}
 };
}
function noticesEnabled(){
 try{return localStorage.getItem('rm-hints:'+state.user.uid)!=='off'}catch{return false}
}
function visitButton(p,withPlan=true){const link=withPlan?planLink(p.content):'';
 if(!extended||!R().edit)return link;
 if(localEdit(p.id).pending)return link;
 const c=p.content,ago=Date.now()-Date.parse(c.checkedAt);
 const pending=state.requests.some(r=>r.pointId===p.id&&r.status==='pending');
 return link+'<div class="check-row">'+(R().edit?'<button type="button" class="ghost" data-checkin="'+esc(p.id)+'" '+(pending||ago<86400000?'disabled':'')+'>'+(pending?'На проверке':ago<86400000?'✓ Подтверждено':'◎ Я здесь')+'</button>':'')+
 '<small>'+(c.checkedAt?'Подтверждено · '+esc(fmtDate(c.checkedAt)):R().edit?'Подтвердить место по GPS':'')+'</small></div>';
}
function specialAction(d,b){
 if('clearOpened' in d){
  if(confirm('Очистить историю на этом устройстве?')){personal('opened',()=>[]);render()}return true;
 }
 if(d.star){
  try{
   const ids=personal('stars',items=>items.includes(d.star)?items.filter(x=>x!==d.star):[d.star,...items]);
   if(b.closest('.tools24'))close();else b.outerHTML=favoritesButton(d.star);
   if(page==='stars')render();else if(page==='explore'&&$('#dialog').open)explorer?.refresh();
   notify(ids.includes(d.star)?'Сохранено в избранном':'Убрано из избранного');
  }catch{notify('Не удалось сохранить избранное на устройстве')}
  return true;
 }
 if(d.checkin&&R().edit){
  const p=state.points.find(x=>x.id===d.checkin);
  if(p)run(async()=>{
    const uid=state.user.uid,here=await gpsPosition();if(!b.isConnected||uid!==state.user?.uid)return;
    const updated=checkVisit(p.content,here);
    const prior=localEdit(p.id);
    if(prior.pending||prior.draft||state.requests.some(r=>r.pointId===p.id&&r.status==='pending'))return notify('Сначала завершите текущую правку');
    const base={id:p.id,version:p.version,lastEventId:p.lastEventId,content:p.content};
    const local=draftSession(uid,null,()=>({base,c:updated,coords:formatCoordinates(updated),confirmed:true}),()=>{});
    const job=enqueue(local,updated,'Подтверждение места по GPS',R().publish);
    close();notify('Подтверждение сохранено в «Моих изменениях»');
    void deliveries.attempt(uid,job.id,true);
  },b);
  return true;
 }
 if('taskLocate' in d){
  run(async()=>{const loc=await gpsPosition();if(page!=='tasks'||!b.isConnected)return;taskGPS=loc;render()},b);
  return true;
 }
 if(d.taskKm){taskKm=+d.taskKm;render();return true}
 if('allTasks' in d){taskGPS=null;render();return true}
 return false;
}
function duplicateOK(c,existing){
 if(existing&&existing.content.lat===c.lat&&existing.content.lng===c.lng&&existing.content.name===c.name)return true;
 const {jobs,drafts}=localRows(),own=editDraft?.local?.saved?.id;
 const extra=[...jobs,...drafts].filter(d=>d.id!==own&&!d.base&&Number.isFinite(d.c.lat)&&Number.isFinite(d.c.lng)).map(d=>({id:d.id,content:d.c}));
 const candidates=duplicates(state.points.concat(extra,state.requests.filter(r=>r.kind==='new'&&r.status==='pending').map(r=>({id:r.id,content:r.after}))),c,existing?.id);
 if(!candidates.length)return true;
 return confirm('Возможно, это дубликат.\n'+candidates.slice(0,3).map(({p,m})=>p.content.name+' · '+titleOf(p.content.category)+' · '+Math.round(m)+' м').join('\n')+'\n\nСохранить всё равно? Отмена вернёт к заполненной форме.');
}
function connection(){
 const indicator=$('#network-state');
 if(!indicator)return;
 const warning=navigator.onLine===false?'Без сети · данные могут устареть':state.error?'Данные могут устареть':state.delta&&(!state.ready?.points||!state.ready?.history)?'Сохранённые данные · идёт обновление…':'';
 indicator.hidden=!warning;indicator.textContent=warning;
 if(state.error&&navigator.onLine!==false){
   const b=document.createElement('button');b.type='button';b.className='blue';b.textContent='Подробнее';
   b.onclick=()=>notify(state.error);indicator.append(' ',b);
 }
}
window.addEventListener('offline',connection);
window.addEventListener('online',()=>{connection();if(page==='explore')explorer?.reloadTiles()});
function clarificationContent(p){
 const restored=p.source?.meta?.restoredNative===true;
 return (p.imported===false||restored)&&Date.parse(restored?p.source.meta.originalCreatedAt:p.createdAt)>=Date.parse('2026-12-28T00:00:00+01:00')?{...p.content,roadNew:true}:p.content;
}
function clarification(p){
 const missing=gaps(clarificationContent(p));
 if(!missing.length)return '';
 if(!mapLayers().some(l=>l.name===p.content.category)||!R().edit&&!canDismiss()||localEdit(p.id).pending||state.requests.some(x=>x.status==='pending'&&x.pointId===p.id))return '';
 return '<section class="card pad clarify"><strong>Нужно уточнить · '+missing.length+'</strong><p>'+esc(missing.join(' · '))+'</p>'+
 hiddenQuestions(p)+'</section>';
}
function hiddenQuestions(p){
 if(!extended||!R().publish||!R().manager)return '';
 return '<details><summary>Убрать вопрос</summary>'+missingFields(clarificationContent(p)).map(f=>'<button class="blue wide" data-dismiss="'+esc(p.id)+'" data-question="'+esc(f.id)+'">'+esc(f.title)+'</button>').join('')+'</details>';
}
function taskRows(){
 if(!R().edit&&!canDismiss())return [];
 const waiting=new Set(state.requests.filter(r=>r.status==='pending').map(r=>r.pointId));
 for(const job of localRows().jobs)if(job.base)waiting.add(job.base.id);
 return mapPoints().filter(p=>!waiting.has(p.id)&&gaps(clarificationContent(p)).length).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
}
function taskPage(){
 const rows=taskRows().filter(p=>!taskGPS||distance(taskGPS,p.content)<=taskKm);
 if(taskGPS)rows.sort((a,b)=>distance(taskGPS,a.content)-distance(taskGPS,b.content));
 const filter='<div class="task-filter"><button data-task-locate class="ghost">'+(taskGPS?'◎ Обновить GPS':'◎ Уточнить рядом')+'</button>'+(taskGPS?[5,10,25].map(n=>'<button aria-pressed="'+(n===taskKm)+'" data-task-km="'+n+'">'+n+' км</button>').join('')+'<button data-all-tasks>Все</button>':'')+'</div>';
 return '<h1>Нужно уточнить · '+rows.length+'</h1>'+filter+'<p class="subtitle">Показаны только точки без отправленных правок в ваших слоях.</p>'+
 (rows.map(p=>{
 const pending=state.requests.some(r=>r.pointId===p.id&&r.status==='pending');
 return '<section class="card pad task"><button class="row wide" data-point="'+esc(p.id)+'">'+mark(layer(p.content.category))+'<span class="fill"><strong>'+esc(p.content.name)+'</strong><small>'+esc(titleOf(p.content.category))+'</small><small>'+(taskGPS?fmtDist(distance(taskGPS,p.content))+' · ':'')+esc(gaps(clarificationContent(p)).join(' · '))+'</small></span></button><div class="task-actions">'+
 (pending?'<small>На проверке</small>':R().edit?'<button class="primary" data-edit="'+esc(p.id)+'">Дополнить информацию</button>':'')+
 (extended&&R().manager&&R().publish?'<button class="ghost" data-dismiss="'+esc(p.id)+'">Больше не спрашивать</button>':'')+'</div>'+hiddenQuestions(p)+'</section>'
 }).join('')||'<div class="card empty">Нет доступных уточнений в выбранных слоях</div>');
}
const activeLayers=()=>LAYERS.filter(x=>!x.archived);
const visible=()=>state.points.filter(p=>!LAYERS.find(l=>l.name===p.content.category)?.archived);
function layerPage(){
 return '<div class="request-head"><h1>Слои</h1>'+(R().owner?'<button class="blue" data-action="layers">Настроить</button>':'')+'</div><button class="ghost wide" data-action="personalLayers">Мои слои · '+layerCount()+'</button><div class="card">'+activeLayers().map(l=>'<button class="row" data-layer="'+esc(l.name)+'">'+mark(l)+'<span class="fill"><strong>'+esc(l.title||l.name)+'</strong></span><small>'+state.points.filter(p=>p.content.category===l.name).length+'</small><span class="arrow">›</span></button>').join('')+'</div>';
}
const weekly=()=>week(state.points,state.history);
function recentPage(){
 const items=weekly();
 return '<h1>Новые точки · '+items.length+'</h1><p class="subtitle">Опубликованы за последние 7 дней</p><div class="card">'+(items.map(p=>pointRow(p,null)).join('')||'<div class="empty">За неделю новых точек нет</div>')+'</div>'
}
let lastLayerState;
function refreshDelivery(){
 if(R().active&&[...changePages,'home','tasks'].includes(page))render();
}
const deliveries=deliveryQueue({
 account:()=>R().active?state.user?.uid:null,
 send:(uid,job)=>backend.sendQueued(uid,job),
 allowed:job=>R()[job.base?"edit":"add"]&&R().publish===job.outbox.publish,
 updated:refreshDelivery,notify
});
function retrySaved(online=false){
 if(R().write&&state.ready?.layers!==undefined)void deliveries.drain(online);
}
window.addEventListener('online',()=>retrySaved(true));
window.addEventListener('pageshow',()=>retrySaved());
window.addEventListener('storage',e=>{if(e.key?.startsWith('roadmaps:draft:'))refreshDelivery()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)retrySaved()});
setInterval(()=>retrySaved(),30000);
function queueRow(){
 try{
  const n=listQueue(state.user.uid).length;
  return row('↑','Ожидают отправки',n?'Сохранено в этом браузере':'','outbox','<span class="badge'+(n?' has-queue':'')+'">'+n+'</span>');
 }catch{return '<p class="tiny danger">Хранилище устройства недоступно</p>'}
}
function outboxPage(){
 const uid=state.user.uid;
 let items;
 try{items=listQueue(uid)}catch{return '<p>Не удалось прочитать очередь на устройстве.</p>'}
 return '<h1>Ожидают отправки · '+items.length+'</h1>'+portable()+
 (items.length?'<p class="tiny">Сохранено в этом браузере без срока удаления. Повторяем отправку, пока приложение открыто. Не очищайте данные сайта до подтверждения.</p>':'<div class="card pad"><strong>Очередь пуста</strong><p class="tiny">Здесь появятся точки и правки, которые ещё не дошли до сервера. Очередь видна только в том браузере и аккаунте, где вы сохранили изменения.</p></div>')+
 items.map(job=>{
   const c=job.c,q=job.outbox,working=deliveries.running(uid,job.id);
   return '<section class="card pad delivery"><strong>'+(job.base?'Правка · ':'Новая точка · ')+esc(c.name)+'</strong><small>'+esc(titleOf(c.category))+' · '+esc(formatCoordinates(c))+'</small>'+
   '<small>'+esc(fmtDate(job.updated))+' · '+(q.publish?'Публикация':'На согласование')+'</small>'+
   '<p class="badge pending">'+(working?'Отправляем…':esc(q.issue||'Сохранено на устройстве'))+'</p>'+
   (job.base?'<details><summary>Сравнить с исходной точкой</summary>'+compareCards({before:job.base.content,after:c})+'</details>':'')+
   planPreview(c,esc)+'<details><summary>Посмотреть данные</summary><p class="list-note">'+esc(description(c))+'</p>'+photoGrid(c)+(job.comment?'<p>'+esc(job.comment)+'</p>':'')+'</details>'+
   (job.base&&q.next===null&&state.points.some(p=>p.id===job.base.id)?'<button class="blue" data-point="'+esc(job.base.id)+'">Открыть текущую точку</button>':'')+
   '<div class="point-manage"><button class="primary" data-retry-point="'+esc(job.id)+'" '+(working||!R()[job.base?'edit':'add']?'disabled':'')+'>Повторить</button>'+
   '<button class="ghost danger" data-drop-point="'+esc(job.id)+'" '+(working?'disabled':'')+'>Удалить из очереди</button></div></section>';
 }).join('');
}
function queueAction(d){
 const uid=state.user.uid,id=d.retryPoint||d.dropPoint;
 if(deliveries.running(uid,id))return;
 if(d.retryPoint)return void deliveries.attempt(uid,id,true);
 try{
   const job=listQueue(uid).find(j=>j.id===id);
   if(job&&confirm('Удалить «'+job.c.name+'» с этого устройства и прекратить повторные попытки? Если сервер уже принял точку, она останется на сервере.')){
     removeDraft(uid,job);refreshDelivery();
   }
 }catch(e){fail(e)}
}
function draftCount(){
 try{return listDrafts(state.user.uid).length}catch{return '—'}
}
function draftsShortcut(){
 const count=draftCount();
 return count>0?'<button type="button" class="ghost wide" data-nav="drafts">Продолжить черновик · '+count+'</button>':'';
}
function draftsPage(){
 if(!R().write)return '<p>Нет доступа к редактированию.</p>';
 let records;
 try{records=listDrafts(state.user.uid)}catch{return '<p>Хранилище браузера недоступно.</p>'}
 return '<div class="request-head"><h1>Черновики · '+records.length+'</h1>'+(R().add?'<button class="blue" data-nav="add">＋ Новая точка</button>':'')+'</div>'+
 portable()+'<p class="tiny">Только для вашего аккаунта в этом браузере. При очистке данных сайта черновики удалятся. На карту и на проверку они не отправлены.</p>'+
 (records.map(d=>{
   const c=d.c;
   return '<div class="card draft-item"><button class="row wide" data-resume="'+esc(d.id)+'">'+mark(layer(c.category))+
    '<span class="fill"><strong>'+(d.base?'Правка · ':'')+esc(c.name?.trim()||'Без названия')+'</strong><small>'+(d.step&&d.step<3?'Слой не выбран':esc(titleOf(c.category)))+' · '+esc(fmtDate(d.updated))+'</small>'+
    '<small>'+esc(d.coords||'Без координат')+(c.photos?.length?' · Фото '+c.photos.length:'')+'</small>'+
    (c.notes?'<small>'+esc(c.notes.slice(0,100))+'</small>':'')+'</span><span class="arrow">›</span></button>'+
    '<button class="blue danger" data-discard="'+esc(d.id)+'">Удалить черновик</button></div>';
 }).join('')||'<div class="card empty">Пока нет черновиков. Начните добавлять точку, чтобы сохранить её здесь.</div>');
}
function draftAction(d){
 if(!R().write)return;
 try{
   const item=listDrafts(state.user.uid).find(x=>x.id===(d.resume||d.discard));
   if(!item){render();return notify('Черновик уже закрыт или удалён')}
   if(d.discard){
     if(confirm('Удалить личный черновик «'+(item.c.name?.trim()||item.coords||titleOf(item.c.category))+'»?')){removeDraft(state.user.uid,item);render()}
   }else if(!R()[item.base?'edit':'add'])notify('У вас нет права на эту операцию');
   else form(item.c.category,item.base||null,null,null,item);
 }catch(e){fail(e)}
}
const isMine=r=>r.authorUid?r.authorUid===state.user.uid:!!state.user.email&&r.authorEmail===state.user.email;
const canManage=()=>R().manager&&['users','moderate','stats','owner','transfer','remove'].some(k=>R()[k]);
const canDismiss=()=>extended&&R().manager&&R().publish;
function localRows(){
 try{return {drafts:listDrafts(state.user.uid),jobs:listQueue(state.user.uid)}}catch{return {drafts:[],jobs:[],error:true}}
}
function personalRequests(){
 return state.requests.filter(isMine).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
}
const badge=n=>n?'<span class="badge">'+n+'</span>':'';
function reminderList(rows){
 const waiting=new Set(state.requests.filter(x=>x.status==='pending').map(x=>x.pointId));
 for(const j of localRows().jobs)if(j.base)waiting.add(j.base.id);
 rows=rows.filter(p=>!waiting.has(p.id));
 return '<section class="card home-gaps" aria-label="Нужно уточнить"><div><strong>Нужно уточнить</strong><button class="blue" data-nav="tasks">Все · '+rows.length+' ›</button></div>'+
 (!rows.length?'<p class="tiny">'+(state.ready?.points===false?'Загружаем точки…':'Пока нет новых точек для уточнения в ваших слоях.')+'</p>':'')+
 rows.slice(0,5).map(p=>'<button class="row wide" data-point="'+esc(p.id)+'">'+mark(layer(p.content.category))+
 '<span class="fill"><strong>'+esc(p.content.name)+'</strong><small>'+esc([titleOf(p.content.category),splitAddressNote(p.content.notes).address.city].filter(Boolean).join(' · '))+'</small><small>'+esc(gaps(clarificationContent(p)).join(' · '))+'</small></span><span class="arrow">›</span></button>').join('')+'</section>';
}
function home(){
 const n=weekly().length,{jobs,drafts,error}=localRows(),mine=personalRequests(),pending=mine.filter(r=>r.status==='pending').length;
 const count=jobs.length+drafts.length+pending;
 return '<div class="summary"><h1>Меню</h1><button class="count-week" data-nav="recent" aria-label="Новые точки за 7 дней">'+state.points.length.toLocaleString('ru')+' точек'+(n?' <b>+'+n+'</b>':'')+'</button></div>'+
 (jobs.length?'<button class="card pending24 row wide" data-nav="outbox"><span class="thumb">↑</span><span class="fill"><strong>Ожидают отправки · '+jobs.length+'</strong><small>Сохранено на устройстве</small></span><span>›</span></button>':'')+
 (error&&R().write?'<p class="note">Хранилище устройства недоступно</p>':'')+
 '<div class="card road-menu">'+row('⌖','Карта','','explore')+
 row('★','Мои места','','stars',badge(savedPoints('stars').length))+
 (R().write||count||mine.length?row('✎','Мои изменения','','changes',badge(count)):'')+
 row('▱','Слои','','layerPage','<small>'+mapLayers().length+' из '+activeLayers().length+'</small>')+
 (canManage()?row('♛','Администрирование','','admin',R().moderate?badge(state.requests.filter(r=>r.status==='pending').length):''):'')+
 '</div>'+(R().edit||canDismiss()?reminderList(taskRows()):'')+(R().add?'<button id="add-tab" class="road-plus" data-nav="add" aria-label="Добавить точку">＋</button>':'');
}
const changePages=['drafts','outbox','mine','published','rejected'];
function tabBar(entries,selected){
 return '<div class="tabs24">'+entries.map(([key,title,n])=>'<button data-nav="'+key+'" aria-pressed="'+(selected===key)+'">'+title+(n==null?'':' · '+n)+'</button>').join('')+'</div>';
}
function changesView(){
 const {drafts,jobs}=localRows(),mine=personalRequests();
 const by=status=>mine.filter(r=>r.status===status);
 const direct=state.history.filter(h=>['create','edit'].includes(h.kind)&&h.actorUid===state.user.uid&&h.after);
 const tabs=[['drafts','Черновики',drafts.length],['outbox','Ожидают отправки',jobs.length],['mine','На проверке',by('pending').length],['published','Опубликовано',by('approved').length+direct.length],['rejected','Отклонено',by('rejected').length]];
 let body;
 if(page==='drafts'||page==='outbox')body=(page==='drafts'?draftsPage():outboxPage()).replace(/<h1>.*?<\/h1>/,'');
 else{
   const status=page==='mine'?'pending':page==='published'?'approved':'rejected';
   const entries=by(status).map(r=>({time:r.decision?.createdAt||r.createdAt,html:requestRow(r)}));
   if(page==='published'){
     const live=new Set(state.points.map(p=>p.id));
     for(const h of direct)entries.push({time:h.createdAt,html:'<button class="row wide" '+(live.has(h.pointId)?'data-point="'+esc(h.pointId)+'"':'disabled')+'><span class="fill"><strong>'+esc(h.after.name)+'</strong><small>'+esc(fmtDate(h.createdAt))+' · '+(live.has(h.pointId)?'Прямая публикация':'Удалено')+'</small></span></button>'});
   }
   body=entries.length?'<div class="card">'+entries.sort((a,b)=>String(b.time).localeCompare(String(a.time))).map(x=>x.html).join('')+'</div>':'<p class="card empty">Здесь пока нет записей</p>';
 }
 return '<h1>Мои изменения</h1>'+tabBar(tabs,page)+body;
}
function reviseRequest(id){
 const r=state.requests.find(x=>x.id===id&&x.status==='rejected'&&isMine(x));
 if(!r||!R()[r.kind==='new'?'add':'edit'])return;
 const uid=state.user.uid,prior=listDrafts(uid).find(d=>d.retryOf===id);
 if(prior)return draftAction({resume:prior.id});
 const base=r.kind==='new'?null:state.points.find(p=>p.id===r.pointId);
 if(!activeLayers().some(l=>l.name===r.after.category))return notify('Слой в архиве');
 if(r.kind!=='new'&&!base)return notify('Точка удалена');
 if(base){
   const existing=localEdit(base.id);
   if(existing.pending||existing.draft||state.requests.some(x=>x.pointId===base.id&&x.status==='pending'))return notify('Сначала завершите текущую правку в «Моих изменениях»');
   if(base.version!==r.baseVersion||!contentEquals(base,r.before)){
     if(confirm('Данные изменились. Открыть последнюю версию без переноса отклонённых правок?'))form('',base);
     return;
   }
 }
 
 const local=draftSession(uid,null,()=>({retryOf:id,c:r.after,base:base?{id:base.id,version:base.version,lastEventId:base.lastEventId,content:base.content}:null,coords:formatCoordinates(r.after),comment:r.comment||'',confirmed:true}),()=>{});
 local.change();if(!local.flush())return notify('Нет места для черновика');
 local.finish();draftAction({resume:local.saved.id});
}
function photoGrid(c){
 return '<div class="road-photos">'+(c.photos||[]).filter(s=>validImage(s)).map((s,i)=>'<button type="button" class="zoom-photo" aria-label="Фото '+(i+1)+'"><img alt="Фото места" loading="lazy" src="'+s+'"></button>').join('')+'</div>';
}
function attachGallery(){
 const input=$('#road-images'),f=$('#point-form'),draft=editDraft;
 if(!input)return;
 const draw=()=>{
   const photos=draft.c.photos||[],box=$('#road-gallery');
   box.innerHTML=photos.map((s,i)=>'<button type="button" data-remove="'+i+'" aria-label="Удалить фотографию"><img alt="" src="'+esc(s)+'"><b>×</b></button>').join('');
   input.disabled=photos.length>=3;$('#road-count').textContent=photos.length+' / 3';
   box.onclick=e=>{const btn=e.target.closest('[data-remove]');if(btn&&!draft.processing){draft.c.photos.splice(+btn.dataset.remove,1);draft.local?.change();draw()}};
 };
 draw();
 input.onchange=async()=>{
  draft.processing=true;input.disabled=true;$('#road-count').textContent='Сжатие…';
  try{
   const files=[...input.files];
   if(files.length+(draft.c.photos?.length||0)>3)throw Error('До трёх фотографий на точку');
   const added=[];
   for(const file of files){
    const s=await picture(file);
    if(!f.isConnected)return;
    if(!validImage(s))throw Error('Не удалось подготовить фото');
    added.push(s);
   }
   draft.c.photos=[...(draft.c.photos||[]),...added];draft.local?.change();
  }catch(e){notify(e.message)}finally{draft.processing=false;if(f.isConnected){input.value='';draw()}}
 };
}
function locateInForm(){
 const input=$('#road-query'),out=$('#road-options'),btn=$('#road-find'),f=$('#point-form');
 if(!input)return;
 let rev=0;
 input.oninput=()=>{rev++;out.replaceChildren()};
 input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();btn.click()}};
 btn.onclick=async()=>{
  const text=input.value.trim(),id=++rev;if(text.length<2)return notify('Введите город или координаты');
  input.blur();out.textContent='Ищем место…';
  const display=point=>{
   if(!f.isConnected||editDraft?.confirmed||id!==rev)return;
   preview(point);out.textContent='Приблизьте карту и нажмите на нужный въезд. До нажатия координаты не меняются.';
  };
  if(pair(text))return display(pair(text));
  const ac=new AbortController(),timer=setTimeout(()=>ac.abort(),12000);
  try{
   const places=await searchAddress(localCity(text)?.name||text,geoapifyBrowserKey,ac.signal);
   if(!f.isConnected||id!==rev||editDraft?.confirmed)return;
   out.textContent=places.length?'':'Место не найдено. Уточните город.';
   for(const place of places){
    const b=document.createElement('button');b.type='button';b.className='row';
    b.textContent=[place.name,place.address.city,place.address.country].filter((x,i,a)=>x&&a.indexOf(x)===i).join(' · ');
    b.onclick=()=>display(place);out.append(b);
   }
  }catch(e){if(id===rev)out.textContent=e.message===geoLimit?geoLimit:'Поиск недоступен. Используйте GPS или координаты.'}finally{clearTimeout(timer)}
 };
}
function compareCards(r){
 const pairs=c=>{
  if(!c)return {};
  const obj={'Название':c.name,'Слой':titleOf(c.category),'Координаты':formatCoordinates(c)};
  if(hasHours(c.category))obj['Часы']=hoursLabel(c);
  if(isLoading(c.category))obj['Референс']=({yes:'Нужен',no:'Не нужен'})[c.referenceRequired]||'Неизвестно';
  if(isParking(c.category))obj['Оплата']=[c.parkingFeeMode,c.parkingAmount,c.parkingAmount?c.parkingCurrency:''].filter(Boolean).join(' ');
  for(const k of categoryFields(c.category))obj[k]=TRI_LABEL[c.facilityStatus[k]];
  for(const f of layer(c.category).fields||[])if(!f.archived)obj['· '+f.title]=display(f,answer(c,f));
  if(c.checkedAt)obj['Подтверждение места']=fmtDate(c.checkedAt);
  obj['Примечание']=splitAddressNote(c.notes).note;
  return obj;
 };
 const before=pairs(r.before),after=pairs(r.after);
 const card=(c,values,title)=>'<article class="card pad"><strong>'+title+'</strong>'+Object.entries(values).map(([k,v])=>'<div class="'+(before[k]!==after[k]?'changed':'')+'"><small>'+esc(k)+'</small>'+esc(v||'—')+'</div>').join('')+photoGrid(c)+planLink(c)+'</article>';
 return '<div class="road-compare">'+(r.before?card(r.before,before,'Было'):'')+card(r.after,after,'Предложено')+'</div>';
}
const onMap=kind=>kind==='near'?nearMode==='map':kind==='points'&&listMode==='map';
const layerSelect = (kind, selected) =>
  '<select aria-label="Слой" id="' +
  kind +
  '-layer"><option value="">Все слои</option>' +
  (onMap(kind)?mapLayers():LAYERS).map(
    (l) =>
      '<option ' +
      (selected === l.name ? 'selected' : '') +
      ' value="' +
      esc(l.name) +
      '">' +
      l.icon +
      ' ' +
      esc(l.title || l.name) +
      '</option>',
  ).join('') +
  '</select>';
function nearControls(){
 return '<div class="near-search-box">'+searchBox('near-search',nearQuery)+'</div><div class="near-filters">'+layerSelect('near',nearLayer)+
 '<select id="near-radius" aria-label="Радиус поиска">'+RADII.map(n=>'<option value="'+n+'" '+(n===radius?'selected':'')+'>'+n+' км</option>').join('')+'</select>'+
 '<button class="map-switch" data-mode="'+(nearMode==='map'?'list':'map')+'">'+(nearMode==='map'?'☰ Список':'Карта')+'</button></div>';
}
const gpsIcon='<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="7"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"/></svg>';
function nearPosition(){
  return '<button class="near-coords" data-action="manualCoords" aria-label="Ввести координаты"><small>Координаты · изменить</small><strong id="position">'+(pos?esc(pos.lat.toFixed(6)+', '+pos.lng.toFixed(6)):'Не определены')+'</strong></button>'+
    '<button class="near-gps" data-action="gps" '+(gpsBusy?'disabled':'')+'>'+gpsIcon+'<span>'+(gpsBusy?'Определяем…':'Моя позиция')+'</span></button>';
}
function nearby() {
  const title='<div class="near-heading"><h1>Что рядом?</h1><span>По прямой</span></div>';
  if(nearMode==='map')return '<section id="near-shell" class="near-shell"><div id="map" class="map-box near-map"><div class="placeholder"><h2>Загружаем карту…</h2><p>Если карты нет, доступен список точек.</p></div></div><div class="near-top">'+title+nearControls()+'<div id="result-count" class="result-count near-count"></div></div><div class="near-bottom"><div class="near-position">'+nearPosition()+'</div><div id="near-selected" hidden></div></div><div id="result-list" hidden></div></section>';
  return '<section class="near-list">'+title+nearControls()+'<div class="card pad near-position">'+nearPosition()+'</div><div id="result-count" class="result-count"></div><div id="result-list"></div></section>';
}
function renderNearSelected(items=results('near')){
  const el=$('#near-selected');if(!el)return;
  const item=items.find(({p})=>p.id===nearSelected);
  if(!item){nearSelected=null;el.hidden=true;el.innerHTML='';return;}
  const {p,d}=item,c=p.content,l=layer(c.category),{address,note}=splitAddressNote(c.notes);
  const city=formatPlace(c,nearQuery)||addressText(address),snippet=clearNoteMarkup(note).slice(0,115);
  el.hidden=false;
  el.innerHTML='<div class="near-card"><div class="near-card-head"><span class="layer-icon" style="background:'+l.color+'">'+glyph(l)+'</span><div class="fill"><strong>'+esc(c.name)+'</strong><small>'+esc([city||titleOf(c.category),fmtDist(d)].filter(Boolean).join(' · '))+'</small></div><button class="modal-close" data-action="closeNearPoint" aria-label="Закрыть карточку">×</button></div>'+
  (snippet?'<div class="near-card-note">'+esc(snippet)+'</div>':'')+'<div class="split"><button class="ghost" data-point="'+esc(p.id)+'">Описание ›</button><a class="primary" rel="noopener noreferrer" target="_blank" href="https://www.google.com/maps/dir/?api=1&amp;destination='+encodeURIComponent(c.lat+','+c.lng)+'">Маршрут</a></div></div>';
}
function allPoints() {
  return (
    '<div class="request-head"><h1>' +
    esc(listLayer ? titleOf(listLayer) : 'Результаты') +
    '</h1>' +
    (R().add ? '<button class="primary" data-nav="add">＋</button>' : '') +
    '</div><div class="controls">'+searchBox('search',query)+
    layerSelect('points', listLayer) +
    '<div class="chips"><button class="chip ' +
    (!facility ? 'active' : '') +
    '" data-facility="">Все удобства</button>' +
    FACILITIES.map(
      (k) =>
        '<button class="chip ' +
        (facility === k ? 'active' : '') +
        '" data-facility="' +
        esc(k) +
        '">' +
        esc(k) +
        '</button>',
    ).join('') +
    '</div></div><div class="seg">' +
    ['list', 'map']
      .map(
        (m, i) =>
          '<button data-view-mode="' +
          m +
          '" class="' +
          (listMode === m ? 'active' : '') +
          '">' +
          ['Список', 'Карта'][i] +
          '</button>',
      )
      .join('') +
    '</div>' +
    (listMode === 'map' ? '<div id="map" class="map-box"></div>' : '') +
    '<div id="result-count"  class="result-count"></div><div id="result-list"></div>'
  );
}
function results(kind) {
  const near=kind==='near',value=near?nearQuery:query,city=currentCity(value);
  return lookup(onMap(kind)?mapPoints():visible(),{layer:near?nearLayer:listLayer,query:value,facility:near?'':facility,city,
   pos:near?pos:null,radius:near&&pos&&!city&& !value.trim()?radius:null});
}
function pointRow(p, d, bulk = false) {
  const c = p.content,
    l = layer(c.category),
    fac = categoryFields(c.category)
      .filter((k) => c.facilityStatus[k] === 'yes')
      .join(' · ');
  return (
    '<button class="row point-row" ' +
    (bulk ? 'data-bulk="' + esc(p.id) + '"' : 'data-point="' + esc(p.id) + '"') +
    '><span class="layer-icon" style="background:' +
    l.color +
    '">' +
    glyph(l) +
    '</span><span class="fill"><strong>' +
    esc(c.name) +
    '</strong><small>' +
    esc(formatPlace(c,page==='explore'?explorer?.value()||'':page==='home'?homeValue:page==='near'?nearQuery:query)||formatCoordinates(c)) + '</small><small>'+esc([titleOf(c.category),fac].filter(Boolean).join(' · ')) +
    '</small></span>' +
    (bulk
      ? '<span class="badge">' + (bulkSelected.has(p.id) ? '✓' : 'Выбрать') + '</span>'
      : d !== null
        ? '<span class="distance">' + fmtDist(d) + '</span>'
        : '') +
    '<span class="arrow">›</span></button>'
  );
}
function renderResults(kind) {
  const items = results(kind),
    el = $('#result-list'),
    count = $('#result-count');
  if (!el || !count) return;
  const value=kind==='near'?nearQuery:query;
  renderCityHint(value);
  if(kind==='near'&&$('#near-radius'))$('#near-radius').disabled=!!value.trim();
  count.textContent=(kind==='near'&&value.trim()?'По всей базе · ':kind==='near'&&!pos?'Без GPS · ':'Найдено · ')+items.length;
  if (kind === 'near' && nearMode==='map'){
    el.hidden=true; if(map)redrawMap(items);renderNearSelected(items);return;
  }
  if (kind === 'points' && listMode === 'map') {
    el.hidden = true;
    if (map) redrawMap(items);
    return;
  }
  el.innerHTML = items.length
    ? '<div class="card">' + items.slice(0,moreCount).map(({ p, d }) => pointRow(p, d)).join('') + '</div>'+(items.length>moreCount?'<button class="ghost wide" data-action="morePoints">Показать ещё</button>':'')
    : '<div class="card empty">' +
      (kind === 'near' && !pos
        ? 'Выберите текущую позицию или введите координаты.'
        : 'Точек не найдено. Измените фильтр.') +
      '</div>';
  if (kind === 'near' && map) redrawMap(items);
}
async function gps(forForm = false, automatic=false) {
  if (!navigator.geolocation){notify('Геолокация недоступна. Введите координаты вручную.');return;}
  if(!forForm&&gpsBusy)return;
  const formEl=forForm?$('#point-form'):null,rev=forForm?null:++gpsSeq;
  if(!forForm){gpsBusy=true;const b=$('.near-gps');if(b){b.disabled=true;b.querySelector('span').textContent='Определяем…';}}
  if(!automatic)notify('Определяем местоположение…');
  const ticket=forForm?++editDraft.coordRev:0;
  const current=()=>forForm?!!formEl&&formEl.isConnected&&editDraft?.coordRev===ticket&&!editDraft.confirmed:rev===gpsSeq&&page==='near'&&R().active;
  const restore=()=>{if(!forForm&&rev===gpsSeq){gpsBusy=false;const b=$('.near-gps');if(b){b.disabled=false;b.querySelector('span').textContent='Моя позиция';}}};
  navigator.geolocation.getCurrentPosition(p=>{
    if(!current()){restore();return;}
    restore();
    const v={lat:+p.coords.latitude.toFixed(6),lng:+p.coords.longitude.toFixed(6)};
    if(forForm){formEl.elements.coords.value=formatCoordinates(v);editDraft.updateReset();editDraft.local?.change();preview();}
    else{pos=v;refitNear=true;nearSelected=null;render();}
    if(!automatic)notify('Координаты определены');
  },e=>{
    if(!current()){restore();return;}restore();
    notify(e.code===1?'Доступ к GPS запрещён. Введите координаты вручную.':'Не удалось определить GPS. Введите координаты вручную.');
  },{enableHighAccuracy:true,timeout:14000,maximumAge:15000});
}
function manualCoords() {
  modal(
    'Координаты',
    '<form id="coord-form"><div class="field"><label>Широта, долгота</label><input name="coords" required placeholder="52.2297, 21.0122" value="' +
      esc(pos ? formatCoordinates(pos) : '') +
      '"></div><button class="primary wide" type="submit">Найти точки</button></form>',
  );
}
function disposeMap() {
  if(explorer)mapMemory=explorer.memory();explorer?.destroy();explorer=null;
  mapSeq++;
  if (map) {
    if(page==='near' && nearMode==='map' && map.getCenter){nearView={center:map.getCenter(),zoom:map.getZoom()};}
    map.stop();map.remove();
    map = null;
    mapLayer = null;
  }
}
let leafletPromise = null;
function loadLeaflet() {
  if (globalThis.L) return Promise.resolve();
  if (!leafletPromise)
    leafletPromise = new Promise((res, rej) => {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = './leaflet.css';
      document.head.append(css);
      const s = document.createElement('script');
      s.src = './leaflet.js';
      s.onload = res;
      s.onerror = () => {
        leafletPromise = null;
        rej(Error('Не удалось загрузить карту'));
      };
      document.head.append(s);
    });
  return leafletPromise;
}
async function openMap() {
  if(page!=='near'||nearMode!=='map')return;
  const rev=++mapSeq,el=$('#map');
  try{
    await loadLeaflet();
    if(rev!==mapSeq||!el?.isConnected||page!=='near'||nearMode!=='map'||!R().active)return;
    if(map)return;
    el.innerHTML='';
    const start=pos?[pos.lat,pos.lng]:[52,18];
    map=L.map(el,{maxZoom:19,zoomControl:false,zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false}).setView(start,pos?10:5);
    tiles(map);
    mapLayer=L.layerGroup().addTo(map);
    redrawMap(results('near'));
    if(nearQuery.trim())fitSearch(results('near'));else if(pos&&refitNear){map.fitBounds(mapLayer.getLayers().find(x=>x instanceof L.Circle).getBounds(),{paddingTopLeft:[14,128],paddingBottomRight:[14,106],maxZoom:14,animate:false});refitNear=false;}
    else if(nearView&&!refitNear)map.setView(nearView.center,nearView.zoom,{animate:false});
    redrawMap(results('near'),true);map.on('moveend',()=>redrawMap(results('near'),true));
    map.on('click',()=>{nearSelected=null;renderNearSelected();});
    requestAnimationFrame(()=>{if(rev===mapSeq&&map)map.invalidateSize();});
  }catch(e){if(rev===mapSeq){el.innerHTML='<div class="placeholder"><h2>Карта недоступна</h2><p>Можно перейти в список.</p></div>';fail(e);}}
}
function fitSearch(items){
 if(!map||!items.length)return;
 map.fitBounds(items.map(({p})=>[p.content.lat,p.content.lng]),{paddingTopLeft:[16,140],paddingBottomRight:[16,100],maxZoom:16,animate:false});
}
function redrawMap(items,pan=false) {
  if (!mapLayer) return;
  mapLayer.clearLayers();
  if (page === 'points') {
    if (!pan&&items.length)
      map.fitBounds(
        items.map(({ p }) => [p.content.lat, p.content.lng]),
        { padding: [24, 24], maxZoom: 16 },
      );
  } else if(pos&&!nearQuery.trim()) {
    L.circle([pos.lat, pos.lng], {
      radius: radius * 1000,
      color: '#1263e9',
      fillOpacity: 0.07,
      weight: 1,
    }).addTo(mapLayer);
    L.circleMarker([pos.lat, pos.lng], {
      radius: 10,
      color: '#fff',
      fillColor: '#1263e9',
      fillOpacity: 1,
      weight: 2,
    })
      .bindTooltip('Ваша позиция')
      .addTo(mapLayer);
    L.circleMarker([pos.lat,pos.lng],{radius:3,color:'#fff',fillColor:'#fff',fillOpacity:1,weight:1,interactive:false}).addTo(mapLayer);
  }
  const groups=new Map(),bounds=map.getBounds().pad(.15);
  for(const item of items){
   const c=item.p.content;
   if(!bounds.contains(c))continue;
   const pt=map.project(c),k=Math.floor(pt.x/42)+','+Math.floor(pt.y/42);
   if(!groups.has(k))groups.set(k,[]);
   groups.get(k).push(item);
  }
  for (const group of groups.values()) {
    const {p,d}=group[0],l=layer(p.content.category),multi=group.length>1;
    const icon=L.divIcon({className:'mp-map-pin',html:'<span style="background:'+(multi?'#1263e9':l.color)+'">'+(multi?String(group.length):glyph(l))+'</span>',iconSize:[32,36],iconAnchor:[16,34]});
    const marker=L.marker([p.content.lat,p.content.lng],{icon,title:multi?group.length+' точек':p.content.name,keyboard:true,bubblingMouseEvents:false}).addTo(mapLayer);
    const title=document.createElement('span');title.textContent=multi?group.length+' точек в этом месте':p.content.name+(d==null?'':' · '+fmtDist(d));
    marker.bindTooltip(title);
    marker.on('click',()=>{if(multi){modal('Выберите точку','<div class="card">'+group.map(({p,d})=>pointRow(p,d)).join('')+'</div>');return;}if(page==='near'&&nearMode==='map'){nearSelected=p.id;renderNearSelected();}else details(p.id);});
  }
}
function newLayer() {
  modal(
    'Новая точка',
    (page==='drafts'?'':draftsShortcut())+'<p class="subtitle">Выберите слой</p><div class="card">' +
      activeLayers().map(
        (l) =>
          '<button class="row" data-new-layer="' +
          esc(l.name) +
          '"><span class="thumb" style="background:' +
          l.color +
          ';color:white">' +
          glyph(l) +
          '</span><span class="fill"><strong>' +
          esc(l.title || l.name) +
          '</strong></span><span class="arrow">›</span></button>',
      ).join('') +
      '</div>',
  );
}
const labelData = (k, v) =>
  '<div class="data-row"><span>' + esc(k) + '</span><span>' + esc(v || '—') + '</span></div>';
function localEdit(id){
 try{
   const uid=state.user.uid;
   const pending=listQueue(uid).find(j=>j.base?.id===id);
   return {pending,draft:listDrafts(uid).find(j=>j.base?.id===id)};
 }catch{return {}}
}
function editNotice(id){
 if(!R().edit)return '';
 const {pending,draft}=localEdit(id);
 if(pending)return '<button class="ghost wide" data-nav="outbox">Правка ожидает отправки ›</button>';
 if(draft)return '<button class="ghost wide" data-resume="'+esc(draft.id)+'">Продолжить черновик правки ›</button>';
 return '';
}
function details(id) {
  const p = state.points.find((x) => x.id === id);
  if (!p) {
    notify('Точка недоступна');
    return;
  }
  visit(id);modalPoint = p;
  const c = p.content,
    l = layer(c.category);
  let rows = '';
  if (isParking(c.category)&&c.parkingFeeMode!=='Неизвестно')
    rows += labelData(
      'Парковка',
      c.parkingFeeMode + (c.parkingAmount ? ' · ' + c.parkingAmount + ' ' + c.parkingCurrency : ''),
    );
  if (hasHours(c.category)&&(c.opens||c.closes)) rows += labelData('Время работы', hoursLabel(c));
  for (const k of categoryFields(c.category)) if(c.facilityStatus[k]!=='unknown')rows += labelData(k, TRI_LABEL[c.facilityStatus[k]]);
  if (isLoading(c.category)&&c.referenceRequired!=='unknown')
    rows += labelData(
      'Референс-номер',
      { yes: 'Нужен', no: 'Не нужен', unknown: 'Неизвестно' }[c.referenceRequired],
    );
  for(const f of l.fields||[])if(!f.archived&&answer(c,f))rows+=labelData(f.title,display(f,answer(c,f))||'—');
  const d = pos ? distance(pos, c) : null, parsed=splitAddressNote(c.notes), a=parsed.address;
  const photos=notePhotoURLs(parsed.note),notice=editNotice(id),pending=state.requests.find(r=>r.pointId===id&&r.status==='pending'&&isMine(r));
  const controls=notice||(pending?'<button class="ghost wide" data-request="'+esc(pending.id)+'">Правка на проверке ›</button>':R().edit?'<button class="ghost wide" data-edit="'+esc(id)+'">'+(R().publish?'Изменить информацию':'Предложить правку')+'</button>':'');

  modal(
    'Карточка точки',
    '<div class="detail-head"><span class="layer-icon" style="background:' +
      l.color +
      '">' +
      glyph(l) +
      '</span><div><h2>' +
      esc(c.name) +
      '</h2><small>' +
      esc(titleOf(c.category)) +
      (d !== null ? ' · ' + fmtDist(d) : '') +
      '</small></div>'+favoritesButton(id)+'<button class="blue more24" aria-label="Другие действия" data-more-point>•••</button></div>'+
      '<div id="more-point" class="card pad" hidden></div>'+
      '<small>'+esc(formatCoordinates(c))+'</small><button class="blue" data-show-map="'+esc(id)+'">На карте</button>'+tripButtons(p,R(),state.user.uid,esc)+visitButton(p,false)+
      (rows ? '<div class="card pad facts">' + rows + '</div>' : '') +
      (c.photos?.length?'<details class="card group24"><summary>Фотографии · '+c.photos.length+'</summary>'+photoGrid(c)+'</details>':'')+
      '<div class="section-title">Примечание</div><div class="card pad list-note">' +
      esc(clearNoteMarkup(parsed.note) || 'Нет текстового примечания') +
      '</div>'+
      (photos.length?'<div class="section-title">Фото из исходной карты</div><div class="card pad"><button class="ghost wide" data-action="showNotePhotos">Показать фото ('+photos.length+')</button><div id="note-photos"></div><small>Фото открываются из Google My Maps, доступ зависит от исходных разрешений.</small></div>':'')+
      clarification(p)+controls+(!notice&&!pending&&R().edit?'<button type="button" class="blue wide" data-photo-editor="'+esc(p.id)+'">'+(c.photos?.length?'Изменить фото':'＋ Добавить фото')+'</button>':'')+
      planPreview(c,esc)+ '<div id="more-items" hidden><details><summary>Обновления и автор</summary><div class="card pad">' +
      labelData('Добавил', p.imported ? p.source.meta?.originalAuthor || 'Импорт' : p.authorName) +
      labelData(
        'Создано',
        fmtDate(p.imported ? p.source.meta?.originalCreatedAt || p.createdAt : p.createdAt),
      ) +
      labelData('Обновлено', fmtDate(p.updatedAt)) +
      labelData('Версия', String(p.version)) +
      '</div></details><div class="stack" style="margin-top:11px"><details><summary>Описание и полная карточка</summary><div class="stack"><button class="ghost" data-action="copyDescription">Скопировать описание</button><button class="ghost" data-action="shareNote">Отправить описание</button><button class="ghost" data-action="share">Отправить всю карточку</button></div></details><button class="ghost wide" data-history="' +
      esc(p.id) +
      '">История изменений</button>' +
      (R().remove?'<button class="ghost danger wide" data-delete="'+esc(id)+'">Удалить точку</button>':'')+'</div></div>',
  );
  modalPoint = p; notePhotos=photos;

  if (!R().copy)
    document.querySelectorAll('#dialog [data-action^=copy]').forEach((x) => {
      if (x.dataset.action === 'copyCoords' && x.classList.contains('blue')) {
        x.disabled = true;
        x.textContent = formatCoordinates(c);
      } else x.remove();
    });
  if (!R().share) document.querySelectorAll('#dialog [data-action^=share]').forEach((x) => x.remove());
}
function radio(name, choices, value) {
  return (
    '<div class="choice">' +
    choices
      .map(
        ([v, l]) =>
          '<label><input '+(v==='unknown'?'aria-label="Неизвестно" ':'')+'type="radio" name="' +
          esc(name) +
          '" value="' +
          esc(v) +
          '" ' +
          (v === value ? 'checked' : '') +
          '><span>' +
          esc(l) +
          '</span></label>',
      )
      .join('') +
    '</div>'
  );
}
const field = (label, content) => '<div class="field"><label>' + esc(label) + '</label>' + content + '</div>';
function layerFields(c,l=layer(c.category)) {
  let s = '';
  if (isParking(c.category)) {
    s += field(
      'Парковка',
      radio(
        'parkingFeeMode',
        FEE_MODES.map((x) => [x, x]),
        c.parkingFeeMode,
      ),
    );
    s +=
      '<div id="price-fields" class="field-pair" ' +
      (c.parkingFeeMode === 'Платно' ? '' : 'hidden') +
      '>' +
      field(
        'Стоимость',
        '<input name="parkingAmount" inputmode="decimal" placeholder="10.00" value="' +
          esc(c.parkingAmount) +
          '">',
      ) +
      field(
        'Валюта',
        '<select name="parkingCurrency">' +
          CURRENCIES.map(
            (x) => '<option ' + (x === c.parkingCurrency ? 'selected' : '') + '>' + x + '</option>',
          ).join('') +
          '</select>',
      ) +
      '</div>';
  }
  if (hasHours(c.category))
    s +=
      '<section class="hours-editor"><div><strong>Время работы</strong><label class="always"><input type="checkbox" name="always" '+(allDay(c)?'checked':'')+'>24/7 · Круглосуточно</label></div>'+
      '<div class="field-pair road-times">'+
      ['opens','closes'].map((k,i)=>field(i?'Закрытие · до':'Открытие · с','<input type="time" aria-label="'+(i?'Закрытие':'Открытие')+'" name="'+k+'" '+(allDay(c)?'disabled':'')+' value="'+esc(allDay(c)?'':c[k])+'">')).join('')+'</div></section>';
  for (const k of categoryFields(c.category))
    s += field(
      k,
      radio(
        'facility-' + k,
        [['yes','Есть'],['no','Нет'],['unknown','?']],
        c.facilityStatus?.[k] || 'unknown',
      ),
    );
  if (isLoading(c.category))
    s += field(
      'Нужен референс-номер?',
      radio(
        'referenceRequired',
        [
          ['unknown', '?'],
          ['yes', 'Да'],
          ['no', 'Нет'],
        ],
        c.referenceRequired,
      ),
    );
  return s+customForm(l,c);
}
function bindDraft(record,seed){
 const f=$('#point-form'),model=editDraft,status=$('#draft-status');
 const p=model.existing;
 const base=p?{id:p.id,version:p.version,lastEventId:p.lastEventId,content:p.content}:null;
 const local=model.local=draftSession(state.user.uid,record,()=>({
   ...(model.step?{step:model.step}:{}),...(base?{base}:{}),
   ...(record?.retryOf?{retryOf:record.retryOf}:{}),suggestions:selectedSuggestions(),c:collect(f,false),coords:f.elements.coords.value,confirmed:!!model.confirmed&&model.confirmed===f.elements.coords.value,
   comment:f.elements.comment?.value??record?.comment??''
 }), (text,error=false)=>{status.textContent=text;status.classList.toggle('danger',error)});
 const change=e=>{if(e.target.name)local.change()};
 f.addEventListener('input',change);
 f.addEventListener('change',change);
 f.addEventListener('keydown',e=>{
   if(e.key==='Enter'&&e.target.tagName==='INPUT'&&e.target.name&&!e.isComposing)e.preventDefault();
 });
 $('#save-draft').onclick=()=>{
   if(model.processing||model.sending)return notify('Подождите завершения операции');
   local.change();
   if(!local.flush())return notify(status.textContent);
   close();notify('Сохранено · Мои изменения → Черновики');
 };
 if(record)status.textContent='Личный черновик на этом устройстве';
 else if(seed&&(seed.name||Number.isFinite(seed.lat))){local.change();local.flush()}
}
function flushDraft(){editDraft?.local?.flush()}
window.addEventListener('pagehide',flushDraft);
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushDraft()});
function form(category, existing = null, request = null, draft = null, record=null) {
  if (request ? !R().moderate : existing ? !R().edit : !R().add) return;
  const canDraft=!request;
  if(existing&&canDraft&&!record){
    const local=localEdit(existing.id);
    if(local.pending){
      nav('outbox');notify('Эта правка уже в очереди. Повторно вводить её не нужно.');return;
    }
    if(local.draft){
      record=local.draft;
      existing=record.base;
    }
  }
  const c = record ? structuredClone(record.c) : existing ? structuredClone(existing.content) : blankContent(category, draft ? (Number.isFinite(draft.lat)?draft:null) : pos);
  if(draft&&!existing){
   c.name=draft.name||'';

  }
  const parsed=splitAddressNote(c.notes);
  editDraft = { existing, c, request };
  modal(
    request
      ? 'Исправить заявку'
      : existing
        ? R().publish
          ? 'Редактировать точку'
          : 'Предложить правку'
        : record?'Черновик':'Новая точка',
    '<form id="point-form">' +
      (canDraft?'<div class="draft-bar"><small role="status" id="draft-status">Автосохранение на устройстве</small><button type="button" class="ghost" id="save-draft">Сохранить черновик</button></div>':'')+
      field(
        'Название *',
        '<input name="name" maxlength="160" required placeholder="Название точки" value="' +
          esc(c.name) +
          '">',
      ) +
      field(
        'Слой',
        '<select name="category" required>' +
          (activeLayers().some(l=>l.name===c.category)||!canDraft?'':'<option value="" selected disabled>Выберите действующий слой</option>')+
          LAYERS.filter(l=>!l.archived||!canDraft&&l.name===c.category).map(
            (l) =>
              '<option value="' +
              esc(l.name) +
              '" ' +
              (l.name === c.category ? 'selected' : '') +
              '>' +
              l.icon +
              ' ' +
              esc(l.title || l.name) +
              '</option>',
          ).join('') +
          '</select>',
      ) +
      '<section id="coord-panel">'+field(
        'Координаты *',
        '<input name="coords" required placeholder="52.2297, 21.0122" value="' +
          esc(record?.coords??(c.lat !== '' ? formatCoordinates(c) : '')) +
          '">',
      ) +
      '<div id="coord-tools"><div class="split road-geo"><button type="button" class="ghost" data-action="formGps">◎ Моя позиция</button><button type="button" class="ghost" id="open-place">⌕ Найти место</button></div>'+
      '<div id="road-lookup" hidden><div class="inline"><input id="road-query" aria-label="Город или место" placeholder="Город или место" type="search" enterkeyhint="search"><button id="road-find" class="primary" type="button">Найти</button></div><div id="road-options"></div></div></div><div id="preview" hidden></div> <button type="button" class="primary wide" id="coord-confirm">Подтвердить координаты</button> <div id="coord-status" hidden><strong role="status">✓ Подтверждено</strong><button type="button" class="ghost" id="coord-edit">Изменить</button></div> <button type="button" class="blue" hidden id="coord-reset">↶ Вернуть исходные</button></section><div id="layer-fields">' +
      layerFields(c) +
      '</div>' +
      field(
        'Примечание',
        '<textarea name="notes" rows="3" placeholder="Полезные подробности, без паролей и личных данных.">' +
          esc(parsed.note) +
          '</textarea>',
      ) +
      '<div id="suggestions"></div><section id="photo-editor"><label class="photo-pick ghost">＋ Добавить фото <span id="road-count" aria-live="polite"></span><input aria-label="Добавить фото" id="road-images" type="file" accept="image/*" multiple></label><div class="road-photos" id="road-gallery"></div><small>До трёх снимков. После публикации их увидят участники. Не добавляйте фото документов и личных данных.</small></section>' +
      '<button class="scheme-link" type="button" id="scheme-edit">Добавить схему территории</button><div id="editor-plan"></div>'+
      (request || R().publish
        ? ''
        : field(
            'Комментарий к заявке',
            '<textarea name="comment" rows="2" maxlength="4000" placeholder="Что изменилось и почему?">'+esc(record?.comment||'')+'</textarea>',
          )) +
      '<p class="tiny">' +
      (request
        ? 'Исходное предложение сохранится в заявке.'
        : R().publish
          ? 'Изменение опубликуется непосредственно.'
          : 'Точка или правка появится после утверждения.') +
      '</p><p id="point-error" class="danger" role="alert" hidden></p><button class="primary wide" type="submit">' +
      (request ? 'Утвердить с правками' : R().publish ? (existing?'Сохранить':'Опубликовать точку') : 'Отправить на проверку') +
      '</button></form>',
  );
  editDraft = { existing, c, request };
  if(draft){
    const note=document.createElement('p');note.className='tiny';
    note.textContent=(Number.isFinite(draft.accuracy)?'Точность GPS около '+Math.round(draft.accuracy)+' м. ':'')+'Для уточнения въезда нажмите на нужное место на мини-карте.';
    $('#coord-tools').append(note);
  }
  $('#open-place').onclick=()=>{const box=$('#road-lookup');box.hidden=!box.hidden;if(!box.hidden)$('#road-query').focus()};
  planEditor();attachGallery();locateInForm();suggestForm(record?.suggestions);setupCoordinates(record?record.confirmed:existing||request||draft?.mapConfirmed);
  if(canDraft)bindDraft(record,draft);
  if(!existing&&!request&&(!record||record.step)&&$('#point-form').insertAdjacentHTML){
    guidePoint(record,draft);
    if(draft&&(draft.mapConfirmed||draft.name||Number.isFinite(draft.lat))){editDraft.local.change();editDraft.local.flush()}
  }
}
function guidePoint(record,seed){
 const model=editDraft,f=$('#point-form'),name=f.elements.name,select=f.elements.category;
 const title=$('#dialog-content .modal-top h2'),back=$('#dialog-content .modal-top .blue');
 name.closest('.field').classList.add('guide-name');
 select.closest('.field').classList.add('guide-category');
 name.enterKeyHint='next';
 title.setAttribute('aria-live','polite');
 f.insertAdjacentHTML('afterbegin','<div id="guide-info"></div><div class="card" id="guide-layers"></div>');
 name.closest('.field').insertAdjacentHTML('afterend','<button class="primary wide" type="button" id="guide-next">Далее →</button>');
 const layers=$('#guide-layers'),next=$('#guide-next'),info=$('#guide-info');
 const shown=activeLayers();
 layers.innerHTML=shown.map((l,i)=>'<button type="button" class="row wide" data-index="'+i+'">'+mark(l)+'<span class="fill">'+esc(l.title||l.name)+'</span><span>›</span></button>').join('');
 const unlock=$('#coord-edit').onclick;
 function go(step,save=true){
  if(step>1&&!model.confirmed)step=1;
  if(step>2&&!select.value)step=2;
  if(step===4&&!name.value.trim())step=3;
  model.step=step;f.dataset.step=step;
  title.textContent='Шаг '+step+' из 4';
  info.innerHTML='<strong>'+['Подтвердите место на карте','Выберите слой','Введите название','Карточка предприятия'][step-1]+'</strong>'+
   (step===4?'<button type="button" id="guide-change"><b>'+esc(name.value)+'</b><small>'+esc(titleOf(select.value))+' · '+esc(f.elements.coords.value)+'</small><span>Изменить</span></button><small>Заполните то, что знаете. Остальное можно уточнить позже.</small>':'');
  if(step===4)$('#guide-change').onclick=()=>go(3);
  if(step===1&&model.confirmed)unlock();
  if(step!==1)clearPreview();
  $('#dialog').scrollTop=0;$('#dialog-content .modal-body').scrollTop=0;
  if(step===3){name.focus();name.select()}
  else if(step===1&&!f.elements.coords.value)f.elements.coords.focus();
  else if(step===4){model.previewPlan();name.blur();const first=$('#layer-fields').firstElementChild;(first||f.elements.notes.closest('.field')).classList.add('guide-first')}
  if(save){model.local.change();model.local.flush()}
 }
 back.onclick=e=>{
  if(model.step===1)return;
  e.stopPropagation();
  if(model.processing||model.sending)return notify('Подождите завершения операции');
  go(model.step-1);
 };
 layers.onclick=e=>{
  const b=e.target.closest('button[data-index]');if(!b)return;
  const layer=shown[+b.dataset.index];if(!layer)return;
  if(select.value!==layer.name){select.value=layer.name;select.dispatchEvent(new Event('change',{bubbles:true}))}
  go(3);
 };
 next.onclick=()=>{
  name.value=name.value.trim();
  if(!name.value){name.focus();notify('Укажите название точки');return}
  go(4);
 };
 f.addEventListener('keydown',e=>{
  if(e.key!=='Enter'||e.isComposing)return;
  if(e.target===name&&model.step===3){e.preventDefault();next.click()}
  if(e.target===f.elements.coords&&model.step===1){e.preventDefault();f.elements.coords.blur();$('#coord-confirm').scrollIntoView({block:'nearest'})}
 });
 f.addEventListener('change',e=>{
  if(model.step!==4||!e.target.closest('#layer-fields'))return;
  const control=e.target;
  if(control.name==='parkingFeeMode'&&control.value==='Платно'){
   queueMicrotask(()=>f.elements.parkingAmount?.focus());return;
  }
  if(control.name==='always'&&!control.checked)return;
  if(control.name==='opens'&&!f.elements.closes.value){f.elements.closes.focus();return}
  const group=control.closest('.hours-editor')||control.closest('.field');
  if(!group)return;
  const next=group.nextElementSibling;
  const target=next?.id==='price-fields'?next.nextElementSibling:next;
  const cue=target||f.elements.notes.closest('.field');
  f.querySelectorAll('.guide-first').forEach(el=>el.classList.remove('guide-first'));
  cue.classList.add('guide-first');
  cue.scrollIntoView({block:'nearest'});
 });
 model.advance=()=>go(2);
 go(record?.step||(seed?.mapConfirmed?2:1),false);
}
function setupCoordinates(saved){
  const draft=editDraft,field=$('#point-form').elements.coords;
  const panel=$('#coord-panel'),reset=$('#coord-reset'),confirm=$('#coord-confirm');
  const initial=Number.isFinite(draft.c.lat)?formatCoordinates(draft.c):'';
  draft.original=initial;
  draft.coordRev=0;
  function show(locked){
    draft.coordRev++;
    draft.confirmed=locked?field.value:null;
    field.readOnly=locked;
    panel.classList.toggle('locked',locked);
    $('#coord-tools').hidden=locked;
    $('#preview').inert=locked;
    $('#coord-status').hidden=!locked;
    confirm.hidden=locked;
    $('#road-lookup').hidden=true;
    $('#road-options').replaceChildren();
    draft.updateReset();draft.local?.change();
    preview();
  }
  draft.updateReset=()=>{
    reset.hidden=!draft.original||field.value===draft.original;
  };
  confirm.onclick=()=>{
    try{field.value=formatCoordinates(parseCoordinates(field.value))}
    catch(e){field.focus();notify(e.message);return}
    if(!draft.original)draft.original=field.value;
    show(true);draft.advance?.();
  };
  $('#coord-edit').onclick=()=>show(false);
  reset.onclick=()=>{field.value=draft.original;show(true);draft.advance?.()};
  show(!!saved&&!!initial);
}
function collect(form, validate = true) {
  const d = new FormData(form),
    prev = editDraft.c,
    c = {
      ...prev,
      name: d.get('name'),
      category: d.get('category'),
      notes: composeAddressNote(splitAddressNote(prev.notes).address,d.get('notes')),
      parkingFeeMode: d.get('parkingFeeMode') ?? 'Неизвестно',
      parkingAmount: d.get('parkingAmount') ?? '',
      parkingCurrency: d.get('parkingCurrency') ?? 'EUR',
      opens: d.get('always')?'00:00':d.get('opens') ?? '',
      closes: d.get('always')?'00:00':d.get('closes') ?? '',
      referenceRequired: d.get('referenceRequired') ?? 'unknown',
      facilityStatus: Object.fromEntries(FACILITIES.map((k) => [k, d.get('facility-' + k) ?? 'unknown'])),
    };
  readFields(layer(prev.category),c,d,validate);
  if (validate){
    const selected=selectedSuggestions();
    const final=selected.length?applySuggestions(c,matchingSuggestions(c,selected)):c;
    const value=normalizeContent({...final,...parseCoordinates(d.get('coords'))});
    if(editDraft.existing&&(value.lat!==editDraft.existing.content.lat||value.lng!==editDraft.existing.content.lng))value.notes=String(d.get('notes')||'');
    return value;
  }
  try {
    Object.assign(c, parseCoordinates(d.get('coords')));
  } catch {}
  return c;
}
function requestDiff(r) {
  return diffContent(r.before, r.after)
    .map(
      (x) =>
        '<div class="tiny">' +
        esc(x.label) +
        '</div><div class="diff"><div class="diff-before">' +
        esc(x.before ?? '—') +
        '</div><div class="diff-after">' +
        esc(x.after ?? '—') +
        '</div></div>',
    )
    .join('');
}
function requestRow(r) {
  return (
    '<button class="row" data-request="' +
    esc(r.id) +
    '"><span class="thumb">' +
    (r.kind === 'new' ? '+' : '✎') +
    '</span><span class="fill"><strong>' +
    esc(r.after.name) +
    '</strong><small>' +
    esc(r.authorName) +
    ' · ' +
    fmtDate(r.createdAt) +
    '</small></span><span class="badge ' +
    r.status +
    '">' +
    { pending: 'Ожидает', approved: 'Принято', rejected: 'Отклонено' }[r.status] +
    '</span><span class="arrow">›</span></button>'
  );
}
function moderation(mine = false) {
  const rr = R(),
    req = state.requests
      .filter((r) => !mine || r.authorEmail === state.user.email)
      .sort(
        (a, b) =>
          (a.status === 'pending' ? -1 : 1) - (b.status === 'pending' ? -1 : 1) ||
          b.createdAt.localeCompare(a.createdAt),
      );
  return (
    '<h1>' +
    (mine ? 'Мои заявки' : 'Заявки') +
    '</h1><p class="subtitle">' +
    (mine
      ? 'История отправленных предложений'
      : rr.moderate
        ? 'Проверка новых точек и правок'
        : 'Просмотр заявок · без права решений') +
    '</p>' +
    (!mine && rr.moderate ? quick(req) : '') +
    '<input type="search" id="queue-search" placeholder="Поиск по заявкам"><div class="card" id="queue-list">' +
    (req.length ? req.map(requestRow).join('') : '<div class="empty">Нет заявок</div>') +
    '</div>'
  );
}
function requestDetail(id) {
  const r = state.requests.find((x) => x.id === id);
  if (!r) return;
  const cur = state.points.find((p) => p.id === r.pointId),
    conflict =
      r.status === 'pending' &&
      (r.kind === 'new' ? !!cur : !cur || cur.version !== r.baseVersion || !contentEquals(cur, r.before));
  modal(
    'Заявка на ' + (r.kind === 'new' ? 'новую точку' : 'правку'),
    '<div class="request-head"><strong>' +
      esc(r.after.name) +
      '</strong><span class="badge ' +
      r.status +
      '">' +
      { pending: 'Ожидает', approved: 'Принято', rejected: 'Отклонено' }[r.status] +
      '</span></div>' +
      labelData('Автор', r.authorName) +
      labelData('Отправлено', fmtDate(r.createdAt)) +
      labelData('Комментарий', r.comment || '—') +
      compareCards(r)+planPreview(r.after,esc)+'<h2>Изменения</h2>' +
      requestDiff(r) +
      (r.decision?.published
        ? '<h2>Правки проверяющего</h2>' + requestDiff({ before: r.after, after: r.decision.published })
        : '') +
      (conflict
        ? '<p class="note danger">Версия точки уже изменилась. Утверждение запрещено; отклоните заявку и попросите водителя подать новую.</p>'
        : '') +
      (r.decision
        ? '<div class="card pad">' +
          labelData('Проверил', r.decision.actorName) +
          labelData('Решение', fmtDate(r.decision.createdAt)) +
          labelData('Причина', r.decision.reason) +
          '</div>'
        : '') +
      (r.status==='rejected'&&isMine(r)&&R()[r.kind==='new'?'add':'edit']?'<button class="primary wide" data-revise="'+esc(r.id)+'">Исправить и отправить заново</button>':'')+
      (r.status==='approved'&&cur?'<button class="ghost wide" data-point="'+esc(cur.id)+'">Открыть точку</button>':'')+
      (r.status === 'pending' && R().moderate
        ? '<form id="decision-form" data-id="' +
          esc(id) +
          '">' +
          field('Причина решения', '<textarea name="reason" maxlength="4000" rows="3"></textarea>') +
          '<button type="button" class="ghost wide" data-fix="' +
          esc(id) +
          '" ' +
          (conflict ? 'disabled' : '') +
          '>Исправить перед публикацией</button><div class="split"><button type="submit" class="primary" name="decision" value="approve" ' +
          (conflict ? 'disabled' : '') +
          '>Утвердить</button><button type="submit" class="danger-btn" name="decision" value="reject">Отклонить</button></div></form>'
        : ''),
  );
}
function deletedRows(){
 if(!R().owner)return [];
 const active=new Set(state.points.map(p=>p.id)),latest=new Map();
 for(const h of state.history){
   if(h.kind!=='delete'||!h.before||!h.public||active.has(h.pointId))continue;
   const prev=latest.get(h.pointId);
   if(!prev||prev.createdAt<h.createdAt)latest.set(h.pointId,h);
 }
 return [...latest.values()].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
}
function trashPage(){
 if(!R().owner)return '';
 const rows=deletedRows();
 return '<h1>Корзина · '+rows.length+'</h1><p class="subtitle">Выберите точку, чтобы проверить данные перед возвратом на карту.</p>'+
 (rows.length?'<input type="search" id="trash-search" aria-label="Поиск в корзине" placeholder="Название, слой или координаты"><div class="card" id="deleted-list">'+
 rows.map(h=>'<button class="row wide" data-recover="'+esc(h.id)+'">'+mark(layer(h.before.category))+
 '<span class="fill"><strong>'+esc(h.before.name)+'</strong><small>'+esc(titleOf(h.before.category))+' · '+esc(formatCoordinates(h.before))+'</small><small>'+esc(fmtDate(h.createdAt))+' · '+esc(h.actorName)+'</small></span><span class="arrow">›</span></button>').join('')+'</div><p id="trash-empty" hidden>Совпадений нет</p>':
 '<div class="card empty">'+(state.ready?.history===false?'История ещё не загружена':'Корзина пуста')+'</div>');
}
function priorVersion(h){
 if(!h.public||!['edit','approve','create','import'].includes(h.kind))return null;
 return h.before||h.after;
}
function versionButton(h,p){
 if(!p||!R().edit||!R().publish)return '';
 const c=priorVersion(h);
 if(!c||contentEquals(p,c))return '';
 return '<button class="ghost wide" data-recover="'+esc(h.id)+'">'+(h.before?'Вернуть версию до этой правки':'Вернуть эту версию')+'</button>';
}
function recoverPreview(id){
 const h=state.history.find(x=>x.id===id);
 if(!h)return notify('Обновите историю');
 const trash=h.kind==='delete',p=state.points.find(x=>x.id===h.pointId);
 if(trash?!deletedRows().some(x=>x.id===id):!versionButton(h,p))return notify('Обновите список версий');
 const c=trash?h.before:priorVersion(h);
 const local=localEdit(h.pointId);
 const queued=local.pending||local.draft||state.requests.some(r=>r.status==='pending'&&r.pointId===h.pointId);
 const heading=trash?'Вернуть точку на карту?':'Вернуть версию?';
 modal(heading,'<p class="tiny">'+(trash?'Удаление':h.before?'До изменения':'Версия')+' · '+esc(fmtDate(h.createdAt))+' · '+esc(h.actorName)+'</p>'+
 (trash?'<div class="card pad"><p class="list-note">'+esc(description(c,{coordinates:true}))+'</p>'+photoGrid(c)+planLink(c)+'</div>':compareCards({before:p.content,after:c}))+
 '<p>'+(trash?'Точка вернётся под прежним идентификатором. История сохранится.':'Эту версию увидят все. Текущие данные останутся в истории.')+'</p>'+
 (queued?'<p class="note">Есть черновик или ожидающая правка. После возврата проверьте её заново.</p>':'')+
 '<div class="point-manage"><button class="ghost" id="cancel-recover">Отмена</button><button class="primary" id="confirm-recover">Восстановить</button></div><p role="status" id="recover-status"></p>');
 const cancel=$('#cancel-recover'),ok=$('#confirm-recover'),status=$('#recover-status');
 cancel.onclick=()=>trash?close():historyPoint(h.pointId);
 cancel.focus();
 ok.onclick=()=>run(async()=>{
   cancel.disabled=true;
   try{
     await backend.recoverPoint(h,trash?null:p);
     if(ok.isConnected)close();
     notify(trash?'Точка восстановлена':'Версия восстановлена');
   }catch(e){
     status.textContent=explain(e)+' История сохранена. Проверьте состояние точки перед повтором.';
     if(!ok.isConnected)notify(status.textContent);
   }finally{cancel.disabled=false}
 },ok);
}
function historyPoint(id) {
  const point=state.points.find(x=>x.id===id);
  const hs = state.history
    .filter((h) => h.pointId === id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  modal(
    'История изменений',
    hs.length
      ? hs
          .map(
            (h) =>
              '<div class="card pad" style="margin-bottom:9px"><strong>' +
              esc(
                {
                  create: 'Создание',
                  edit: 'Редактирование',
                  approve: 'Утверждение',
                  reject: 'Отклонение',
                  delete: 'Удаление',
                  import: 'Импорт',
                }[h.kind] || h.kind,
              ) +
              '</strong><p class="tiny">' +
              esc(h.actorName) +
              ' · ' +
              fmtDate(h.createdAt) +
              '</p>' +
              (h.reason && !(h.kind==='delete'&&h.reason.startsWith('RM21 ')) ? '<p class="list-note">' + esc(h.reason.replace(/^(Восстановлено из корзины|Возврат к версии из истории) · [A-Za-z0-9_-]+$/,'$1')) + '</p>' : '') +
              versionButton(h,point) +
              (h.after
                ? diffContent(h.before, h.after)
                    .map(
                      (x) =>
                        '<div class="tiny">' +
                        esc(x.label) +
                        '</div><div class="diff"><div class="diff-before">' +
                        esc(x.before ?? '—') +
                        '</div><div class="diff-after">' +
                        esc(x.after ?? '—') +
                        '</div></div>',
                    )
                    .join('')
                : '') +
              '</div>',
          )
          .join('')
      : '<div class="empty">История пока отсутствует</div>',
  );
}
function portable(){
 return '<details class="card pad"><summary>Перенос на другое устройство</summary><p class="tiny">Файл содержит ваши черновики и очередь, включая фотографии. Откройте его под тем же аккаунтом. Существующие записи не заменяются. После переноса очереди нажмите «Повторить» вручную.</p><div class="split"><button class="ghost" data-personal="save">Скачать</button><button class="ghost" data-personal="load">Из файла</button></div></details>';
}
function personalTransfer(mode){
 const uid=state.user.uid;
 if(!R().write)return;
 if(mode==='save')return download(pack(uid),'RoadMaps-personal.json','application/json');
 const f=document.createElement('input');f.type='file';f.accept='.json,application/json';
 f.onchange=async()=>{
   try{
     const file=f.files[0];if(!file)return;
     if(file.size>16000000)throw Error('Файл слишком большой');
     const text=await file.text();
     if(uid!==state.user?.uid||!R().write||!confirm('Добавить записи в черновики и очередь на этом устройстве?'))return;
     const r=unpackPersonal(uid,text);
     render();notify('Черновики · '+(r.added-r.queued)+' · Очередь · '+r.queued+' · Уже есть · '+r.skipped+' · Ошибки · '+r.invalid);
   }catch(e){render();fail(e)}
 };f.click();
}
async function autoFiles(){
 const uid=state.user.uid;
 if(!R().transfer)return;
 const records=await copies(uid);
 if(uid!==state.user?.uid||!R().transfer)return;
 modal('Автокопии карты','<p class="tiny">До трёх локальных копий. Снимок создаётся при первой полной синхронизации за день UTC. Очистка данных браузера удалит копии. Для восстановления скачайте JSON и откройте его через импорт.</p>'+
 (records.map((r,i)=>'<button class="ghost wide" data-snapshot="'+i+'">'+esc(fmtDate(r.at))+' · '+r.size+' точек ↓</button>').join('')||'<p>На этом устройстве ещё нет копий.</p>'));
 for(const b of document.querySelectorAll('[data-snapshot]'))b.onclick=()=>{
   if(uid===state.user?.uid&&R().transfer){const x=records[b.dataset.snapshot];download(x.data,'RoadMaps-'+new Date(x.at).toISOString().slice(0,10)+'.json','application/json')}
 };
}
function audit(){
 if(!R().stats)return;
 const rows=state.history.filter(h=>h.before||h.after).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 let limit=60;
 modal('Журнал точек','<input type="search" placeholder="Точка или участник" aria-label="Поиск по журналу" id="audit-search"><div id="audit-list"></div><button class="ghost wide" id="audit-more">Ещё</button>');
 const input=$('#audit-search'),more=$('#audit-more'),live=new Set(state.points.map(p=>p.id));
 function draw(){
   const list=rows.filter(h=>fold([h.before?.name,h.after?.name,h.actorName].join(' ')).includes(fold(input.value)));
   more.hidden=list.length<=limit;
   $('#audit-list').innerHTML=list.slice(0,limit).map(h=>{
     const action=live.has(h.pointId)?'data-point="'+esc(h.pointId)+'"':R().owner&&h.kind==='delete'&&h.public?'data-recover="'+esc(h.id)+'"':'disabled';
     return '<button class="row wide" '+action+'><span class="fill"><strong>'+esc((h.after||h.before).name)+'</strong><small>'+esc(({delete:'Удаление',create:'Добавление',edit:'Правка',reject:'Отклонение',restore:'Возврат',approve:'Одобрение'})[h.kind]||h.kind)+' · '+esc(h.actorName)+' · '+esc(fmtDate(h.createdAt))+'</small></span></button>';
   }).join('')||'<p>Нет записей</p>';
 }
 input.oninput=()=>{limit=60;draw()};more.onclick=()=>{limit+=60;draw()};draw();
}
function reviewDuplicates(){
 if(!R().owner)return;
 const pairs=candidates(state.points);
 modal('Возможные дубли · '+pairs.length,'<p class="tiny">Точки одного слоя в пределах 30 м или с одинаковым названием в пределах 200 м. Разные въезды могут находиться рядом.</p>'+
 (pairs.map(({keep,drop,m})=>'<button class="row wide" data-pair="'+esc(keep.id)+'" data-other="'+esc(drop.id)+'"><span class="fill"><strong>'+esc(keep.content.name)+' · '+esc(drop.content.name)+'</strong><small>'+esc(titleOf(keep.content.category))+' · '+Math.round(m)+' м</small></span>›</button>').join('')||'<p>Совпадений нет</p>'));
}
function previewMerge(a,b){
 if(!R().owner)return;
 const [keep,drop]=[a,b].map(id=>state.points.find(p=>p.id===id));
 if(!keep||!drop||a===b)return notify('Обновите список точек');
 let merged,issue;
 try{
   for(const id of [a,b]){
     const local=localEdit(id);
     if(local.pending||local.draft||state.requests.some(r=>r.pointId===id&&r.status==='pending'))throw Error('Сначала завершите текущие правки');
   }
   merged=combine(keep.content,drop.content);
 }catch(e){issue=e.message}
 modal('Сравнение точек',compareCards({before:keep.content,after:drop.content}).replace('>Было<','>Оставить<').replace('>Предложено<','>В корзину<')+
 '<button class="ghost wide" data-pair="'+esc(b)+'" data-other="'+esc(a)+'">Поменять местами</button>'+
 (merged?'<p>Сохранятся название и координаты первой точки. Вторая уйдёт в корзину.</p><div class="card pad"><strong>Результат</strong><p class="list-note">'+esc(description(merged))+'</p>'+photoGrid(merged)+planLink(merged)+'</div><button class="primary wide" id="merge-now">Объединить</button>':'<p class="note">'+esc(issue)+'</p>'));
 if(merged)$('#merge-now').onclick=async e=>{
   if(!confirm('Перенести «'+drop.content.name+'» в корзину и оставить «'+keep.content.name+'»?'))return;
   const btn=e.currentTarget;btn.disabled=true;
   try{await backend.mergePoints(keep,drop,merged);if(btn.isConnected)close();notify('Точки объединены')}catch(err){btn.disabled=false;fail(err)}
 };
}
function bulkMove(){
 if(!R().remove||!R().publish||!R().edit)return;
 const category=$('#move-layer').value;
 if(!LAYERS.some(l=>l.name===category&&!l.archived))return notify('Выберите действующий слой');
 const jobs=[],uid=state.user.uid;
 for(const p of state.points.filter(p=>bulkSelected.has(p.id)&&p.content.category!==category)){
   const local=localEdit(p.id);
   if(local.pending||local.draft||state.requests.some(r=>r.pointId===p.id&&r.status==='pending'))throw Error('Есть незавершённая правка · '+p.content.name);
   jobs.push({base:{id:p.id,version:p.version,lastEventId:p.lastEventId,content:p.content},c:moveContent(p.content,category)});
 }
 if(!jobs.length||jobs.length>20)return notify('Выберите от 1 до 20 точек другого слоя');
 if(!confirm('Отправить в очередь перенос в «'+titleOf(category)+'»?\n'+jobs.map(j=>j.c.name).join('\n')))return;
 let n=0;
 try{
   for(const j of jobs){
     const local=draftSession(uid,null,()=>({...j,coords:formatCoordinates(j.c),confirmed:true}),()=>{});
     enqueue(local,j.c,'Перенос слоя',true);bulkSelected.delete(j.base.id);n++;
   }
 }finally{render();notify('В очереди · '+n+' из '+jobs.length);retrySaved()}
}

function admin(){
 if(!canManage())return '';
 const r=R(),pending=state.requests.filter(x=>x.status==='pending').length;
 const group=(title,body,open=false)=>body?'<details class="card group24" '+(open?'open':'')+'><summary>'+title+'</summary>'+body+'</details>':'';
 const metric=(attr,title,n)=>'<button '+attr+'><b>'+n+'</b>'+title+'</button>';
 return '<h1>Администрирование</h1><div class="metrics24">'+
 (r.moderate?metric('data-nav="moderation"','Заявки',pending):'')+
 (r.owner?metric('data-action="dupes"','Пары дублей',candidates(state.points).length)+metric('data-nav="trash"','Корзина',deletedRows().length):'')+'</div>'+
 group('Модерация',(r.moderate?row('✓','Заявки','На проверке и история','moderation',badge(pending)):'')+
 (r.owner?rowAction('≋','Возможные дубли','Сравнение и объединение','dupes'):'')+
 (canDismiss()?row('?','Нужно уточнить','По видимым слоям','tasks',badge(taskRows().length)) :''),pending>0)+
 group('Участники',(r.users?row('♙','Пользователи','Роли и права','users',badge(state.invites.length)):'')+
 (r.stats?row('▥','Аналитика','Активность и рейтинг','stats'):''))+
 group('Управление картой',(r.owner?rowAction('▦','Конструктор карты','Слои и вопросы','layers'):'')+
 (r.remove?row('×','Групповые операции',r.publish&&r.edit?'Перенос и удаление':'Удаление','bulk'):''))+
 group('Данные и безопасность',(r.stats?rowAction('↻','Журнал точек','Поиск по участнику и названию','audit'):'')+
 (r.owner?row('↶','Корзина','Восстановление точек','trash',badge(deletedRows().length)):'')+
 (r.transfer?row('⇅','Резервные копии и обмен','Импорт и экспорт','transfer'):'')+
 '<details class="pad"><summary>Сервисы и лимиты</summary>'+monitor(state)+'</details>');
}
function users() {
  return (
    '<h1>Пользователи</h1><p class="subtitle">Приглашения, роли и индивидуальные права</p>' +
    (R().users
      ? (backend.local?'<p class="note">Тестовый список на устройстве. Google-доступ не выдаётся.</p>':'')+'<button class="primary wide" data-action="newInvite">＋ Добавить по email</button>'
      : '<p class="note">У вас право просмотра. Изменять доступ может владелец или уполномоченный администратор.</p>') +
    '<div class="section-title">Владелец</div><div class="card"><div class="row"><span class="thumb">♛</span><span class="fill"><strong>Суперадминистратор</strong><small>Полный доступ</small></span></div></div><div class="section-title">Участники · ' +
    state.invites.length +
    '</div><input id="user-filter" type="search" placeholder="Имя или email" aria-label="Найти участника"><div class="card" id="user-rows">' +
    (state.invites.length
      ? state.invites
          .map(
            (inv) =>
              '<button class="row" data-invite="' +
              esc(inv.email) +
              '"><span class="thumb">♙</span><span class="fill"><strong>' +
              esc(inv.name || inv.email) +
              '</strong><small>' +
              esc(inv.email) +
              ' · ' +
              esc(ROLE_LABEL[inv.role]) +
              '</small></span><span class="badge ' +
              (inv.role === 'blocked' ? 'rejected' : inv.lastSeen ? 'approved' : 'pending') +
              '">' +
              (inv.permissions?.until > Date.now()
                ? 'Заморожен'
                : inv.role === 'blocked'
                  ? 'Блок'
                  : inv.lastSeen
                    ? 'Активен'
                    : 'Приглашён') +
              '</span><span class="arrow">›</span></button>',
          )
          .join('')
      : '<div class="empty">Нет приглашений</div>') +
    '</div>'
  );
}
function inviteForm(inv = null) {
  const can = R().users && (R().owner || inv?.role !== 'admin');
  const roles = R().owner
    ? ['admin', 'contributor', 'viewer', 'blocked']
    : ['contributor', 'viewer', 'blocked'];
  if (!can) {
    modal(
      'Профиль участника',
      labelData('Email', inv?.email) +
        labelData('Роль', ROLE_LABEL[inv?.role]) +
        labelData('Управление пользователями', inv?.permissions?.users ? 'Да' : 'Нет') +
        labelData('Модерация', inv?.permissions?.moderate ? 'Да' : 'Нет') +
        labelData('Импорт и экспорт', inv?.permissions?.transfer ? 'Да' : 'Нет'),
    );
    return;
  }
  modal(
    inv ? 'Настройки участника' : 'Добавить участника',
    '<form id="invite-form">' +
      field(
        'Email Google',
        '<input type="email" name="email" required maxlength="254" value="' +
          esc(inv?.email || '') +
          '" ' +
          (inv ? 'readonly' : '') +
          ' placeholder="name@gmail.com">',
      ) +
      field(
        'Роль',
        '<select name="role">' +
          roles
            .map(
              (x) =>
                '<option value="' +
                x +
                '" ' +
                ((inv?.role || 'contributor') === x ? 'selected' : '') +
                '>' +
                ROLE_LABEL[x] +
                '</option>',
            )
            .join('') +
          '</select>',
      ) +
      (R().owner?'<button type="button" class="ghost wide" data-action="trusted">Шаблон «Доверенный водитель»</button><small>Роль администратора с прямой публикацией своих точек и правок. Без удаления, экспорта, статистики и управления другими участниками.</small>':'')+
      grantForm(inv) +
      (inv&&inv.role!=='blocked'?'<button type="button" class="ghost danger wide" data-ban="'+esc(inv.email)+'">Заблокировать</button>':'')+
      '<p class="note">'+(backend.local?'Проверка ролей на устройстве. Доступ в общую базу не выдаётся.':'Доступ по подтверждённому Google-аккаунту. Отправьте ссылку отдельно.')+'</p><button class="primary wide" type="submit">Сохранить доступ</button>' +
      (inv
        ? '<button type="button" class="ghost danger wide" style="margin-top:9px" data-remove-invite="' +
          esc(inv.email) +
          '">Удалить доступ</button>'
        : '') +
      '</form>',
  );
}
let period=7,reportData=null,reportBusy=false,reportError='',reportGeneration=0,searchTimer;
const metrics=tracker(data=>backend.recordVisit(data));
function syncConsent(){
 clearTimeout(searchTimer);
 metrics.account(R().active&&!state.member?.publicMap?state.user?.uid:null);
}
const disclosure='Владелец увидит ID аккаунта, время входа, примерное активное время и счётчики действий. Без GPS, названий точек и текста поиска. Участие добровольное. Отключить на этом устройстве можно в профиле в разделе «Хранение данных».';
function chooseMetrics(on){
 try{setChoice(state.user.uid,on);syncConsent();render();notify(on?'Статистика включена':'Статистика отключена')}
 catch{render();notify('Не удалось сохранить выбор на устройстве')}
}
function bindMetrics(){
 document.addEventListener('visibilitychange',()=>metrics.visibility(!document.hidden));
 window.addEventListener('pagehide',()=>metrics.visibility(false));
 window.addEventListener('pageshow',()=>metrics.visibility(!document.hidden));
 window.addEventListener('storage',syncConsent);
 setInterval(()=>metrics.pulse(),120000);
 for(const type of ['pointerdown','keydown'])document.addEventListener(type,()=>metrics.interact(),{passive:true});
 document.addEventListener('input',e=>{
  if(e.target.id!=='explore-search')return;
  clearTimeout(searchTimer);
  if(e.target.value.trim())searchTimer=setTimeout(()=>metrics.interact('search'),900);
 });
 document.addEventListener('click',e=>{
  const b=e.target.closest('button,a');if(!b)return;
  const d=b.dataset;
  const k=d.drive||b.matches('.trip a,.drive-pin')?'route':d.cloneCoord||d.action==='copyDescription'?'copy':d.sendCoord||d.action==='share'?'share':b.matches('.base-switch button:last-child')?'sat':d.nav==='add'||b.matches('.exp-add')?'add':d.edit||d.photoEditor?'edit':null;
  if(k)metrics.interact(k);
 },true);
}
function report(){
 if(!R().owner)return '';
 if(reportBusy)return '<p class="note">Загружаем посещения…</p>';
 if(reportData)return visitsReport(reportData,period);
 return '<section class="card pad"><strong>Посещения</strong><p class="tiny">'+esc(reportError||'Только с согласия участников. До 1 000 последних сеансов за 30 дней.')+'</p><button class="blue wide" data-load-visits>Загрузить посещения</button></section>';
}
async function loadVisits(){
 if(!R().owner||reportBusy)return;
 const generation=++reportGeneration;
 reportBusy=true;reportError='';render();
 try{const data=await backend.readVisits();if(generation===reportGeneration&&R().owner)reportData=data}
 catch(e){if(generation===reportGeneration){reportData=null;reportError=explain(e)}}
 finally{if(generation===reportGeneration){reportBusy=false;if(page==='stats')render()}}
}
function businessStats(){
 return '<h1>Аналитика</h1>'+periodBar(period)+report()+
 (state.ready?.requests===false||state.ready?.history===false?'<p class="note">Загрузка данных не завершена. Итоги могут быть неполными.</p>':'')+
 workReport(state,period)+
 '<details class="card group24"><summary>Статистика и рейтинг за всё время</summary><div class="pad">'+stats()+'</div></details>';
}

function stats() {
  const s = statistics(state.requests, state.points, state.history);
  for(const x of s.people)x.score=activity(state.history,x.email);
  s.people.sort((a,b)=>b.score-a.score);
  return (
    '<p class="subtitle">Счётчики на основе опубликованных точек, заявок и решений</p><div class="card home-counter"><div><strong>' +
    s.imported +
    '</strong><small>Исторических импортированных точек</small></div><span class="counter-icon">⇅</span></div><div class="section-title">Участники по баллам</div>' +
    (s.people.length
      ? s.people
          .map(
            (x) =>
              '<div class="card stats-card" style="margin-bottom:9px"><strong>' +
              esc(x.name) +
              '</strong><p class="tiny">' +
              esc(x.email)+' · Баллы '+x.score +
              '</p><div class="stats-grid"><div><b>' +
              x.added +
              '</b>Добавлено</div><div><b>' +
              x.newApproved +
              '</b>Утверждено</div><div><b>' +
              x.newPending +
              '</b>Ожидает</div><div><b>' +
              x.newRejected +
              '</b>Отклонено</div><div><b>' +
              x.edits +
              '</b>Правок</div><div><b>' +
              x.editApproved +
              '</b>Принято правок</div><div><b>' +
              x.editPending +
              '</b>Правки ожидают</div><div><b>' +
              x.editRejected +
              '</b>Правки отклонены</div><div><b>' +
              x.decisions +
              '</b>Решений</div></div><button class="ghost wide" style="margin-top:8px" data-user-stat="' +
              esc(x.email || x.uid) +
              '">Активность</button></div>',
          )
          .join('')
      : '<div class="card empty">Пока нет активности</div>')
  );
}
function userStat(email) {
  const rs = state.requests.filter((r) => r.authorEmail === email || r.authorUid === email);
  const hs = state.history.filter((h) => h.actorEmail === email || h.actorUid === email);
  modal(
    'Активность участника',
    '<h2>Заявки</h2><div class="card">' +
      (rs.length ? rs.map(requestRow).join('') : '<div class="empty">Нет заявок</div>') +
      '</div><h2>История действий</h2><div class="card pad">' +
      (hs.length ? hs.map((h) => labelData(h.kind, fmtDate(h.createdAt))).join('') : 'Нет действий') +
      '</div>',
  );
}
function transfer(){
 const first=LAYERS.find(l=>state.points.some(p=>p.content.category===l.name));
 return '<h1>Резервная копия и экспорт</h1><p class="subtitle">Основная база — RoadMaps. Файлы загружаются в Google вручную.</p>'+
 '<div class="card pad"><strong>'+state.points.length+' точек с GPS</strong><p class="tiny">Без координат · '+state.unlocated.length+' — только в резервной копии</p>'+
 '<div class="split"><button class="primary" data-action="exportKmz">Вся карта KMZ</button><button class="ghost" data-action="exportKml">KML</button></div>'+
 '<div class="section-title">Обновить один слой</div>'+layerSelect('csv',first?.name).replace('<option value="">Все слои</option>','')+
 '<button class="primary wide" data-action="csv">Скачать слой CSV</button><p class="tiny">В Google Мои карты выберите широту и долготу, затем название. При повторном импорте сопоставьте по ID и загрузите весь слой. Отсутствующие строки могут удалиться. Сначала сохраните копию карты.</p></div>'+
 '<div class="section-title">Данные RoadMaps</div><div class="card">'+
 (R().owner?rowAction('✓','Разобрать примечания','Удобства, цены, часы и референсы','recognize'):'')+
 rowAction('◷','Автокопии карты','На этом устройстве · до трёх копий','autoFiles')+
 rowAction('↓','Резервная копия JSON','Точки, версии, метаданные и записи без GPS','exportJson')+
 rowAction('↑','Восстановление и старые файлы','Предпросмотр без перезаписи конфликтов','importFile')+
 '</div><input type="file" id="file-input" accept=".kmz,.kml,.json,.csv" hidden>';
}
function exportMap(action){
 if(!readyToExport())return;
 const layer=$('#csv-layer')?.value;
 const points=action==='csv'?state.points.filter(p=>p.content.category===layer):state.points;
 const label=action==='csv'?titleOf(layer):'Все слои';
 if(!points.length)return notify('В слое нет точек');
 if(!confirm(label+' · '+points.length+' точек. Фотографии останутся в приложении. Выгрузить?'))return;
 try{
 if(action==='csv')download(mapsCSV(points),label+'.csv','text/csv;charset=utf-8');
 else{
 const xml=mapsKML(points);
 if(action==='exportKmz')download(kmzFile(xml),'RoadMaps.kmz','application/vnd.google-earth.kmz');
 else download(xml,'RoadMaps.kml','application/vnd.google-earth.kml+xml');
 }
 }catch(e){fail(e)}
}
// A suggestion can move when another field changes. Never select by row index.
const suggestionId=(category,item)=>JSON.stringify([category,item.key,item.value]);
function selectedSuggestions(){
 return Array.from($('#suggestions').querySelectorAll('input:checked'),x=>x.value);
}
function matchingSuggestions(c,ids){
 return recognize(c).changes.filter(item=>ids.includes(suggestionId(c.category,item)));
}
function suggestionRows(changes,idx,category,ids=[]){
 return changes.map((item,k)=>{
   const id=category?suggestionId(category,item):String(k);
   return '<label class="suggestion"><input type="checkbox" data-row="'+idx+'" '+(category?'name="suggestion" ':'')+'value="'+esc(id)+'" '+(ids.includes(id)?'checked':'')+'><span>'+esc(showSuggestion(item))+'<small>'+esc(item.excerpt)+'</small></span></label>';
 }).join('');
}
function suggestForm(ids){
 const f=$('#point-form');if(!f||!editDraft)return;
 const box=$('#suggestions'),now=collect(f,false),{changes,uncertain}=recognize(now);
 box.innerHTML=(changes.length?suggestionRows(changes,0,now.category,ids??selectedSuggestions())+'<small>Отмеченные значения применятся при сохранении.</small><button type="button" class="ghost wide">Подставить выбранное</button>':'')+(uncertain.length?'<p class="tiny">Проверьте вручную · '+esc(uncertain.join(', '))+'</p>':'');
 const btn=box.querySelector('button');
 if(btn)btn.onclick=()=>{
 const c=collect(f,false),selected=matchingSuggestions(c,selectedSuggestions());
 if(!selected.length)return notify('Сначала отметьте поля');
 const next=applySuggestions(c,selected);
 $('#layer-fields').innerHTML=layerFields(next);editDraft.local?.change();
 suggestForm([]);
 };
}
let lastReview=[];
function reviewNotes(){
 if(!R().owner||!readyToExport())return;
 const uid=state.user.uid;
 const rows=state.points.flatMap(p=>{const r=recognize(p.content);return r.changes.length?[{p,...r}]:[]});
 let offset=0;
 modal('Разбор примечаний','<div id="review"></div>');
 const box=$('#review');
 const active=()=>box.isConnected&&R().owner&&uid===state.user?.uid;
 function draw(message=''){
 if(!active())return;
 const pageRows=rows.slice(offset,offset+10);
 box.innerHTML='<strong>С предложениями · '+rows.length+'</strong><p class="tiny">Отметьте только верные поля. Текст и заполненные значения сохранятся. Перед изменениями сделайте копию JSON.</p><p role="status">'+esc(message)+'</p>'+
 (lastReview.length?'<button class="ghost wide" id="undoReview">Отменить последний пакет · '+lastReview.length+'</button>':'')+
 pageRows.map(({p,changes,uncertain},i)=>'<section class="card pad"><strong>'+esc(p.content.name)+'</strong><small> · '+esc(titleOf(p.content.category))+'</small><details><summary>Исходный текст</summary><p class="list-note">'+esc(clearNoteMarkup(splitAddressNote(p.content.notes).note))+'</p></details>'+suggestionRows(changes,i)+(uncertain.length?'<small>Вручную · '+esc(uncertain.join(', '))+'</small>':'')+'</section>').join('')+
 '<div class="split"><button class="ghost" id="prev" '+(!offset?'disabled':'')+'>Назад</button><button class="ghost" id="next" '+(offset+10>=rows.length?'disabled':'')+'>Далее</button></div><button class="primary wide" id="applyReview">Сохранить выбранное</button>';
 $('#prev').onclick=()=>{offset-=10;draw();box.scrollIntoView()};
 $('#next').onclick=()=>{offset+=10;draw();box.scrollIntoView()};
 const save=async undo=>{
 if(busy||!active())return;
 const todo=undo?[...lastReview]:pageRows.flatMap(({p,changes},i)=>{
 const selected=[...box.querySelectorAll('input[data-row="'+i+'"]:checked')].map(b=>changes[b.value]);
 return selected.length?[{p,next:applySuggestions(p.content,selected)}]:[];
 });
 if(!todo.length)return notify('Сначала отметьте поля');
 if(!confirm((undo?'Отменить изменения':'Обновить точки')+' · '+todo.length+'?'))return;
 const completed=[],failed=[];
 await run(async()=>{
 for(const item of todo){
 if(!active())break;
 const {p,next}=item,live=state.points.find(x=>x.id===p.id);
 if(!live||live.version!==p.version+(undo?1:0)||!contentEquals(live,undo?next:p.content)){failed.push(p.content.name);continue}
 try{
 const result=await backend.savePoint(undo?p.content:next,live);
 if(result.status!=='published')throw Error();
 completed.push(item);
 }catch{failed.push(p.content.name)}
 }
 });
 if(!R().owner||uid!==state.user?.uid)return;
 if(undo)lastReview=lastReview.filter(item=>!completed.includes(item));
 else if(completed.length)lastReview=completed;
 if(!active())return;
 rows.splice(0,rows.length,...state.points.flatMap(p=>{const r=recognize(p.content);return r.changes.length?[{p,...r}]:[]}));
 offset=0;draw('Сохранено · '+completed.length+(failed.length?' · Пропущено из-за изменения версии или ошибки: '+failed.join(', '):''));box.scrollIntoView();
 };
 $('#applyReview').onclick=()=>save(false);
 if($('#undoReview'))$('#undoReview').onclick=()=>save(true);
 }
 draw();
}

function rowAction(icon, title, sub, action) {
  return (
    '<button class="row" data-action="' +
    action +
    '"><span class="thumb">' +
    icon +
    '</span><span class="fill"><strong>' +
    esc(title) +
    '</strong><small>' +
    esc(sub) +
    '</small></span><span class="arrow">›</span></button>'
  );
}
function mapLayers(){
 const active=activeLayers(),hidden=new Set(personal('hidden-layers'));
 const chosen=active.filter(l=>!hidden.has(l.name));
 // If the last chosen layer was archived, keep the map usable.
 return chosen.length?chosen:active.slice(0,1);
}
function mapPoints(){
 const allowed=new Set(mapLayers().map(l=>l.name));
 return state.points.filter(p=>allowed.has(p.content.category));
}
function layerCount(){return 'На карте · '+mapLayers().length+' из '+activeLayers().length}
function saveMapLayers(names){
 const active=activeLayers();
 if(!active.some(l=>names.has(l.name)))return 'Оставьте хотя бы один слой';
 try{
  personal('hidden-layers',prev=>{
   const hidden=new Set(prev);
   for(const l of active)if(names.has(l.name))hidden.delete(l.name);else hidden.add(l.name);
   return [...hidden];
  });
 }catch{return 'Не удалось сохранить выбор на устройстве'}
 criteria={};
 if(mapMemory)mapMemory.layers=null;explorer?.resetFilters?.();
 if(!names.has(nearLayer))nearLayer='';
 return '';
}
function personalLayers(){
 const active=activeLayers(),chosen=new Set(mapLayers().map(l=>l.name));
 if(!active.length)return notify('Нет доступных слоёв');
 modal('Мои слои','<p class="tiny">Отключённые слои не появятся на карте, в её поиске и списке фильтров. Выбор сохраняется на этом устройстве для вашего аккаунта.</p>'+
 '<div class="my-layer-head"><strong id="my-total" aria-live="polite">'+layerCount()+'</strong><button class="blue" type="button" id="my-all">Включить все</button></div>'+
 '<div class="card" id="my-layers">'+active.map((l,i)=>'<label class="my-layer">'+mark(l)+'<span>'+esc(l.title||l.name)+'</span><input type="checkbox" data-index="'+i+'" '+(chosen.has(l.name)?'checked':'')+'></label>').join('')+'</div>'+
 '<div class="my-footer"><small id="my-error" role="alert"></small><button class="primary wide" type="button" data-action="close">Готово</button></div>');
 const inputs=[...$('#my-layers').querySelectorAll('input')];
 function update(all){
   const names=new Set(inputs.filter(x=>all||x.checked).map(x=>active[+x.dataset.index].name));
   const error=saveMapLayers(names);
   const actual=new Set(mapLayers().map(l=>l.name));
   for(const x of inputs)x.checked=actual.has(active[+x.dataset.index].name);
   $('#my-error').textContent=error;
   $('#my-total').textContent=layerCount();
   $('#my-all').disabled=actual.size===active.length;
   const count=$('[data-action="personalLayers"] small');
   if(count)count.textContent=layerCount();
   if(page==='layerPage')render();
 }
 $('#my-all').disabled=chosen.size===active.length;
 $('#my-all').onclick=()=>update(true);
 $('#my-layers').onchange=()=>update(false);
}
function settings(){
 const uid=state.user.uid,r=R();
 const group=(name,body,open=false)=>'<details class="card group24" '+(open?'open':'')+'><summary>'+name+'</summary><div class="pad">'+body+'</div></details>';
 const toggle=(id,on,title,note)=>'<label class="my-layer arrival-pref"><input type="checkbox" id="'+id+'" '+(on?'checked':'')+'><span>'+title+'<small>'+note+'</small></span></label>';
 return '<h1>Профиль и настройки</h1>'+
 group('Аккаунт','<strong>'+esc(state.user.name||'Водитель')+'</strong><p class="tiny">'+esc(state.user.email)+'</p><p>'+esc(state.member.publicMap?'Просмотр':ROLE_LABEL[state.member.role])+' · Баллы '+activity(state.history,state.user.email)+'</p><button class="blue danger" data-action="logout">Выйти из аккаунта</button>')+
 group('Карта и навигация',rowAction('▱','Мои слои',layerCount(),'personalLayers')+navChoices(uid,r.copy)+toggle('rm-view',rememberView(uid),'Запоминать положение карты','Центр и масштаб на этом устройстве')+
 '<div class="section-title">Тема приложения</div><div class="tabs24">'+[['system','Система'],['light','Светлая'],['dark','Тёмная']].map(([k,t])=>'<button data-theme-value="'+k+'" aria-pressed="'+(theme===k)+'">'+t+'</button>').join('')+'</div>',true)+
 group('Уведомления',toggle('rm-hints',noticesEnabled(),'Я на месте','Напоминание после остановки. GPS используется только на открытой карте с вашего разрешения.')+reminderSettings())+
 group('Хранение данных',(state.member.publicMap?'':toggle('rm-analytics',choice(uid)==='yes','Статистика посещений',disclosure))+(state.lastSync?'<p>Карта обновлена · '+esc(fmtDate(state.lastSync))+'</p>':'')+
 (r.write?portable():'')+(r.transfer?row('⇅','Резервные копии и обмен','Импорт и экспорт','transfer')+reminder():'')+
 '<small>Личные данные хранятся в этом браузере. Перед очисткой сохраните копию.</small>')+
 '<details class="pad"><summary>Установка и источники</summary><p class="tiny">Для установки выберите «На экран Домой» или «Установить приложение» в меню браузера. Для входа нужен интернет.</p><p class="tiny">Названия городов · <a href="https://www.geonames.org/">GeoNames</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Для проверки границ в Geoapify передаётся название города. Данные © OpenStreetMap.</p></details>';
}
function bulk() {
  return (
    '<h1>Групповые операции</h1><p class="note danger">Владелец сможет вернуть удалённые точки из корзины. Сначала сделайте резервную копию.</p><button class="ghost wide" data-action="bulkAll">' +
    (bulkSelected.size === state.points.length ? 'Снять все отметки' : 'Выбрать все') +
    '</button>'+(R().publish&&R().edit&&bulkSelected.size?'<div class="card pad"><strong>Перенести в слой</strong>'+layerSelect('move','').replace('Все слои','Выберите слой')+'<button class="ghost wide" data-action="moveMany">Перенести выбранные</button><small>До 20 точек за один раз. Правки попадут в очередь.</small></div>':'')+'<button class="danger-btn wide" style="margin:8px 0" data-action="bulkDelete" ' +
    (bulkSelected.size ? '' : 'disabled') +
    '>Удалить ' +
    bulkSelected.size +
    ' точек</button><div class="card">' +
    state.points.map((p) => pointRow(p, null, true)).join('') +
    '</div>'
  );
}
function download(data, name, type) {
  const u = URL.createObjectURL(new Blob([data], { type })),
    a = document.createElement('a');
  a.href = u;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 60000);
}
async function copy(s) {
  try {
    await navigator.clipboard.writeText(s);
    notify('Скопировано');
  } catch {
    modal(
      'Скопируйте текст',
      '<textarea id="copy-fallback" rows="10" readonly>' +
        esc(s) +
        '</textarea><p class="tiny">Удерживайте текст и выберите «Копировать».</p>',
    );
    $('#copy-fallback').select();
  }
}
async function importFile(file) {
  if (!file || !R().transfer) return;
  try {
    if (file.size > (file.name.toLowerCase().endsWith('.json')?128:32)*1024*1024)throw Error('Размер файла превышает лимит (JSON до 128 МБ, остальные до 32 МБ)');
    const name = file.name.toLowerCase(),
      raw = name.endsWith('.kmz')
        ? parseImport(await extractKml(await file.arrayBuffer()), 'doc.kml')
        : parseImport(await file.text(), name);
    if (raw.rows.length > 1500) throw Error('До 1500 точек за один импорт');
    const p = await prepareImport(raw.rows, state.points);
    importDraft = { ...p, unlocated: raw.unlocated };
    const rows = Object.entries(p.summary)
      .map(
        ([k, v]) =>
          '<tr><td>' +
          esc(k) +
          '</td><td>' +
          v.new +
          '</td><td>' +
          v.duplicate +
          '</td><td>' +
          v.conflict +
          '</td><td>' +
          v.invalid +
          '</td></tr>',
      )
      .join('');
    modal(
      'Предпросмотр импорта',
      '<div class="card pad"><strong>Новых: ' +
        p.next.length +
        '</strong><p>Дубли: ' +
        p.duplicates.length +
        ' · Конфликты: ' +
        p.conflicts.length +
        ' · Некорректные: ' +
        p.invalid.length +
        '</p><p class="tiny">Без координат (будут сохранены отдельно): ' +
        raw.unlocated.length +
        '</p><table><thead><tr><th>Слой</th><th>Новые</th><th>Дубли</th><th>Конфл.</th><th>Ошибки</th></tr></thead><tbody>' +
        rows +
        '</tbody></table></div>' +
        (p.invalid.length
          ? '<p class="note">' +
            p.invalid
              .slice(0, 8)
              .map((x) => esc(x.name + ': ' + x.reason))
              .join('<br>') +
            '</p>'
          : '') +
        (p.conflicts.length
          ? '<p class="note danger">Конфликтующие записи остаются без изменений: ' +
            p.conflicts
              .slice(0, 8)
              .map((x) => esc(x.name))
              .join(', ') +
            '</p>'
          : '') +
        '<p class="tiny">Проверьте исходные заметки. Существующие точки и Google My Maps изменены не будут.</p><button class="primary wide" data-action="confirmImport" ' +
        (p.next.length || raw.unlocated.length ? '' : 'disabled') +
        '>Импортировать</button><p class="tiny" id="import-progress"></p>',
    );
    importDraft = { ...p, unlocated: raw.unlocated };
  } catch (e) {
    fail(e);
  }
}
function confirmPointRemoval(id){
  if(!R().remove)return notify('Нет права удалять точки');
  const p=state.points.find(x=>x.id===id);
  if(!p)return notify('Точка уже недоступна');
  const fromDetails=$('#dialog').open&&modalPoint?.id===id;
  const c=p.content;
  const pending=state.requests.some(r=>r.status==='pending'&&r.pointId===id);
  modal('Удалить точку?', '<div class="card pad removal-info"><strong>'+esc(c.name)+'</strong><span>'+
    esc(titleOf(c.category))+'</span><span>'+esc(formatCoordinates(c))+'</span></div>'+
    '<p>Точка исчезнет с карты у всех пользователей. Владелец сможет вернуть удалённые точки из корзины.</p>'+
    (pending?'<p class="note danger">Есть правка на проверке. После удаления её нельзя будет одобрить.</p>':'')+
    '<div class="point-manage"><button type="button" id="keep-point" class="ghost">Отмена</button>'+
    '<button type="button" id="remove-point" class="danger-btn">Удалить</button></div>');
  const cancel=$('#keep-point'),remove=$('#remove-point');
  cancel.onclick=()=>fromDetails?details(id):close();
  cancel.focus();
  remove.onclick=()=>run(async()=>{
    if(!R().remove)throw Error('Нет права удалять точки');
    cancel.disabled=true;
    try{
      await backend.removePoints([id],p);
      bulkSelected.delete(id);
      if(remove.isConnected)close();
      notify('Точка «'+c.name+'» в корзине');
    }finally{cancel.disabled=false}
  },remove);
}
function deleteConfirm(ids) {
  if (!R().remove) return;
  modal(
    'Подтвердите удаление',
    '<p class="danger">В корзину попадут ' +
      ids.length +
      ' точек. Скачайте резервную копию заранее.</p><form id="delete-form"><input type="hidden" name="ids" value="' +
      esc(JSON.stringify(ids)) +
      '">' +
      field(
        'Напечатайте УДАЛИТЬ',
        '<input name="confirm" required autocomplete="off" placeholder="УДАЛИТЬ">',
      ) +
      '<button class="danger-btn wide" type="submit">В корзину</button></form>',
  );
}
async function run(fn, button) {
  if (busy) return;
  const message=button?.form?.id==='point-form'?button.form.querySelector('#point-error'):null;
  if(message){message.hidden=true;message.textContent=''}
  busy = true;
  const old = button?.textContent;
  if (button) {
    button.disabled = true;
    button.textContent = 'Подождите…';
  }
  try {
    await fn();
  } catch (e) {
    if(message?.isConnected){
      message.textContent=explain(e);
      message.hidden=false;
      message.scrollIntoView({block:'nearest'});
    }else fail(e);
  } finally {
    busy = false;
    if (button?.isConnected) {
      button.disabled = false;
      button.textContent = old;
    }
  }
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.disabled) return;
  const d = b.dataset;
  try{
    if(d.action==='trusted'&&R().owner){
      const f=$('#invite-form');
      f.elements.role.value='admin';resetGrants('admin');
      for(const k of Object.keys(adminPermissions))f.elements[k].checked=k==='publish';
      notify('Проверьте права и нажмите «Сохранить доступ»');return;
    }
    if('loadVisits' in d&&page==='stats')return loadVisits();
    if(d.days&&R().stats&&page==='stats'&&[1,7,30].includes(+d.days)){period=+d.days;render();return}
    if(d.personal)return personalTransfer(d.personal);
    if(d.action==='autoFiles')return void autoFiles().catch(fail);
    if(d.action==='audit')return audit();
    if(d.action==='dupes')return reviewDuplicates();
    if(d.pair)return previewMerge(d.pair,d.other);
    if(d.action==='moveMany')return bulkMove();
  }catch(err){fail(err);return}
  if(d.pointTools){
    const p=state.points.find(x=>x.id===d.pointTools);if(!p)return;
    const id=esc(p.id),notice=editNotice(p.id),pending=personalRequests().find(x=>x.pointId===p.id&&x.status==='pending');
    modal('Действия','<div class="stack tools24"><strong style="overflow-wrap:anywhere">'+esc(p.content.name)+'</strong>'+
     '<button class="ghost wide" data-star="'+id+'">'+(personal('stars').includes(p.id)?'★ Убрать из избранного':'☆ В избранное')+'</button>'+
     (notice||(pending?'<button class="ghost wide" data-request="'+esc(pending.id)+'">Правка на проверке</button>':R().edit?'<button class="ghost wide" data-edit="'+id+'">'+(R().publish?'Редактировать':'Предложить правку')+'</button><button class="ghost wide" data-photo-editor="'+id+'">Фотографии</button>':''))+
     visitButton(p)+(R().share?'<button class="ghost wide" data-action="share">Отправить всю карточку</button>':'')+
     '<button class="ghost wide" data-history="'+id+'">История изменений</button>'+
     (R().remove?'<button class="ghost danger wide" data-delete="'+id+'">Удалить точку</button>':'')+'</div>');
    modalPoint=p;return;
  }
  if('morePoint' in d){
    const box=$('#more-point'),items=$('#more-items');
    if(items){items.hidden=false;box.append(items)}
    box.hidden=!box.hidden;b.setAttribute('aria-expanded',String(!box.hidden));return;
  }
  if(d.revise){try{reviseRequest(d.revise)}catch(err){fail(err)}return}
  if(d.plan){
    const c={name:d.company,scheme:d.plan,lat:+d.plat,lng:+d.plng,canCopy:R().copy};
    loadLeaflet().then(()=>{if(b.isConnected&&R().active)schemeMap({c,tiles,me:pos,drive:content=>{
      const user=state.user;if(!user||!R().active)return;
      const link=routeLink(navPref(user.uid),content);
      if(link)window.open(link,'_blank','noopener,noreferrer');
      else tripAction({drive:'pin'},{user,points:[{id:'pin',content}]},R(),copy,notify,esc);
    }})}).catch(fail);return;
  }
  if(d.recover)return recoverPreview(d.recover);
  if(d.retryPoint||d.dropPoint)return queueAction(d);
  if(d.resume||d.discard)return draftAction(d);
  if(d.action==='personalLayers'&&R().active)return personalLayers();
  if(tripAction(d,state,R(),copy,notify,esc))return;
  if(specialAction(d,b))return;
  if (d.layer) {
    listLayer = d.layer;
    listMode = 'list';
    query = facility = '';
    nav('points');
    return;
  }
  if (d.viewMode) {
    if(d.viewMode==='map'&&listLayer&&!mapLayers().some(l=>l.name===listLayer))return notify('Слой скрыт. Проверьте «Мои слои» в профиле.');
    listMode = d.viewMode;
    render();
    return;
  }
  if (d.nav) {
    
    if(d.nav===page){if($('#dialog').open)close();return;}
    if (d.nav === 'points') {
      query = facility = listLayer = '';
      listMode = 'list';
    }
    nav(d.nav);
    return;
  }
  if (d.radius) {
    radius = +d.radius;refitNear=true;nearSelected=null;
    render();
    return;
  }
  if (d.mode) {
    if(page==='near'&&nearMode==='map'&&map?.getCenter){nearView={center:map.getCenter(),zoom:map.getZoom()};}
    if(d.mode==='map'&&!mapLayers().some(l=>l.name===nearLayer))nearLayer='';
    nearMode = d.mode;nearSelected=null;
    render();
    return;
  }
  if ('facility' in d) {
    facility = d.facility;
    render();
    return;
  }
  if(d.showMap){
    const p=state.points.find(x=>x.id===d.showMap);if(!p)return;
    if(!mapLayers().some(l=>l.name===p.content.category))return notify('Слой скрыт. Проверьте «Мои слои» в профиле.');
    close();if(page!=='explore')nav('explore');explorer?.go(p.id);return;
  }
  if (d.point) {
    details(d.point);
    return;
  }
  if (d.newLayer) {
    form(d.newLayer);
    return;
  }
  if(d.photoEditor&&R().edit){
    const p=state.points.find(x=>x.id===d.photoEditor);
    if(!p)return notify('Точка недоступна');
    form('',p);
    const input=$('#road-images');if(!input)return;
    $('#photo-editor').scrollIntoView({block:'center'});
    if(!input.disabled)input.click();
    return;
  }
  if (d.edit) {
    const selected=state.points.find(p=>p.id===d.edit);if(!selected)return notify('Точка недоступна');form('',selected);
    return;
  }
  if (d.history) {
    historyPoint(d.history);
    return;
  }
  if (d.request) {
    requestDetail(d.request);
    return;
  }
  if (d.invite) {
    inviteForm(state.invites.find((i) => i.email === d.invite));
    return;
  }
  if (['system','dark','light'].includes(d.themeValue)) {
    theme = d.themeValue;
    setTheme();
    savePref();
    render();
    return;
  }
  if (d.defaultRadius) {
    pref.radius = +d.defaultRadius;
    radius = pref.radius;
    savePref();
    render();
    return;
  }
  if (d.userStat) {
    userStat(d.userStat);
    return;
  }
  if (d.delete) {
    confirmPointRemoval(d.delete);
    return;
  }
  if (d.bulk) {
    bulkSelected.has(d.bulk) ? bulkSelected.delete(d.bulk) : bulkSelected.add(d.bulk);
    render();
    return;
  }
  if(d.ban){
    const inv=state.invites.find(x=>x.email===d.ban);
    if(inv&&confirm('Заблокировать '+inv.email+'?'))run(async()=>{
       await backend.setInvite(inv.email,'blocked',{until:0});close();notify('Участник заблокирован');
    },b);
    return;
  }
  if (d.removeInvite) {
    if (confirm('Удалить доступ ' + d.removeInvite + '?'))
      run(async () => {
        await backend.removeInvite(d.removeInvite);
        close();
        notify('Доступ удалён');
      }, b);
    return;
  }
  if(d.dismiss&&R().manager&&R().publish){
    const point=state.points.find(p=>p.id===d.dismiss);
    if(point&&confirm(d.question?'Убрать этот вопрос для всех участников?':'Больше не спрашивать об этой точке?'))run(async()=>{await backend.dismissTask(point,d.question);if(modalPoint?.id===point.id)close();notify('Уточнение скрыто')},b);
    return;
  }
  if(b.classList.contains('zoom-photo')){
    const box=document.createElement('dialog');box.className='viewer';
    box.innerHTML='<img alt="Фото места"><button aria-label="Закрыть">×</button>';box.querySelector('img').src=b.querySelector('img').src;
    document.body.append(box);box.onclose=()=>box.remove();box.onclick=()=>box.close();box.showModal();return
  }
  const a = d.action;
  if (!a) return;
  if (a === 'back') {
    if(page==='explore'){nav('home');return}
    cityRequest?.abort();clearTimeout(cityTimer);placeMessage='';
    const target = trail.pop() || 'explore';
    if(page==='near'){gpsSeq++;gpsBusy=false;}disposeMap();
    page = target;
    if(target==='near'){nearMode='map';refitNear=true;}
    render();
    if(target==='near'&&!pos)gps(false,true);
    scrollTo(0, 0);
    return;
  }
  if (a === 'close') {
    close();
    return;
  }
  if(a==='retrySync'){location.reload();return}
  if (a === 'signIn') {
    run(() => backend.signIn(), b);
    return;
  }
  if (a === 'logout') {
    close();
    run(() => backend.logOut(), b);
    return;
  }
  if (!R().active) return;
  if(a==='toggleNearSearch'){nearSearchOpen=!nearSearchOpen;const e=$('.near-search-box');if(e){e.hidden=!nearSearchOpen;if(nearSearchOpen)$('#near-search')?.focus();}return;}
  if(a==='closeNearPoint'){nearSelected=null;renderNearSelected();return;}
  if(a==='showNotePhotos'&&modalPoint){
    const box=$('#note-photos');if(!box)return;box.replaceChildren();
    for(const src of notePhotos){
      const wrap=document.createElement('figure'),img=document.createElement('img'),caption=document.createElement('figcaption');
      img.alt='Фото точки из Google My Maps';img.loading='lazy';img.referrerPolicy='no-referrer';
      caption.textContent='Фото из Google My Maps';img.onerror=()=>{img.remove();caption.textContent='Фото недоступно (возможно, требуются права доступа).';};
      wrap.append(img,caption);box.append(wrap);img.src=src;
    }b.hidden=true;return;
  }
  if (a === 'gps') {
    gps();
    return;
  }
  if (a === 'formGps') {
    gps(true);
    return;
  }
  if (a === 'manualCoords') {
    manualCoords();
    return;
  }
  if (a === 'clearPos') {
    pos = null;
    mapAllowed = true;refitNear=true;nearSelected=null;
    render();
    return;
  }
  if (a === 'openMap') {
    openMap();
    return;
  }
  if (a === 'newInvite') {
    inviteForm();
    return;
  }
  
  if(a==='morePoints'){moreCount+=60;renderResults(page);return}
  if(a==='recognize'){reviewNotes();return}
  if(['csv','exportKml','exportKmz'].includes(a)){exportMap(a);return}
  if(a.startsWith('share')&&!R().share||a.startsWith('copy')&&!R().copy)return;
  if (a === 'copyCoords' && modalPoint) {
    copy(formatCoordinates(modalPoint.content));
    return;
  }
  if (a === 'copyDescription' && modalPoint) {
    copy(description(modalPoint.content));
    return;
  }
  if(a==='share'&&modalPoint){sendPoint(modalPoint);return}
  if (a.startsWith('share') && modalPoint) {
    const text =
      a === 'sharePos'
        ? formatCoordinates(modalPoint.content)
        : a === 'shareNote'
          ? description(modalPoint.content)
          : description(modalPoint.content,{coordinates:true})+'\nhttps://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(modalPoint.content.lat+','+modalPoint.content.lng);
    if (navigator.share) {
      navigator.share({ title: modalPoint.content.name, text }).catch((e) => {
        if (e.name !== 'AbortError') R().copy?copy(text):notify('Отправка недоступна');
      });
    } else if(R().copy)copy(text);else notify('Отправка недоступна');
    return;
  }
  if (a === 'exportJson') {
    if (!readyToExport()) return;
    if (R().transfer && confirm('Скачать закрытые данные? Храните файл безопасно.')) {
      download(
        makeBackup(state.points, state.unlocated),
        'marex-backup.json',
        'application/json',
      );
      if (a === 'exportJson') {
        localStorage.setItem(backupKey(), Date.now());
        render();
      }
      notify('Экспорт создан');
    }
    return;
  }
  if (a === 'importFile') {
    $('#file-input')?.click();
    return;
  }
  if (a === 'confirmImport' && importDraft && R().transfer) {
    const p = importDraft;
    run(async () => {
      const result = await backend.importPoints(p.next, p.unlocated, (x) => {
        const el = $('#import-progress');
        if (el) el.textContent = 'Сохранено ' + x.added + ' / ' + x.total + '; пропущено ' + x.skipped;
      });
      close();
      notify(
        'Импортировано ' +
          result.added +
          ' · Пропущено ' +
          result.skipped +
          ' · Без координат ' +
          result.unlocated,
      );
    }, b);
    return;
  }
  if (a === 'bulkAll') {
    bulkSelected.size === state.points.length
      ? bulkSelected.clear()
      : state.points.forEach((p) => bulkSelected.add(p.id));
    render();
    return;
  }
  if (a === 'bulkDelete') {
    deleteConfirm([...bulkSelected]);
    return;
  }
});
document.addEventListener('change', (e) => {
  const t = e.target;
  if(t.id==='rm-analytics')return chooseMetrics(t.checked);
  if(t.id==='rm-view'){
   try{setMemory(state.user.uid,t.checked);notify('Настройка сохранена')}catch{t.checked=!t.checked;notify('Нет доступа к памяти устройства')}
   return;
  }
  if(t.id==='rm-hints'){
   try{localStorage.setItem('rm-hints:'+state.user.uid,t.checked?'on':'off');notify('Настройка сохранена')}
   catch{t.checked=!t.checked;notify('Не удалось сохранить настройку')}return;
  }
  if(t.name==='always'){
    for(const input of t.closest('.hours-editor').querySelectorAll('input[type=time]'))input.disabled=t.checked;
    suggestForm();return;
  }
  if(t.id==='rm-nav'&&Object.hasOwn(navigators,t.value)){
    try{localStorage.setItem('rm-nav:'+state.user.uid,t.value);notify('Навигатор сохранён')}catch{notify('Настройка не сохранилась')}
    return;
  }
  if(t.id==='near-radius'){radius=Number(t.value);refitNear=true;nearSelected=null;render();}
  else if (t.id === 'near-layer') {
    nearLayer = t.value;nearSelected=null;
    renderResults('near');
  } else if (t.id === 'points-layer') {
    listLayer = t.value;
    render();
  } else if (t.id === 'file-input') {
    importFile(t.files[0]);
    t.value = '';
  } else if (t.name === 'category' && t.closest('#point-form') && editDraft) {
    const form = t.closest('form');
    editDraft.c = collect(form, false);
    $('#layer-fields').innerHTML = layerFields(editDraft.c);suggestForm();
  } else if (t.name === 'parkingFeeMode') {
    $('#price-fields').hidden = t.value !== 'Платно';
  } else if (t.name === 'role' && t.closest('#invite-form')) resetGrants(t.value);
});
document.addEventListener('input', (e) => {
  if(e.target.id==='trash-search'){
    const q=fold(e.target.value);let n=0;
    for(const row of document.querySelectorAll('#deleted-list button')){
      row.hidden=!fold(row.textContent).includes(q);if(!row.hidden)n++;
    }
    $('#trash-empty').hidden=!!n;return;
  }
  if(e.target.closest('#point-form')&&(e.target.name==='notes'||e.target.closest('#layer-fields')))suggestForm();
  if(e.target.name==='coords'&&editDraft&&!editDraft.confirmed){editDraft.coordRev++;editDraft.updateReset();editDraft.local?.change();preview();}
  if(['home-search','search','near-search'].includes(e.target.id))searchChanged(e.target.value);
  if (e.target.id === 'home-search') homeSearch(e.target.value);
  if (e.target.id === 'near-search') {
    nearQuery=e.target.value;renderResults('near');if(nearQuery.trim())fitSearch(results('near'));else if(pos&&map)map.fitBounds(L.circle(pos,{radius:radius*1000}).getBounds());
  }
  if (e.target.id === 'search') {
    query = e.target.value;
    renderResults('points');
  }
});
document.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target,
    b = e.submitter;
  if (f.id === 'coord-form') {
    try {
      pos = parseCoordinates(new FormData(f).get('coords'));
      gpsSeq++;gpsBusy=false;refitNear=true;nearSelected=null;close();
      render();
    } catch (x) {
      fail(x);
    }
  } else if (f.id === 'point-form' && editDraft) {
    if(editDraft.step&&editDraft.step!==4)return;
    if(!editDraft.confirmed||editDraft.confirmed!==f.elements.coords.value){
      const confirm=$('#coord-confirm');
      confirm.scrollIntoView({block:'center'});confirm.focus();
      return notify('Сначала подтвердите координаты');
    }
    if(editDraft.processing)return notify('Подождите, загружаются фото');
    if (editDraft.request) {
      const id = editDraft.request.id;
      run(async () => {
        await backend.decision(id, true, 'Исправлено при проверке', collect(f));
        close();
        notify('Изменения опубликованы');
      }, b);
      return;
    }
    const model=editDraft,existing=model.existing,view=explorer;
    if(model.local&&!b){notify('Нажмите кнопку сохранения внизу карточки');return}
    run(async () => {
      const c=collect(f);if(!duplicateOK(c,existing))return;
      if(model.local&&!activeLayers().some(l=>l.name===c.category))throw Error('Выберите действующий слой');
      const comment=new FormData(f).get('comment')||'';
      if(existing&&contentEquals(existing,c))return notify('Изменений нет');
      const uid=state.user.uid;
      if(!model.local||!R()[existing?'edit':'add']||model.local.uid!==uid)throw Error('Проверьте доступ к точке');
      const job=enqueue(model.local,c,comment,R().publish);
      close();
      notify(existing?'Правка сохранена на устройстве · Ожидает отправки':'Сохранено на устройстве · Ожидает отправки');
      void deliveries.attempt(uid,job.id,true).then(result=>{
        if(result?.status==='published'&&!result.recovered&&state.user?.uid===uid&&view&&view===explorer&&!$('#dialog').open&&mapLayers().some(l=>l.name===c.category))
          view.saved(result.id,c,!existing);
      });
    }, b);
  } else if (f.id === 'decision-form') {
    run(async () => {
      await backend.decision(f.dataset.id, b.value === 'approve', new FormData(f).get('reason') || '');
      close();
      notify(b.value === 'approve' ? 'Заявка утверждена' : 'Заявка отклонена');
    }, b);
  } else if (f.id === 'invite-form') {
    const d = new FormData(f);
    run(async () => {
      if(!f.elements.email.readOnly&&state.invites.some(i=>i.email===d.get('email').trim().toLowerCase()))throw Error('Этот email уже есть. Откройте карточку участника.');
      await backend.setInvite(d.get('email'), d.get('role'), grants(d));
      close();
      notify('Доступ сохранён');
    }, b);
  } else if (f.id === 'delete-form') {
    const d = new FormData(f);
    if (d.get('confirm') !== 'УДАЛИТЬ') {
      notify('Введите УДАЛИТЬ точно');
      return;
    }
    run(async () => {
      const ids = JSON.parse(d.get('ids'));
      await backend.removePoints(ids);
      bulkSelected.clear();
      close();
      notify('Точки перемещены в корзину');
    }, b);
  }
});
if ('serviceWorker' in navigator)
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('PWA shell:', e.message));

let trail = [],
  nearQuery = '',
  listMode = 'list',
  previewMap,
  previewTimer,
  seq = 0;
let homeValue='',placeFilter=null,cityRequest=null,cityTimer,placeMessage='',moreCount=60;
function resetCity(){
 cityRequest?.abort();clearTimeout(cityTimer);placeFilter=null;placeMessage='';moreCount=60;
}
function currentCity(value){
 return localCity(value)||(placeFilter?.query===fold(value)?placeFilter.city:null);
}
function formatPlace(c,value){
 const {address:a}=splitAddressNote(c.notes),city=currentCity(value)||(inKontich(c)?localCity("Kontich"):null);
 return city?.name||a.city||'';
}
function renderCityHint(value){
 const el=$('#city-hint');if(!el)return;
 const city=currentCity(value);
 el.innerHTML='';
 if(city){el.innerHTML='<small>В границах · '+esc(city.name+' · '+city.country)+'</small>';return}
 if(placeMessage){el.textContent=placeMessage;return}
 if(!/^[\p{L}][\p{L}\s,.'’-]{2,75}$/u.test(value.trim()))return;
 const prefix=cityPrefix(value),key=fold(value);
 const option=(label,fn)=>{
   const btn=document.createElement('button');btn.className='blue';btn.textContent=label;
   btn.onclick=fn;el.append(btn);
 };
 const choose=name=>()=>{
   const field=el.previousElementSibling.querySelector('input');
   field.value=name;field.dispatchEvent(new Event('input',{bubbles:true}));field.blur();
   if(!currentCity(name)){clearTimeout(cityTimer);resolveCity(name)}
 };
 if(prefix)option('Kontich · Бельгия',choose(prefix.name));
 if(!belgianName(value)&&!prefix)option('Границы города «'+value.trim()+'»',()=>resolveCity(value));
 if(key.length>=3&&!knownCities.has(key)){
   for(const name of cityNames.filter(n=>n.key.startsWith(key)&&n.key!=='kontich').slice(0,3))
     option(name.title,choose(name.title));
 }
}
async function resolveCity(value){
 clearTimeout(cityTimer);if(localCity(value))return;
 cityRequest?.abort();
 const request=cityRequest=new AbortController(),key=fold(value),origin=page;
 const valid=()=>request===cityRequest&&!request.signal.aborted&&origin===page&&R().active;
 const timeout=setTimeout(()=>{if(valid()&&placeMessage){request.abort();placeMessage='Сервис границ не ответил. Результаты по тексту.';renderCityHint(value)}},14000);
 const message=t=>{placeMessage=t;renderCityHint(value)};
 const select=async city=>{
 if(!valid())return;
 message('Проверяем границы…');
 try{
 const result=await cityShape(city,geoapifyBrowserKey,request.signal);
 if(!valid())return;
 cityTest(result.geometry);
 clearTimeout(timeout);placeFilter={query:key,city:result};placeMessage='';
 if(page==='home')homeSearch(value);else if(page==='explore')explorer?.refresh(true);else {renderResults(page);if(page==='near'&&map)fitSearch(results('near'))}
 }catch(e){clearTimeout(timeout);if(valid())message(e.message===geoLimit?geoLimit:'Граница недоступна. Ниже только совпадения по тексту.')}
 };
 message('Ищем город…');
 try{
 const options=await cityOptions(value,geoapifyBrowserKey,request.signal);
 if(!valid())return;
 if(options.length===1&&(geoapifyBrowserKey||options[0].code||fold(options[0].name)===key))return select(options[0]);
 clearTimeout(timeout);
 const box=$('#city-hint');if(!box)return;
 box.replaceChildren();
 options.forEach(c=>{
 const b=document.createElement('button');b.className='blue';b.textContent=c.name+' · '+c.country;b.onclick=()=>select(c);box.append(b);
 });
 }catch(e){clearTimeout(timeout);if(valid())message(e.message===geoLimit?geoLimit:'Не удалось найти границу. Показаны совпадения по тексту.')}
}
function searchChanged(value){
 if(currentCity(value)&&placeFilter?.query===fold(value))return;
 resetCity();
 if(localCity(value)||(!geoapifyBrowserKey&&!belgianName(value))||value.length<3)return;
 // Only exact city names trigger automatic lookup. Free text and coordinates stay local.
 if(belgianName(value)||knownCities.has(fold(value))||state.points.some(p=>fold(splitAddressNote(p.content.notes).address.city)===fold(value)))cityTimer=setTimeout(()=>resolveCity(value),800);
}
function searchBox(id,v){
 return '<div class="unified"><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="6.8"/><path d="M15 15l6 6"/></svg><input type="search" enterkeyhint="search" aria-label="Поиск мест" id="'+id+'" value="'+esc(v)+'" placeholder="Город, фирма, координаты">'+(id==='explore-search'?'<button type="button" class="clear-map-search" aria-label="Очистить поиск"><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="currentColor"/><path d="M8 8l8 8M16 8l-8 8" stroke="var(--paper)" stroke-width="2.2" stroke-linecap="round"/></svg></button>':'')+'</div><div id="city-hint" aria-live="polite"></div>';
}
document.addEventListener('keydown',e=>{
 if(e.key!=='Enter'||e.isComposing||!['home-search','search','near-search'].includes(e.target.id))return;
 e.preventDefault();
 const s=e.target.value;
 if(e.target.id==='home-search'){
 query=s;facility=listLayer='';listMode='list';nav('points');searchChanged(s);
 if(!currentCity(s)&&!results('points').length&&/^[\p{L}][\p{L} ,.'’-]{2,75}$/u.test(s))resolveCity(s);
 }else if(!currentCity(s)&&!results(page).length&&/^[\p{L}][\p{L} ,.'’-]{2,75}$/u.test(s))resolveCity(s);
 e.target.blur();
});

function homeSearch(v) {
  homeValue=v;renderCityHint(v);const items=lookup(visible(),{query:v,city:currentCity(v)});
  $('#hits').innerHTML = !v.trim()
    ? ''
    : items.length
      ? items
          .slice(0, 5)
          .map(({ p, d }) => pointRow(p, d))
          .join('') +
        '<button class="ghost wide" id="matches">Все результаты · ' +
        items.length +
        '</button>'
      : 'Ничего не найдено';
  if ($('#matches'))
    $('#matches').onclick = () => {
      query = v;
      facility = listLayer = '';
      listMode = 'list';
      nav('points');searchChanged(v);
    };
}
function tiles(m,host) {
 let warned=false,errors=0;
 const layer=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
   maxZoom:19,updateWhenIdle:true,updateWhenZooming:false,keepBuffer:2,detectRetina:false,
   attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
 });
 layer.on('tileerror',()=>{
   count('tiles');
   if(++errors>=2&&!warned){
     warned=true;
     notify('Фон карты не загрузился. Поиск по точкам и копирование координат доступны.');
   }
 });
 layer.on('load',()=>{if(!errors)warned=false;errors=0});
 layer.addTo(m);
 imagery(m,host,message=>{
   const tip=host?.closest('.scheme-map')?.querySelector('.scheme-tip');
   if(tip)tip.textContent=message;else notify(message);
 },count);
}
async function catalogMap() {
  const el = $('#map');
  try {
    await loadLeaflet();
    if (!el.isConnected) return;
    map = L.map(el, { preferCanvas: true, zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false }).setView([52, 18], 6);
    tiles(map);
    mapLayer = L.layerGroup().addTo(map);
    redrawMap(results('points'));map.on('moveend',()=>redrawMap(results('points'),true));
  } catch (e) {
    fail(e);
  }
}
function clearPreview() {
  seq++;
  clearTimeout(previewTimer);
  previewMap?.stop();previewMap?.remove();
  previewMap = null;
}
function preview(center=null) {
  clearPreview();
  const el = $('#preview');
  if (!el) return;
  el.hidden = true;
  const rev = seq,locked=!!editDraft.confirmed;
  previewTimer = setTimeout(async () => {
    let p;
    try{p=parseCoordinates($('#point-form').elements.coords.value)}catch{if(!center)return}
    try {
      await loadLeaflet();
      if(rev!==seq||!el.isConnected)return;
      el.hidden=false;
      previewMap=L.map(el,{zoomControl:!locked,keyboard:!locked,dragging:!locked,touchZoom:!locked,scrollWheelZoom:!locked,doubleClickZoom:!locked,boxZoom:!locked,zoomAnimation:false,fadeAnimation:false,markerZoomAnimation:false}).setView(center||p,center?13:16);
      tiles(previewMap);
      const dot = L.circleMarker(p||center, {
        radius: 9,
        color: 'white',
        fillColor: '#e53149',
        fillOpacity: 1,
      });if(p)dot.addTo(previewMap);
      if(locked)return;
      previewMap.on('click', ({ latlng }) => {
        if(rev!==seq||!el.isConnected||!editDraft||editDraft.confirmed)return;
        if (Math.abs(latlng.lng) > 180) return;
        dot.setLatLng(latlng).addTo(previewMap);
        $('#point-form').elements.coords.value = formatCoordinates({lat:+latlng.lat.toFixed(7),lng:+latlng.lng.toFixed(7)});editDraft.coordRev++;editDraft.updateReset();editDraft.local?.change();$('#road-options').textContent='Координаты обновлены';
      });
    } catch (e) {
      fail(e);
    }
  }, locked?0:320);
}
let skip = 0,
  swipe = null;
function quick(req) {
  const queue = req.filter((r) => r.status === 'pending').reverse();
  if (!queue.length) return '';
  const r = queue[skip % queue.length];
  return `<section class="card pad quick" data-current="${esc(r.id)}">
 <div class="request-head"><span class="badge pending">${r.kind === 'new' ? 'Новая точка' : 'Правка'}</span><b>Осталось · ${queue.length}</b></div>
 <h2>${esc(r.after.name)}</h2><p>${esc(titleOf(r.after.category))} · ${esc(formatCoordinates(r.after))}</p>
 <small>${esc(r.authorName)} · ${fmtDate(r.createdAt)}</small>
 <p>${esc(r.comment)}</p>${photoGrid(r.after)}${planLink(r.after)}<div class="changes">${r.kind === 'new' ? esc(description(r.after)) : requestDiff(r)}</div>
 <div class="split"><button class="ghost" data-request="${esc(r.id)}">Подробнее</button><button class="ghost" data-fix="${esc(r.id)}">Исправить</button></div>
 <div class="split"><button class="danger-btn" data-vote="no">✕ Отклонить</button><button class="primary" data-vote="yes">✓ Одобрить</button></div>
 <button class="blue wide" data-action="skip">Пропустить</button></section>`;
}
document.addEventListener('pointerdown', (e) => {
  const card = e.target.closest('.quick');
  if (!card || e.target.closest('button') || !e.isPrimary) return;
  swipe = { card, x: e.clientX, y: e.clientY, id: e.pointerId };
  card.setPointerCapture(e.pointerId);
});
document.addEventListener('pointermove', (e) => {
  if (!swipe || e.pointerId !== swipe.id) return;
  const x = e.clientX - swipe.x;
  swipe.card.style.transform = 'translateX(' + Math.min(70, Math.max(-70, x)) + 'px)';
  swipe.card.style.outline =
    Math.abs(x) > 80 ? '3px solid ' + (x > 0 ? 'var(--green)' : 'var(--danger)') : '';
});
function release(e) {
  if (!swipe || e.pointerId !== swipe.id) return;
  const { x, y, card } = swipe;
  swipe = null;
  card.style.cssText = '';
  const dx = e.clientX - x;
  if (
    card.isConnected &&
    e.type === 'pointerup' &&
    Math.abs(dx) > 95 &&
    Math.abs(dx) > 2 * Math.abs(e.clientY - y)
  )
    if(confirm((dx>0?'Одобрить':'Отклонить')+' заявку «'+card.querySelector('h2').textContent+'»?'))card.querySelector(dx > 0 ? '[data-vote=yes]' : '[data-vote=no]').click();
}
document.addEventListener('pointerup', release);
document.addEventListener('pointercancel', release);
document.addEventListener('input', (e) => {
  if(e.target.id==='places-term'){placesTerm=e.target.value;$('#places-result').innerHTML=placeRows(page);return}
  if(e.target.id==='user-filter'){
    const term=e.target.value.toLowerCase().trim();
    for(const row of document.querySelectorAll('#user-rows [data-invite]'))row.hidden=!row.textContent.toLowerCase().includes(term);
  }
  if (e.target.id === 'queue-search') {
    const terms = e.target.value.toLowerCase().trim().split(/\s+/);
    $('#queue-list').innerHTML =
      state.requests
        .filter(
          (r) =>
            (page !== 'mine' || r.authorEmail === state.user.email) &&
            terms.every((t) =>
              [r.authorName, r.after.name, r.after.notes, r.after.category, r.comment]
                .join(' ')
                .toLowerCase()
                .includes(t),
            ),
        )
        .map(requestRow)
        .join('') || 'Ничего не найдено';
  }
});
function readyToExport() {
  if (
    !R().transfer ||
    !state.points.length ||
    state.error ||
    (state.ready && (!state.ready.points || !state.ready.unlocated || !state.ready.layers))
  ) {
    notify('Для экспорта дождитесь полной загрузки данных с сервера');
    return false;
  }
  if (state.points.some((p) => !LAYERS.some((l) => l.name === p.content.category))) {
    notify('Проверьте соответствие слоёв перед экспортом');
    return false;
  }
  return true;
}
function backupKey() {
  return 'roadmaps-backup-' + state.user.uid;
}
function reminderSettings() {
  return R().transfer
    ? `<div class="section-title">Напоминание о резервной копии</div><select id="interval">${[0, 1, 7, 30].map((n) => `<option value="${n}" ${(pref.days ?? 7) === n ? 'selected' : ''}>${n ? 'Интервал в днях · ' + n : 'Выключено'}</option>`).join('')}</select>`
    : '';
}
function reminder() {
  if (
    !R().transfer ||
    pref.days === 0 ||
    Date.now() - Number(localStorage.getItem(backupKey())) < (pref.days ?? 7) * 86400000
  )
    return '';
  return '<button class="note wide" data-nav="transfer">Создайте резервную копию точек →</button>';
}
document.addEventListener('change', (e) => {
  if (e.target.id === 'interval') {
    pref.days = +e.target.value;
    savePref();
  }
});
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || busy) return;
  const { fix, vote, action } = b.dataset;
  if (fix && R().moderate) {
    const r = state.requests.find((r) => r.id === fix && r.status === 'pending');
    if (r) form('', { content: r.after }, r);
    return;
  }
  if (action === 'skip') {
    skip++;
    render();
    return;
  }
  if (vote && R().moderate) {
    const id = b.closest('.quick').dataset.current;
    run(async () => {
      await backend.decision(id, vote === 'yes');
      notify(vote === 'yes' ? 'Одобрено' : 'Отклонено');
    }, b);
    return;
  }
});
async function extractKml(buffer) {
  if (buffer.byteLength > 15000000) throw Error('Размер файла превышает 15 МБ');
  const view = new DataView(buffer),
    u16 = (i) => view.getUint16(i, true),
    u32 = (i) => view.getUint32(i, true);
  const decode = (b) => new TextDecoder().decode(b);
  if (u32(0) !== 0x04034b50) return decode(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && u32(end) !== 0x06054b50) end--;
  if (end < 0) throw Error('Неверный архив');
  let p = u32(end + 16);
  for (let n = 0; n < u16(end + 10); n++) {
    if (u32(p) !== 0x02014b50) break;
    const size = u16(p + 28),
      name = decode(new Uint8Array(buffer, p + 46, size));
    if (/\.kml$/i.test(name)) {
      const off = u32(p + 42),
        start = off + 30 + u16(off + 26) + u16(off + 28),
        bytes = new Uint8Array(buffer, start, u32(p + 20));
      if (u16(p + 10) === 0) return decode(bytes);
      if (u16(p + 10) !== 8 || !globalThis.DecompressionStream) throw Error('Попробуйте файл KML');
      const reader = new Blob([bytes])
        .stream()
        .pipeThrough(new DecompressionStream('deflate-raw'))
        .getReader();
      let total = 0,
        parts = [];
      while (true) {
        let { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > 18000000) {
          await reader.cancel();
          throw Error('Слишком большой файл KML');
        }
        parts.push(value);
      }
      return new Blob(parts).text();
    }
    p += 46 + size + u16(p + 30) + u16(p + 32);
  }
  throw Error('В архиве нет KML');
}
function kmzFile(xml) {
  const en = new TextEncoder(),
    buf = en.encode(xml),
    name = en.encode('doc.kml'),
    len = buf.length;
  let crc = -1;
  for (const b of buf) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  crc = ~crc >>> 0;
  const word = (n) => [n & 255, (n >>> 8) & 255],
    dword = (n) => [...word(n), ...word(n >>> 16)];
  const head = [
    ...word(20),
    0,
    0,
    0,
    0,
    0,
    0,
    33,
    0,
    ...dword(crc),
    ...dword(len),
    ...dword(len),
    ...word(name.length),
    0,
    0,
  ];
  const file = new Uint8Array([80, 75, 3, 4, ...head, ...name]);
  const dir = new Uint8Array([80, 75, 1, 2, 20, 0, ...head, ...Array(14).fill(0), ...name]);
  const end = new Uint8Array([
    80,
    75,
    5,
    6,
    0,
    0,
    0,
    0,
    1,
    0,
    1,
    0,
    ...dword(dir.length),
    ...dword(file.length + len),
    0,
    0,
  ]);
  return new Blob([file, buf, dir, end], { type: 'application/vnd.google-earth.kmz' });
}
const titleOf = (k) => LAYERS.find((l) => l.name === k)?.title || k;
const basic = {
  add: 'Добавлять точки',
  edit: 'Предлагать правки',
  copy: 'Кнопки копирования',
  share: 'Кнопки отправки',
};
const adminPermissions = {
  users: 'Управлять участниками',
  moderate: 'Проверять и исправлять заявки',
  stats: 'Открывать статистику',
  publish: 'Публиковать напрямую',
  transfer: 'Импорт, экспорт и копии',
  remove: 'Удалять точки',
};
function grantForm(inv) {
  const role = inv?.role || 'contributor',
    r = rights({ ...inv, role, permissions: { ...inv?.permissions, until: 0 } });
  const flags = (list) =>
    Object.entries(list)
      .map(
        ([k, v]) =>
          `<label class="checkbox-row"><input name="${k}" type="checkbox" ${r[k] ? 'checked' : ''}>${v}</label>`,
      )
      .join('');
  const until = inv?.permissions?.until || 0;
  return (
    `<div class="section-title">Заморозка доступа</div><select name="until">${until > Date.now() ? `<option value="${until}">До ${esc(fmtDate(new Date(until).toISOString()))}</option>` : ''}<option value="0">Без заморозки</option>${[1, 7, 30].map((n) => `<option value="${Date.now() + n * 86400000}">На ${n} дн.</option>`).join('')}</select>` +
    (R().owner
      ? `<div class="section-title">Права участника</div>${flags(basic)}<div id="perms" ${role === 'admin' ? '' : 'hidden'}>${flags(adminPermissions)}</div>`
      : '')
  );
}
function resetGrants(role) {
  if (!R().owner) return;
  $('#perms').hidden = role !== 'admin';
  const r = rights({ role });
  for (const k of Object.keys({ ...basic, ...adminPermissions })) $('#invite-form').elements[k].checked = r[k];
}
function grants(d) {
  const p = { until: Number(d.get('until')) };
  if (R().owner)
    for (const k of Object.keys({ ...basic, ...(d.get('role') === 'admin' ? adminPermissions : {}) }))
      p[k] = d.has(k);
  return p;
}
function editLayers() {
  if (state.ready && (!state.ready.layers || !state.ready.requests || !state.ready.points)) {
    notify('Нет полного доступа к слоям и точкам. Проверьте подключение и правила.');
    return;
  }
  const rev = state.layerRev;
  builder({layers:LAYERS,modal,mark,notify,preview:r=>layerFields(blankContent(r.key),{fields:[]}),
    save:(rows,b)=>run(async()=>{
      await backend.saveLayers(rows,rev);
      close();notify('Настройки карты сохранены');
    },b)});
}
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-action=layers]') && R().owner) editLayers();
});

let addAbort;
function addFromMap(initial=''){
 const view=explorer;
 if(!view||!R().add)return;
 const provider=geoapifyBrowserKey?'Geoapify':'Photon';
 modal('Шаг 1 из 4',
  '<strong>Где находится точка?</strong>'+draftsShortcut()+'<div id="map-add"><div class="split"><button type="button" class="primary" id="at-gps">◎ Моя позиция</button><button type="button" class="ghost" id="at-map">На карте</button></div>'+
  '<form id="address-search"><label for="destination">Место или координаты</label><div class="inline"><input id="destination" type="search" enterkeyhint="search" maxlength="200" required placeholder="Город или ориентир" value="'+esc(initial)+'"><button class="primary">Найти</button></div></form>'+
  '<p class="tiny">При нажатии «Найти» запрос передаётся в '+provider+'. Данные © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>.</p>'+
  '<div role="status" id="add-status"></div><div id="destinations"></div><button class="blue wide" id="empty-new">Заполнить вручную</button></div>');
 const box=$('#map-add'),msg=$('#add-status'),input=$('#destination'),out=$('#destinations');
 let sequence=0;
 const live=rev=>box.isConnected&&rev===sequence&&R().add&&explorer===view&&page==='explore';
 const cancel=()=>{sequence++;addAbort?.abort();out.replaceChildren();msg.textContent='';return sequence};
 function open(draft){
   if(!live(sequence))return;
   cancel();beginDraft(draft);
 }
 $('#empty-new').onclick=()=>open({});
 $('#at-map').onclick=()=>{if(view.pinMode()){cancel();close()}};
 $('#at-gps').onclick=()=>{
   const rev=cancel();
   if(!navigator.geolocation){msg.textContent='GPS недоступен. Выберите место на карте.';return}
   msg.textContent='Определяем ваше местоположение…';
   navigator.geolocation.getCurrentPosition(r=>{
     if(!live(rev))return;
     const point={lat:+r.coords.latitude.toFixed(7),lng:+r.coords.longitude.toFixed(7)};
     pos=point;view.markMe(point);
     open({...point,accuracy:r.coords.accuracy});
   },e=>{if(live(rev))msg.textContent=e.code===1?'Доступ к GPS запрещён. Укажите город или выберите место на карте.':'Не удалось определить позицию. Введите город или координаты.'},
   {enableHighAccuracy:true,maximumAge:0,timeout:14000});
 };
 input.oninput=cancel;
 $('#address-search').onsubmit=async e=>{
   e.preventDefault();e.stopPropagation();
   const rev=cancel(),q=input.value.trim(),coordinates=pair(q);
   if(coordinates){open(coordinates);return}
   if(/^[\d\s,.;+-]+$/.test(q)){msg.textContent='Проверьте широту и долготу, например 51.13, 4.445';return}
   const ac=addAbort=new AbortController(),timeout=setTimeout(()=>ac.abort(),12000);
   msg.textContent='Ищем место…';input.blur();
   try{
     const rows=await searchAddress(q,geoapifyBrowserKey,ac.signal);
     if(!live(rev))return;
     msg.textContent=rows.length?'Выберите место. Проверьте въезд на карте перед сохранением.':'Место не найдено. Уточните город или выберите место на карте.';
     for(const row of rows){
       const b=document.createElement('button');b.type='button';b.className='row';
       b.innerHTML='<span class="fill"><strong>'+esc(row.name)+'</strong><small>'+esc(row.address.country)+'</small><small>'+esc(formatCoordinates(row))+'</small></span><span class="arrow">›</span>';
       b.onclick=()=>open(row);out.append(b);
     }
   }catch(err){if(live(rev))msg.textContent=err.name==='AbortError'?'Время поиска истекло. Попробуйте ещё раз.':err instanceof TypeError?'Нет связи с сервисом. Укажите место на карте.':err.message}
   finally{clearTimeout(timeout)}
 };
 if(initial)input.focus();
}
function beginDraft(draft){
 if(!R().add||!explorer||page!=='explore')return;
 const selected=explorer.layer();
 const layer=activeLayers().find(l=>l.name===selected)||activeLayers()[0];
 if(!layer)return notify('Нет доступных слоёв');
 form(layer.name,null,null,draft);
}

let explorer=null;
const cityNames=names.map(title=>({title,key:fold(title)}));
const knownCities=new Set(cityNames.map(n=>n.key));
let criteria={};
function fieldFilter(){
 const selected=LAYERS.find(l=>l.name===criteria.layer&&!l.archived);
 const possible=mapLayers().filter(l=>questions(l).some(f=>!f.archived&&f.filter));
 if(!possible.length)return '';
 const current=possible.includes(selected)?selected:null;
 return '<details class="filter-box" '+(current?'open':'')+'><summary>Фильтры карточек</summary><select aria-label="Слой для фильтра" data-rule="layer"><option value="">Без фильтра</option>'+possible.map(l=>'<option value="'+esc(l.name)+'" '+(current===l?'selected':'')+'>'+esc(l.title||l.name)+'</option>').join('')+'</select>'+
 (current?questions(current).filter(f=>f.filter&&!f.archived).map(f=>input(f,criteria[f.id]||'',true)).join('')+'<button type="button" class="blue" data-clear-rules>Сбросить фильтры</button>':'')+'</details>';
}
function filteredMap(layerSet){
 const selected=mapLayers().find(l=>l.name===criteria.layer);
 return mapPoints().filter(p=>(!layerSet||layerSet.has(p.content.category))&&(!selected||p.content.category===selected.name&&matches(p.content,selected,criteria)));
}
function mountExplorer(root){
 explorer?.destroy();
 explorer=exploreView({
 arrival:(box,points,available)=>noticesEnabled()&&navigator.geolocation?arrival({box,uid:state.user.uid,points,available:()=>available()&&!$('#dialog').open&&!document.querySelector('.scheme-map[open]'),open:details,
 questions:p=>!R().edit||state.requests.some(r=>r.pointId===p.id&&r.status==='pending')||localEdit(p.id).pending?[]:gaps(clarificationContent(p))}):null,
 root,fieldFilter,changeRule:(id,value)=>{if(id==='layer')criteria=value?{layer:value}:{};else criteria[id]=value},trip:p=>tripButtons(p,R(),state.user.uid,esc,true),glyph,visit,favoritesButton,visitButton,memory:mapMemory||readView(state.user.uid),remember:((uid)=>m=>saveView(uid,m))(state.user.uid),leaflet:loadLeaflet,tiles,searchBox,layers:mapLayers,position:pos,esc,details,notify,
 rights:R,add:addFromMap,placePin:beginDraft,edit:p=>{if(R().edit)form('',p)},
 locate:v=>{pos=v},allowed:()=>R().share,changed:searchChanged,hint:renderCityHint,isCity:v=>!!currentCity(v),resolve:resolveCity,
 getItems:(value,layer)=>lookup(filteredMap(layer),{query:value,city:currentCity(value)}),
 label:p=>layer(p.content.category),
 place:(p,v)=>formatPlace(p.content,v)||formatCoordinates(p.content),
 summary:p=>{
 const c=p.content,n=clearNoteMarkup(splitAddressNote(c.notes).note);
 return [titleOf(c.category),pos?fmtDist(distance(pos,c)):'',...categoryFields(c.category).filter(k=>c.facilityStatus[k]==='yes'),n.slice(0,86)].filter(Boolean).join(' · ');
 },
 share:p=>{if(R().share)sendPoint(p)}
 });
}
function sendPoint(p){
 if(!R().share)return;
 const c=p.content;
 const text=description(c,{coordinates:true})+'\nhttps://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(c.lat+','+c.lng);
 if(navigator.share)navigator.share({title:c.name,text}).catch(e=>{if(e.name!=='AbortError')R().copy?copy(text):notify('Отправка недоступна')});
 else if(R().copy)copy(text);else notify('Отправка недоступна');
}

start();
