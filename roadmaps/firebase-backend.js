import {count,explain} from './services.js?v=13';
import {storage,mergeRows,visiblePoints,cursor} from './sync.js?v=13';
import {permit} from './driver-tools.js?v=24';
import {extended} from './fields.js?v=24';
import {publishContent} from './road.js?v=24';
import { LAYERS, applyLayers, parseImport, prepareImport } from './core.js?v=24';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.13.2/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  onAuthStateChanged,
  setPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  inMemoryPersistence,
} from 'https://www.gstatic.com/firebasejs/10.13.2/firebase-auth.js';
import {
  getFirestore,
  collection,
  doc,
  getDocFromServer,getDocsFromServer,orderBy,limit,
  onSnapshot,
  setDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
  runTransaction,
  writeBatch,
} from 'https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';
import {
  normalizeContent,
  normalizeSource,
  emptyPerm,
  rights,
  emailKey,
  validEmail,
  validId,
  id,
  contentEquals,
} from './core.js?v=24';
let auth,
  db,
  current = null,
  member = null,
  callback = null,
  state = {},
  listeners = [],
  accessUnsub = null,
  revision = 0,
  claims = null;
const expectedProject = 'marex-drivers-test';
// V1 collections are never read/written by this adapter. A shared Firebase project but a separate schema and namespace.
export const V2_COLLECTIONS = Object.freeze({
  system: 'marexV2System',
  points: 'marexV2Points',
  requests: 'marexV2Requests',
  history: 'marexV2History',
  invites: 'marexV2Invites',
  deletions: 'marexV2Deletions',
  unlocated: 'marexV2Unlocated',
});
const coll = (k) => collection(db, V2_COLLECTIONS[k]);
export const isDemo = false;
const valid = () => {
  if (!firebaseConfig.projectId || !firebaseConfig.apiKey || !firebaseConfig.authDomain)
    throw Error('Нет подключения к Firebase.');
  if (firebaseConfig.projectId !== expectedProject)
    throw Error('Некорректный Firebase-проект. Ожидается существующий тестовый проект Marex.');
};
const iso = (v) => v?.toDate?.().toISOString() ?? v ?? '';
const mapPoint = (s) => {
  const d = s.data();
  return { ...d, id: s.id, createdAt: iso(d.createdAt), updatedAt: iso(d.updatedAt) };
};
const mapRequest = (s) => {
  const d = s.data();
  return {
    ...d,
    id: s.id,
    createdAt: iso(d.createdAt),
    decision: d.decision ? { ...d.decision, createdAt: iso(d.decision.createdAt) } : null,
  };
};
const mapHistory = (s) => {
  const d = s.data();
  return { ...d, id: s.id, createdAt: iso(d.createdAt) };
};
const mapInvite = (s) => {
  const d = s.data();
  return { ...d, email: s.id, updatedAt: iso(d.updatedAt), lastSeen: iso(d.lastSeen) };
};
const blank = () => ({
  ready: {},
  user: current
    ? {
        uid: current.uid,
        email: emailKey(current.email),
        name: claims?.name || current.displayName || 'Пользователь',
      }
    : null,
  member,
  points: [],
  requests: [],
  history: [],
  invites: [],
  unlocated: [],
  loading: !!current,
  error: '',
});
const emit = () =>
  callback?.({
    ...state,
    user: current
      ? {
          uid: current.uid,
          email: emailKey(current.email),
          name: claims?.name || current.displayName || 'Пользователь',
        }
      : null,
    member,
  });
let thaw;
function clear() {
  clearTimeout(thaw);
  applyLayers();
  listeners.forEach((f) => f());
  listeners = [];
  state = blank();
}
function syncMap(r,rev){
 const session=state,cacheKey=current.uid+':'+(r.manager?'admin':'user');
 let points=[],history=[],closed=false,dirty=false,timer,baseline=Date.now();
 const live=()=>!closed&&revision===rev&&state===session;
 const render=()=>{
  session.history=history;
  session.points=visiblePoints(points,history);
  session.loading=!session.ready.points||!session.ready.history;
  if(!session.loading)session.lastSync=Date.now();
  emit();
 };
 function save(){
   if(!dirty||!session.ready.points||!session.ready.history)return;
   dirty=false;
   storage(cacheKey,'put',{points:session.points,history,at:baseline,lastSync:session.lastSync}).catch(()=>{session.cacheFailed=true});
 }
 const hide=()=>{if(!closed&&document.hidden)save()};
 document.addEventListener('visibilitychange',hide);
 listeners.push(()=>{document.removeEventListener?.('visibilitychange',hide);clearTimeout(timer);if(!closed)save();closed=true});
 function watch(key,fullOnly=false){
   const isPoint=key==='points',field=isPoint?'updatedAt':'createdAt';
   const since=fullOnly?null:cursor(isPoint?points:history,field);
   let q=coll(key);
   if(!isPoint&&!r.manager)q=query(q,where('public','==',true));
   if(since)q=query(q,where(field,'>=',since));
   let stopped=false,off,first=true;
   const stop=()=>{stopped=true;off?.()};
   off=onSnapshot(q,{includeMetadataChanges:true},snap=>{
     if(!live()||stopped)return;
     if(snap.metadata.fromCache||snap.metadata.hasPendingWrites){
       session.ready[key]=false;session.loading=true;emit();return;
     }
     const changes=snap.docChanges();
     count('read',first?snap.docs.length:changes.filter(c=>c.type!=='removed').length);
     const rows=snap.docs.map(isPoint?mapPoint:mapHistory);
     if(isPoint)points=mergeRows(points,rows,!since);
     else history=mergeRows(history,rows,!since);
     session.ready[key]=true;
     render();
     if(first||changes.length)dirty=true;
     first=false;
     if(dirty){clearTimeout(timer);timer=setTimeout(save,400)}
     // Replace initial broad listeners with a narrow tail for mobile reconnects.
     if(!fullOnly&&rows.length>150){
       const next=cursor(rows,field);
       if(next&&(!since||+next>+since)&&rows.filter(x=>Date.parse(x[field])>=+next).length<rows.length/2){
         stop();watch(key);
       }
     }
   },err=>{
     if(!live()||stopped)return;
     if(since&&err.code==='failed-precondition'){stop();watch(key,true);return}
     session.ready[key]=false;
     session.error=explain(err);
     if(err.code==='permission-denied'){
       closed=true;session.points=[];session.history=[];storage(cacheKey,'delete').catch(()=>{});
     }
     emit();
   });
   listeners.push(stop);
 }
 async function start(){
  let saved;
  try{saved=await Promise.race([storage(cacheKey),new Promise(res=>setTimeout(res,1800))])}
  catch{session.cacheFailed=true}
  if(!live())return;
  if(saved&&Date.now()-saved.at<30*86400000&&Array.isArray(saved.points)&&Array.isArray(saved.history)){
    session.lastSync=saved.lastSync;baseline=saved.at;points=saved.points;history=saved.history;session.delta=true;render();
  }
  watch('history');watch('points');
 }
 start();
}
function forgetCache(uid){
 if(uid)for(const kind of ['admin','user'])storage(uid+':'+kind,'delete').catch(()=>{});
}
function subscribe(key, q, mapper, rev) {
  const session=state;let first=true;
  listeners.push(
    onSnapshot(
      q,
      { includeMetadataChanges: true },
      (snap) => {
        if (session!==state||rev !== revision) return;
        state.ready[key] = !snap.metadata.fromCache && !snap.metadata.hasPendingWrites;
        if (snap.metadata.fromCache) {
          state[key] = [];
          state.loading = true;
          emit();
          return;
        }
        count('read',first?snap.docs.length:snap.docChanges().filter(c=>c.type!=='removed').length);first=false;
        state[key] = snap.docs.map(mapper);
        state.loading = false;
        emit();
      },
      (e) => {
        if (session!==state||rev !== revision) return;
        if(e.code==='permission-denied')state[key] = [];
        state.ready[key]=false;state.error=explain(e);
        emit();
      },
    ),
  );
}
async function loadPublicMap(rev, session) {
  try {
    const response=await fetch('./locations.kml');
    if(!response.ok)throw Error();
    const raw=parseImport(new TextDecoder().decode(await response.arrayBuffer()),'doc.kml');
    const report=await prepareImport(raw.rows,[]);
    if(!report.next.length||report.invalid.length||report.conflicts.length)throw Error();
    if(rev!==revision||state!==session||!current)return;
    session.points=report.next;
    session.ready.points=true;
    session.loading=false;
    emit();
  } catch {
    if(rev!==revision||state!==session||!current)return;
    session.loading=false;
    session.error='Не удалось загрузить общедоступную карту. Обновите страницу.';
    emit();
  }
}
function setMember(m, rev) {
  if (rev !== revision) return;
  clear();
  if(current&&rights(member).manager&&!rights(m).manager)forgetCache(current.uid);
  member = m;
  state = blank();
  state.loading = !!m?.publicMap;
  emit();
  if(m?.publicMap||m?.role==='blocked')forgetCache(current?.uid);
  if(m?.publicMap){loadPublicMap(rev,state);return}
  const r = rights(member);
  if (!r.active) {
    if (m?.permissions?.until > Date.now())
      thaw = setTimeout(() => setMember(m, rev), Math.min(2147483647, m.permissions.until - Date.now() + 30));
    return;
  }
  const activeSession=state;
  listeners.push(
    onSnapshot(
      doc(db, V2_COLLECTIONS.system, 'layers'),
      { includeMetadataChanges: true },
      (snap) => {
        if (activeSession!==state || rev !== revision || snap.metadata.fromCache) return;
        applyLayers(snap.data()?.entries);
        state.ready.layers = true;
        state.layerRev = snap.data()?.revision || 0;
        emit();
      },
      (err) => {
        if(activeSession!==state||rev!==revision)return;
        state.error=explain(err);
        state.ready.layers = false;
        state.layerRev = null;
        emit();
      },
    ),
  );
  syncMap(r,rev);
  subscribe(
    'requests',
    (r.moderate||r.stats||r.owner)
      ? coll('requests')
      : query(coll('requests'), where('authorEmail', '==', emailKey(current.email))),
    mapRequest,
    rev,
  );
  if (r.users) subscribe('invites', coll('invites'), mapInvite, rev);
  if (r.transfer) subscribe('unlocated', coll('unlocated'), (s) => s.data().raw, rev);
}
export async function connect(onState) {
  callback = onState;
  valid();
  const app = initializeApp(firebaseConfig, 'marex-v2-isolated');
  auth = getAuth(app);
  db = getFirestore(app);
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    try {
      await setPersistence(auth, browserSessionPersistence);
    } catch {
      await setPersistence(auth, inMemoryPersistence);
    }
  }
  try {
    await getRedirectResult(auth);
  } catch (e) {
    if (e.code !== 'auth/no-auth-event') state.error = explain(e);
  }
  onAuthStateChanged(auth, async (user) => {
    const rev = ++revision;
    accessUnsub?.();
    accessUnsub = null;
    clear();
    if(current&&current.uid!==user?.uid)forgetCache(current.uid);
    current = user;
    claims = null;
    member = null;
    state = blank();
    emit();
    if (!user) return;
    try {
      const token=await user.getIdTokenResult();
      if (rev !== revision) return;
      claims=token.claims;
      if (
        claims.email_verified !== true ||
        claims.firebase?.sign_in_provider !== 'google.com' ||
        !user.email
      ) {
        setMember({ role: 'blocked' }, rev);
        return;
      }
      try {
        // Only the verified owner can get this path, even when the document is absent.
        await getDocFromServer(doc(db, V2_COLLECTIONS.system, 'owner'));
        setMember({ role: 'owner', permissions: { users: true, moderate: true, transfer: true } }, rev);
        return;
      } catch (e) {
        if(rev!==revision)return;
        if (e.code !== 'permission-denied') throw e;
      }
      const ref = doc(db, V2_COLLECTIONS.invites, emailKey(user.email));
      accessUnsub = onSnapshot(
        ref,
        { includeMetadataChanges: true },
        async (snap) => {
          if (rev !== revision) return;
          if (snap.metadata.fromCache) {
            if(!member)setMember(null, rev);
            return;
          }
          const m = snap.exists() ? {...snap.data(),publicMap:false} : {role:'viewer', publicMap:true, permissions:{add:false,edit:false}};
          const prior = member;
          const changed =
            prior?.publicMap !== m.publicMap || prior?.role !== m.role || JSON.stringify(prior?.permissions) !== JSON.stringify(m.permissions);
          if (changed) setMember(m, rev);
          if (!m.publicMap && rights(m).active && (!m.uid || m.uid !== user.uid)) {
            try {
              await setDoc(
                ref,
                { uid: user.uid, name: claims.name || 'Пользователь', lastSeen: serverTimestamp() },
                { merge: true },
              );
            } catch (e) {
              console.warn('Invite activation:', e.code);
            }
          }
        },
        (e) => {
          if(rev!==revision)return;
          setMember({ role: 'blocked' }, rev);
          state.error = explain(e);
          emit();
        },
      );
    } catch (e) {
      if(rev!==revision)return;
      setMember({ role: 'blocked' }, rev);
      state.error = explain(e);
      emit();
    }
  });
}
export async function signIn() {
  if (!auth) throw Error('Firebase ещё не подключён');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  if (
    location.hostname === firebaseConfig.authDomain &&
    (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone)
  )
    return signInWithRedirect(auth, provider);
  return signInWithPopup(auth, provider);
}
export async function logOut() {
  revision++;
  clear();forgetCache(current?.uid);
  accessUnsub?.();
  accessUnsub = null;
  current = null;
  member = null;
  claims = null;
  emit();
  return signOut(auth);
}
const requireRight = (k) => {
  if (!current || !rights(member)[k]) throw Error('Недостаточно прав');
};
const actor = () => ({
  actorUid: current.uid,
  actorEmail: emailKey(current.email),
  actorName: claims?.name || 'Пользователь',
});
const author = () => ({
  authorUid: current.uid,
  authorEmail: emailKey(current.email),
  authorName: claims?.name || 'Пользователь',
});
const ref = (c, k) => doc(db, V2_COLLECTIONS[c], k);
function history(
  kind,
  pointId,
  {
    requestId = '',
    public: pub = true,
    authorEmail = emailKey(current.email),
    before = null,
    after = null,
    reason = '',
  } = {},
) {
  return {
    kind,
    pointId,
    requestId,
    public: pub,
    authorEmail,
    before,
    after,
    reason: String(reason),
    createdAt: serverTimestamp(),
    ...actor(),
  };
}
const freshPoint = (
  p,
  content,
  eventId,
  { newAuthor = author(), createdAt = serverTimestamp(), imported = false, source = normalizeSource() } = {},
) => ({
  ...p,
  content,
  version: p ? p.version + 1 : 1,
  authorUid: p?.authorUid ?? newAuthor.authorUid,
  authorEmail: p?.authorEmail ?? newAuthor.authorEmail,
  authorName: p?.authorName ?? newAuthor.authorName,
  createdAt: p?.createdAt ?? createdAt,
  updatedByUid: current.uid,
  updatedByName: claims?.name || 'Пользователь',
  updatedAt: serverTimestamp(),
  source: p?.source ?? source,
  imported: p?.imported ?? imported,
  lastEventId: eventId,
});
function verifyBase(base,live){
 if(!live||live.version!==base.version||live.lastEventId!==base.lastEventId||!contentEquals(live,base)){
   throw Object.assign(Error(live?'Точка изменилась. Сравните версии.':'Точка удалена. Правка сохранена на устройстве.'),{code:'edit-conflict'});
 }
}
// Use a distinct operation ID for each edit, targeting the original point.
// Receipts are read from the server, never from an optimistic local snapshot.
export async function sendQueued(uid,job){
 const direct=job.outbox.publish;
 const token='q_'+job.id,base=job.base??null,pointId=base?base.id:token;
 if(base&&(!validId(pointId)||!Number.isInteger(base.version)||!base.content))throw Error('Повреждена версия точки');
 if(!validId(token)||typeof direct!=='boolean')throw Error('Некорректная запись очереди');
 function check(){
   if(current?.uid!==uid||!rights(member)[base?'edit':'add']||rights(member).publish!==direct)
     throw Error('Проверьте права на отправку точки');
 }
 check();
 if(state.ready?.layers===false){
   // A listener can stop permanently at a daily quota. Recheck the layer
   // before replaying a creation even when the previous watch has stopped.
   const snapshot=await getDocFromServer(ref('system','layers'));
   check();
   if(state.ready?.layers===false)applyLayers(snapshot.data()?.entries);
 }
 if(!LAYERS.some(l=>l.name===job.c.category&&!l.archived))
   throw Object.assign(Error('Слой недоступен'),{code:'permission-denied'});
 const content=normalizeContent(extended?publishContent(job.c,base?.content):job.c);
 const target=ref(direct?'history':'requests',token);
 const receipt=async()=>{
   let s;
   try{s=await getDocFromServer(target)}catch(e){
     // An author cannot read an absent request under the existing rules.
     if(!direct&&e.code==='permission-denied')return false;
     throw e;
   }
   if(!s?.exists()||s.metadata?.hasPendingWrites||s.metadata?.fromCache)return false;
   const d=s.data();
   if(d.pointId!==pointId||d.kind!==(base?'edit':direct?'create':'new')||(direct?d.actorUid:d.authorUid)!==uid||(!contentEquals(d.after,content)&&!contentEquals(d.after,job.c)))
     throw Error('Конфликт данных. Проверьте отправленные точки.');
   return true;
 };
 const result={status:direct?'published':'pending',id:pointId};
 if(await receipt())return {...result,recovered:true};
 check();
 try{
   return await savePoint(content,base,job.comment,{uid,direct,token,check});
 }catch(e){
   if(current?.uid===uid&&(e.code==='permission-denied'||e.code==='edit-conflict'||e.message==='Конфликт версий')){
     if(await receipt())return {...result,recovered:true};
   }
   throw e;
 }
}
export async function savePoint(content, existing = null, comment = '',delivery=null) {
  requireRight(existing ? 'edit' : 'add');
  content = normalizeContent(extended?publishContent(content,existing?.content):content);
  const pointId = existing?.id ?? delivery?.token ?? id();
  if (existing && contentEquals(existing, content)) throw Error('Изменений нет');
  if (!rights(member).publish) {
    await runTransaction(db, async (tx) => {
      delivery?.check();
      let base = null;
      if (existing) {
        const s = await tx.get(ref('points', pointId));
        delivery?.check();
        base=s.exists()?s.data():null;
        verifyBase(existing,base);
      }
      const r = {
        kind: base ? 'edit' : 'new',
        pointId,
        before: base?.content ?? null,
        after: content,
        baseVersion: base?.version ?? 0,
        ...author(),
        comment: String(comment),
        createdAt: serverTimestamp(),
        status: 'pending',
        decision: null,
      };
      tx.set(ref('requests', delivery?.token??id()), r);
    });
    return { status: 'pending' };
  }
  await runTransaction(db, async (tx) => {
    const pr = ref('points', pointId),
      ps = await tx.get(pr);
    delivery?.check();
    let before = ps.exists() ? ps.data() : null;
    if(existing)verifyBase(existing,before);else if(before)throw Error('Конфликт версий');
    const e = delivery?.token??id(),
      h = history(before ? 'edit' : 'create', pointId, { before: before?.content ?? null, after: content });
    tx.set(ref('history', e), h);
    tx.set(pr, freshPoint(before, content, e));
  });
  return { status: 'published', id: pointId };
}
export async function decision(requestId, approve, reason = '', correction = null) {
  requireRight('moderate');
  await runTransaction(db, async (tx) => {
    const rr = ref('requests', requestId),
      rs = await tx.get(rr);
    if (!rs.exists() || rs.data().status !== 'pending') throw Error('Заявка уже рассмотрена');
    const r = rs.data(),
      pr = ref('points', r.pointId),
      ps = await tx.get(pr),
      p = ps.exists() ? ps.data() : null;
    if (
      approve &&
      (r.kind === 'new' ? !!p : !p || p.version !== r.baseVersion || !contentEquals(p, r.before))
    )
      throw Error('Конфликт версий: точка изменилась после подачи заявки');
    // Preserve the submitted document exactly on uncorrected approvals, including legacy requests.
    const published = approve&&correction ? normalizeContent(extended?publishContent(correction,p?.content):correction) : r.after;
    if(approve&&p&&contentEquals(p,published))throw Error('После корректировки нет изменений');
    const e = id(),
      h = history(approve ? 'approve' : 'reject', r.pointId, {
        requestId,
        public: approve,
        authorEmail: r.authorEmail,
        before: r.before,
        after: published,
        reason,
      });
    tx.set(ref('history', e), h);
    tx.update(rr, {
      status: approve ? 'approved' : 'rejected',
      decision: {
        ...actor(),
        ...(correction && approve ? { published } : {}),
        reason: String(reason),
        createdAt: serverTimestamp(),
        eventId: e,
      },
    });
    if (approve) tx.set(pr, freshPoint(p, published, e, { newAuthor: r, createdAt: r.createdAt }));
  });
}
export async function dismissTask(existing,fieldId){
 if(!rights(member).manager)throw Error('Только для администратора');
 requireRight('publish');
 await runTransaction(db,async tx=>{
   const pr=ref('points',existing.id),snap=await tx.get(pr),p=snap.data();
   if(!p||existing.version!==p.version)throw Error('Точка изменилась');
   const c=fieldId?{...p.content,mutedFields:[...new Set([...(p.content.mutedFields||[]),fieldId])]}:{...p.content,taskMuted:true},e=id();
   tx.set(ref('history',e),history('edit',existing.id,{before:p.content,after:c}));
   tx.set(pr,freshPoint(p,c,e));
 });
}
export async function removePoints(ids,expected=null) {
  requireRight('remove');
  for (const pointId of ids) {
    await runTransaction(db, async (tx) => {
      const pr = ref('points', pointId),
        ps = await tx.get(pr);
      if (!ps.exists()){
        if(expected)throw Error('Точка уже удалена');
        return;
      }
      const p=ps.data();
      if(expected&&(pointId!==expected.id||p.version!==expected.version||p.lastEventId!==expected.lastEventId))
        throw Error('Точка изменилась. Откройте её заново и проверьте данные.');
      trashWrite(tx,pointId,p,pr);
    });
  }
}
function trashWrite(tx,pointId,p,pr){
      const e=id();
      tx.set(ref('history', e), history('delete', pointId, { before: p.content, reason:'RM21 '+JSON.stringify({
        originalAuthor:String(p.source?.meta?.originalAuthor||p.authorName||'').slice(0,160),
        originalCreatedAt:String(p.source?.meta?.originalCreatedAt||iso(p.createdAt)||'').slice(0,48),
        originalVersion:p.version,
        imported:p.imported!==false&&!p.source?.meta?.restoredNative
      }) }));
      tx.set(ref('deletions', pointId), {
        eventId: e,
        version: p.version,
        actorUid: current.uid,
        createdAt: serverTimestamp(),
      });
      tx.delete(pr);

}
export async function mergePoints(keep,drop,content){
  requireRight('owner');
  const uid=current.uid;
  if(keep.id===drop.id||keep.content.category!==drop.content.category)throw Error('Проверьте выбранные точки');
  const after=normalizeContent(publishContent(content,keep.content));
  await runTransaction(db,async tx=>{
    const a=ref('points',keep.id),b=ref('points',drop.id);
    const first=await tx.get(a),second=await tx.get(b);
    requireRight('owner');
    if(uid!==current.uid)throw Error('Смена пользователя');
    verifyBase(keep,first.data());verifyBase(drop,second.data());
    if(!contentEquals(first.data(),after)){
      const e=id();
      tx.set(ref('history',e),history('edit',keep.id,{before:first.data().content,after}));
      tx.set(a,freshPoint(first.data(),after,e));
    }
    trashWrite(tx,drop.id,second.data(),b);
  });
}

export async function setInvite(email, role, permissions) {
  requireRight('users');
  email = emailKey(email);
  if (!validEmail(email) || !['admin', 'contributor', 'viewer', 'blocked'].includes(role))
    throw Error('Проверьте email и роль');
  await runTransaction(db, async (tx) => {
    const ir = ref('invites', email),
      s = await tx.get(ir),
      old = s.exists() ? s.data() : {};
    permit(member,current.email,email,old.role,role);
    const p = rights(member).owner
      ? { ...emptyPerm(), ...permissions }
      : { ...(old.permissions || emptyPerm()), until: permissions.until };
    tx.set(ir, {
      email,
      role,
      permissions: p,
      uid: old.uid ?? '',
      name: old.name ?? '',
      lastSeen: old.lastSeen ?? null,
      updatedAt: serverTimestamp(),
      updatedBy: current.uid,
    });
  });
}
export async function removeInvite(email) {
  requireRight('users');
  await runTransaction(db,async tx=>{
    const ir=ref('invites',emailKey(email)),snap=await tx.get(ir);
    permit(member,current.email,email,snap.data()?.role);
    tx.delete(ir);
  });
}
export async function importPoints(points, unlocated, onProgress = () => {}) {
  requireRight('transfer');
  if (points.length > 1500) throw Error('До 1500 точек за один импорт');
  let added = 0,
    skipped = 0;
  for (const p of points) {
    if (!validId(p.id)) throw Error('Неверный ID импортируемой точки');
    const n = await runTransaction(db, async (tx) => {
      const pr = ref('points', p.id),
        ps = await tx.get(pr);
      if (ps.exists()) return 0;
      const e = id(),
        h = history('import', p.id, { after: p.content });
      const source = normalizeSource({
        ...p.source,
        meta: {
          ...p.source.meta,
          originalCreatedAt: p.source.meta?.originalCreatedAt ?? p.createdAt,
          originalAuthor: p.source.meta?.originalAuthor ?? p.authorName,
          originalUpdatedAt: p.source.meta?.originalUpdatedAt ?? p.updatedAt,
          originalUpdatedBy: p.source.meta?.originalUpdatedBy ?? p.updatedByName,
          originalDocId: p.source.meta?.originalDocId ?? p.id,
          originalVersion: p.source.meta?.originalVersion ?? p.version,
          originalAuthorUid: p.source.meta?.originalAuthorUid ?? p.authorUid,
          originalAuthorEmail: p.source.meta?.originalAuthorEmail ?? p.authorEmail,
          originalUpdatedByUid: p.source.meta?.originalUpdatedByUid ?? p.updatedByUid,
        },
      });
      tx.set(ref('history', e), h);
      tx.set(pr, freshPoint(null, p.content, e, { imported: true, source }));
      return 1;
    });
    added += n;
    skipped += 1 - n;
    onProgress({ added, skipped, total: points.length });
  }
  let unlocatedCount = 0;
  for (const raw of unlocated) {
    const payload = JSON.stringify(raw);
    if (new TextEncoder().encode(payload).length > 700000)
      throw Error('Слишком большие метаданные записи без координат');
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload)),
      key = 'u_' + Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('');
    const n = await runTransaction(db, async (tx) => {
      const r = ref('unlocated', key),
        s = await tx.get(r);
      if (s.exists()) return 0;
      tx.set(r, { raw, importedBy: current.uid, createdAt: serverTimestamp() });
      return 1;
    });
    unlocatedCount += n;
  }
  return { added, skipped, unlocated: unlocatedCount };
}

let lastVisit='';
export async function recordVisit({id,...data}){
 requireRight('active');
 if(current.uid!==data.uid||member.publicMap)throw Error('Нет доступа');
 const ref=doc(db,'marexV2Visits',id);
 if(lastVisit===id)await setDoc(ref,data,{merge:true});
 else {await setDoc(ref,{...data,start:serverTimestamp()});lastVisit=id}
 count('write',1);
}
export async function readVisits(){
 requireRight('owner');
 const at=Date.now();
 const snap=await getDocsFromServer(query(collection(db,'marexV2Visits'),where('start','>=',new Date(at-31*86400000)),orderBy('start','desc'),limit(1001)));
 count('read',snap.docs.length);
 return {at,capped:snap.docs.length>1000,rows:snap.docs.slice(0,1000).map(doc=>{const d=doc.data();return {...d,start:d.start.toMillis()}})};
}
export async function saveLayers(entries, expected) {
  requireRight('owner');
  await runTransaction(db, async (tx) => {
    const d = ref('system', 'layers'),
      snap = await tx.get(d);
    if ((snap.data()?.revision || 0) !== expected)
      throw Error('Список слоёв изменился. Откройте настройки заново.');
    tx.set(d, { entries, revision: expected + 1, keys: entries.map((x) => x.key) });
  });
}

// Recovery uses immutable public snapshots. Never replace a live point from trash.
export async function recoverPoint(event,expected=null){
 const trash=!expected,uid=current?.uid;
 const check=()=>{
   requireRight(trash?'owner':'publish');
   requireRight(trash?'transfer':'edit');
   if(current.uid!==uid)throw Error('Аккаунт изменился');
 };
 check();
 const pid=event.pointId;
 if(!validId(pid)||!validId(event.id)||(!trash&&expected.id!==pid))throw Error('Проверьте выбранную точку');
 const pr=ref('points',pid),eid=id();
 await runTransaction(db,async tx=>{
   check();
   const snap=await tx.get(pr),source=(await tx.get(ref('history',event.id))).data();
   if(!source||source.pointId!==pid||!source.public||source.kind!==event.kind||
     !(trash?source.kind==='delete':['edit','approve','create','import'].includes(source.kind)))
     throw Error('Запись истории недоступна');
   const side=trash||source.before?'before':'after';
   if(!source[side]||!event[side]||!contentEquals(source[side],event[side]))throw Error('Обновите историю');
   const c=normalizeContent(source[side]);
   if(!LAYERS.some(l=>l.name===c.category&&!l.archived))throw Error('Сначала верните слой из архива');
   const before=snap.exists()?snap.data():null;
   if(trash){
     if(before)throw Error('Точка уже на карте');
     const deleted=(await tx.get(ref('deletions',pid))).data();
     if(!deleted||deleted.eventId!==event.id)throw Error('Это удаление устарело. Откройте корзину заново.');
   }else{
     verifyBase(expected,before);
     if(contentEquals(before,c))throw Error('Эта версия уже на карте');
   }
   check();
   const reason=(trash?'Восстановлено из корзины':'Возврат к версии из истории')+' · '+event.id;
   const h=history(trash?'import':'edit',pid,{before:before?.content??null,after:c,reason});
   tx.set(ref('history',eid),h);
   const meta={originalDocId:pid};
   if(trash&&source.reason?.startsWith('RM21 ')){
     const prior=JSON.parse(source.reason.slice(5));
     if(prior.originalAuthor)meta.originalAuthor=prior.originalAuthor;
     if(Number.isFinite(Date.parse(prior.originalCreatedAt)))meta.originalCreatedAt=prior.originalCreatedAt;
     if(Number.isInteger(prior.originalVersion))meta.originalVersion=prior.originalVersion;
     if(prior.imported===false)meta.restoredNative=true;
   }
   tx.set(pr,freshPoint(before,c,eid,trash?{imported:true,source:normalizeSource({meta})}:{}));
 });
}
