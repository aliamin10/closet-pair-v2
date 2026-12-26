'use strict';
const refinedPhoto=item=>typeof item.aiCutout==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(item.aiCutout)?item.aiCutout:null;
function addRefinement(root,item,apply){
 const open=document.createElement('button');
 open.type='button';open.className='secondary refine-button';
 const label=()=>open.textContent=refinedPhoto(item)?'Review AI cutout':'Try AI cutout';
 label();root.append(open);
 open.onclick=()=>reviewCutout(item,open,async choice=>{
  await apply(choice);label();
 });
}
async function reviewCutout(item,trigger,apply){
 const dialog=document.createElement('dialog');
 dialog.className='refine-dialog';dialog.setAttribute('aria-labelledby','refineTitle');
 dialog.innerHTML=`<div class="eyebrow">AI cutout · v56 preview</div><h2 id="refineTitle">Refine the edges</h2>
 <p class="muted">Works on this device. First use loads about 16 MB. Your original photo and chosen color stay the same.</p>
 <div class="refine-pair"><figure><figcaption>Standard</figcaption><img alt="Standard cutout"></figure>
 <figure><figcaption>AI preview</figcaption><img alt="Refined cutout" hidden></figure></div>
 <label class="refine-tone"><input type="checkbox"> Light backdrop</label>
 <p role="status" aria-live="polite">Preparing preview…</p>
 <button type="button" data-start>Run on device</button>
 <button type="button" data-use hidden>Use AI cutout</button>
 <button type="button" class="secondary" data-standard hidden>Use standard</button>
 <button type="button" class="secondary" data-close>Cancel</button>`;
 document.body.append(dialog);
 const q=s=>dialog.querySelector(s),status=q('[role=status]'),start=q('[data-start]'),use=q('[data-use]'),reset=q('[data-standard]');
 const [left,right]=dialog.querySelectorAll('img');
 let worker,timer,proposal=refinedPhoto(item);
 const original=item.originalPhoto||item.photo;
 const current=()=>trigger.isConnected&&dialog.open&&(item.originalPhoto||item.photo)===original;
 function stop(){clearTimeout(timer);worker?.terminate();worker=null}
 const observer=new MutationObserver(()=>{if(!trigger.isConnected)dialog.close()});
 observer.observe(main,{childList:true,subtree:true});
 dialog.onclose=()=>{stop();observer.disconnect();dialog.remove()};
 q('[data-close]').onclick=()=>dialog.close();
 q('input').onchange=e=>q('.refine-pair').classList.toggle('light',e.target.checked);
 dialog.showModal();
 start.disabled=true;
 left.src=await makeCutout(original)||item.photo;
 if(!current())return;
 function present(src){
  proposal=src;right.src=src;right.hidden=false;start.hidden=true;
  use.hidden=!!refinedPhoto(item);reset.hidden=!refinedPhoto(item);
  status.textContent=refinedPhoto(item)?'AI cutout in use. You can switch back at any time.':'Check the edges and any small details before choosing.';
 }
 function failed(message){
  stop();start.disabled=false;start.textContent='Retry on device';
  status.textContent=message+' Your standard preview is still available.';
 }
 async function choose(value){
  if(!current())return;
  use.disabled=reset.disabled=true;
  try{await apply(value);dialog.close()}
  catch{status.textContent='Could not save the preview. Please retry.';use.disabled=reset.disabled=false}
 }
 use.onclick=()=>choose(proposal);reset.onclick=()=>choose(null);
 if(proposal){present(proposal);return}
 if(location.protocol==='file:'){
  start.hidden=true;
  status.textContent='AI cutout cannot start from a file on your device. Open the web app and select the photo there. This tab and its local closet will stay here.';
  const link=document.createElement('a');
  link.href='https://aliamin10.github.io/closet-pair-v2/#check';
  link.target='_blank';link.rel='noopener noreferrer';
  link.className='button';link.textContent='Open Closet Pair online';
  start.before(link);
  return;
 }
 status.textContent='Optional. Check the result before applying it.';start.disabled=false;
 start.onclick=async()=>{
  start.disabled=true;status.textContent='Loading the cutout model…';
  try{
   const source=await garmentCanvas(original);
   const thumb=document.createElement('canvas');thumb.width=thumb.height=320;
   const ctx=thumb.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(source,0,0,320,320);
   const bytes=ctx.getImageData(0,0,320,320).data;
   if(!current())return;
   GarmentAnalysis.releaseIdle();
   worker=new Worker('./refine-worker.js?v=54');
   const problem=()=>failed(navigator.onLine?'The AI files could not load. Check your connection and retry.':'Connect once to finish downloading AI cutout.');
   const timeout=()=>failed('This took too long on your device.');
   timer=setTimeout(timeout,45000);
   worker.onerror=e=>{e.preventDefault();problem()};
   worker.onmessage=async({data})=>{
    if(!current())return;
    if(data.stage==='running'){
     clearTimeout(timer);timer=setTimeout(timeout,15000);
     status.textContent='Finding garment edges…';return;
    }
    if(data.failed){
     console.warn('Cutout worker',data.reason);
     if(data.reason==='Empty mask')failed('No clear garment outline. Try a closer crop.');
     else if(/memory|allocation/i.test(data.reason))failed('Your device ran low on memory. Close other tabs and retry.');
     else if(/404|not found/i.test(data.reason))failed('AI files are missing from this version of Closet Pair.');
     else problem();
     return;
    }
    stop();
    try{
     const src=await blendCutout(source,data.mask);
     if(!current())return;
     if(!src){failed('No reliable garment outline found.');return}
     present(src);
    }catch{failed('Could not prepare the preview.')}
   };
   worker.postMessage(bytes,[bytes.buffer]);
  }catch(error){failed(error.name==='SecurityError'?'This browser blocked the AI worker. Open Closet Pair over HTTPS.':'Could not start the AI preview. Reopen the app and try again.')}
 };
}
async function blendCutout(source,mask){
 const {width:w,height:h}=source,ctx=source.getContext('2d');
 const pixels=ctx.getImageData(0,0,w,h);
 const standardized=isolate(pixels);
 const layer=document.createElement('canvas');layer.width=layer.height=320;
 const g=layer.getContext('2d'),small=g.createImageData(320,320);
 for(let n=0;n<mask.length;n++)small.data[n*4+3]=mask[n];
 g.putImageData(small,0,0);
 const out=document.createElement('canvas');out.width=w;out.height=h;
 const dest=out.getContext('2d');dest.drawImage(layer,0,0,w,h);
 const alpha=dest.getImageData(0,0,w,h).data;
 let area=0,baseArea=0,x0=w,x1=-1,y0=h,y1=-1;
 for(let p=0;p<w*h;p++){
  const a=4*p+3,t=Math.max(0,Math.min(1,(alpha[a]/255-.25)/.5));
  if(pixels.data[a]>=128)baseArea++;
  pixels.data[a]=Math.min(pixels.data[a],Math.round(255*t*t*(3-2*t)));
  if(pixels.data[a]<128)continue;
  area++;const x=p%w,y=Math.floor(p/w);
  x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
 }
 if(area<w*h*.025||area>w*h*.95||standardized&&area<baseArea*.72)return null;
 dest.putImageData(pixels,0,0);
 return trimPiece(out,[x0,y0,x1-x0+1,y1-y0+1]);
}
