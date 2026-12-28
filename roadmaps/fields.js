// Enable only after publishing compatible Firestore validation.
export const extended=false;
export const types={tri:'Да / Нет',text:'Текст',number:'Число',one:'Один вариант',many:'Несколько вариантов',time:'Время',money:'Стоимость',tel:'Телефон',url:'Ссылка',rating:'Оценка 1–5'};
export const blocks={
 'Удобства':['Туалет','Душ','Вода','Стирка','Wi-Fi'],
 'Парковка':['Охрана','Камеры','Мест для фур|number','Стоимость|money'],
 'График':['Открытие|time','Закрытие|time','Выходные|text','Перерывы|text'],
 'Логистика':['Нужен ли референс','Регистрация','Количество рамп|number','Документы|text'],
 'Безопасность':['Освещение','Камеры','Ограждение','Охрана'],
 'Питание':['Кафе','Магазин','Автоматы'],
 'Ограничения':['Высота, м|number','Масса, т|number','Длина, м|number']
};
export const escapeHtml=x=>String(x??'').replace(/[<>"'&]/g,c=>'&#'+c.charCodeAt(0)+';');
const e=escapeHtml;
export function preset(title,type='tri'){
 return {id:'f_'+crypto.randomUUID(),title,type,options:[],ask:false,required:false,filter:false};
}
export function normalizeAnswers(a){
 if(!a)return {};
 const out={};
 for(const [k,v] of Object.entries(a)){
  if(!/^f_[a-zA-Z0-9_-]{1,72}$/.test(k))throw Error('Проверьте код вопроса');
  if(Array.isArray(v)?v.some(q=>typeof q!=='string'||q.length>120):typeof v!=='string'||v.length>1500)throw Error('Некорректный ответ');
  if(v.length)out[k]=v;
 }
 if(JSON.stringify(out).length>30000)throw Error('Слишком много данных в дополнительных полях');
 return out;
}
export function display(f,v){
 if(f.type==='tri')return ({yes:'Да',no:'Нет'})[v]||'';
 if(f.type==='rating'&&v)return v+' / 5';
 return Array.isArray(v)?v.join(', '):v||'';
}
export function nativeFields(category){
 const park=['Парковки','Парковки Jenty'].includes(category);
 const cargo=['Выгрузка','Загрузка рефрижераторы','Загрузка тент'].includes(category);
 const timed=cargo||category==='Таможня';
 const list=[];
 if(park)list.push(['parkingFeeMode','Парковка','one',['Бесплатно','Платно']]);
 if(timed)list.push(['opens','Открытие','time'],['closes','Закрытие','time']);
 for(const title of park?blocks['Удобства']:timed?['Душ','Туалет']:[])list.push(['facility-'+title,title,'tri']);
 if(cargo)list.push(['referenceRequired','Нужен ли референс','tri']);
 return list.map(([id,title,type,options=[]])=>({id,title,type,options,native:true,ask:timed,filter:false,required:false}));
}
export function questions(l){
 return [...nativeFields(l.key||l.name).map(f=>({...f,...l.rules?.[f.id]})),...(l.fields||[])];
}
export function answer(c,f){
 const v=f.id.startsWith('facility-')?c.facilityStatus?.[f.id.slice(9)]:f.native?c[f.id]:c.answers?.[f.id];
 return v==='unknown'||v==='Неизвестно'||!v?.length?'':v;
}
export function options(f){
 return f.type==='tri'?['yes','no']:f.type==='rating'?['1','2','3','4','5']:f.options||[];
}
export function input(f,v='',filter=false){
 const name=(filter?'filter-':'answer-')+f.id,opts=options(f),label=e(f.title)+(f.required&&!filter?' *':'');
 const data=' aria-label="'+e(f.title)+'" name="'+e(name)+'"';
 const spec=filter?'':f.required?' required':'';
 let html='';
 if(f.type==='many'&&!filter)html='<div class="options">'+opts.map(x=>'<label><input type="checkbox"'+data+' value="'+e(x)+'" '+(Array.isArray(v)&&v.includes(x)?'checked':'')+'>'+e(x)+'</label>').join('')+'</div>';
 else if(opts.length)html='<select'+data+spec+'><option value="">'+(filter?'Любой ответ':'Неизвестно')+'</option>'+opts.map(x=>'<option value="'+e(x)+'" '+(x===v?'selected':'')+'>'+e(display(f,x))+'</option>').join('')+'</select>';
 else if(f.type==='money'&&!filter){
  const [amount,unit]=String(v).split(' ');
  html='<div class="split"><input type="number" step="0.01" min="0" inputmode="decimal"'+data+spec+' value="'+e(amount)+'"><select aria-label="Валюта" name="unit-'+e(f.id)+'">'+['EUR','PLN','CZK','GBP','CHF','DKK','SEK','HUF','RON','NOK','USD'].map(x=>'<option '+(unit===x?'selected':'')+'>'+x+'</option>').join('')+'</select></div>';
 }else{
  const type=filter?'text':['tel','time','url','number'].includes(f.type)?f.type:'text';
  html='<input type="'+type+'" '+(type==='number'?'step="any"':'maxlength="1500"')+data+spec+' value="'+e(v)+'">';
 }
 return '<div class="field"><label>'+label+'</label>'+html+'</div>';
}
export function customForm(l,c){
 return (l.fields||[]).filter(f=>!f.archived).map(f=>input(f,answer(c,f))).join('');
}
export function readFields(l,c,data,validate){
 const answers={...c.answers};
 for(const f of l.fields||[]){
   if(f.archived)continue;
   const k='answer-'+f.id;
   let v=f.type==='many'?data.getAll(k):String(data.get(k)??'').trim();
   if(f.type==='money'&&v)v+=' '+data.get('unit-'+f.id);
   if(v.length)answers[f.id]=v;else delete answers[f.id];
 }
 if(Object.keys(answers).length)c.answers=answers;else delete c.answers;
 if(validate)for(const f of questions(l))if(!f.archived&&f.required&&!answer(c,f))throw Error('Заполните поле «'+f.title+'»');
}
export function matches(c,l,filters){
 for(const f of questions(l)){
   if(f.archived||!f.filter||!filters[f.id])continue;
   const v=answer(c,f),q=filters[f.id];
   if(Array.isArray(v)?!v.includes(q):options(f).length?v!==q:!String(v).toLowerCase().includes(q.toLowerCase()))return false;
 }
 return true;
}
