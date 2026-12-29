import {extended,escapeHtml as e,types,blocks,preset,questions,input,customForm} from './fields.js?v=24';
import {picture} from './road.js?v=24';
export function layerRecord(l){
 const {name,title,icon,color,image,archived,fields,rules}=l;
 return {key:name,title:title||name,icon,color,...(image?{image}:{}),archived:!!archived,fields:structuredClone(fields||[]),rules:structuredClone(rules||{})};
}
export function checkLayers(rows){
 if(!extended&&rows.length>10)throw Error('До обновления базы можно сохранить до 10 слоёв');
 if(!extended&&rows.some(r=>r.fields.length))throw Error('Новые вопросы пока доступны только для предпросмотра');
 if(!rows.some(l=>!l.archived))throw Error('Оставьте один активный слой');
 const check=(items,label)=>{
   const keys=items.map(x=>x.title.trim().toLowerCase());
   if(keys.includes('')||new Set(keys).size!==keys.length)throw Error('Заполните названия без повторов · '+label);
 };
 check(rows,'Слои');
 for(const l of rows){
   if(l.fields.length>512)throw Error('До 512 дополнительных вопросов в одном слое');
   check(questions(l),l.title);
   for(const f of l.fields)if(['one','many'].includes(f.type)&&f.options.length<2)throw Error('Нужно хотя бы два варианта · '+f.title);
 }
 if(new TextEncoder().encode(JSON.stringify(rows)).length>900000)throw Error('Список слишком большой. Попробуйте уменьшить количество загруженных значков.');
}
const button=(key,i,label,cls='ghost')=>'<button type="button" class="'+cls+'" data-b="'+key+'" data-i="'+i+'">'+label+'</button>';
const flag=(key,caption,f)=>'<label><input type="checkbox" data-flag="'+key+'" '+(f[key]?'checked':'')+'>'+caption+'</label>';
export function builder({layers,modal,mark,notify,save,preview}){
 const rows=layers.map(layerRecord);
 let selected=-1,drag,mode='layers',draft;
 function show(view='layers'){
  mode=view;
  const l=rows[selected];
  let title='Конструктор карты',html='';
  if(view==='layers'){
   html='<p class="tiny">Порядок на карте меняется стрелками или перетаскиванием. Архив сохраняет точки и ответы.</p>'+
    rows.map((r,i)=>'<div draggable="true" data-row="'+i+'" class="build-row '+(r.archived?'dim':'')+'">'+
      button('edit',i,mark(r)+'<span>'+e(r.title||'Новый слой')+'<small>'+(r.archived?'В архиве':'Вопросов · '+questions(r).filter(x=>!x.archived).length)+'</small></span>','build-title')+
      button('up',i,'↑','blue')+button('down',i,'↓','blue')+'</div>').join('')+
    '<div class="build-bottom">'+button('add',0,'＋ Слой')+button('save',0,'Сохранить','primary')+'</div>';
  }else if(view==='preview'){
   title='Глазами водителя';
   html=button('back',0,'‹ Вернуться к настройкам','blue')+'<div class="card pad"><strong>'+e(l.title)+'</strong><p class="tiny">Предпросмотр · данные не сохраняются</p><div class="field"><label>Название *</label><input placeholder="Название точки"></div><div class="field"><label>Координаты *</label><input readonly value="51.13, 4.445"></div>'+preview(l)+customForm(l,{})+'<div class="field"><label>Примечание</label><textarea rows="2"></textarea></div><small>＋ Фото · до трёх снимков</small></div>';
  }else if(view==='field'){
   title=draft.native?'Настройка вопроса':'Вопрос карточки';
   html='<label>Название<input id="b-title" maxlength="70" value="'+e(draft.title)+'" '+(draft.native?'readonly':'')+'></label>';
   if(!draft.native)html+='<label>Тип ответа<select id="b-type" '+(draft.existing?'disabled':'')+'>'+Object.entries(types).map(([v,n])=>'<option value="'+v+'" '+(draft.type===v?'selected':'')+'>'+n+'</option>').join('')+'</select></label><label id="b-options" '+(['one','many'].includes(draft.type)?'':'hidden')+'>Варианты по одному в строке<textarea rows="5">'+e(draft.options.join('\n'))+'</textarea></label>';
   html+='<div class="options">'+flag('required','Обязательное поле',draft)+flag('ask','Показывать в «Нужно уточнить»',draft)+flag('filter','Фильтр на карте',draft)+(!draft.native?flag('archived','В архиве',draft):'')+'</div><div class="split">'+button('back',0,'Отмена')+button('done',0,'Готово','primary')+'</div>';
  }else{
   title='Настройка слоя';
   html=button('list',0,'‹ Все слои','blue')+'<div class="build-meta"><label>Название<input maxlength="60" id="l-title" value="'+e(l.title)+'"></label><label>Цвет<input type="color" id="l-color" value="'+e(l.color)+'"></label></div>'+
    '<div class="build-meta"><label>Значок<input maxlength="8" id="l-icon" value="'+e(l.icon)+'"></label><label class="icon-file">'+mark(l)+'<input type="file" id="l-image" accept="image/*">Загрузить</label></div>'+
    (l.image?button('reset',0,'Снять изображение','blue'):'')+
    '<div class="section-title">Карточка точки</div><small>Название и координаты обязательны. Примечание и фотографии доступны во всех слоях.</small>'+
    questions(l).map((f,i)=>button('field',i,e(f.title)+'<small>'+[f.archived?'В архиве':f.required?'Обязательно':'Необязательно',f.ask?'Уточнять':'',f.filter?'Фильтр':''].filter(Boolean).join(' · ')+'</small>','build-question')).join('')+
    button('new',0,'＋ Вопрос','ghost wide')+
    (!extended&&l.fields.length?button('discard',0,'Убрать пробные вопросы','blue wide'):'')+
    '<details><summary>＋ Готовый блок</summary><div class="stack">'+Object.keys(blocks).map((k,i)=>button('block',i,k)).join('')+'</div></details>'+
    button('preview',0,'Глазами водителя','ghost wide')+
    '<div class="split">'+button('clone',0,'Дублировать','blue')+button('archive',0,l.archived?'Восстановить':'В архив','blue')+'</div>'+
    button('list',0,'Готово · к списку слоёв','primary wide')+(!layers.some(x=>x.name===l.key)?button('canceladd',0,'Отменить добавление','blue wide'):'');
  }
  modal(title,'<div id="build">'+(!extended&&['layers','edit'].includes(view)?'<small>До обновления базы можно сохранить до 10 слоёв и настроить стандартные вопросы. Новые вопросы и копии с ними доступны только для просмотра.</small>':'')+html+'</div>');
  const root=document.querySelector('#build'),q=s=>root.querySelector(s);
  function bind(sel,fn){const el=q(sel);if(el)el.oninput=()=>fn(el.value)}
  bind('#l-title',x=>l.title=x);bind('#l-color',x=>l.color=x);bind('#l-icon',x=>l.icon=x);
  bind('#b-type',x=>{q('#b-options').hidden=!['one','many'].includes(x)});
  if(q('#l-image'))q('#l-image').onchange=async ev=>{
    if(!ev.target.files.length)return;
    root.inert=true;try{l.image=await picture(ev.target.files[0],true);if(root.isConnected)show('edit')}catch(err){notify(err.message)}finally{root.inert=false}
  };
  root.ondragstart=ev=>{const el=ev.target.closest('[data-row]');if(el){drag=+el.dataset.row;ev.dataTransfer.setData('text/plain',String(drag))}};
  root.ondragover=ev=>ev.preventDefault();
  root.ondrop=ev=>{ev.preventDefault();const row=ev.target.closest('[data-row]');if(row&&drag!=null){rows.splice(+row.dataset.row,0,rows.splice(drag,1)[0]);drag=null;show()}};
  root.onclick=ev=>{
   const b=ev.target.closest('[data-b]');if(!b)return;
   const i=+b.dataset.i;
   try{
    switch(b.dataset.b){
     case 'save':checkLayers(rows);return save(rows.map(r=>({...r,title:r.title.trim()})),b);
     case 'up':case 'down':{const j=i+(b.dataset.b==='up'?-1:1);if(rows[j])[rows[i],rows[j]]=[rows[j],rows[i]];return show()}
     case 'edit':selected=i;return show('edit');
     case 'canceladd':rows.splice(selected,1);return show();
     case 'list':return show();
     case 'back':return show('edit');
     case 'add':if(!extended&&rows.length>=10)throw Error('В текущей базе доступно 10 слоёв');rows.push({key:'custom_'+crypto.randomUUID(),title:'',icon:'◆',color:'#2563eb',fields:[],rules:{},archived:false});selected=rows.length-1;return show('edit');
     case 'clone':if(!extended&&rows.length>=10)throw Error('В текущей базе доступно 10 слоёв');rows.push({...structuredClone(l),key:'custom_'+crypto.randomUUID(),title:l.title+' · копия',archived:false,rules:{},fields:questions(l).map(f=>({...preset(f.title,f.type),options:[...f.options],required:f.required,ask:f.ask,filter:f.filter,archived:!!f.archived}))});selected=rows.length-1;return show('edit');
     case 'reset':delete l.image;return show('edit');
     case 'archive':l.archived=!l.archived;return show();
     case 'preview':return show('preview');
     case 'field':draft={...questions(l)[i],existing:true};return show('field');
     case 'discard':l.fields=[];return show('edit');
     case 'new':draft=preset('');return show('field');
     case 'block':{
       const names=new Set(questions(l).map(f=>f.title.toLowerCase()));
       for(const entry of Object.values(blocks)[i]){const [title,type]=entry.split('|');if(!names.has(title.toLowerCase()))l.fields.push(preset(title,type))}
       return show('edit');
     }
     case 'done':{
       const flags=Object.fromEntries([...root.querySelectorAll('[data-flag]')].map(t=>[t.dataset.flag,t.checked]));
       if(draft.native)l.rules[draft.id]=flags;
       else{
        const title=q('#b-title').value.trim(),type=q('#b-type').value;
        if(!title||questions(l).some(f=>f.id!==draft.id&&f.title.toLowerCase()===title.toLowerCase()))throw Error('Введите уникальное название');
        const options=['one','many'].includes(type)?[...new Set(q('#b-options textarea').value.split('\n').map(x=>x.trim()).filter(Boolean))]:[];
        if(['one','many'].includes(type)&&(options.length<2||options.some(x=>x.length>120)))throw Error('Минимум два варианта до 120 символов каждый');
        if(draft.existing&&draft.options.some(x=>!options.includes(x)))throw Error('Старые варианты сохраняются. Можно дописать новые.');
        const f={id:draft.id,title,type,options,...flags},j=l.fields.findIndex(a=>a.id===f.id);
        if(j<0)l.fields.push(f);else l.fields[j]=f;
       }
       return show('edit');
     }
    }
   }catch(err){notify(err.message)}
  };
 }
 show();
}
