import {unpack} from './scheme.js?v=23';
const W=360,H=220;
const labels=['Въезд','Офис','Выезд'],colors=['#075fbb','#7637a9','#ac4008'];
function mercator([lat,lon]){
 const a=Math.max(-85,Math.min(85,lat))*Math.PI/180;
 return [(lon+180)/360,(1-Math.asinh(Math.tan(a))/Math.PI)/2];
}
export function layout(model,c){
 const sites=[...model.pins.filter(Boolean),...model.lines.flat()];
 if(!sites.length)return null;
 if(sites.length===1)sites.push([c.lat,c.lng]);
 const projected=sites.map(mercator),xs=projected.map(v=>v[0]),ys=projected.map(v=>v[1]);
 const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
 const z=Math.max(0,Math.min(19,Math.floor(Math.log2(Math.min((W-94)/(w||1e-12),(H-84)/(h||1e-12))/256))));
 const scale=256*2**z,left=Math.round((x+w/2)*scale-W/2),top=Math.round((y+h/2)*scale-H/2);
 function point(pt){const [u,v]=mercator(pt);return [Math.round(u*scale-left),Math.round(v*scale-top)]}
 const pins=model.pins.map(p=>p&&point(p)),rects=[];
 const tags=pins.map((pin,i)=>{
   if(!pin)return null;
   const [px,py]=pin;
   const positions=[];
   for(let ty=17;ty<=H-17;ty+=5)for(let tx=36;tx<=W-36;tx+=6){
     if(rects.some(([x,y])=>Math.abs(x-tx)<74&&Math.abs(y-ty)<32))continue;
     if(pins.some(p=>p&&Math.abs(p[0]-tx)<45&&Math.abs(p[1]-ty)<23))continue;
     positions.push([tx,ty,Math.hypot(tx-px,ty-py)+(ty>py?4:0)+Math.abs(tx-px)*.1]);
   }
   positions.sort((a,b)=>a[2]-b[2]);const [tx,ty]=positions[0];
   rects.push([tx,ty]);return {tx,ty,px,py,i};
 }).filter(Boolean);
 const tiles=[];
 for(let a=Math.floor(left/256);a*256<left+W;a++)for(let b=Math.floor(top/256);b*256<top+H;b++)
   if(a>=0&&b>=0&&a<2**z&&b<2**z)tiles.push({x:a*256-left,y:b*256-top,url:'https://tile.openstreetmap.org/'+z+'/'+a+'/'+b+'.png'});
 return {tags,tiles,paths:model.lines.map(line=>line.map(point).join(' '))};
}
export function planPreview(c,esc){
 if(!c.scheme)return '';
 let plan;
 try{plan=layout(unpack(c.scheme),c)}catch{return '<p class="tiny">Не удалось прочитать схему</p>'}
 if(!plan)return '';
 const {tags,tiles,paths}=plan;
 const route=(path,stroke,width)=>'<polyline points="'+path+'" stroke="'+stroke+'" stroke-width="'+width+'" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
 return '<section class="card plan25"><button type="button" aria-label="Развернуть схему территории" data-plan="'+esc(c.scheme)+'" data-plat="'+esc(c.lat)+'" data-plng="'+esc(c.lng)+'" data-company="'+esc(c.name)+'"><strong>Схема территории <span>Развернуть ↗</span></strong>'+
 '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220" role="img" aria-label="'+tags.map(t=>labels[t.i]).join(', ')+'"><rect width="360" height="220" fill="#e6ecef"/>'+
 tiles.map(t=>'<image href="'+t.url+'" x="'+t.x+'" y="'+t.y+'" width="256" height="256"/>').join('')+
 paths.map(s=>route(s,'#fff',8)+route(s,'#125dd2',4)).join('')+
 tags.map(({px,py,tx,ty,i})=>route(px+','+py+' '+tx+','+ty,'white',5)+route(px+','+py+' '+tx+','+ty,colors[i],2)).join('')+
 tags.map(({px,py,tx,ty,i})=>'<circle cx="'+px+'" cy="'+py+'" r="7" stroke="white" stroke-width="2.5" fill="'+colors[i]+'"/><rect x="'+(tx-34)+'" y="'+(ty-13)+'" width="68" height="26" rx="10" stroke="white" stroke-width="1.8" fill="'+colors[i]+'"/><text x="'+tx+'" y="'+(ty+5)+'" text-anchor="middle" fill="white" font-size="15" font-weight="650">'+labels[i]+'</text>').join('')+
 '</svg></button><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></section>';
}
