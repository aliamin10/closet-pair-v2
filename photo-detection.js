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
function clothingColors(pixels,mask) {
  return extractPhotoPalette(pixels,mask).map(e=>e.color);
}
// Selfie segmentation expects a person. A single garment on a backdrop
// can give it only a few patches, sometimes none. Never expand a person's
// clothes to the whole foreground, which could include skin and hair.
function mayBeItem(labels,coverage){
  if(coverage>.48)return false;
  let person=0;
  for(const label of labels){
    if(label===1||label===3)return false;
    // Occasional skin labels can also occur on pale trim. Exclude them
    // from the outline below, even when their total area is small.
    if(label===2&&++person>labels.length*.02)return false;
  }
  return true;
}
// A few widely separated specks can pass the minimum area check while
// leaving the whole centre of a garment unselected.
function scatteredSelection(mask,w,h){
  let x0=w,y0=h,x1=0,y1=0,count=0;
  for(let p=0;p<mask.length;p++)if(mask[p]){
    const x=p%w,y=Math.floor(p/w);
    x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
    count++;
  }
  return count<(x1-x0+1)*(y1-y0+1)*.22;
}
async function itemOutline(base,detected,{labels,width:mw,height:mh}){
  const {width:w,height:h}=base,area=w*h;
  // Isolate on a copy. Sample and display the original, unmodified RGB.
  const input=base.getContext('2d').getImageData(0,0,w,h);
  const cut=await queueCutout(()=>isolatePixels(input));
  if(!cut?.box)return null;
  const [left,top,bw,bh]=cut.box;
  // Reject clipped, off-centre or implausibly small foregrounds.
  if(left<1||top<1||left+bw>=w||top+bh>=h||bw<w*.16||bh<h*.16||
    Math.abs(left+bw/2-w/2)>w*.24||Math.abs(top+bh/2-h/2)>h*.24)return null;
  const matte=new Uint8Array(area),rgba=cut.data.data;
  for(let y=0;y<h;y++){
    const row=Math.floor(y*mh/h)*mw;
    for(let x=0;x<w;x++){
      const p=y*w+x,label=labels[row+Math.floor(x*mw/w)];
      if((label===0||label===CLOTHES_LABEL)&&rgba[4*p+3]>=175)matte[p]=1;
    }
  }
  const outline=refineClothingMask(matte,w,h);
  let inside=0,old=0,shared=0;
  for(let p=0;p<area;p++){
    inside+=outline[p];old+=detected[p];
    if(detected[p]&&outline[p])shared++;
  }
  const fill=inside/(bw*bh);
  if(inside<area*.045||inside>area*.75||fill<.25||fill>.93||
     inside<old*1.2||shared<old*.78||possiblePeopleSplit(outline,w,h))return null;
  return outline;
}

function mountPhotoCheck(body) {
  body.innerHTML='<section class="panel"><h2>Outfit photo</h2><label for="outfitPhoto">Take or choose one photo</label><input id="outfitPhoto" type="file" accept="image/*"><p class="muted">Your photo stays on this device and is not saved.</p><div id="cropEditor" class="photo-crop" hidden></div><p id="detectorStatus" class="muted" role="status">Getting ready to find your clothes…</p><p id="offlineNotice" class="muted" hidden>Offline detector storage is unavailable. Manual selection remains available offline.</p><canvas id="photoCanvas" width="320" height="400" hidden></canvas><div id="photoControls" hidden><button type="button" class="secondary" id="adjustCrop">Adjust crop</button><p id="cropTip" class="muted">Group photo? Crop around yourself.</p><label class="palette-detail">Color detail<select id="paletteDetail"><option value="8">Detailed · up to 8 colors</option><option value="4">Simple · up to 4 colors</option></select></label><p class="muted palette-hint">Tap a color name to include it or skip it. Tap the swatch to adjust it.</p><div class="photopalette" id="tapColors"></div><label class="photo-confirm" id="confirmWrap" hidden><input type="checkbox" id="confirmClothes"> <span id="confirmPhotoText">Only my clothes are highlighted</span></label><div class="photo-actions"><button type="button" class="secondary" id="fixSelection">Fix selection</button><button type="button" class="secondary" id="choosePerson">Select my clothing</button><button type="button" class="secondary" id="resetSelection" hidden>Start selection again</button></div><details class="photo-context"><summary>Optional style context</summary><label>Style direction<select id="photoStyle"><option value="">No preference</option><option value="minimalist">Minimalist</option><option value="classic">Classic</option><option value="streetwear">Streetwear</option><option value="relaxed">Relaxed</option></select></label><label>Occasion<select id="photoOccasion"><option value="">No occasion</option><option value="everyday">Everyday</option><option value="work">Work</option><option value="dinner">Dinner</option><option value="formal">Formal event</option></select></label></details><button id="checkPhoto" disabled>Check photo</button></div><div id="checkResult" role="status"></div></section>';
  const canvas=$('#photoCanvas'), ctx=canvas.getContext('2d'), base=document.createElement('canvas'), original=document.createElement('canvas');
  const editor=$('#cropEditor');let cropBox={x:0,y:0,w:1,h:1};
  const status=$('#detectorStatus'), controls=$('#photoControls'), check=$('#checkPhoto'), confirm=$('#confirmClothes');
  let worker=null, model='loading', timer, generation=0, hasPhoto=false, mode='auto';
  let singleItem=false, mask=null, fullMask=null, split=null, colors=[], paletteEntries=[], spots=[], drag=null, rect=null, busy=false;
  const statusText=t=>{status.textContent=t};
  function stopWorker(){clearTimeout(timer);if(worker){worker.terminate();worker=null}busy=false}
  function fallback(message){stopWorker();model='failed';if(mode!=='manual')mode='manual';colors=[];mask=null;
    statusText(hasPhoto?message+' Tap at least two clothing spots to choose colors.':message+' Choose a photo, then tap your clothes.');paint()}
  function startWorker(){
    if(!window.Worker||!window.createImageBitmap){fallback('Automatic detection is unavailable.');return}
    try{
      worker=new Worker('./vision-worker.js?v=37');model='loading';
      timer=setTimeout(()=>fallback('The detector took too long to load.'),60000);
      worker.onerror=()=>fallback('The clothing detector could not start.');
      worker.onmessage=async({data})=>{
        if(data.type==='error'){fallback('We couldn’t find your clothes.');return}
        if(data.type==='ready'){clearTimeout(timer);model='ready';$('#offlineNotice').hidden=!!data.offlineCached;if(hasPhoto&&mode==='auto')run();else if(!hasPhoto&&editor.hidden)statusText('Detector ready. Choose a photo.');return}
        if(data.type!=='mask'||data.id!==generation)return;
        clearTimeout(timer);
        if(mode!=='auto')return;
        if(data.ms>12000){fallback('Detection is too slow on this device.');return}
        try{
          const detected=refineClothingMask(clothingMaskAtSize(data.labels,data.width,data.height,base.width,base.height),base.width,base.height);
          const coverage=maskCoverage(detected);
          const candidate=mayBeItem(data.labels,coverage);
          const sparse=candidate&&coverage<.06&&scatteredSelection(detected,base.width,base.height);
          split=possiblePeopleSplit(detected,base.width,base.height);
          let outline=null;
          if(candidate&&(!split||sparse)){
            statusText('Checking the garment outline…');
            outline=await itemOutline(base,detected,data).catch(()=>null);
            // A new photo, recrop or manual correction takes precedence.
            if(data.id!==generation||mode!=='auto'||!canvas.isConnected)return;
          }
          busy=false;
          if(outline){
            singleItem=true;
            fullMask=mask=outline;
            split=null;
            setColors(mask);
            if(!colors.length){fallback('No usable clothing colors found.');return}
            statusText('Check that the whole garment is in color. Dimmed areas are ignored.');
            paint();
            return;
          }
          if(coverage<.015||sparse){fallback('The outline is unclear. Try a closer crop.');return}
          fullMask=detected;
          const main=isolateMainClothing(data.labels,data.width,data.height,fullMask,base.width,base.height);
          mask=main.mask;
          if(!main.multiple&&split){
            const left=maskInRect(fullMask,base.width,base.height,{x0:0,y0:0,x1:split.x,y1:base.height});
            const right=maskInRect(fullMask,base.width,base.height,{x0:split.x,y0:0,x1:base.width,y1:base.height});
            const weight=m=>m.reduce((sum,v,p)=>sum+(v?1-Math.abs((p%base.width)/base.width-.5)*.4:0),0);
            mask=weight(left)>=weight(right)?left:right;
          }
          mode='auto';setColors(mask);
          statusText(!colors.length?'No usable clothing colors found. Fix selection to pick them.':
            main.multiple||split?'Main person estimated. Check the highlight and adjust the crop if it includes someone else.':
            'Check the clothing in full color. Dimmed areas are ignored.');
          if(!colors.length)mode='manual';paint();
        }catch(_){fallback('The clothing selection could not be read.')}
      };
      worker.postMessage({type:'init'});
    }catch(_){fallback('Automatic detection is unavailable.')}
  }
  function setColors(selected){
    const pixels=base.getContext('2d').getImageData(0,0,base.width,base.height);
    paletteEntries=extractPhotoPalette(pixels,selected,Number($('#paletteDetail').value)).map(e=>({...e,original:e.color,enabled:true}));
    colors=paletteEntries.map(e=>e.color);
  }
  async function run(){
    if(!worker||model!=='ready'||!hasPhoto)return;
    const id=generation;busy=true;statusText('Detecting clothing on this device…');
    timer=setTimeout(()=>fallback('Detection is too slow on this device.'),15000);
    try{
      const bitmap=await createImageBitmap(base);
      if(id!==generation||!worker||mode!=='auto'){bitmap.close();return}
      worker.postMessage({type:'segment',bitmap,id},[bitmap]);
    }catch(_){if(id===generation)fallback('The photo could not be processed.')}
  }
  function paint(){
    if(!hasPhoto)return;
    canvas.classList.toggle('selecting-person',mode==='person');
    ctx.drawImage(base,0,0);
    if(mask&&mode!=='manual')highlightClothes(ctx,mask);
    if(mode==='manual')for(const p of spots){
      ctx.beginPath();ctx.arc(p.x,p.y,11,0,7);ctx.lineWidth=5;ctx.strokeStyle='#111';ctx.stroke();
      ctx.lineWidth=2;ctx.strokeStyle='#fff';ctx.stroke();
    }
    if(drag){ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.setLineDash([6,4]);ctx.strokeRect(drag.x,drag.y,drag.endX-drag.x,drag.endY-drag.y);ctx.setLineDash([])}
    const shown=mode==='manual'?spots.map(p=>p.color):colors;
    const paletteUI=mode==='auto'&&paletteEntries.length;
    const names=describePhotoPalette(shown);
    $('#tapColors').innerHTML=paletteUI?paletteEntries.map((p,n)=>'<button type="button" class="palette-chip" data-color-index="'+n+'" aria-pressed="'+p.enabled+'"><i class="swatch" style="background:'+p.color+'"></i>'+esc(names[n])+' · '+(p.weight<.01?'&lt;1':Math.round(p.weight*100))+'%</button><input class="shade-edit" type="color" aria-label="Correct '+esc(names[n])+'" data-edit="'+n+'" value="'+p.color+'">').join(''):
      shown.map((c,n)=>'<span><i class="swatch" style="background:'+c+'"></i>'+esc(names[n])+'</span><input type="color" class="shade-edit" aria-label="Correct '+esc(names[n])+'" data-edit="'+n+'" value="'+c+'">').join('');
    $('.palette-detail').hidden=!paletteUI;$('.palette-hint').hidden=!paletteUI;
    check.disabled=mode==='manual'?spots.length<2:mode!=='auto'||!paletteEntries.some(e=>e.enabled)||!confirm.checked;
    $('#confirmWrap').hidden=mode!=='auto'||!colors.length;
    $('#confirmPhotoText').textContent=singleItem?'The outline covers only my garment':'Only my clothes are highlighted';
    $('#cropTip').hidden=singleItem;
    $('#resetSelection').hidden=mode!=='manual';
    $('#choosePerson').hidden=!mask||mode==='manual';
  }
  function manual(){
    if(busy){stopWorker();model='failed'}
    confirm.checked=false;
    mode='manual';colors=[];paletteEntries=[];spots=[];drag=null;$('#checkResult').innerHTML='';
    statusText('Tap at least two spots on your clothes. Tap a color swatch to correct it.');paint();
  }
  function selectRect(r){
    if(!mask)return;
    const selected=maskInRect(fullMask||mask,base.width,base.height,r);
    if(maskCoverage(selected)<.005){statusText('That area has too little clothing. Try a larger selection.');return}
    mask=selected;mode='auto';confirm.checked=false;setColors(mask);statusText('Only clothing in full color is used. Dimmed areas are ignored.');paint();
  }
  function point(e){const r=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(canvas.width-1,(e.clientX-r.left)*canvas.width/r.width)),y:Math.max(0,Math.min(canvas.height-1,(e.clientY-r.top)*canvas.height/r.height))}}
  function openCrop(){
    if(!original.width||!original.height)return;
    ++generation;singleItem=false;hasPhoto=false;mask=null;fullMask=null;split=null;colors=[];paletteEntries=[];spots=[];drag=null;
    canvas.hidden=true;controls.hidden=true;$('#checkResult').innerHTML='';check.disabled=true;
    if(busy){stopWorker();model='failed'}
    statusText('Apply the crop to check the colors.');
    mountOutfitCrop(editor,original,cropBox,applyCrop);
    editor.querySelector('p').textContent='Keep one person or garment inside the box. Drag the corners to adjust it.';
  }
  function applyCrop(box){
    cropBox=box;const id=++generation;
    const sx=Math.round(box.x*original.width),sy=Math.round(box.y*original.height);
    const sw=Math.max(1,Math.min(original.width-sx,Math.round(box.w*original.width)));
    const sh=Math.max(1,Math.min(original.height-sy,Math.round(box.h*original.height)));
    const scale=Math.min(1,640/Math.max(sw,sh));
    canvas.width=base.width=Math.max(1,Math.round(sw*scale));canvas.height=base.height=Math.max(1,Math.round(sh*scale));
    base.getContext('2d').drawImage(original,sx,sy,sw,sh,0,0,base.width,base.height);window.shareSource=base;
    singleItem=false;mask=null;fullMask=null;split=null;colors=[];paletteEntries=[];spots=[];confirm.checked=false;mode='auto';hasPhoto=true;
    editor.hidden=true;canvas.hidden=false;controls.hidden=false;paint();
    if(model==='failed'){stopWorker();startWorker()}
    if(model==='ready')run();else if(model==='failed')manual();else statusText('Getting ready to find your clothes…');
  }
  $('#outfitPhoto').onchange=e=>{
    const f=e.target.files[0],id=++generation;hasPhoto=false;singleItem=false;mask=null;fullMask=null;split=null;confirm.checked=false;colors=[];spots=[];drag=null;mode='auto';
    canvas.hidden=true;controls.hidden=true;editor.hidden=true;$('#checkResult').innerHTML='';check.disabled=true;
    if(busy){stopWorker();model='failed'}
    if(!f){statusText('Choose a photo.');return}
    statusText('Opening photo…');
    const url=URL.createObjectURL(f),im=new Image();
    im.onload=()=>{URL.revokeObjectURL(url);if(id!==generation||!canvas.isConnected)return;
      const scale=Math.min(1,1600/Math.max(im.width,im.height));
      original.width=Math.max(1,Math.round(im.width*scale));original.height=Math.max(1,Math.round(im.height*scale));
      original.getContext('2d').drawImage(im,0,0,original.width,original.height);
      cropBox={x:0,y:0,w:1,h:1};openCrop();
    };
    im.onerror=()=>{URL.revokeObjectURL(url);if(id===generation)statusText('Could not open this photo.')};im.src=url;
  };
  $('#adjustCrop').onclick=openCrop;
  function refreshPalette(){
    const scored=!!$('#checkResult .matchresult');
    paint();
    if(scored&&!check.disabled)check.click();
    else $('#checkResult').replaceChildren();
  }
  $('#tapColors').onchange=e=>{
    if(!e.target.matches('[data-edit]'))return;
    const n=Number(e.target.dataset.edit);
    const entry=mode==='manual'?spots[n]:paletteEntries[n];
    if(!entry)return;
    entry.color=e.target.value;
    if(mode==='auto')colors=paletteEntries.map(p=>p.color);
    refreshPalette();
  };
  $('#tapColors').onclick=e=>{
    const button=e.target.closest('[data-color-index]');if(!button||mode!=='auto')return;
    const i=Number(button.dataset.colorIndex);
    if(paletteEntries[i].enabled&&paletteEntries.filter(p=>p.enabled).length===1){statusText('Keep at least one color selected.');return}
    paletteEntries[i].enabled=!paletteEntries[i].enabled;refreshPalette();
  };
  $('#paletteDetail').onchange=()=>{if(mask&&mode==='auto'){setColors(mask);$('#checkResult').innerHTML='';paint()}};
  confirm.onchange=()=>{if(!confirm.checked)$('#checkResult').replaceChildren();paint()};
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
    const entries=mode==='auto'?paletteEntries.filter(e=>e.enabled):null;
    const picked=entries?entries.map(e=>e.color):spots.map(p=>p.color), unique=[];
    for(const c of picked){
      const lab=colorLab(...rgb(c));
      if(unique.every(v=>{
        const other=colorLab(...rgb(v));
        return distinctFabric(other,lab)||photoLabDistance(other,lab)>=10;
      }))unique.push(c);
    }
    if(!unique.length||(mode==='manual'&&spots.length<2))return;
    const selected=unique.map((color,n)=>({id:'photo-'+n,color}));
    const pixels=mode==='auto'&&mask?base.getContext('2d').getImageData(0,0,base.width,base.height):null;
    const report=analyzeOutfitPhoto(pixels,pixels?mask:null,unique,{style:$('#photoStyle').value,occasion:$('#photoOccasion').value,
      palette:entries,allPalette:entries?paletteEntries:null});
    showCheckResult(selected,true,report);
  };
  startWorker();
  const observer=new MutationObserver(()=>{if(!canvas.isConnected){stopWorker();observer.disconnect()}});
  observer.observe(document.body,{childList:true,subtree:true});
}
