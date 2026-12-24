// Transient, bounded image cache. One extraction runs at a time.
const cutoutCache=new Map();
let cutQueue=Promise.resolve(),cutWorker,idleCut;
function isolatePixels(pixels){
 return new Promise(resolve=>{
   clearTimeout(idleCut);
   const fail=()=>{clearTimeout(timer);cutWorker?.terminate();cutWorker=null;resolve(null)};
   const timer=setTimeout(fail,6000);
   try{
    cutWorker ||= new Worker('./cut-worker.js?v=36');
    cutWorker.onerror=fail;
    cutWorker.onmessage=e=>{clearTimeout(timer);resolve(e.data);idleCut=setTimeout(()=>{cutWorker?.terminate();cutWorker=null},15000)};
    cutWorker.postMessage(pixels,[pixels.data.buffer]);
   }catch{fail()}
 });
}
async function garmentCanvas(src){
 if(!/^data:image\/(jpeg|png|webp|gif);/i.test(src))throw Error();
 const im=new Image();im.src=src;await im.decode();
 const c=document.createElement('canvas'),s=Math.min(1,560/Math.max(im.width,im.height));
 c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);
 c.getContext('2d').drawImage(im,0,0,c.width,c.height);return c;
}
function trimPiece(c,box){
 const out=document.createElement('canvas');
 out.width=box[2];out.height=box[3];
 out.getContext('2d').drawImage(c,...box,0,0,out.width,out.height);
 return out.toDataURL();
}
function makeCutout(src){
 if(cutoutCache.has(src))return cutoutCache.get(src);
 const task=cutQueue=cutQueue.then(async()=>{
   const c=await garmentCanvas(src),ctx=c.getContext('2d');
   const r=await isolatePixels(ctx.getImageData(0,0,c.width,c.height));
   if(!r?.box)return null;
   ctx.putImageData(r.data,0,0);return trimPiece(c,r.box);
 }).catch(()=>null);
 if(cutoutCache.size>=24)cutoutCache.delete(cutoutCache.keys().next().value);
 cutoutCache.set(src,task);return task;
}
function isPreviewDress(i){return /\b(dress|gown|jumpsuit|romper)\b/i.test(i.name)&&! /\bdress (shirt|shoes|pants|trousers)\b/i.test(i.name)}
function garmentBox(i){
 const has=re=>re.test(i.name.toLowerCase());
 if(isPreviewDress(i))return [45,18,150,has(/mini/)?201:283];
 if(i.category==='bottom')return has(/skirt|shorts/)?[56,132,128,has(/short|mini/)?85:155]:[58,132,124,217];
 if(i.category==='shoes')return [49,338,142,57];
 if(i.category==='outerwear')return has(/coat|trench|parka/)?[26,16,188,246]:[24,15,192,159];
 if(i.category==='accessory')return [0,0,60,60];
 return has(/hood|sweater|jumper|knit/)?[31,12,178,145]:[37,22,166,126];
}
function mannequinMarkup(list){
 return '<div class="mannequin" data-mannequin="'+esc(JSON.stringify(list.map(i=>i.id)))+'"><p class="muted">Preparing your look…</p></div>';
}
// A closed polygon lets the user trace a garment without touching stored pixels.
async function tracePiece(host,p,done){
 host.replaceChildren();
 const c=await garmentCanvas(/^data:image\/(png|jpeg|webp);base64,/.test(p.i.originalPhoto)?p.i.originalPhoto:p.i.photo),ctx=c.getContext('2d'),points=[];
 const base=ctx.getImageData(0,0,c.width,c.height);
 host.innerHTML='<p>Tap around the outline of one piece. Include the whole garment, then close the outline with Apply. Changes last for this preview.</p><div class="actions"><button class="secondary">Undo</button><button disabled>Apply</button><button class="secondary">Cancel</button></div>';
 host.prepend(c);c.className='trace';
 const [undo,apply,cancel]=host.querySelectorAll('button');
 function paint(){
  ctx.putImageData(base,0,0);ctx.beginPath();
  points.forEach(([x,y])=>ctx.lineTo(x,y));ctx.closePath();
  ctx.strokeStyle='#111';ctx.lineWidth=5;ctx.stroke();ctx.strokeStyle='white';ctx.lineWidth=2;ctx.stroke();
  for(const [x,y] of points){ctx.fillStyle='white';ctx.fillRect(x-3,y-3,6,6)}
  apply.disabled=points.length<3;
 }
 c.onclick=e=>{const r=c.getBoundingClientRect();points.push([(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height]);paint()};
 undo.onclick=()=>{points.pop();paint()};cancel.onclick=()=>host.replaceChildren();
 apply.onclick=()=>{
   const xs=points.map(a=>a[0]),ys=points.map(a=>a[1]),x=Math.min(...xs),y=Math.min(...ys);
   const w=Math.max(...xs)-x,h=Math.max(...ys)-y;
   if(w<5||h<5)return note('Trace a larger outline.');
   ctx.putImageData(base,0,0);ctx.globalCompositeOperation='destination-in';ctx.fillStyle='white';ctx.fill();
   p.src=trimPiece(c,[x,y,w,h]);host.replaceChildren();done();
 };
}
async function mountMannequin(root){
 if(root.dataset.mounted)return;root.dataset.mounted='1';
 const list=JSON.parse(root.dataset.mannequin).map(id=>items.find(i=>i.id===id)).filter(Boolean);
 const order=['bottom','shoes','top','outerwear','accessory'];
 const pieces=list.map(i=>({i,x:0,y:0,s:1})).sort((a,b)=>order.indexOf(a.i.category)-order.indexOf(b.i.category));
 for(const p of pieces){if(!root.isConnected)return;p.src=p.initial=await makeCutout(p.i.photo)}
 if(!root.isConnected||!pieces.length)return;
 const layered=pieces.some(p=>p.i.category==='outerwear')&&pieces.some(p=>p.i.category==='top');
 const dress=pieces.some(p=>isPreviewDress(p.i));
 const visible=p=>!dress||p.i.category!=='bottom'||isPreviewDress(p.i);
 const missing=()=>pieces.filter(p=>visible(p)&&!p.src);
 root.innerHTML='<div class="view-switch"><button>Studio</button><button>Cutouts</button><button>Lookbook</button><button>Photos</button></div><div class="studio-board"></div><p class="muted figure-note"></p><details class="figure-controls"><summary>Adjust pieces &amp; cutouts</summary><label>Piece<select></select></label><div class="figure-move"><button aria-label="Move left">←</button><button aria-label="Move up">↑</button><button aria-label="Move down">↓</button><button aria-label="Move right">→</button></div><label>Size<input type="range" min="45" max="175" value="100"></label><div class="actions"><button>Bring forward</button><button>Trace cutout</button><button>Reset piece</button><button>Worn photo</button></div><div class="trace-host"></div></details>';
 const q=s=>root.querySelector(s),board=q('.studio-board'),select=q('select'),size=q('input'),tabs=[...root.querySelectorAll('.view-switch button')];
 const current=()=>pieces[+select.value];
 if(layered){
   q('.figure-note').insertAdjacentHTML('beforebegin','<label class="layer-option"><input type="checkbox" checked> Simulate an open jacket</label>');
   q('.layer-option input').onchange=()=>show(0);
 }
 pieces.forEach((p,n)=>{p.z=n+1;select.add(new Option(p.i.name,n))});
 function transform(p){if(p.el){p.el.style.transform='translate('+p.x+'px,'+p.y+'px) scale('+p.s+')';p.el.style.zIndex=p.z}}
 function choose(p){select.value=pieces.indexOf(p);size.value=p.s*100}
 let mode=pieces.every(p=>p.i.category==="accessory")?1:3;
 function show(next){
  mode=next;tabs.forEach((b,n)=>b.setAttribute('aria-pressed',[3,0,1,2][n]===mode));
  board.className='studio-board mode'+mode;board.replaceChildren();
  q('.figure-controls').hidden=mode===3;
  if(mode===3){
    if(layered)q('.layer-option').hidden=true;
    mountFitting(board,pieces,q('.figure-note'));return;
  }
  if(!mode)board.innerHTML='<div class="figure-stage"><div class="tailor"></div></div><div class="figure-accessories"></div>';
  for(const p of pieces){
   p.el=null;
   if(!mode&&(!visible(p)||!p.src))continue;
   const im=new Image();im.alt=p.i.name;im.src=mode===2&&/^data:image\/(png|jpeg|webp);base64,/.test(p.i.originalPhoto)?p.i.originalPhoto:mode===2?p.i.photo:p.src||p.i.photo;
   if(mode){
    const card=document.createElement('figure'),caption=document.createElement('figcaption');
    caption.textContent=p.i.name+' · '+describePhotoColor(p.i.color);
    if(p.src&&mode===1)im.className='floating';
    card.append(im,caption);board.append(card);continue;
   }
   p.el=im;
   if(p.i.category==='accessory'){im.className='figure-accessory';q('.figure-accessories').append(im)}
   else{
    const [x,y,w,h]=garmentBox(p.i);im.className='figure-piece';
    if(p.i.category==='outerwear'&&q('.layer-option input')?.checked)im.style.clipPath='polygon(0 0,39% 0,45% 40%,39% 100%,0 100%,0 0,100% 0,100% 100%,61% 100%,55% 40%,61% 0)';
    Object.assign(im.style,{left:x/2.4+'%',top:y/4.1+'%',width:w/2.4+'%',height:h/4.1+'%'});
    q('.figure-stage').append(im);
   }
   im.draggable=false;transform(p);
   im.onpointerdown=e=>{
    if(!q('details').open)return;
    choose(p);im.setPointerCapture(e.pointerId);const x=e.clientX-p.x,y=e.clientY-p.y;
    im.onpointermove=a=>{if(im.hasPointerCapture(a.pointerId)){p.x=a.clientX-x;p.y=a.clientY-y;transform(p)}};
   };
  }
  if(layered)q('.layer-option').hidden=mode!==0;
  const gaps=missing();
  q('.figure-note').textContent=(gaps.length?(mode===0?'Missing cutouts for ':'Original photos used for ')+gaps.map(p=>p.i.name).join(', ')+'. Trace a cutout under Adjust pieces. ':'')+(dress&&!mode?'One-piece preview hides separate bottoms. ':'')+'Preview only. Fit and drape may differ.';
 }
 tabs.forEach((b,n)=>b.onclick=()=>show([3,0,1,2][n]));
 select.onchange=()=>{choose(current());q('.trace-host').replaceChildren()};
 root.querySelectorAll('details button').forEach(b=>b.className='secondary');
 root.querySelectorAll('.figure-move button').forEach((b,n)=>b.onclick=()=>{const p=current();if(mode)show(0);p.x+=[-4,0,0,4][n];p.y+=[0,-4,4,0][n];transform(p)});
 size.oninput=()=>{if(mode)show(0);current().s=size.value/100;transform(current())};
 const [front,trace,reset,worn]=root.querySelectorAll('details .actions button');
 front.onclick=()=>{if(mode)show(0);current().z=Math.max(...pieces.map(p=>p.z))+1;transform(current())};
 worn.onclick=()=>wornPiece(q('.trace-host'),current(),()=>show(missing().length?1:0)).catch(()=>note('Try tracing the original instead.'));
 trace.onclick=()=>tracePiece(q('.trace-host'),current(),()=>show(missing().length?1:0)).catch(()=>note('Could not open the original photo.'));
 reset.onclick=()=>{const p=current();Object.assign(p,{s:1,x:0,y:0,z:+select.value+1,src:p.initial});choose(p);q('.trace-host').replaceChildren();show(missing().length?1:0)};
 choose(missing()[0]||pieces[0]);show(mode);
}
const figureVisibility=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
  for(const e of entries)if(e.isIntersecting){figureVisibility.unobserve(e.target);mountMannequin(e.target)}
},{rootMargin:'180px'}):null;
function queueFigure(root){if(figureVisibility)figureVisibility.observe(root);else mountMannequin(root)}
const figureObserver=new MutationObserver(records=>{
  for(const record of records)for(const node of record.removedNodes)if(node.nodeType===1&&figureVisibility){
    if(node.matches('[data-mannequin]'))figureVisibility.unobserve(node);
    node.querySelectorAll('[data-mannequin]').forEach(e=>figureVisibility.unobserve(e));
  }
  for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1){
    if(node.matches('[data-mannequin]'))queueFigure(node);
    node.querySelectorAll('[data-mannequin]').forEach(queueFigure);
  }
});
figureObserver.observe(document.body,{childList:true,subtree:true});

// Optional extra step for a garment photographed on a person. The model
// labels all clothing together, so the user still chooses the garment.
async function wornPiece(host,p,done){
 const c=await garmentCanvas(p.i.photo),ctx=c.getContext('2d');
 const worker=new Worker('./vision-worker.js?v=36');
 const message=document.createElement('p');message.textContent='Looking for worn clothing…';host.replaceChildren(message);
 const finish=text=>{clearTimeout(timer);worker.terminate();message.textContent=text};
 const timer=setTimeout(()=>finish('Detector unavailable. Try tracing instead.'),30000);
 worker.onerror=()=>finish('Detector unavailable. Try tracing instead.');
 worker.onmessage=async({data})=>{
  try{
   if(!message.isConnected){finish('');return}
   if(data.type==='ready'){const bitmap=await createImageBitmap(c);worker.postMessage({type:'segment',bitmap,id:1},[bitmap]);return}
   if(data.type!=='mask')throw Error();
   const w=c.width,h=c.height,mask=refineClothingMask(clothingMaskAtSize(data.labels,data.width,data.height,w,h),w,h);
   if(maskCoverage(mask)<.02)throw Error();
   const image=ctx.getImageData(0,0,w,h);
   for(let j=0;j<mask.length;j++)if(!mask[j])image.data[4*j+3]=0;
   ctx.putImageData(image,0,0);
   finish('');
   const selected={i:{photo:c.toDataURL()}};
   await tracePiece(host,selected,()=>{p.src=selected.src;done()});
  }catch{finish('Could not separate clothing. Try Trace cutout.')}
 };
 worker.postMessage({type:'init'});
}
