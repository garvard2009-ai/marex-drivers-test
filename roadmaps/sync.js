// Only called after server-side membership verification. No permissions are restored from storage.
let db;
function open(){
 return db??=new Promise((resolve,reject)=>{
  const req=indexedDB.open('RoadMaps-shared-v1',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('snapshots');
  req.onsuccess=()=>resolve(req.result);
  req.onerror=req.onblocked=()=>reject(Error('Кеш недоступен'));
 });
}
export async function storage(id,action='get',value){
 const database=await open();
 return new Promise((resolve,reject)=>{
   const tx=database.transaction('snapshots',action==='get'?'readonly':'readwrite'),store=tx.objectStore('snapshots');
   const op=action==='put'?store.put(value,id):store[action](id);
   tx.oncomplete=()=>resolve(op.result);tx.onabort=tx.onerror=()=>reject(tx.error);
 });
}
export function mergeRows(old,changes,full){
 if(full)return changes;
 const byId=new Map(old.map(r=>[r.id,r]));
 for(const r of changes)byId.set(r.id,r);
 return [...byId.values()];
}
export function visiblePoints(points,history){
 const removed=new Map();
 for(const h of history)if(h.kind==='delete')removed.set(h.pointId,Math.max(removed.get(h.pointId)||0,Date.parse(h.createdAt)||0));
 return points.filter(p=>!removed.has(p.id)||Date.parse(p.updatedAt)>removed.get(p.id));
}
export function cursor(rows,field){
 let t=0;
 for(const r of rows){const n=Date.parse(r[field]);if(Number.isFinite(n))t=Math.max(t,n)}
 // Include ties and submillisecond server timestamps.
 return t?new Date(t-1):null;
}
