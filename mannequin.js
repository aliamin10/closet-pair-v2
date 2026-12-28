// Transient, bounded image cache. One extraction runs at a time.
const cutoutCache=new Map();
let cutQueue=Promise.resolve(),cutWorker,idleCut;
// Board and photo review share one worker. Only one caller at a time
// may own its message handler. A failed job must leave the queue usable.
function queueCutout(job){
 cutQueue=cutQueue.then(job).catch(()=>null);
 return cutQueue;
}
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
    cutWorker ||= new Worker('./cut-worker.js?v=51');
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
 const task=queueCutout(async()=>{
   const c=await garmentCanvas(src),ctx=c.getContext('2d');
   const r=await isolatePixels(ctx.getImageData(0,0,c.width,c.height));
   if(!r?.box)return null;
   ctx.putImageData(r.data,0,0);return trimPiece(c,r.box);
 });
 if(cutoutCache.size>=24)cutoutCache.delete(cutoutCache.keys().next().value);
 cutoutCache.set(src,task);return task;
}
function isPreviewDress(i){return pieceSlot(i)==='one-piece'}

// Keep the existing entry point used by Check, Copy this look and Outfits.
function mannequinMarkup(list){
 const ids=esc(JSON.stringify(list.map(i=>i.id)));
 return '<div class="outfit-board" role="group" aria-label="Outfit board" data-board="'+ids+'"><span class="muted">Preparing your outfit…</span></div>';
}

async function mountBoard(root){
 if(root.dataset.mounted)return;
 root.dataset.mounted='1';
 const phone=root.closest('#checkBody')?.devicePieces;
 const list=JSON.parse(root.dataset.board).map(id=>phone?.get(id)||items.find(i=>i.id===id)).filter(Boolean);
 if(!list.length){root.textContent='No photos available.';return}
 const pieces=[];
 for(const item of list){
  if(!root.isConnected)return;
  const cut=await pieceCutout(item);
  const original=/^data:image\/(png|jpeg|webp|gif);base64,/i.test(item.originalPhoto)?item.originalPhoto:item.photo;
  const box=document.createElement('div'),image=new Image();
  const slot=pieceSlot(item);
  box.className='board-piece';
  image.alt=item.name||slot;
  function showPhoto(){
   box.classList.add('board-photo');
   image.onerror=()=>{box.textContent=image.alt};
   image.src=original;
  }
  if(cut){image.onerror=showPhoto;image.src=cut}else showPhoto();
  box.append(image);
  pieces.push({slot,box,cut});
 }
 if(!root.isConnected)return;
 const take=(...slots)=>pieces.filter(p=>slots.includes(p.slot));
 const tops=take('one-piece','top');
 const layers=[...take('mid-layer'),...take('outerwear')];
 const bottoms=take('bottom'),shoes=take('shoes');
 const sides=pieces.filter(p=>!['top','bottom','one-piece','mid-layer','outerwear','shoes'].includes(p.slot));
 const layout=document.createDocumentFragment();
 function row(style,entries){
  const group=document.createElement('div');
  group.className='board-row '+style;
  for(const p of entries)group.append(p.box);
  layout.append(group);
  return group;
 }
 function sideRail(parent){
  const rail=document.createElement('div');rail.className='board-side';
  for(const p of sides.splice(0,2))rail.append(p.box);
  parent.append(rail);
 }
 while(tops.length||layers.length){
  const pair=[];
  if(tops.length)pair.push(tops.shift());
  if(layers.length)pair.push(layers.shift());
  while(pair.length<2&&(tops.length||layers.length))pair.push((tops.length?tops:layers).shift());
  const overlap=pair.length===2&&pair.every(p=>p.cut)&&pair.some(p=>['mid-layer','outerwear'].includes(p.slot));
  const upper=row('board-upper'+(overlap?' layered':''),pair);
  if(!bottoms.length&&pair.length===1&&sides.length)sideRail(upper);
 }
 for(const bottom of bottoms){
  const middle=row('board-lower',[bottom]);
  if(sides.length)sideRail(middle);
 }
 while(sides.length)row('board-extras',sides.splice(0,3));
 while(shoes.length)row('board-shoes',shoes.splice(0,2));
 root.replaceChildren(layout);
}
const figureVisibility=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
  for(const e of entries)if(e.isIntersecting){figureVisibility.unobserve(e.target);mountBoard(e.target)}
},{rootMargin:'180px'}):null;
function queueFigure(root){if(figureVisibility)figureVisibility.observe(root);else mountBoard(root)}
const figureObserver=new MutationObserver(records=>{
  for(const record of records)for(const node of record.removedNodes)if(node.nodeType===1&&figureVisibility){
    node.querySelectorAll('[data-closet-piece]').forEach(img=>previewObserver?.unobserve(img));
    if(node.matches('[data-board]'))figureVisibility.unobserve(node);
    node.querySelectorAll('[data-board]').forEach(e=>figureVisibility.unobserve(e));
  }
  for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1){
    node.querySelectorAll('[data-closet-piece]').forEach(img=>previewObserver?.observe(img));
    if(node.matches('[data-board]'))queueFigure(node);
    node.querySelectorAll('[data-board]').forEach(queueFigure);
  }
});
figureObserver.observe(document.body,{childList:true,subtree:true});


// v51 can retry an older background removal using its untouched crop.
async function pieceCutout(item){
 const chosen=refinedPhoto(item);if(chosen)return chosen;
 if(item.originalPhoto){
  const fresh=await makeCutout(item.originalPhoto);
  if(fresh)return fresh;
 }
 return makeCutout(item.photo);
}

// Only prepare thumbnails as they approach the viewport.
const previewObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{
 for(const entry of entries){
  if(!entry.isIntersecting)continue;
  const img=entry.target;
  previewObserver.unobserve(img);
  const item=items.find(i=>i.id===img.dataset.closetPiece);
  if(item)pieceCutout(item).then(cut=>{
   if(cut&&img.isConnected){img.src=cut;img.classList.add('trimmed')}
  });
 }
},{rootMargin:'100px'}):null;
