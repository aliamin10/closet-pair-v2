// The zoom window uses fractions of the source, independent of the screen.
// Dragging, expanding, and saving always sample the source, never a preview.
const PhotoZoom=(()=>{
 const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
 const whole={x:0,y:0,w:1,h:1};
 const icon=path=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';
 const expand=icon('M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5');
 const reset=icon('M3 11a9 9 0 1 1 2 7M3 5v6h6');
 const close=icon('M6 6l12 12M6 18 18 6');
 const dimensions=src=>[src.naturalWidth||src.width,src.naturalHeight||src.height];
 function draw(canvas,src,box,limit,preview=false){
  const [w,h]=dimensions(src),sw=w*box.w,sh=h*box.h;
  const scale=limit/Math.max(sw,sh);
  const size=v=>Math.max(1,Math.round(v*(preview?scale:Math.min(1,scale))));
  const width=size(sw),height=size(sh);
  if(canvas.width!==width)canvas.width=width;
  if(canvas.height!==height)canvas.height=height;
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,width,height);
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(src,box.x*w,box.y*h,sw,sh,0,0,width,height);
 }
 function mount(root,src,{base=whole,initial=base,inline=false,minSide=0}={}){
  const max=minSide?Math.min(8,Math.max(1,Math.floor(20*Math.min(base.w,base.h)/minSide)/20)):8;
  const [w,h]=dimensions(src);
  root.className='zoom-tool';
  root.innerHTML=`
   <div class="zoom-stage"><canvas ${inline?'id="crop"':''} tabindex="0" aria-label="Photo. Use plus and minus to zoom, arrow keys to move."></canvas></div>
   <div class="zoom-tools">
    <div class="zoom-meta">
     <output aria-label="Zoom level"></output>
     <button type="button" class="zoom-reset">${reset} Reset</button>
     ${inline?'<button type="button" class="zoom-expand">'+expand+' Full screen</button>':''}
    </div>
    <div class="zoom-scale">
     <button type="button" class="secondary zoom-out" aria-label="Zoom out">${icon('M5 12h14')}</button>
     <input ${inline?'id="zoom"':''} type="range" min="1" max="${max}" step=".05" value="1" aria-label="Photo zoom">
     <button type="button" class="secondary zoom-in" aria-label="Zoom in">${icon('M5 12h14M12 5v14')}</button>
    </div>
    <p class="zoom-help"></p>
    ${inline?`<details class="zoom-position"><summary>Fine position</summary>
     <label>Horizontal position<input type="range" id="posX" min="0" max="100" step=".1"></label>
     <label>Vertical position<input type="range" id="posY" min="0" max="100" step=".1"></label>
    </details>`:''}
   </div>`;
  const q=s=>root.querySelector(s),canvas=q('canvas'),range=q('.zoom-scale input'),level=q('output');
  const minus=q('.zoom-out'),plus=q('.zoom-in'),hint=q('.zoom-help'),posX=q('#posX'),posY=q('#posY');
  let box={...initial},z=base.w/box.w,frame=0;
  function paint(){
   frame=0;
   if(!canvas.isConnected)return;
   draw(canvas,src,box,inline?1440:1920,true);
   const soft=w*box.w<canvas.clientWidth||h*box.h<canvas.clientHeight;
   hint.textContent=soft?'High zoom can soften fine details.':z>1?'Drag to move · Pinch to zoom':'Pinch to zoom or use the slider';
  }
  function set(zoom,cx=box.x+box.w/2,cy=box.y+box.h/2){
   z=clamp(zoom,1,max);
   const bw=base.w/z,bh=base.h/z;
   box={x:clamp(cx-bw/2,0,1-bw),y:clamp(cy-bh/2,0,1-bh),w:bw,h:bh};
   range.value=z;
   level.textContent=Number(z.toFixed(2))+'×';
   range.setAttribute('aria-valuetext',level.textContent);
   minus.disabled=z<=1;plus.disabled=z>=max;
   canvas.classList.toggle('movable',z>1||bw<1||bh<1);
   if(inline){
    posX.disabled=posY.disabled=z===1;
    posX.value=bw===1?50:100*box.x/(1-bw);
    posY.value=bh===1?50:100*box.y/(1-bh);
   }
   if(!frame)frame=requestAnimationFrame(paint);
  }
  function restore(){set(1,base.x+base.w/2,base.y+base.h/2)}
  q('.zoom-reset').onclick=restore;
  plus.onclick=()=>set(z+.5);minus.onclick=()=>set(z-.5);
  range.oninput=()=>set(Number(range.value));
  if(inline){
   posX.oninput=posY.oninput=()=>set(z,box.w/2+(1-box.w)*posX.value/100,box.h/2+(1-box.h)*posY.value/100);
   q('.zoom-expand').onclick=()=>open(src,'Adjust crop',next=>set(base.w/next.w,next.x+next.w/2,next.y+next.h/2),base,box);
  }
  canvas.onkeydown=e=>{
   const dx=(e.key==='ArrowRight')-(e.key==='ArrowLeft'),dy=(e.key==='ArrowDown')-(e.key==='ArrowUp');
   if(dx||dy)set(z,box.x+(.5+dx*.07)*box.w,box.y+(.5+dy*.07)*box.h);
   else if(e.key==='+'||e.key==='=')set(z+.5);
   else if(e.key==='-')set(z-.5);
   else if(e.key==='0')restore();
   else return;
   e.preventDefault();
  };
  // Re-anchor on every finger change to avoid a jump after a pinch.
  const points=new Map();
  let start;
  function gesture(){
   const [a,b=a]=points.values(),r=canvas.getBoundingClientRect();
   return {x:((a.x+b.x)/2-r.left)/r.width,y:((a.y+b.y)/2-r.top)/r.height,
    span:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  }
  function anchor(){
   if(!points.size){start=null;return}
   const p=gesture();
   start={z,span:p.span,x:box.x+p.x*box.w,y:box.y+p.y*box.h};
  }
  canvas.onpointerdown=e=>{
   if(e.button!==0||points.size>=2)return;
   canvas.setPointerCapture(e.pointerId);
   points.set(e.pointerId,{x:e.clientX,y:e.clientY});anchor();
  };
  canvas.onpointermove=e=>{
   if(!points.has(e.pointerId))return;
   points.set(e.pointerId,{x:e.clientX,y:e.clientY});
   const p=gesture(),next=clamp(start.z*p.span/start.span,1,max);
   set(next,start.x+(.5-p.x)*base.w/next,start.y+(.5-p.y)*base.h/next);
  };
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
   if(points.delete(e.pointerId))anchor();
  };
  set(z);
  return ()=>({...box});
 }
 function open(src,title,apply,base=whole,initial=base,minSide=0){
  const modal=document.createElement('dialog');
  modal.className='zoom-dialog';
  modal.setAttribute('aria-label',title);
  modal.innerHTML='<div class="zoom-title"><strong></strong><button type="button" aria-label="Close" autofocus>'+close+'</button></div><div class="zoom-body"></div>'+
   (apply?'<button type="button" class="zoom-use">Use crop</button>':'');
  modal.querySelector('strong').textContent=title;
  document.body.append(modal);
  modal.showModal();
  const selection=mount(modal.querySelector('.zoom-body'),src,{base,initial,minSide});
  modal.querySelector('.zoom-title button').onclick=()=>modal.close();
  if(apply)modal.querySelector('.zoom-use').onclick=()=>{modal.close();apply(selection())};
  const leave=()=>modal.close();
  window.addEventListener('hashchange',leave);
  modal.onclose=()=>{window.removeEventListener('hashchange',leave);modal.remove()};
 }
 async function inspect(url,title){
  const img=new Image(),page=location.hash;
  img.src=url;
  try{await img.decode()}catch{note('Could not open this photo.');return}
  if(location.hash===page&&!document.querySelector('.zoom-dialog[open]'))open(img,title||'Photo detail');
 }
 return {mount,draw,inspect,open,expand};
})();

// Coordinates are normalized to the original image so recropping stays lossless.
function mountOutfitCrop(root,source,initial,onApply) {
  let box={...initial},drag=null,drawNew=false;
  root.hidden=false;
  root.innerHTML='<h3>Crop your outfit</h3><p class="muted">Keep one person in the box. Drag the corners to adjust it.</p><button type="button" class="secondary crop-enlarge">'+PhotoZoom.expand+' Zoom &amp; crop</button><canvas class="crop-preview"  aria-label="Outfit crop preview"></canvas><div class="photo-actions"><button type="button" class="secondary crop-draw">Draw new box</button><button type="button" class="secondary crop-reset">Reset crop</button></div><details><summary>Adjust crop with controls</summary><div class="crop-sliders"></div></details><button type="button" class="crop-apply">Analyze this crop</button>';
  const canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d');
  const scale=Math.min(1,1280/Math.max(source.width,source.height));
  canvas.width=Math.max(1,Math.round(source.width*scale));canvas.height=Math.max(1,Math.round(source.height*scale));
  const sliders={};
  for(const [key,label] of [['x','Left edge'],['y','Top edge'],['w','Width'],['h','Height']]){
    const wrap=document.createElement('label');wrap.textContent=label;
    const input=document.createElement('input');input.type='range';input.min=key==='w'||key==='h'?8:0;input.max=100;input.step=1;
    input.oninput=()=>{box[key]=Number(input.value)/100;normalize();paint()};
    wrap.append(input);root.querySelector('.crop-sliders').append(wrap);sliders[key]=input;
  }
  function normalize(){
    box.w=Math.max(.08,Math.min(1,box.w));box.h=Math.max(.08,Math.min(1,box.h));
    box.x=Math.max(0,Math.min(1-box.w,box.x));box.y=Math.max(0,Math.min(1-box.h,box.y));
  }
  function paint(){
    ctx.drawImage(source,0,0,canvas.width,canvas.height);
    const x=box.x*canvas.width,y=box.y*canvas.height,w=box.w*canvas.width,h=box.h*canvas.height;
    ctx.fillStyle='rgba(0,0,0,.58)';ctx.beginPath();ctx.rect(0,0,canvas.width,canvas.height);ctx.rect(x,y,w,h);ctx.fill('evenodd');
    const unit=canvas.width/Math.max(1,canvas.getBoundingClientRect().width);
    ctx.strokeStyle='#c8ff3d';ctx.lineWidth=2*unit;ctx.strokeRect(x+unit,y+unit,w-2*unit,h-2*unit);
    ctx.fillStyle='#c8ff3d';for(const cx of [x,x+w])for(const cy of [y,y+h]){ctx.beginPath();ctx.arc(cx,cy,5*unit,0,Math.PI*2);ctx.fill()}
    for(const key of Object.keys(sliders))sliders[key].value=Math.round(box[key]*100);
    root.querySelector('.crop-draw').setAttribute('aria-pressed',String(drawNew));
  }
  function point(e){const r=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))}}
  canvas.onpointerdown=e=>{
    const p=point(e),corners=[['tl',box.x,box.y],['tr',box.x+box.w,box.y],['bl',box.x,box.y+box.h],['br',box.x+box.w,box.y+box.h]];
    const hit=corners.sort((a,b)=>Math.hypot((a[1]-p.x)*canvas.width,(a[2]-p.y)*canvas.height)-Math.hypot((b[1]-p.x)*canvas.width,(b[2]-p.y)*canvas.height))[0];
    const near=Math.hypot((hit[1]-p.x)*canvas.width,(hit[2]-p.y)*canvas.height)<22*canvas.width/canvas.getBoundingClientRect().width;
    const inside=p.x>=box.x&&p.x<=box.x+box.w&&p.y>=box.y&&p.y<=box.y+box.h;
    drag={p,box:{...box},mode:drawNew?'draw':near?hit[0]:inside?'move':'draw'};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(!drag)return;const p=point(e),d=drag,b=d.box;
    if(d.mode==='move'){box={...b,x:b.x+p.x-d.p.x,y:b.y+p.y-d.p.y}}
    else if(d.mode==='draw'){box={x:Math.min(p.x,d.p.x),y:Math.min(p.y,d.p.y),w:Math.abs(p.x-d.p.x),h:Math.abs(p.y-d.p.y)}}
    else{
      let l=b.x,t=b.y,r=b.x+b.w,bt=b.y+b.h;
      if(d.mode.includes('l'))l=Math.min(p.x,r-.08);else r=Math.max(p.x,l+.08);
      if(d.mode.includes('t'))t=Math.min(p.y,bt-.08);else bt=Math.max(p.y,t+.08);
      box={x:l,y:t,w:r-l,h:bt-t};
    }
    normalize();paint();
  };
  canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;drawNew=false;paint()};
  root.querySelector('.crop-draw').onclick=()=>{drawNew=true;paint()};
  root.querySelector('.crop-enlarge').onclick=()=>{
    PhotoZoom.open(source,'Adjust crop',selection=>{
      box=selection;drawNew=false;normalize();paint();
    },box,box,.08);
  };
  root.querySelector('.crop-reset').onclick=()=>{box={x:0,y:0,w:1,h:1};drawNew=false;paint()};
  root.querySelector('.crop-apply').onclick=()=>{root.hidden=true;onApply({...box})};
  normalize();paint();
}

// Semantic segmentation has no instance IDs. Use separated face regions only
// as a spatial hint, then let the user review or crop more tightly.
function isolateMainClothing(labels,mw,mh,mask,w,h) {
  const seen=new Uint8Array(labels.length),queue=new Int32Array(labels.length),faces=[];
  const min=Math.max(20,Math.round(labels.length*.0006));
  for(let start=0;start<labels.length;start++){
    if(labels[start]!==3||seen[start])continue;
    let head=0,tail=1,x0=mw,x1=0,y0=mh,y1=0;queue[0]=start;seen[start]=1;
    while(head<tail){
      const p=queue[head++],x=p%mw,y=Math.floor(p/mw);
      x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
      const visit=q=>{if(!seen[q]&&labels[q]===3){seen[q]=1;queue[tail++]=q}};
      if(x)visit(p-1);if(x+1<mw)visit(p+1);if(y)visit(p-mw);if(y+1<mh)visit(p+mw);
    }
    const aspect=(x1-x0+1)/(y1-y0+1);
    if(tail>=min&&aspect>.4&&aspect<2.2)faces.push({x:(x0+x1+1)/(2*mw),y:(y0+y1+1)/(2*mh),size:Math.sqrt(tail/labels.length),fw:(x1-x0+1)/mw,fh:(y1-y0+1)/mh});
  }
  // Merge nearby fragments of the same face before comparing subjects.
  const distinct=[];
  for(const f of faces.sort((a,b)=>b.size-a.size))
    if(!distinct.some(g=>Math.abs(f.x-g.x)<Math.max(f.fw,g.fw)*.55&&Math.abs(f.y-g.y)<Math.max(f.fh,g.fh)*.55))distinct.push(f);
  if(distinct.length<2)return {mask,multiple:false};
  const ranked=distinct.map(f=>({...f,rank:f.size/(.65+Math.hypot(f.x-.5,f.y-.32))})).sort((a,b)=>b.rank-a.rank);
  const main=ranked[0],out=new Uint8Array(mask.length);
  // Assign clothing to the nearest estimated torso, with wider weight on x.
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const p=y*w+x;if(!mask[p])continue;
    const nx=(x+.5)/w,ny=(y+.5)/h;
    let best=null,score=Infinity;
    for(const f of ranked){
      const dy=ny-(f.y+f.fh*1.3);
      const d=((nx-f.x)/(f.fw*1.6+.025))**2+(dy/(f.fh*3+.06))**2;
      if(d<score){score=d;best=f}
    }
    if(best===main&&score<5)out[p]=1;
  }
  return {mask:out,multiple:true};
}
