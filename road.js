import {hasHours,isLoading,categoryFields} from './core.js?v=road2';
export function gaps(c){
 if(!c.roadNew||c.taskMuted||!hasHours(c.category))return [];
 const missing=categoryFields(c.category).filter(k=>!['yes','no'].includes(c.facilityStatus?.[k]));
 if(!c.opens)missing.push('Открытие');
 if(!c.closes)missing.push('Закрытие');
 if(isLoading(c.category)&&!['yes','no'].includes(c.referenceRequired))missing.push('Нужен ли референс');
 return missing;
}
export function activity(history,who){
 const user=String(who||'').trim().toLowerCase();
 let score=0;
 for(const h of history){
   if(!user||String(h.authorEmail||h.actorEmail||'').toLowerCase()!==user)continue;
   if(!['approve','create','edit'].includes(h.kind)||!h.after)continue;
   const clean=c=>JSON.stringify({...c,taskMuted:false});
   if(h.before&&clean(h.before)===clean(h.after))continue;
   score+=h.before?2:3;
 }
 return score;
}
export function week(points,history,now=Date.now()){
 const recent=new Map();
 for(const h of history){
   if(h.kind!=='create'&&!(h.kind==='approve'&&!h.before))continue;
   const time=Date.parse(h.createdAt);
   if(time<=now&&now-time<7*86400000)recent.set(h.pointId,time);
 }
 return points.filter(p=>recent.has(p.id)).sort((a,b)=>recent.get(b.id)-recent.get(a.id));
}
export function publishContent(input,old){
 const c={...input};
 if(old?.roadNew||!old)c.roadNew=true;else delete c.roadNew;
 if(old?.taskMuted)c.taskMuted=true;else delete c.taskMuted;
 return c;
}
export async function picture(file,icon=false){
 if(!file||!file.type.startsWith('image/')||file.size>24*1024*1024)throw Error('Выберите изображение до 24 МБ');
 const src=URL.createObjectURL(file),img=new Image();
 try{
  img.src=src;await img.decode();
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  for(const size of icon?[96,64,48]:[1080,860,680,510,400,320]){
   const k=Math.min(1,size/Math.max(img.naturalWidth,img.naturalHeight));
   canvas.width=Math.max(1,Math.round(img.naturalWidth*k));canvas.height=Math.max(1,Math.round(img.naturalHeight*k));
   if(!icon){ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)}
   ctx.drawImage(img,0,0,canvas.width,canvas.height);
   const url=canvas.toDataURL(icon?'image/png':'image/jpeg',.74);
   if(url.length<=(icon?16000:54000))return url;
  }
  throw Error('Выберите изображение меньшего размера');
 }finally{URL.revokeObjectURL(src)}
}
