import {initializeApp,getApps} from 'https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js';
import {getAuth,GoogleAuthProvider,signInWithPopup,signOut,onAuthStateChanged,setPersistence,browserLocalPersistence,browserSessionPersistence,inMemoryPersistence} from 'https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js';
import {getFirestore,collection,doc,getDocFromServer,getDocsFromServer,runTransaction,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js';
import {firebaseConfig} from './firebase-config.js';
import {canonical,localCopy,v1PointRow,v1InviteRow,v1Fingerprint,planV2Migration,parseUnlocatedFile,migrationSafe,sameV2Point,v1Backup,id,emailKey} from './migrate-v2-core.js';
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
const PROJECT='marex-drivers-test',APP='marex-full-test';
const V2={points:'marexV2Points',invites:'marexV2Invites',unlocated:'marexV2Unlocated',history:'marexV2History',system:'marexV2System'};
let auth,db,owner=null,claims=null,snapshot=null,plan=null,unlocated=[],fileLoaded=false,busy=false,pauseRequested=false;
const txt=(sel,s)=>$(sel).textContent=String(s);
const disable=(sel,v)=>$(sel).disabled=!!v;
const ref=(c,k)=>doc(db,c,k);
const status=(s,bad=false)=>{txt('#auth-status',s);$('#auth-status').className=bad?'bad':''};
const progress=(s,bad=false)=>{txt('#progress',s);$('#progress').className=bad?'bad':'note'};
const error=e=>String(e?.message||e);
const getRows=async(c,fn)=>{const s=await getDocsFromServer(collection(db,c));return s.docs.map(x=>fn(x.id,x.data()))};
const v2Point=(id,x)=>({...localCopy(x),id}),v2Invite=(id,x)=>({...localCopy(x),email:id}),v2Unlocated=(id,x)=>({id,raw:localCopy(x.raw)});
function wipe(){owner=null;claims=null;snapshot=null;plan=null;unlocated=[];fileLoaded=false;pauseRequested=true;for(const x of ['#snapshot-card','#unlocated-card','#plan-card','#result-card'])$(x).hidden=true;disable('#scan',true);disable('#migrate',true);$('#backup-saved').checked=false;$('#invite-approved').checked=false;$('#reviewed').checked=false;$('#unlocated').value=''}
async function requireOwner(){
 const user=auth.currentUser;if(!user)throw Error('Сначала войдите через Google');
 const t=(await user.getIdTokenResult(true)).claims;
 if(t.email_verified!==true||t.firebase?.sign_in_provider!=='google.com'||!user.email)throw Error('Требуется подтверждённый Google-аккаунт.');
 // Both protected "owner only" rules must permit a SERVER get. No document bootstrap is needed.
 await getDocFromServer(ref('system','owner'));await getDocFromServer(ref(V2.system,'owner'));
 if(auth.currentUser?.uid!==user.uid)throw Error('Аккаунт изменился');
 owner=user;claims=t;return user;
}
async function readV1(){const points=await getRows('points',v1PointRow),invites=await getRows('invites',v1InviteRow);return{points,invites,fingerprint:await v1Fingerprint(points,invites)}}
async function readV2({history=false}={}){const points=await getRows(V2.points,v2Point),invites=await getRows(V2.invites,v2Invite),unlocated=await getRows(V2.unlocated,v2Unlocated);return{points,invites,unlocated,...(history?{history:await getRows(V2.history,(id,x)=>({...localCopy(x),id}))}:{})}}
function metric(n,l){return '<div class="metric"><b>'+n+'</b>'+esc(l)+'</div>'}
function renderSnapshot(){const s=snapshot;$('#snapshot-card').hidden=false;$('#unlocated-card').hidden=false;$('#plan-card').hidden=false;
 $('#metrics').innerHTML=metric(s.v1.points.length,'Точек V1')+metric(s.v1.invites.length,'Приглашений V1')+metric(s.v2.points.length,'Точек V2')+metric(s.v2.invites.length,'Приглашений V2');
 txt('#fingerprint',s.v1.fingerprint);disable('#download',false);$('#backup-saved').checked=false;disable('#backup-saved',true);$('#reviewed').checked=false;$('#invite-approved').checked=s.v1.invites.length===0;disable('#invite-approved',s.v1.invites.length===0);disable('#verify',true);$('#result-card').hidden=true
}
async function buildPlan(){if(!snapshot)return;plan=await planV2Migration({v1Points:snapshot.v1.points,v1Invites:snapshot.v1.invites,v2Points:snapshot.v2.points,v2Invites:snapshot.v2.invites,unlocated,v2Unlocated:snapshot.v2.unlocated});renderPlan()}
function renderPlan(){
 const p=plan;if(!p)return;
 $('#plan-table').innerHTML='<div class="metrics">'+metric(p.pointNew.length,'Новых точек')+metric(p.pointSame.length,'Точных совпадений')+metric(p.invalid.length,'Ошибок')+metric(p.conflicts.length,'Конфликтов')+'</div><table><thead><tr><th>Слой</th><th>V1</th><th>Новые</th><th>Совпали</th><th>Конфл.</th></tr></thead><tbody>'+Object.entries(p.layers).map(([k,v])=>'<tr><td>'+esc(k)+'</td><td>'+v.total+'</td><td>'+v.new+'</td><td>'+v.identical+'</td><td>'+v.conflict+'</td></tr>').join('')+'</tbody></table><p>Доступ: '+p.inviteNew.length+' новых, '+p.inviteSame.length+' совпали.</p>'+(p.expectedInvites.length?'<ul>'+p.expectedInvites.map(x=>'<li>'+esc(x.email)+' — '+esc(x.role)+(x.role==='admin'?' (три новых разрешения выключены)':'')+'</li>').join('')+'</ul>':'<p class="note">В V1 дополнительных приглашений нет.</p>')+'<p>Без координат: '+p.unlocatedNew.length+' новых, '+p.unlocatedSame.length+' совпали.</p><p>Лишние V2: точек '+p.extras.points.length+', приглашений '+p.extras.invites.length+', без GPS '+p.extras.unlocated.length+'.</p>'+(p.invalid.length||p.conflicts.length?'<p class="bad">'+[...p.invalid,...p.conflicts].slice(0,12).map(x=>esc(x.type+' '+(x.type==='invite'?'':x.id||'')+': '+x.reason)).join('<br>')+'</p>':'');
 const safe=migrationSafe(p)&&fileLoaded&&unlocated.length===3&&p.expectedUnlocated.length===3;txt('#plan-status',safe?'✓ План проверен. Новые записи будут только созданы; существующие — сохранены.':'⛔ Перенос заблокирован: проверьте ошибки/конфликты/лишние записи и три исходные записи без GPS.');$('#plan-status').className=safe?'ok':'bad';updateButton()
}
function updateButton(){const safe=owner&&snapshot&&plan&&migrationSafe(plan)&&fileLoaded&&unlocated.length===3&&plan.expectedUnlocated.length===3&&$('#backup-saved').checked&&$('#reviewed').checked&&$('#invite-approved').checked&&!busy;disable('#migrate',!safe)}
async function scan(){if(busy)return;busy=true;disable('#scan',true);try{await requireOwner();const v1=await readV1(),v2=await readV2();snapshot={v1,v2};fileLoaded=false;unlocated=[];$('#unlocated').value='';txt('#unlocated-status','Выберите исходный файл с тремя записями без GPS.');renderSnapshot();await buildPlan();status('✓ Подтверждён владелец V1 и V2. Прочитано с сервера.');progress('')}catch(e){wipe();status('Не удалось проверить владельца или базы: '+error(e),true)}finally{busy=false;disable('#scan',!owner);updateButton()}}
function downloadBackup(){if(!snapshot||busy)return;const data=v1Backup(snapshot.v1.points,snapshot.v1.invites,snapshot.v1.fingerprint,unlocated),blob=new Blob([data],{type:'application/json'}),u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download='marex-v1-private-backup-'+snapshot.v1.fingerprint.slice(0,12)+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);disable('#backup-saved',false);progress('Запрошена загрузка закрытого файла. Подтвердите её фактическое сохранение.') }
function actor(){return {actorUid:owner.uid,actorEmail:emailKey(owner.email),actorName:claims.name||'Пользователь',createdAt:serverTimestamp()}}
function pointData(p,eventId){return {content:p.content,version:1,authorUid:owner.uid,authorEmail:emailKey(owner.email),authorName:claims.name||'Пользователь',createdAt:serverTimestamp(),updatedByUid:owner.uid,updatedByName:claims.name||'Пользователь',updatedAt:serverTimestamp(),source:p.source,imported:true,lastEventId:eventId}}
async function copyGroup(points){
 // Transactions read every target before writes. A concurrent V2 edit aborts instead of overwriting.
 return runTransaction(db,async tx=>{const refs=points.map(p=>ref(V2.points,p.id)),snaps=await Promise.all(refs.map(r=>tx.get(r)));let added=0,same=0;for(let i=0;i<points.length;i++){const p=points[i],s=snaps[i];if(s.exists()){if(!sameV2Point(localCopy(s.data()),p))throw Error('Конфликт при повторной проверке V2 ID '+p.id);same++;continue}const eventId=id();tx.set(ref(V2.history,eventId),{kind:'import',pointId:p.id,requestId:'',public:true,authorEmail:emailKey(owner.email),before:null,after:p.content,reason:'Перенос существующей тестовой базы V1 → V2',...actor()});tx.set(refs[i],pointData(p,eventId));added++}return{added,same}})
}
async function copyInvite(p){return runTransaction(db,async tx=>{const r=ref(V2.invites,p.email),s=await tx.get(r);if(s.exists()){const x=s.data();if(x.role!==p.role||canonical(x.permissions)!==canonical(p.permissions))throw Error('Конфликт с текущей V2 ролью');return 0}tx.set(r,{...p,uid:'',name:'',lastSeen:null,updatedAt:serverTimestamp(),updatedBy:owner.uid});return 1})}
async function copyUnlocated(p){return runTransaction(db,async tx=>{const r=ref(V2.unlocated,p.id),s=await tx.get(r);if(s.exists()){if(canonical(s.data().raw)!==canonical(p.raw))throw Error('Конфликт записи без GPS');return 0}tx.set(r,{raw:p.raw,importedBy:owner.uid,createdAt:serverTimestamp()});return 1})}
async function verify(){
 await requireOwner();const v1=await readV1(),v2=await readV2({history:true});const p=await planV2Migration({v1Points:snapshot.v1.points,v1Invites:snapshot.v1.invites,v2Points:v2.points,v2Invites:v2.invites,unlocated,v2Unlocated:v2.unlocated});
 const v1Same=v1.fingerprint===snapshot.v1.fingerprint,byHistory=new Map(v2.history.map(x=>[x.id,x])),expected=new Map(p.expectedPoints.map(x=>[x.id,x]));let historyGood=0;
 for(const x of v2.points){const h=byHistory.get(x.lastEventId),e=expected.get(x.id);if(e&&sameV2Point(x,e)&&h?.kind==='import'&&h.pointId===x.id&&canonical(h.after)===canonical(e.content))historyGood++}
 const complete=v1Same&&migrationSafe(p)&&p.pointNew.length===0&&p.inviteNew.length===0&&p.unlocatedNew.length===0&&p.pointSame.length===snapshot.v1.points.length&&p.inviteSame.length===snapshot.v1.invites.length&&p.unlocatedSame.length===3&&historyGood===snapshot.v1.points.length;
 $('#result-card').hidden=false;disable('#verify',false);
 txt('#result',[
 complete?'✓ Перенос проверен полностью.':'⚠ Перенос ещё не завершён или найдено изменение. Не переключайте сайт до выяснения.',
 'V1: '+v1.points.length+' точек, '+v1.invites.length+' приглашений',
 'V1 SHA-256 не изменился: '+(v1Same?'ДА':'НЕТ'),
 'V2: '+v2.points.length+' точек, '+v2.invites.length+' приглашений, '+v2.unlocated.length+' без GPS',
 'Точных совпадений точек по ID, полям и исходным метаданным: '+p.pointSame.length,
 'Совпавших ролей без расширения прав: '+p.inviteSame.length,
 'Совпавших записей без координат: '+p.unlocatedSame.length,
 'Подтверждённых связанных audit events: '+historyGood,
 'Осталось новых: '+(p.pointNew.length+p.inviteNew.length+p.unlocatedNew.length),
 'Ошибок/конфликтов/лишних: '+(p.invalid.length+p.conflicts.length+Object.values(p.extras).reduce((a,x)=>a+x.length,0)),
 'Google My Maps и старые коллекции не записывались.'
 ].join('\n'));$('#result').className=complete?'ok':'bad';return complete
}
async function migrate(){
 if($('#migrate').disabled||busy)return;busy=true;pauseRequested=false;disable('#migrate',true);disable('#scan',true);$('#pause').hidden=false;try{
  await requireOwner();const current=await readV1();if(current.fingerprint!==snapshot.v1.fingerprint)throw Error('V1 изменился после предпросмотра. Сначала сканируйте заново; ничего не записано.');
  const currentV2=await readV2(),p=await planV2Migration({v1Points:current.points,v1Invites:current.invites,v2Points:currentV2.points,v2Invites:currentV2.invites,unlocated,v2Unlocated:currentV2.unlocated});
  if(!migrationSafe(p)||p.expectedUnlocated.length!==3)throw Error('Повторная проверка не прошла; ничего не записано.');
  if(p.inviteNew.length&&!$('#invite-approved').checked)throw Error('Не подтвержден перенос доступов.');
  let added=0,already=p.pointSame.length;
  // Four point+history pairs use <=20 Firestore rules document accesses in tested composite.
  const GROUP=4;
  for(let i=0;i<p.pointNew.length;i+=GROUP){if(pauseRequested)break;if(auth.currentUser?.uid!==owner?.uid)throw Error('Аккаунт изменился');const r=await copyGroup(p.pointNew.slice(i,i+GROUP));added+=r.added;already+=r.same;progress('Точки V2: '+(already+added)+' / '+p.expectedPoints.length+' · добавлено '+added+'; без перезаписи.')}
  if(!pauseRequested){for(const x of p.inviteNew){if(pauseRequested)break;await copyInvite(x)}}
  if(!pauseRequested){for(const x of p.unlocatedNew){if(pauseRequested)break;await copyUnlocated(x)}}
  const done=await verify();progress(done?'✓ Завершено. V1 не изменён; V2 совпадает с исходным снимком.':pauseRequested?'Приостановлено безопасно. Сканируйте заново для продолжения.':'Проверка не завершена. Повторите сканирование и проверьте результат.',!done)
 }catch(e){progress('Остановлено: '+error(e)+'. Уже успешно созданные записи V2 сохраняются; повторное сканирование найдёт их как совпадения. Старые коллекции не записывались.',true);try{await verify()}catch{}}finally{busy=false;$('#pause').hidden=true;disable('#scan',!owner);$('#reviewed').checked=false;updateButton()}
}
async function start(){
 try{
  if(firebaseConfig.projectId!==PROJECT)throw Error('Ожидается именно существующий тестовый Firebase проект.');
  const app=getApps().find(x=>x.name===APP)||initializeApp(firebaseConfig,APP);auth=getAuth(app);db=getFirestore(app);try{await setPersistence(auth,browserLocalPersistence)}catch{try{await setPersistence(auth,browserSessionPersistence)}catch{await setPersistence(auth,inMemoryPersistence)}}
  onAuthStateChanged(auth,async user=>{wipe();$('#signin').hidden=!!user;$('#signout').hidden=!user;if(!user){status('Вход не выполнен. Войдите через Google как владелец существующей тестовой базы.');return}try{await requireOwner();status('✓ Владелец подтвержден защищёнными серверными проверками V1 и V2.');disable('#scan',false)}catch(e){wipe();status('Доступ запрещён или V2 правила пока не опубликованы: '+error(e),true)}})
 }catch(e){status(error(e),true)}
}
$('#signin').onclick=async()=>{try{const p=new GoogleAuthProvider();p.setCustomParameters({prompt:'select_account'});await signInWithPopup(auth,p)}catch(e){status(error(e),true)}};
$('#signout').onclick=async()=>{if(busy)return;await signOut(auth)};
$('#scan').onclick=scan;$('#download').onclick=downloadBackup;$('#migrate').onclick=migrate;$('#pause').onclick=()=>{pauseRequested=true;progress('Приостановка после текущей группы…')};
$('#verify').onclick=async()=>{if(busy)return;try{await verify()}catch(e){txt('#result','Проверка не выполнена: '+error(e))}};
$('#unlocated').onchange=async e=>{if(busy)return;const f=e.target.files[0];fileLoaded=false;unlocated=[];$('#reviewed').checked=false;try{if(!f)throw Error('Файл не выбран');if(f.size>32*1024*1024)throw Error('Файл больше 32 МБ');unlocated=parseUnlocatedFile(await f.text(),f.name);fileLoaded=unlocated.length===3;if(!fileLoaded)throw Error('Ожидаются ровно три записи без координат; найдено '+unlocated.length);txt('#unlocated-status','✓ Прочитаны 3 исходные записи без GPS; другие точки файла не будут переноситься.');$('#unlocated-status').className='ok'}catch(x){txt('#unlocated-status',error(x));$('#unlocated-status').className='bad'}await buildPlan()};
for(const k of ['#backup-saved','#reviewed','#invite-approved'])$(k).onchange=updateButton;
start();
