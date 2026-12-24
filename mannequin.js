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
    cutWorker ||= new Worker('./cut-worker.js?v=41');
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
 // Extra pieces stay in the score and saved look, but never cover the outfit.
 const dress=pieces.find(p=>isPreviewDress(p.i));
 const onBody=dress?[dress]:['top','bottom'].map(c=>pieces.find(p=>p.i.category===c)).filter(Boolean);
 const missing=()=>onBody.filter(p=>!p.src);
 root.innerHTML='<div class="view-switch"><button>Try on</button><button>Colors</button><button>Lookbook</button><button>Photos</button></div><div class="studio-board"></div><p class="muted figure-note"></p><details class="figure-controls"><summary>Adjust pieces &amp; cutouts</summary><label>Piece<select></select></label><div class="figure-move"><button data-move="left" aria-label="Move left">←</button><button aria-label="Move up">↑</button><button aria-label="Move down">↓</button><button aria-label="Move right">→</button></div><label>Size<input type="range" min="45" max="175" value="100"></label><div class="actions"><button>Bring forward</button><button>Trace cutout</button><button>Reset piece</button><button>Worn photo</button></div><div class="trace-host"></div></details>';
 const q=s=>root.querySelector(s),board=q('.studio-board'),select=q('select'),size=q('input'),tabs=[...root.querySelectorAll('.view-switch button')];
 const current=()=>pieces[+select.value];
 pieces.forEach((p,n)=>{p.z=n+1;select.add(new Option(p.i.name,n))});
 function transform(p){if(p.el){p.el.style.transform='translate('+p.x+'px,'+p.y+'px) scale('+p.s+')';p.el.style.zIndex=p.z}}
 function choose(p){select.value=pieces.indexOf(p);size.value=p.s*100}
 let women=fittingPreference==='blouse';
 let mode=onBody.length?0:2;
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
  root.querySelector('.turn-controls')?.remove();
  root.querySelector('.repair-list')?.remove();
  if(!onBody.length&&next===0)next=2;
  tabs[0].hidden=!onBody.length;
  const gapsNow=missing();
  const blocked=next===0&&gapsNow.length>0;
  mode=next;tabs.forEach((b,n)=>b.setAttribute('aria-pressed',[0,3,1,2][n]===mode));
  switcher.hidden=mode!==0||blocked;
  bodyButtons.forEach((b,n)=>b.setAttribute('aria-pressed',women===(n===0)));
  board.className='studio-board mode'+mode;board.replaceChildren();
  q('.figure-controls').hidden=mode===3;
  if(mode===3){
    mountFitting(board,pieces,q('.figure-note'));return;
  }
  if(blocked){
    board.className='studio-board mode1';
    for(const p of pieces){
      const card=document.createElement('figure'),im=new Image(),label=document.createElement('figcaption');
      im.src=p.src||p.i.photo;im.alt=p.i.name;label.textContent=p.i.name+(gapsNow.includes(p)?' · Needs outline':'');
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
   const im=new Image();im.alt=p.i.name;im.src=mode===2&&/^data:image\/(png|jpeg|webp);base64,/.test(p.i.originalPhoto)?p.i.originalPhoto:mode===2?p.i.photo:p.src||p.i.photo;
   if(mode){
    const card=document.createElement('figure'),caption=document.createElement('figcaption');
    caption.textContent=p.i.name+' · '+describePhotoColor(p.i.color);
    if(p.src&&mode===1)im.className='floating';
    card.append(im,caption);board.append(card);continue;
   }
   p.el=im;
   if(!onBody.includes(p)){
    const card=document.createElement('figure'),caption=document.createElement('figcaption');
    im.src=p.i.photo;im.className='figure-accessory';
    caption.textContent=p.i.name;
    card.append(im,caption);q('.figure-accessories').append(card);
   }else{
    im.className='figure-piece';
    const onForm=women;
    im.onload=()=>{
      im.onload=null;
      positionGarment(im,p.i,onForm);
      if(!isPreviewDress(p.i)) shapePreview(im,p.i,onForm);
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
  if(!mode)installTurntable(board,root,women);
  const gaps=gapsNow;
  if(root.closest('#liveLayers')&&!mode){
    q('.figure-note').textContent='Fit and drape are approximate.';
    return;
  }
  q('.figure-note').textContent=(gaps.length?(mode===0?'Missing cutouts for ':'Original photos used for ')+gaps.map(p=>p.i.name).join(', ')+'. Trace a cutout under Adjust pieces. ':'')+(mode===0?'Fit and drape are approximate.':'Preview only. Fit and drape may differ.');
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
function shapePreview(im,item,women){
 const w=im.naturalWidth,h=im.naturalHeight,ratio=w/h;
 const knit=item.category==='top'&&!/crop|tank|vest/i.test(item.name)&&ratio>.70&&ratio<1.08;
 const pants=item.category==='bottom'&&!/short|skirt/i.test(item.name)&&ratio<.61;
 if(w<24||h<24||!(pants||knit))return;
 const c=document.createElement('canvas');c.width=w;c.height=h;
 const ctx=c.getContext('2d');
 const center=women?504:501;
 function frame(width,y,height){
  Object.assign(im.style,{left:(center-width/2)/10.24+'%',width:width/10.24+'%',top:y/15.36+'%',height:height/15.36+'%'});
 }
 if(pants)frame(women?344:336,women?522:558,women?879:848);
 if(knit)frame(women?495:539,199,women?544:554);
 const mid=Math.floor(w*.5);
 for(let y=0;y<h;y++){
  const t=y/h;
  if(pants){
   const bend=Math.max(0,(t-.24)/.76);
   const knee=Math.exp(-Math.pow((t-.61)/.17,2));
   const inset=w*(.012+.065*bend+.018*knee+.004*Math.sin(t*37)*bend);
   const overlap=w*.036*bend;
   ctx.drawImage(im,2,y,mid-2,1,inset,y,mid-inset+overlap,1);
   ctx.drawImage(im,mid,y,w-mid-2,1,mid-overlap,y,w-mid-inset+overlap,1);
   continue;
  }
  const edge=w*(.105*t*t-.012*Math.sin(t*Math.PI));
  ctx.drawImage(im,0,y,w,1,edge,y,w-edge*2,1);
 }
 if(pants){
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
 // Round the fabric over the body, using only the garment's own pixels.
 tailorSurface(ctx,knit,women);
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

// A front-facing texture is most convincing near the original viewpoint.
// Compress seams at the edges, curve the hem, and shade the two legs separately.
function tailorSurface(ctx,knit,women){
 const {width:w,height:h}=ctx.canvas;
 const pic=ctx.getImageData(0,0,w,h),src=pic.data,out=ctx.createImageData(w,h);
 const clamp=x=>Math.min(1,Math.max(0,x));
 const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
 const bell=x=>Math.exp(-x*x);
 for(let y=0;y<h;y++){
  const t=y/h;
  for(let x=0;x<w;x++){
   const u=x/w-.5,a=Math.abs(u);
   let sx=x,sy=y,light=1,alpha=1;
   if(knit){
    const waist=smooth((t-.19)/.5);
    const half=.31-(women?.064:.032)*waist+.01*bell((t-.78)/.08);
    const body=1-smooth((a-half+.012)/.023);
    // Map the body of long knits separately from the sleeves.
    const span=.296*(1-.21*t*t);
    const lateral=a<half?a*span/half:span+(a-half)*(.5-span)/(.5-half);
    sx+=Math.sign(u)*w*(lateral-a)*smooth((t-.28)/.47);
    // Bring long sleeve ends to the wrists without pinching the torso.
    sx+=Math.sign(u)*w*.043*smooth((t-.61)/.33)*smooth((a-.24)/.08);
    sy+=h*(.035*(a*a*11-.60)*smooth((t-.38)/.45)*body+.009*Math.sin(11*u+2)*bell((t-.78)/.15));
    const side=bell((a-half)/.04);
    light+=.035*body-.13*side*waist-.085*u;
    light-=.084*bell((t-.82-.022*Math.cos(15*u))/.022)*body;
    light+=.045*bell((t-.79-.022*Math.cos(15*u))/.023)*body;
    // Round off the shoulder and cuff transitions.
    alpha*=smooth((.187+.245*Math.sqrt(Math.min(1,t/.27))+.03*t-a)/.012);
    if(t>.90&&a<half+.018)alpha*=smooth((.94-t-.022*(a/half)**2)/.014);
   }else{
    const leg=(a-.23)/.22,below=smooth((t-.19)/.23);
    const folds=bell((t-.595)/.065)+.7*bell((t-.93)/.06);
    light+=below*(.065-.185*leg*leg-.06*leg*Math.sign(u));
    light+=folds*.057*Math.sin(t*106+leg*3+Math.sign(u));
    light-=.15*bell((t-.166-.026*Math.cos(u*8))/.04);
    sy+=h*(.012*(leg*leg-.5)*smooth((t-.74)/.23)+.003*folds*Math.sin(leg*3+t*56));
    if(t>.305)alpha*=smooth((a-.082*smooth((t-.305)/.67))/.008)*smooth((t-.305)/.025)+1-smooth((t-.305)/.025);
   }
   if(sy<0||sy>=h-1||sx<0||sx>=w-1)continue;
   const i=4*(y*w+x),k=4*(Math.floor(sy)*w+Math.floor(sx)),f=sx%1,g=sy%1;
   for(let j=0;j<4;j++){
    const m=k+j,v=(src[m]*(1-f)+src[m+4]*f)*(1-g)+(src[m+w*4]*(1-f)+src[m+w*4+4]*f)*g;
    out.data[i+j]=v*(j===3?alpha:light);
   }
  }
 }
 // Feather only the mask boundary. Blend in premultiplied color so
 // transparent background pixels cannot leave a dark fringe on pale fabric.
 const pixels=out.data,base=pixels.slice();
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const p=(y*w+x)*4;
  if(base[p+3]===255&&base[p-1]===255&&base[p+7]===255&&base[p+3-w*4]===255&&base[p+3+w*4]===255)continue;
  let a=0,r=0,g=0,b=0;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   const k=p+4*(dy*w+dx),weight=base[k+3]*(dx?1:2)*(dy?1:2);
   a+=weight;r+=base[k]*weight;g+=base[k+1]*weight;b+=base[k+2]*weight;
  }
  if(a){pixels[p]=r/a;pixels[p+1]=g/a;pixels[p+2]=b/a;pixels[p+3]=a/16}
 }
 ctx.putImageData(out,0,0);
}

// A shallow 3D surface reconstructed from the front. Each row is a mesh of
// (x,y,z) vertices. Project only small angles, keeping unseen surfaces hidden.
function installTurntable(board,root,women){
 const stage=board.querySelector('.figure-stage'),details=root.querySelector('details');
 const controls=document.createElement('div');
 controls.className='turn-controls';
 controls.innerHTML='<button aria-label="Turn left">‹</button><button aria-label="Reset to front">Swipe to turn</button><button aria-label="Turn right">›</button><small>Estimated angles from front photos</small>';
 board.after(controls);
 const [left,front,right]=controls.querySelectorAll('button');
 const canvas=document.createElement('canvas');
 const w=512,h=768;
 canvas.width=1;canvas.height=1;canvas.className='turn-surface';canvas.hidden=true;
 stage.append(canvas);
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 let angle=0,texture,depth,frame=0,drag;
 function reset(){
  angle=0;texture=null;canvas.hidden=true;front.textContent='Swipe to turn';
  left.disabled=right.disabled=false;
 }
 function capture(){
  const zIndex=im=>Number(getComputedStyle(im).zIndex)||0;
  const images=[...stage.querySelectorAll('img')].sort((a,b)=>zIndex(a)-zIndex(b));
  if(!images.every(im=>im.complete&&im.naturalWidth))return false;
  const rect=stage.getBoundingClientRect();
  if(!rect.width)return false;
  if(canvas.width!==w){canvas.width=w;canvas.height=h}
  ctx.clearRect(0,0,w,h);
  for(const im of images){
   const r=im.getBoundingClientRect();
   ctx.save();
   if(im.classList.contains('form-hand')){
    ctx.beginPath();
    for(const pair of im.style.clipPath.slice(8,-1).split(',')){
     const [x,y]=pair.trim().split(/\s+/).map(parseFloat);
     ctx.lineTo(x*w/100,y*h/100);
    }
    ctx.closePath();ctx.clip();
   }
   ctx.drawImage(im,(r.left-rect.left)*w/rect.width,(r.top-rect.top)*h/rect.height,r.width*w/rect.width,r.height*h/rect.height);
   ctx.restore();
  }
  texture=ctx.getImageData(0,0,w,h).data;
  if(depth)return true;
  depth=new Float32Array(w*h);
  const dome=(x,r)=>Math.sqrt(Math.max(0,1-(x/r)**2));
  for(let y=0;y<h;y++){
   const t=y/h;
   const shoulders=Math.min(1,Math.max(0,(t-.125)/.072));
   const chest=35+shoulders*((women?78:87)-35);
   const split=Math.min(1,Math.max(0,(t-.44)/.125));
   const legCenter=40+Math.min(1,Math.max(0,(t-.5)*2.5))*7;
   for(let x=0;x<w;x++){
    const a=Math.abs(x-(women?252:251));
    const head=51*dome(a,40)*dome(y-53,54);
    const trunk=(28+32*shoulders)*dome(a,chest);
    const arm=t>.165&&t<.565?29*dome(a-94,27)*dome((t-.36)*.56,.128):0;
    const leg=(38+22*Math.max(0,(t-.89)/.07))*dome(a-legCenter,40)*Math.min(1,Math.max(0,(.96-t)*40));
    depth[y*w+x]=Math.max(head,arm,trunk*(1-split)+leg*split);
   }
  }
  // Smooth the depth field across adjacent parts before projection. This
  // bounds the slope so neighbouring rows don't tear as the view turns.
  const tmp=new Float32Array(depth.length);
  function blur(input,output,n,lines,stride,step,r){
   for(let row=0;row<lines;row++){
    const start=row*step;
    let total=0;
    for(let k=0;k<r;k++)total+=input[start+k*stride];
    for(let k=0;k<n;k++){
     if(k+r<n)total+=input[start+(k+r)*stride];
     if(k>r)total-=input[start+(k-r-1)*stride];
     output[start+k*stride]=total/(2*r+1);
    }
   }
  }
  for(let pass=0;pass<3;pass++){
   blur(depth,tmp,w,h,1,w,11);
   blur(tmp,depth,h,w,w,1,8);
  }
  return true;
 }
 function paint(){
  frame=0;
  if(!angle||!stage.isConnected)return;
  if(!texture&&!capture()){reset();return}
  const radians=angle*Math.PI/180,sin=Math.sin(radians),cos=Math.cos(radians);
  const out=ctx.createImageData(w,h),data=out.data;
  for(let y=0;y<h;y++){
   const row=y*w;
   data.set(texture.subarray((row+w-1)*4,(row+w)*4),(row+w-1)*4);
   let prev=0;
   for(let x=1;x<w;x++){
    const k=row+x,z=depth[k];
    // Shift the near surface against the studio backdrop.
    const px=x+(x-251)*(cos-1)*Math.min(1,z/30)+sin*z;
    for(let col=Math.ceil(prev);col<px;col++){
     const f=(col-prev)/(px-prev),i=(row+col)*4,j=k*4;
     const light=1+sin*.085*Math.min(1,z/22)*Math.max(-1,Math.min(1,depth[k]-depth[k-1]));
     for(let c=0;c<3;c++)data[i+c]=(texture[j+c-4]*(1-f)+texture[j+c]*f)*light;
     data[i+3]=255;
    }
    prev=px;
   }
  }
  // Feather only the mask boundary. Blend in premultiplied color so
 // transparent background pixels cannot leave a dark fringe on pale fabric.
 const pixels=out.data,base=pixels.slice();
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const p=(y*w+x)*4;
  if(base[p+3]===255&&base[p-1]===255&&base[p+7]===255&&base[p+3-w*4]===255&&base[p+3+w*4]===255)continue;
  let a=0,r=0,g=0,b=0;
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
   const k=p+4*(dy*w+dx),weight=base[k+3]*(dx?1:2)*(dy?1:2);
   a+=weight;r+=base[k]*weight;g+=base[k+1]*weight;b+=base[k+2]*weight;
  }
  if(a){pixels[p]=r/a;pixels[p+1]=g/a;pixels[p+2]=b/a;pixels[p+3]=a/16}
 }
 ctx.putImageData(out,0,0);canvas.hidden=false;
 }
 function turn(value){
  if(details.open)return;
  angle=Math.max(-22,Math.min(22,Math.round(value)));
  if(!angle){reset();return}
  front.textContent='Front';left.disabled=angle===-22;right.disabled=angle===22;
  if(!frame)frame=requestAnimationFrame(paint);
 }
 left.onclick=()=>turn(angle>0?0:-22);
 right.onclick=()=>turn(angle<0?0:22);
 front.onclick=reset;
 stage.onpointerdown=e=>{
  if(details.open||!e.isPrimary||e.button!==0)return;
  drag={x:e.clientX,start:angle};stage.setPointerCapture(e.pointerId);
 };
 stage.onpointermove=e=>{
  if(drag&&e.isPrimary)turn(drag.start+54*(e.clientX-drag.x)/stage.clientWidth);
 };
 stage.onlostpointercapture=()=>{drag=null};
 details.ontoggle=()=>{reset();texture=null;controls.hidden=details.open};
 controls.hidden=details.open;
}
