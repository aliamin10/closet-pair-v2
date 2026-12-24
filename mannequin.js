// Transient, bounded image cache. One extraction runs at a time.
const cutoutCache=new Map();
let cutQueue=Promise.resolve(),cutWorker,idleCut;
function isolatePixels(pixels){
 return new Promise(resolve=>{
   clearTimeout(idleCut);
   const fail=()=>{
     clearTimeout(timer);cutWorker?.terminate();cutWorker=null;
     // A worker startup failure should not hide an otherwise usable cutout.
     try{resolve({box:isolate(pixels),data:pixels})}catch{resolve(null)}
   };
   const timer=setTimeout(fail,6000);
   try{
    cutWorker ||= new Worker('./cut-worker.js?v=39');
    cutWorker.onerror=fail;
    cutWorker.onmessage=e=>{clearTimeout(timer);resolve(e.data);idleCut=setTimeout(()=>{cutWorker?.terminate();cutWorker=null},15000)};
    cutWorker.postMessage(pixels);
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
// Positions are relative to the photographed forms' 1024 × 1536 frame.
// Fit the actual image, including the sleeves and hem, without recoloring.
function positionGarment(im,i,women){
 const aspect=im.naturalWidth/im.naturalHeight;
 const has=re=>re.test(i.name.toLowerCase());
 let width,height,y,center=women?504:500;
 if(isPreviewDress(i)){
   height=has(/mini/)?670:has(/maxi|gown|jumpsuit/)?1160:960;
   width=Math.max(440,Math.min(680,height*aspect));y=218;
 }else if(i.category==='bottom'){
   y=women?515:555;
   height=has(/shorts|mini/)?340:has(/skirt/)?(has(/maxi/)?850:610):women?865:830;
   width=has(/skirt/)?Math.min(650,Math.max(350,height*aspect)):Math.min(450,Math.max(355,height*aspect));
 }else if(i.category==='shoes'){
   width=women?264:330;height=150;y=women?1350:1318;
 }else{
   const outer=i.category==='outerwear',long=outer&&has(/coat|trench|parka/);
   y=outer?193:212;
   height=long?835:outer?(women?551:564):has(/crop/)?290:aspect<1.04?535:457;
   width=Math.min(outer?610:590,Math.max(women?431:474,height*aspect));
   if(women)width*=.96; if(outer&&!long)width=Math.max(women?486:540,Math.min(570,width*1.09));
 }
 Object.assign(im.style,{left:(center-width/2)/10.24+'%',top:y/15.36+'%',width:width/10.24+'%',height:height/15.36+'%'});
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
   const alpha=ctx.getImageData(0,0,c.width,c.height).data;
   if(!alpha.some((v,k)=>k%4===3&&v>128)){ctx.globalCompositeOperation='source-over';paint();return note('Include part of the garment in the outline.')}
   p.src=trimPiece(c,[x,y,w,h]);host.replaceChildren();done();
 };
}
async function mountMannequin(root){
 if(root.dataset.mounted)return;root.dataset.mounted='1';
 const list=JSON.parse(root.dataset.mannequin).map(id=>items.find(i=>i.id===id)||root.closest('#checkBody')?.devicePieces?.get(id)).filter(Boolean);
 const order=['bottom','shoes','top','outerwear','accessory'];
 const pieces=list.map(i=>({i,x:0,y:0,s:1})).sort((a,b)=>order.indexOf(a.i.category)-order.indexOf(b.i.category));
 for(const p of pieces){if(!root.isConnected)return;p.src=p.initial=await makeCutout(p.i.photo)}
 if(!root.isConnected||!pieces.length)return;
 const layered=pieces.some(p=>p.i.category==='outerwear')&&pieces.some(p=>p.i.category==='top');
 const dress=pieces.some(p=>isPreviewDress(p.i));
 const visible=p=>!dress||p.i.category!=='bottom'||isPreviewDress(p.i);
 const missing=()=>pieces.filter(p=>visible(p)&&!p.src);
 root.innerHTML='<div class="view-switch"><button>Try on</button><button>Colors</button><button>Lookbook</button><button>Photos</button></div><div class="studio-board"></div><p class="muted figure-note"></p><details class="figure-controls"><summary>Adjust pieces &amp; cutouts</summary><label>Piece<select></select></label><div class="figure-move"><button data-move="left" aria-label="Move left">←</button><button aria-label="Move up">↑</button><button aria-label="Move down">↓</button><button aria-label="Move right">→</button></div><label>Size<input type="range" min="45" max="175" value="100"></label><div class="actions"><button>Bring forward</button><button>Trace cutout</button><button>Reset piece</button><button>Worn photo</button></div><div class="trace-host"></div></details>';
 const q=s=>root.querySelector(s),board=q('.studio-board'),select=q('select'),size=q('input'),tabs=[...root.querySelectorAll('.view-switch button')];
 const current=()=>pieces[+select.value];
 let jacket='open';
 if(layered){
   board.insertAdjacentHTML('beforebegin','<div class="layer-option" aria-label="Jacket preview"><button>Open</button><button>Closed</button><button>No jacket</button></div>');
   root.querySelectorAll('.layer-option button').forEach((b,n)=>b.onclick=()=>{jacket=['open','closed','off'][n];show(0)});
 }
 pieces.forEach((p,n)=>{p.z=n+1;select.add(new Option(p.i.name,n))});
 function transform(p){if(p.el){p.el.style.transform='translate('+p.x+'px,'+p.y+'px) scale('+p.s+')';p.el.style.zIndex=p.z}}
 function choose(p){select.value=pieces.indexOf(p);size.value=p.s*100}
 let women=fittingPreference==='blouse';
 let mode=pieces.every(p=>p.i.category==='accessory')?1:0;
 const switcher=document.createElement('div');switcher.className='fit-select';
 switcher.innerHTML='<button>Women</button><button>Men</button>';
 board.before(switcher);
 const bodyButtons=[...switcher.children];
 bodyButtons.forEach((button,n)=>button.onclick=()=>{
   women=n===0;fittingPreference=women?'blouse':'shirt';
   try{localStorage.setItem('cp-form',fittingPreference)}catch{}
   show(0);
 });
 function show(next){
  root.querySelector('.repair-list')?.remove();
  const gapsNow=missing().filter(p=>!(layered&&jacket==='off'&&p.i.category==='outerwear'));
  const blocked=next===0&&gapsNow.length>0;
  root.querySelectorAll('.layer-option button').forEach((b,n)=>b.setAttribute('aria-pressed',jacket===['open','closed','off'][n]));
  mode=next;tabs.forEach((b,n)=>b.setAttribute('aria-pressed',[0,3,1,2][n]===mode));
  switcher.hidden=mode!==0||blocked;
  bodyButtons.forEach((b,n)=>b.setAttribute('aria-pressed',women===(n===0)));
  board.className='studio-board mode'+mode;board.replaceChildren();
  q('.figure-controls').hidden=mode===3;
  if(mode===3){
    if(layered)q('.layer-option').hidden=true;
    mountFitting(board,pieces,q('.figure-note'));return;
  }
  if(blocked){
    board.className='studio-board mode1';
    for(const p of pieces.filter(visible)){
      const card=document.createElement('figure'),im=new Image(),label=document.createElement('figcaption');
      im.src=p.src||p.i.photo;im.alt=p.i.name;label.textContent=p.i.name+(p.src?' · Ready':' · Needs outline');
      card.append(im,label);board.append(card);
    }
    const repair=document.createElement('div');repair.className='repair-list';
    const hint=document.createElement('p');
    hint.textContent='The background blends into the clothing. Outline each marked piece to put it on the mannequin.';
    repair.append(hint);
    const host=document.createElement('div');host.style.width='100%';
    for(const p of gapsNow){
      const btn=document.createElement('button');btn.textContent='Outline '+p.i.name;
      btn.onclick=async()=>{
        choose(p);
        try{await tracePiece(host,p,()=>{show(0);root.scrollIntoView({block:'start'})});host.scrollIntoView({block:'center'})}
        catch{host.textContent='Could not read this image. Try a JPEG or PNG.'}
      };
      repair.append(btn);
    }
    repair.append(host);board.after(repair);
    q('.figure-note').textContent='For a photo of someone wearing the item, use Adjust pieces → Worn photo.';
    if(layered)q('.layer-option').hidden=true;
    return;
  }
  if(!mode){
    board.innerHTML='<div class="figure-stage"><img class="base-form" alt="Studio mannequin"></div><div class="figure-accessories"></div>';
    const base=q('.base-form');
    base.src=women?'./form-women.png':'./form-men.png';
    // Keep the form's hands in front of wide hems, using the original pixels.
    const outlines=women?[
     [[325,734],[355,733],[363,756],[367,808],[359,811],[349,778],[347,804],[366,841],[365,858],[339,833],[322,790]],
     [[653,734],[682,737],[684,787],[669,826],[645,857],[640,847],[659,814],[656,781],[648,810],[641,806],[644,764]]
    ]:[
     [[306,750],[338,746],[349,765],[359,824],[352,830],[340,796],[341,824],[360,859],[355,870],[323,846],[306,803]],
     [[663,745],[692,750],[692,797],[680,833],[652,864],[644,868],[644,858],[665,820],[662,794],[649,827],[643,823],[650,766]]
    ];
    for(const points of outlines){
      const hand=base.cloneNode();hand.alt='';hand.classList.add('form-hand');
      hand.style.clipPath='polygon('+points.map(([x,y])=>x/10.24+'% '+y/15.36+'%').join(',')+')';
      base.after(hand);
    }
  }
  for(const p of pieces){
   p.el=null;
   if(!mode&&(!visible(p)||!p.src||(layered&&jacket==='off'&&p.i.category==='outerwear')))continue;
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
    im.className='figure-piece';
    const onForm=women;
    const outer=p.i.category==='outerwear',inner=layered&&jacket!=='off'&&p.i.category==='top'&&!isPreviewDress(p.i);
    const open=layered&&outer&&jacket==='open';
    im.onload=()=>{
      im.onload=null;
      positionGarment(im,p.i,onForm);
      if(inner){
        // Keep the sweater inside the jacket without discarding its neckline.
        Object.assign(im.style,{left:'33%',top:'13.8%',width:'33%',height:'29%',clipPath:'polygon(12% 0,88% 0,92% 95%,8% 95%)'});
      }
      if(!isPreviewDress(p.i)) shapePreview(im,p.i,onForm,inner,open);
    };
    if(im.complete&&im.naturalWidth)im.onload();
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
  const gaps=gapsNow;
  if(layered&&!mode){
    q('.figure-note').textContent=(jacket==='open'?'Simulated opening shows the layer underneath. ':jacket==='off'?'Jacket hidden for comparison. The score still includes it. ':'Closed jacket covers the inner layer. ')+'Photo preview only. Fit may differ.';
    return;
  }
  if(root.closest('#liveLayers')&&!mode){
    q('.figure-note').textContent='Photo preview only. Fit and drape may differ.';
    return;
  }
  q('.figure-note').textContent=(gaps.length?(mode===0?'Missing cutouts for ':'Original photos used for ')+gaps.map(p=>p.i.name).join(', ')+'. Trace a cutout under Adjust pieces. ':'')+(dress&&!mode?'One-piece preview hides separate bottoms. ':'')+(mode===0?'Your photo cutouts on a neutral base. Adjust placement below. Fit and drape may differ.':'Preview only. Fit and drape may differ.');
 }
 tabs.forEach((b,n)=>b.onclick=()=>show([0,3,1,2][n]));
 select.onchange=()=>{choose(current());q('.trace-host').replaceChildren()};
 root.querySelectorAll('details button').forEach(b=>b.className='secondary');
 root.querySelectorAll('.figure-move button').forEach((b,n)=>b.onclick=()=>{const p=current();if(mode)show(0);p.x+=[-4,0,0,4][n];p.y+=[0,-4,4,0][n];transform(p)});
 size.oninput=()=>{if(mode)show(0);current().s=size.value/100;transform(current())};
 const [front,trace,reset,worn]=root.querySelectorAll('details .actions button');
 front.onclick=()=>{if(mode)show(0);current().z=Math.max(...pieces.map(p=>p.z))+1;transform(current())};
 worn.onclick=()=>wornPiece(q('.trace-host'),current(),()=>show(0)).catch(()=>note('Try tracing the original instead.'));
 trace.onclick=()=>tracePiece(q('.trace-host'),current(),()=>show(0)).catch(()=>note('Could not open the original photo.'));
 reset.onclick=()=>{const p=current();Object.assign(p,{s:1,x:0,y:0,z:+select.value+1,src:p.initial});choose(p);q('.trace-host').replaceChildren();show(0)};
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
 const worker=new Worker('./vision-worker.js?v=37');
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

// Use horizontal strips to keep photographed seams and texture while
// bringing the cuffs and trouser legs in toward the form's pose.
function shapePreview(im,item,women,inner,open){
 const w=im.naturalWidth,h=im.naturalHeight,ratio=w/h;
 const coat=item.category==='outerwear'&&!/coat|parka|trench/i.test(item.name);
 const knit=item.category==='top'&&!/crop|tank|vest/i.test(item.name)&&ratio>.70&&ratio<1.08;
 const pants=item.category==='bottom'&&!/short|skirt/i.test(item.name)&&ratio<.61;
 if(w<24||h<24||!(pants||knit||coat||open))return;
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const ctx=c.getContext('2d');
 const center=women?504:501;
 function frame(width,y,height){
  Object.assign(im.style,{left:(center-width/2)/10.24+'%',width:width/10.24+'%',top:y/15.36+'%',height:height/15.36+'%'});
 }
 if(pants)frame(women?356:352,women?522:558,women?864:833);
 if(coat)frame(women?510:556,180,women?575:590);
 if(knit)frame(women?495:547,199,women?548:560);
 if(inner&&knit)im.style.clipPath='inset(0 29% 0 29%)';
 const mid=Math.floor(w*.5);
 for(let y=0;y<h;y++){
  const t=y/h;
  if(pants){
   const bend=Math.max(0,(t-.24)/.76);
   const inset=w*(.012+.071*bend);
   const overlap=w*.036*bend;
   ctx.drawImage(im,2,y,mid-2,1,inset,y,mid-inset+overlap,1);
   ctx.drawImage(im,mid,y,w-mid-2,1,mid-overlap,y,w-mid-inset+overlap,1);
   continue;
  }
  // Keep a shallow opening at the collar, wider at the hem.
  const edge=w*(coat? .101*t*t : .118*t*t);
  const gap=open?w*(.084+.045*Math.min(1,t*3)+.037*t*t):0;
  const lining=open?w*(.045+.054*Math.max(0,1-t*4)):0;
  ctx.drawImage(im,0,y,mid-lining,1,edge,y,mid-gap-edge,1);
  ctx.drawImage(im,mid+lining,y,w-mid-lining,1,mid+gap,y,w-mid-gap-edge,1);
 }
 if(coat||pants){
  // Feather neutral studio shadows that cling to the outside of the cutout.
  const pic=ctx.getImageData(0,0,w,h), d=pic.data;
  const clean=(x,y)=>{
   const k=4*(y*w+x);
   if(!d[k+3])return true;
   if(Math.min(d[k],d[k+1],d[k+2])<146||Math.max(d[k],d[k+1],d[k+2])-Math.min(d[k],d[k+1],d[k+2])>12)return false;
   d[k+3]=0;return true;
  };
  let dark=0;
  for(let k=0;k<d.length;k+=16)if(d[k+3]>200&&d[k]<145)dark++;
  if(dark>w*h*.06){
   for(let x=0;x<w;x++)for(let y=h-1;y>=h*.965&&clean(x,y);y--){}
   for(let y=0;y<h;y++)for(const dir of [1,-1]){
    let x=dir>0?0:w-1;
    while(x>=0&&x<w&&clean(x,y))x+=dir;
   }
   ctx.putImageData(pic,0,0);
  }
 }
 if(knit){
  ctx.globalCompositeOperation='destination-out';
  ctx.beginPath();ctx.ellipse(w*.5,0,w*.096,h*.104,0,0,2*Math.PI);ctx.fill();
 }
 // Subtle contact shading down the sides and underneath outer layers.
 ctx.globalCompositeOperation='source-atop';
 const shade=ctx.createLinearGradient(0,0,w,0);
 for(const [x,a] of [[0,.2],[.1,0],[.19,.15],[.27,.04],[.5,0],[.73,.04],[.81,.16],[.9,0],[1,.2]])
  shade.addColorStop(x,'rgba(30,19,14,'+a+')');
 ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
 if(pants){
  const shadow=ctx.createLinearGradient(0,h*.15,0,h*.31);
  shadow.addColorStop(0,'rgba(20,10,6,.36)');shadow.addColorStop(1,'rgba(20,10,6,0)');
  ctx.fillStyle=shadow;ctx.fillRect(0,0,w,h);
 }
 im.src=c.toDataURL();
}
