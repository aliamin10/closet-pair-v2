// All image processing stays in this browser. Mask values follow the model card.
const CLOTHES_LABEL = 4;
function clothingMaskAtSize(labels, mw, mh, width, height) {
  if (!mw || !mh || labels.length !== mw * mh) throw new Error('Invalid mask');
  const mask = new Uint8Array(width * height);
  for (let y=0;y<height;y++) for (let x=0;x<width;x++)
    mask[y*width+x] = labels[Math.min(mh-1,Math.floor(y*mh/height))*mw+Math.min(mw-1,Math.floor(x*mw/width))] === CLOTHES_LABEL ? 1 : 0;
  return mask;
}
function maskCoverage(mask) {
  let n=0; for (const v of mask) n+=v;
  return n/mask.length;
}
// A wide, mostly empty vertical gap can indicate two people. This is only a hint.
function possiblePeopleSplit(mask, width, height) {
  const cols=new Uint32Array(width); let total=0;
  for(let y=0;y<height;y++) for(let x=0;x<width;x++) if(mask[y*width+x]){cols[x]++;total++}
  if(!total)return null;
  let best=null, start=-1, left=0;
  for(let x=0;x<=width;x++){
    if(x<width && cols[x]<=height*.008){if(start<0)start=x}
    else if(start>=0){
      const gap=x-start, right=total-left;
      if(gap>=width*.07 && left>=total*.22 && right>=total*.22 && (!best||gap>best.gap))
        best={x:Math.floor((start+x)/2),gap};
      start=-1;
    }
    if(x<width)left+=cols[x];
  }
  return best;
}
// Face-skin regions provide an additional multi-person hint. They never supply colors.
function possibleMultipleFaces(labels, width, height) {
  const seen=new Uint8Array(labels.length), queue=new Int32Array(labels.length), faces=[];
  const minimum=Math.max(20,Math.round(labels.length*.0006));
  for(let start=0;start<labels.length;start++){
    if(labels[start]!==3||seen[start])continue;
    let head=0,tail=1,x0=width,x1=0,y0=height,y1=0;
    queue[0]=start;seen[start]=1;
    while(head<tail){
      const p=queue[head++],x=p%width,y=Math.floor(p/width);
      x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
      const visit=q=>{if(!seen[q]&&labels[q]===3){seen[q]=1;queue[tail++]=q}};
      if(x>0)visit(p-1);if(x+1<width)visit(p+1);
      if(y>0)visit(p-width);if(y+1<height)visit(p+width);
    }
    const aspect=(x1-x0+1)/(y1-y0+1);
    if(tail>=minimum&&aspect>.4&&aspect<2.2)faces.push({x:(x0+x1)/2,y:(y0+y1)/2});
  }
  for(let a=0;a<faces.length;a++)for(let b=a+1;b<faces.length;b++)
    if(Math.hypot((faces[a].x-faces[b].x)/width,(faces[a].y-faces[b].y)/height)>.22)return true;
  return false;
}
function maskInRect(mask, width, height, rect) {
  const out=new Uint8Array(mask.length);
  const x0=Math.max(0,Math.floor(rect.x0)),x1=Math.min(width,Math.ceil(rect.x1));
  const y0=Math.max(0,Math.floor(rect.y0)),y1=Math.min(height,Math.ceil(rect.y1));
  for(let y=y0;y<y1;y++)out.set(mask.subarray(y*width+x0,y*width+x1),y*width+x0);
  return out;
}
// Remove tiny isolated islands and sample away from uncertain mask edges.
function refineClothingMask(mask,w,h) {
  const seen=new Uint8Array(mask.length),queue=new Int32Array(mask.length),clean=new Uint8Array(mask.length);
  const minimum=Math.max(8,Math.round(mask.length*.00025));
  for(let start=0;start<mask.length;start++){
    if(!mask[start]||seen[start])continue;
    let head=0,tail=1;queue[0]=start;seen[start]=1;
    while(head<tail){
      const p=queue[head++],x=p%w,y=Math.floor(p/w);
      const visit=q=>{if(mask[q]&&!seen[q]){seen[q]=1;queue[tail++]=q}};
      if(x>0)visit(p-1);if(x+1<w)visit(p+1);if(y>0)visit(p-w);if(y+1<h)visit(p+w);
    }
    if(tail>=minimum)for(let i=0;i<tail;i++)clean[queue[i]]=1;
  }
  const inner=new Uint8Array(mask.length);let before=0,after=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const p=y*w+x;if(!clean[p])continue;before++;
    if(x>0&&x+1<w&&y>0&&y+1<h&&clean[p-1]&&clean[p+1]&&clean[p-w]&&clean[p+w]){inner[p]=1;after++}
  }
  return after>=before*.7?inner:clean;
}
// Convert sRGB to CIE Lab so nearby shades are grouped perceptually.
function colorLab(r,g,b) {
  const linear=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};
  r=linear(r);g=linear(g);b=linear(b);
  const f=v=>v>216/24389?Math.cbrt(v):(24389/27*v+16)/116;
  const x=f((.4124564*r+.3575761*g+.1804375*b)/.95047);
  const y=f(.2126729*r+.7151522*g+.072175*b);
  const z=f((.0193339*r+.119192*g+.9503041*b)/1.08883);
  return [116*y-16,500*(x-y),200*(y-z)];
}
function clothingColors(pixels,mask) {
  const bins=new Map(),width=pixels.width,data=pixels.data;
  for(let y=0;y<pixels.height;y+=2)for(let x=0;x<width;x+=2){
    const p=y*width+x,i=p*4;if(!mask[p]||data[i+3]<128)continue;
    const r=data[i],g=data[i+1],b=data[i+2],key=(r>>4)+','+(g>>4)+','+(b>>4);
    const bin=bins.get(key)||[0,0,0,0];bin[0]++;bin[1]+=r;bin[2]+=g;bin[3]+=b;bins.set(key,bin);
  }
  const ranked=[...bins.values()].sort((a,b)=>b[0]-a[0]);
  const total=ranked.reduce((n,b)=>n+b[0],0),clusters=[];
  for(const [count,r,g,b] of ranked.slice(0,96)){
    if(count<Math.max(2,total*.002))continue;
    const color=[r/count,g/count,b/count],lab=colorLab(...color);
    const close=clusters.find(c=>{
      const d=Math.hypot(...c.lab.map((v,i)=>v-lab[i]));
      const neutral=Math.hypot(c.lab[1],c.lab[2])<12&&Math.hypot(lab[1],lab[2])<12;
      return d<(neutral?24:16);
    });
    if(close){const sum=close.count+count;close.rgb=close.rgb.map((v,i)=>(v*close.count+color[i]*count)/sum);
      close.lab=colorLab(...close.rgb);close.count=sum}
    else clusters.push({count,rgb:color,lab});
  }
  return clusters.sort((a,b)=>b.count-a.count).filter(c=>c.count>=Math.max(2,total*.035)).slice(0,4)
    .map(c=>'#'+c.rgb.map(v=>Math.round(v).toString(16).padStart(2,'0')).join(''));
}
function mountPhotoCheck(body) {
  body.innerHTML='<section class="panel"><h2>Outfit photo</h2><label for="outfitPhoto">Take or choose one photo</label><input id="outfitPhoto" type="file" accept="image/*"><p class="muted">Your photo stays on this device and is not saved.</p><p id="detectorStatus" class="muted" role="status">Loading clothing detector…</p><p id="offlineNotice" class="muted" hidden>Offline detector storage is unavailable. Manual selection remains available offline.</p><canvas id="photoCanvas" width="320" height="400" hidden></canvas><div id="photoControls" hidden><p class="muted">If several people are visible, choose your own clothing or use a cropped photo.</p><div class="photopalette" id="tapColors"></div><label class="photo-confirm" id="confirmWrap" hidden><input type="checkbox" id="confirmClothes"> I’ve checked that the highlight shows only my clothing</label><div class="photo-actions"><button type="button" class="secondary" id="fixSelection">Fix selection</button><button type="button" class="secondary" id="choosePerson">Select my clothing</button><button type="button" class="secondary" id="resetSelection" hidden>Start selection again</button></div><button id="checkPhoto" disabled>Check photo</button></div><div id="checkResult" role="status"></div></section>';
  const canvas=$('#photoCanvas'), ctx=canvas.getContext('2d'), base=document.createElement('canvas');
  const status=$('#detectorStatus'), controls=$('#photoControls'), check=$('#checkPhoto'), confirm=$('#confirmClothes');
  let worker=null, model='loading', timer, generation=0, hasPhoto=false, mode='auto';
  let mask=null, fullMask=null, split=null, colors=[], spots=[], drag=null, rect=null, busy=false;
  const statusText=t=>{status.textContent=t};
  function stopWorker(){clearTimeout(timer);if(worker){worker.terminate();worker=null}busy=false}
  function fallback(message){stopWorker();model='failed';if(mode!=='manual')mode='manual';colors=[];mask=null;
    statusText(hasPhoto?message+' Tap at least two clothing spots to choose colors.':message+' Choose a photo, then tap your clothes.');paint()}
  function startWorker(){
    if(!window.Worker||!window.createImageBitmap){fallback('Automatic detection is unavailable.');return}
    try{
      worker=new Worker('./vision-worker.js?v=24');model='loading';
      timer=setTimeout(()=>fallback('The detector took too long to load.'),60000);
      worker.onerror=()=>fallback('The clothing detector could not start.');
      worker.onmessage=({data})=>{
        if(data.type==='error'){fallback('The clothing detector could not run.');return}
        if(data.type==='ready'){clearTimeout(timer);model='ready';$('#offlineNotice').hidden=!!data.offlineCached;if(hasPhoto&&mode==='auto')run();else if(!hasPhoto)statusText('Detector ready. Choose a photo.');return}
        if(data.type!=='mask'||data.id!==generation)return;
        clearTimeout(timer);busy=false;
        if(mode!=='auto')return;
        if(data.ms>12000){fallback('Detection is too slow on this device.');return}
        try{
          mask=fullMask=refineClothingMask(clothingMaskAtSize(data.labels,data.width,data.height,base.width,base.height),base.width,base.height);
          if(maskCoverage(mask)<.015){fallback('Very little clothing was detected.');return}
          split=possiblePeopleSplit(mask,base.width,base.height);
          if(split||possibleMultipleFaces(data.labels,data.width,data.height)){mode='person';rect=null;colors=[];statusText(split?'Possible multiple people. Tap your side or drag a box around your clothing.':'Possible multiple people. Drag a box around your clothing.');paint()}
          else {mode='auto';setColors(mask);statusText(colors.length?'Highlighted areas are used for the color check.':'No usable clothing colors found. Fix selection to pick them.');if(!colors.length)mode='manual';paint()}
        }catch(_){fallback('The clothing selection could not be read.')}
      };
      worker.postMessage({type:'init'});
    }catch(_){fallback('Automatic detection is unavailable.')}
  }
  function setColors(selected){
    colors=clothingColors(base.getContext('2d').getImageData(0,0,base.width,base.height),selected);
  }
  async function run(){
    if(!worker||model!=='ready'||!hasPhoto)return;
    const id=generation;busy=true;statusText('Detecting clothing on this device…');
    timer=setTimeout(()=>fallback('Detection is too slow on this device.'),15000);
    try{
      const bitmap=await createImageBitmap(base);
      if(id!==generation||!worker||mode!=='auto'){bitmap.close();return}
      worker.postMessage({type:'segment',bitmap,id},[bitmap]);
    }catch(_){fallback('The photo could not be processed.')}
  }
  function paint(){
    if(!hasPhoto)return;
    canvas.classList.toggle('selecting-person',mode==='person');
    ctx.drawImage(base,0,0);
    if(mask&&mode!=='manual'){
      const image=ctx.getImageData(0,0,canvas.width,canvas.height),d=image.data;
      for(let p=0;p<mask.length;p++)if(mask[p]){
        const i=p*4;d[i]=d[i]*.70+255*.30;d[i+1]=d[i+1]*.70+189*.30;d[i+2]=d[i+2]*.70+75*.30;
      }
      ctx.putImageData(image,0,0);
    }
    if(mode==='manual')for(const p of spots){
      ctx.beginPath();ctx.arc(p.x,p.y,11,0,7);ctx.lineWidth=5;ctx.strokeStyle='#111';ctx.stroke();
      ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.stroke();
    }
    if(drag){ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.setLineDash([6,4]);ctx.strokeRect(drag.x,drag.y,drag.endX-drag.x,drag.endY-drag.y);ctx.setLineDash([])}
    const shown=mode==='manual'?spots.map(p=>p.color):colors;
    $('#tapColors').innerHTML=shown.map(c=>'<span><i class="swatch" style="background:'+c+'"></i>'+esc(colorName(c))+'</span>').join('');
    check.disabled=mode==='manual'?spots.length<2:mode!=='auto'||!colors.length||!confirm.checked;
    $('#confirmWrap').hidden=mode!=='auto'||!colors.length;
    $('#resetSelection').hidden=mode!=='manual';
    $('#choosePerson').hidden=!mask||mode==='manual';
  }
  function manual(){
    if(busy){stopWorker();model='failed'}
    mode='manual';colors=[];spots=[];drag=null;$('#checkResult').innerHTML='';
    statusText('Tap at least two spots on your clothes. Add up to four colors.');paint();
  }
  function selectRect(r){
    if(!mask)return;
    const selected=maskInRect(fullMask||mask,base.width,base.height,r);
    if(maskCoverage(selected)<.005){statusText('That area has too little clothing. Try a larger selection.');return}
    mask=selected;mode='auto';confirm.checked=false;setColors(mask);statusText('Highlighted areas are used for the color check.');paint();
  }
  function point(e){const r=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(canvas.width-1,(e.clientX-r.left)*canvas.width/r.width)),y:Math.max(0,Math.min(canvas.height-1,(e.clientY-r.top)*canvas.height/r.height))}}
  $('#outfitPhoto').onchange=e=>{
    const f=e.target.files[0],id=++generation;hasPhoto=false;mask=null;fullMask=null;split=null;confirm.checked=false;colors=[];spots=[];drag=null;mode='auto';
    canvas.hidden=true;controls.hidden=true;$('#checkResult').innerHTML='';check.disabled=true;statusText(f?'Opening photo…':model==='ready'?'Detector ready. Choose a photo.':'Loading clothing detector…');
    if(busy||model==='failed'){stopWorker();startWorker()}
    if(!f)return;
    const url=URL.createObjectURL(f),im=new Image();
    im.onload=()=>{URL.revokeObjectURL(url);if(id!==generation||!canvas.isConnected)return;
      const scale=Math.min(1,640/Math.max(im.width,im.height));
      canvas.width=base.width=Math.max(1,Math.round(im.width*scale));canvas.height=base.height=Math.max(1,Math.round(im.height*scale));
      base.getContext('2d').drawImage(im,0,0,base.width,base.height);hasPhoto=true;canvas.hidden=false;controls.hidden=false;paint();
      if(model==='ready')run();else if(model==='failed')manual();else statusText('Loading clothing detector…');
    };
    im.onerror=()=>{URL.revokeObjectURL(url);if(id===generation)statusText('Could not open this photo.')};im.src=url;
  };
  confirm.onchange=paint;
  $('#fixSelection').onclick=manual;
  $('#resetSelection').onclick=manual;
  $('#choosePerson').onclick=()=>{mode='person';confirm.checked=false;colors=[];rect=null;$('#checkResult').innerHTML='';statusText(split?'Tap your side or drag a box around your clothing.':'Drag a box around your clothing.');paint()};
  canvas.onpointerdown=e=>{
    if(!hasPhoto)return;const p=point(e);
    if(mode==='person'){drag={...p,endX:p.x,endY:p.y};canvas.setPointerCapture(e.pointerId);paint()}
    else if(mode==='manual'){
      if(spots.length>=4){statusText('Up to four spots. Start selection again to reset.');return}
      const color=spotColor(base,Math.round(p.x),Math.round(p.y));if(color){spots.push({...p,color});$('#checkResult').innerHTML='';paint()}
    }
  };
  canvas.onpointermove=e=>{if(drag){const p=point(e);drag.endX=p.x;drag.endY=p.y;paint()}};
  canvas.onpointerup=e=>{
    if(!drag)return;const d=drag;drag=null;const p=point(e);
    if(Math.hypot(p.x-d.x,p.y-d.y)<12){
      if(!split){statusText('Drag a box around your clothing to select it.');paint();return}
      selectRect(p.x<split.x?{x0:0,y0:0,x1:split.x,y1:base.height}:{x0:split.x,y0:0,x1:base.width,y1:base.height});
    }else selectRect({x0:Math.min(d.x,p.x),y0:Math.min(d.y,p.y),x1:Math.max(d.x,p.x),y1:Math.max(d.y,p.y)});
  };
  canvas.onpointercancel=()=>{drag=null;paint()};
  check.onclick=()=>{
    if(mode==='auto'&&!confirm.checked)return;
    const picked=mode==='manual'?spots.map(p=>p.color):colors, unique=[];
    for(const c of picked)if(unique.every(v=>rgb(v).reduce((n,x,i)=>n+(x-rgb(c)[i])**2,0)>55**2))unique.push(c);
    if(!unique.length||(mode==='manual'&&spots.length<2))return;
    showCheckResult(unique.map((color,n)=>({id:'photo-'+n,color})),true);
  };
  startWorker();
  const observer=new MutationObserver(()=>{if(!canvas.isConnected){stopWorker();observer.disconnect()}});
  observer.observe(document.body,{childList:true,subtree:true});
}
