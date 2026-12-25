import {initializeApp} from 'https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js';
import {getAuth,GoogleAuthProvider,signInWithPopup,signInWithRedirect,getRedirectResult,signOut,onAuthStateChanged,setPersistence,browserLocalPersistence,browserSessionPersistence,inMemoryPersistence} from 'https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js';
import {getFirestore,collection,doc,getDocFromServer,getDocsFromServer,onSnapshot,setDoc,updateDoc,deleteDoc,serverTimestamp,runTransaction} from 'https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js';
import {firebaseConfig} from './firebase-config.js';
let auth,db,current=null,role=null,unsubRole=null,unsubPoints=null,revision=0;
const active=r=>['owner','admin','contributor','viewer'].includes(r);
const manager=r=>['owner','admin'].includes(r);
const allowedInviteRoles=['admin','contributor','viewer','blocked'];
const trimEmail=s=>String(s||'').trim().toLowerCase();
const errCode=e=>String(e?.code||'');
const checkConfig=()=>{if(!firebaseConfig.projectId||Object.values(firebaseConfig).some(x=>String(x).includes('__MAREX_')))throw Error('Для тестового приложения ещё не подключён отдельный Firebase.');};
function stopListeners(){unsubRole?.();unsubPoints?.();unsubRole=unsubPoints=null;}
function unsubscribePoints(){unsubPoints?.();unsubPoints=null}
const getTokenName=async()=>{if(!current)throw Error('Сначала войдите');const t=(await current.getIdTokenResult()).claims;return typeof t.name==='string'?t.name:'Пользователь'};
function checkManager(){if(!manager(role))throw Error('Требуются права администратора');}
function checkWriter(){if(!['owner','admin','contributor'].includes(role))throw Error('Нет прав на редактирование');}
function pointFromDoc(s){const d=s.data();const iso=t=>t?.toDate?.().toISOString()||'';return {...(d.legacy||{}),...d,id:s.id,facilities:Object.entries(d.facilityStatus||{}).filter(([,v])=>v==='yes').map(([k])=>k),author:d.authorName,updatedBy:d.updatedByName,createdAt:iso(d.createdAt),updatedAt:iso(d.updatedAt),demo:false}}
export async function connect(onSession,onPoints,onError){
 checkConfig();
 const app=initializeApp(firebaseConfig,'marex-full-test');
 auth=getAuth(app);db=getFirestore(app);try{await setPersistence(auth,browserLocalPersistence)}catch{try{await setPersistence(auth,browserSessionPersistence)}catch{await setPersistence(auth,inMemoryPersistence)}}
 if(location.hostname===firebaseConfig.authDomain){try{await getRedirectResult(auth)}catch(e){onError(e)}}
 function setRole(user,r,rev){if(rev!==revision)return;const was=role;role=r;onSession(user,r);if(!active(r)){unsubscribePoints();onPoints([]);return}if(!unsubPoints){unsubPoints=onSnapshot(collection(db,'points'),{includeMetadataChanges:true},snap=>{if(rev===revision&&active(role)){if(snap.metadata.fromCache)onPoints([]);else onPoints(snap.docs.map(pointFromDoc))}},e=>{unsubscribePoints();onPoints([]);onError(e);})}}
 onAuthStateChanged(auth,async user=>{const rev=++revision;stopListeners();current=user;role=null;onPoints([]);onSession(user,user?'checking':null);
 if(!user)return;
 try{
  const token=(await user.getIdTokenResult()).claims;
  if(token.email_verified!==true||token.firebase?.sign_in_provider!=='google.com'||!user.email){setRole(user,'blocked',rev);return}
  try{await getDocFromServer(doc(db,'system','owner'));if(rev!==revision)return;setRole(user,'owner',rev);return}catch(e){if(errCode(e)!=='permission-denied')throw e}
  if(rev!==revision)return;
  // Server-confirmed invitation only; no offline grant, no guest.
  unsubRole=onSnapshot(doc(db,'invites',trimEmail(user.email)),{includeMetadataChanges:true},snap=>{if(snap.metadata.fromCache){setRole(user,'checking',rev);return}const r=snap.exists()?snap.data().role:null;setRole(user,allowedInviteRoles.includes(r)?r:'blocked',rev)},e=>{setRole(user,'blocked',rev);onError(e)});
 }catch(e){if(rev===revision){setRole(user,'blocked',rev);onError(e)}}
 });
}
export async function signIn(){if(!auth)throw Error('Firebase ещё не подключён');const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});if(location.hostname===firebaseConfig.authDomain&&(window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone))return signInWithRedirect(auth,provider);return signInWithPopup(auth,provider)}
export async function logOut(){stopListeners();return signOut(auth)}
export const session=()=>({user:current,role});
const strip=p=>({name:p.name,category:p.category,lat:p.lat,lng:p.lng,facilityStatus:Object.fromEntries(['Туалет','Душ','Вода','Стирка','Wi-Fi'].map(k=>[k,p.facilityStatus?.[k]||'unknown'])),parkingFeeMode:p.parkingFeeMode||'Неизвестно',parkingAmount:String(p.parkingAmount||''),parkingCurrency:p.parkingCurrency||'EUR',opens:p.opens||'',closes:p.closes||'',referenceRequired:p.referenceRequired||'unknown',notes:String(p.notes||'')});
const blankSource={legacy:{},sourceId:'',sourceLayer:'',originalText:'',sourceMeta:{}};
export async function savePoint(p,existing=null){
 checkWriter();const user=current,name=await getTokenName();
 const change={...strip(p),updatedByUid:user.uid,updatedByName:name,updatedAt:serverTimestamp()};
 if(existing){if(role==='contributor'&&existing.authorUid!==user.uid)throw Error('Можно изменять только свои точки');await updateDoc(doc(db,'points',existing.id),change);return existing.id}
 const ref=doc(collection(db,'points'));await setDoc(ref,{...change,...blankSource,authorUid:user.uid,authorName:name,createdAt:serverTimestamp()});return ref.id
}
export async function removePoint(id){checkManager();await deleteDoc(doc(db,'points',id))}
export async function listInvites(){checkManager();const s=await getDocsFromServer(collection(db,'invites'));return s.docs.map(x=>({email:x.id,role:x.data().role}))}
export async function setInvite(email,desiredRole){checkManager();const key=trimEmail(email);if(!/^[^\s/@]+@[^\s/@]+\.[^\s/@]+$/.test(key)||key.length>254||!allowedInviteRoles.includes(desiredRole))throw Error('Укажите корректные email и роль');if(role!=='owner'&&desiredRole==='admin')throw Error('Только владелец назначает администратора');await setDoc(doc(db,'invites',key),{email:key,role:desiredRole,updatedAt:serverTimestamp(),updatedBy:current.uid})}
export async function removeInvite(email){checkManager();await deleteDoc(doc(db,'invites',trimEmail(email)))}
const extras=['truckAccess','loadingMethod','registrationMode','entryOrder','cmrRequired','rampAvailable','selfUnload','queue','requiredDocs','parkingPeriod','showerFeeMode','showerAmount','showerCurrency','toiletFeeMode','toiletAmount','toiletCurrency','voucherAmount','voucherCurrency','payments','checkDate','waiting','access','hoursMode'];
function legacy(p){return Object.fromEntries(extras.filter(k=>p[k]!==undefined&&p[k]!==null).map(k=>[k,p[k]]))}
function sourceMeta(p){const m={originalName:String(p.sourceMeta?.originalName??p.name??''),originalCategory:String(p.sourceMeta?.originalCategory??p.category??''),originalId:String(p.sourceMeta?.originalId??p.sourceId??''),originalAuthor:String(p.sourceMeta?.originalAuthor??p.author??''),originalUpdatedBy:String(p.sourceMeta?.originalUpdatedBy??p.updatedBy??''),originalCreatedAt:String(p.sourceMeta?.originalCreatedAt??p.createdAt??''),originalUpdatedAt:String(p.sourceMeta?.originalUpdatedAt??p.updatedAt??'')};for(const k of ['sourceOrdinal','coordinatesRaw','styleUrl','extendedDataXml','kmlPlacemarkXml'])if(p.sourceMeta?.[k]!==undefined&&p.sourceMeta[k]!==null){if(typeof p.sourceMeta[k]!=='string')throw Error('Некорректные исходные метаданные');m[k]=p.sourceMeta[k]}return m}
const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))).map(x=>x.toString(16).padStart(2,'0')).join('');
export async function importPoints(ps,onProgress=()=>{}){
 checkManager();if(ps.length>1500)throw Error('До 1500 точек за один импорт.');
 const user=current,name=await getTokenName();
 let added=0,skipped=0;const items=[],seen=new Set();
 for(const p of ps){const sourceId=String(p.sourceId||p.sourceMeta?.originalId||'').trim();const scope=String(p.sourceLayer||p.category);const key=sourceId?'id|'+JSON.stringify([scope,sourceId]):'p|'+p.category+'|'+p.name.trim().toLowerCase()+'|'+p.lat.toFixed(7)+'|'+p.lng.toFixed(7);const id='imp_'+await hash(key);if(seen.has(id)){skipped++;continue}seen.add(id);items.push({p,id,sourceId:sourceId||id,legacyId:/^imp_[0-9a-f]{64}$/.test(sourceId)?sourceId:'',legacyHashedId:sourceId?'imp_'+await hash('id|'+scope+'|'+sourceId):''})}
 for(let i=0;i<items.length;i+=8){const group=items.slice(i,i+8);const result=await runTransaction(db,async tx=>{const refs=group.map(x=>doc(db,'points',x.id));const originalRefs=group.map(x=>/^[A-Za-z0-9_-]{1,200}$/.test(x.p.sourceDocId||'')?doc(db,'points',x.p.sourceDocId):null);const legacyRefs=group.map(x=>x.legacyId?doc(db,'points',x.legacyId):null);const legacyHashedRefs=group.map(x=>x.legacyHashedId?doc(db,'points',x.legacyHashedId):null);const snaps=await Promise.all(refs.map(r=>tx.get(r)));const originals=await Promise.all(originalRefs.map(r=>r?tx.get(r):null));const legacySnaps=await Promise.all(legacyRefs.map(r=>r?tx.get(r):null));const legacyHashedSnaps=await Promise.all(legacyHashedRefs.map(r=>r?tx.get(r):null));const sameSource=(snap,p,sourceId)=>snap?.exists()&&String(snap.data().sourceLayer||snap.data().category)===String(p.sourceLayer||p.category)&&String(snap.data().sourceId||snap.id||'')===sourceId;let a=0,b=0;for(let j=0;j<group.length;j++){const {p,sourceId}=group[j];if(snaps[j].exists()||sameSource(originals[j],p,sourceId)||sameSource(legacySnaps[j],p,sourceId)||sameSource(legacyHashedSnaps[j],p,sourceId)){b++;continue}const text=String(p.originalText??p.notes??'');const meta=sourceMeta(p),legacyData=legacy(p);if(text.length>200000||String(p.notes||'').length>200000||new TextEncoder().encode(JSON.stringify({text,notes:String(p.notes||''),meta,legacyData})).length>800000)throw Error('Слишком длинное описание или метаданные. Импорт остановлен без обрезания текста.');tx.set(refs[j],{...strip(p),legacy:legacyData,sourceId,sourceLayer:String(p.sourceLayer||p.category),originalText:text,sourceMeta:meta,authorUid:user.uid,authorName:name,updatedByUid:user.uid,updatedByName:name,createdAt:serverTimestamp(),updatedAt:serverTimestamp()});a++}return{a,b}});added+=result.a;skipped+=result.b;onProgress({added,skipped,total:items.length})}
 return {added,skipped};
}
