// Styling photos and detected colors live only in this view.
function mountCopyLook(body){
  body.innerHTML='<section class="panel copy-look"><h2>Copy this look</h2><p>Find similar colors in your closet. This does not copy the cut, fit or style.</p><label>Choose a styling photo<input type="file" accept="image/*" class="copy-file"></label><p class="muted">The styling photo stays on this device and is never saved.</p><div class="copy-crop photo-crop" hidden></div><p class="copy-status muted" role="status"></p><div class="copy-review" hidden><canvas class="copy-canvas" aria-label="Clothing color review"></canvas><div class="actions"><button type="button" class="secondary copy-adjust">Adjust crop</button></div><p class="muted">Correct the colors below, or select a region and tap the clothing in the photo.</p><label class="copy-mode">Outfit type<select class="copy-type"><option value="separates">Top and bottom</option><option value="one-piece">One piece · dress, jumpsuit or abaya</option></select></label><div class="copy-colors"><label><span class="copy-upper-label">Upper body</span><input type="color" class="copy-upper" value="#777777"></label><label>Lower body<input type="color" class="copy-lower" value="#777777"></label></div><label class="copy-jacket-label"><input type="checkbox" class="copy-has-jacket"> This look has a jacket</label><label class="copy-jacket-wrap" hidden>Jacket color<input type="color" class="copy-jacket" value="#777777"></label><div class="actions"><button type="button" class="secondary copy-pick" data-region="upper">Tap upper color</button><button type="button" class="secondary copy-pick" data-region="lower">Tap lower color</button><button type="button" class="secondary copy-pick copy-pick-jacket" data-region="jacket" hidden>Tap jacket color</button></div><label>Shoes<select class="copy-shoes"><option value="none">No shoes</option></select></label><label class="copy-confirm-label"><input type="checkbox" class="copy-confirm"> I checked the crop and colors</label><button type="button" class="copy-find" disabled>Find color matches</button></div><div class="copy-results" aria-live="polite"></div></section>';
  const q=s=>body.querySelector(s), status=q('.copy-status'),review=q('.copy-review'),editor=q('.copy-crop'),canvas=q('.copy-canvas'),ctx=canvas.getContext('2d');
  const original=document.createElement('canvas'),base=document.createElement('canvas');
  const upper=q('.copy-upper'),lower=q('.copy-lower'),jacket=q('.copy-jacket'),hasJacket=q('.copy-has-jacket');
  const shoes=q('.copy-shoes'),results=q('.copy-results'),confirm=q('.copy-confirm'),find=q('.copy-find');
  const mode=q('.copy-type'),one=()=>mode.value==='one-piece';
  let reviewed=false,manualNeeded=new Set(),manualMode=false,mainColor='',topColor='';
  mode.onchange=()=>{
    region='';results.replaceChildren();resetReview();
    lower.closest('label').hidden=q('[data-region="lower"]').hidden=one();
    q('.copy-upper-label').textContent=one()?'Main color':'Upper body';
    q('[data-region="upper"]').textContent=one()?'Tap garment color':'Tap upper color';
    if(one())status.textContent='Check the main garment color. Tap the garment to correct it.';
    else status.textContent='Check the upper and lower colors before matching.';
    if(manualMode){
      if(one())manualNeeded.delete(lower);else manualNeeded.add(lower);
      status.textContent='Check the garment color'+(one()?'':'s')+' before matching.';
      if(!manualNeeded.size)ready();
    }else if(mask){
      upper.value=one()?mainColor:topColor;
      ready();
    }
  };
  function edited(el){
    results.innerHTML='';
    if(manualNeeded.delete(el)&&!manualNeeded.size)ready();
  }
  confirm.onchange=()=>{find.disabled=!reviewed||!confirm.checked};
  function resetReview(){reviewed=false;confirm.checked=false;find.disabled=true}
  function ready(){reviewed=true;find.disabled=!confirm.checked}
  items.filter(i=>i.category==='shoes').forEach(i=>{const o=document.createElement('option');o.value=i.id;o.textContent=i.name;shoes.append(o)});
  let worker=null,timeout=null,generation=0,region='',box={x:0,y:0,w:1,h:1},mask=null,alive=true;
  function stop(){clearTimeout(timeout);if(worker){worker.terminate();worker=null}}
  function paint(){
    if(!base.width)return;
    ctx.drawImage(base,0,0);
    if(mask){
      const im=ctx.getImageData(0,0,canvas.width,canvas.height),d=im.data;
      for(let p=0;p<mask.length;p++)if(mask[p]){const k=p*4;d[k]=d[k]*.75+255*.25;d[k+1]=d[k+1]*.75+189*.25;d[k+2]=d[k+2]*.75+75*.25}
      ctx.putImageData(im,0,0);
    }
  }
  function manual(message){stop();mask=null;paint();reviewed=false;confirm.checked=false;find.disabled=true;manualMode=true;manualNeeded=new Set(one()?[upper]:[upper,lower]);status.textContent=message+' Use the color controls or tap each region to correct it.'}
  function crop(){
    ++generation;stop();resetReview();mask=null;region='';review.hidden=true;results.innerHTML='';
    mountOutfitCrop(editor,original,box,apply);
    status.textContent='Crop to the person whose colors you want.';
  }
  function apply(b){
    box=b;manualMode=false;manualNeeded.clear();resetReview();const id=++generation;editor.hidden=true;review.hidden=false;results.innerHTML='';
    const x=Math.round(b.x*original.width),y=Math.round(b.y*original.height);
    const w=Math.max(1,Math.min(original.width-x,Math.round(b.w*original.width))),h=Math.max(1,Math.min(original.height-y,Math.round(b.h*original.height)));
    const scale=Math.min(1,640/Math.max(w,h));
    canvas.width=base.width=Math.max(1,Math.round(w*scale));canvas.height=base.height=Math.max(1,Math.round(h*scale));
    base.getContext('2d').drawImage(original,x,y,w,h,0,0,base.width,base.height);
    upper.value=lower.value=jacket.value='#777777';paint();
    if(!window.Worker||!window.createImageBitmap){manual('Automatic detection is unavailable.');return}
    status.textContent='Preparing the photo check…';
    try{
      worker=new Worker('./vision-worker.js?v=37');
      timeout=setTimeout(()=>{if(id===generation)manual('Detection timed out.')},60000);
      worker.onerror=()=>{if(id===generation)manual('The detector could not start.')};
      worker.onmessage=async({data})=>{
        if(id!==generation||!alive)return;
        if(data.type==='error'){manual('The detector could not run.');return}
        if(data.type==='ready'){
          clearTimeout(timeout);status.textContent='Reading clothing colors…';
          timeout=setTimeout(()=>{if(id===generation)manual('Detection took too long.')},15000);
          try{const bitmap=await createImageBitmap(base);if(id!==generation||!worker){bitmap.close();return}worker.postMessage({type:'segment',bitmap,id},[bitmap])}catch(_){manual('The photo could not be processed.')}
          return;
        }
        if(data.type!=='mask'||data.id!==id)return;
        clearTimeout(timeout);
        if(data.ms>12000){manual('Detection is too slow on this device.');return}
        try{
          const W=base.width,H=base.height;
          const full=refineClothingMask(clothingMaskAtSize(data.labels,data.width,data.height,W,H),W,H);
          const main=isolateMainClothing(data.labels,data.width,data.height,full,W,H);
          mask=main.mask;
          if(main.multiple||possiblePeopleSplit(full,W,H)){manual('Several people may be visible. Crop to one person or select colors manually.');return}
          if(maskCoverage(mask)<.015){manual('Very little clothing was detected.');return}
          let y0=H,y1=0;for(let p=0;p<mask.length;p++)if(mask[p]){const row=Math.floor(p/W);y0=Math.min(y0,row);y1=Math.max(y1,row)}
          const mid=Math.round(y0+(y1-y0)*.48),pixels=base.getContext('2d').getImageData(0,0,W,H);
          const topMask=maskInRect(mask,W,H,{x0:0,y0,x1:W,y1:mid});
          const lowMask=maskInRect(mask,W,H,{x0:0,y0:mid,x1:W,y1:y1+1});
          const a=extractPhotoPalette(pixels,topMask,5)[0],b=extractPhotoPalette(pixels,lowMask,5)[0];
          if(!a||!b){manual('Both body regions could not be read.');return}
          topColor=a.color;mainColor=extractPhotoPalette(pixels,mask,5)[0]?.color||a.color;
          upper.value=one()?mainColor:topColor;jacket.value=a.color;lower.value=b.color;paint();
          status.textContent=one()?'Check the main garment color.':'Check the upper and lower colors. The dividing line is an estimate.';
          stop();ready();
        }catch(_){manual('Clothing colors could not be read.')}
      };
      worker.postMessage({type:'init'});
    }catch(_){manual('The detector could not start.')}
  }
  q('.copy-file').onchange=e=>{
    const f=e.target.files[0];++generation;stop();review.hidden=true;editor.hidden=true;results.innerHTML='';if(!f)return;
    const id=generation,url=URL.createObjectURL(f),im=new Image();
    im.onload=()=>{URL.revokeObjectURL(url);if(id!==generation||!body.isConnected)return;
      const s=Math.min(1,1600/Math.max(im.width,im.height));original.width=Math.max(1,Math.round(im.width*s));original.height=Math.max(1,Math.round(im.height*s));
      original.getContext('2d').drawImage(im,0,0,original.width,original.height);box={x:0,y:0,w:1,h:1};crop();
    };
    im.onerror=()=>{URL.revokeObjectURL(url);status.textContent='Could not open that photo.'};im.src=url;
  };
  q('.copy-adjust').onclick=crop;
  hasJacket.onchange=()=>{q('.copy-jacket-wrap').hidden=q('.copy-pick-jacket').hidden=!hasJacket.checked;if(hasJacket.checked){jacket.value=upper.value;status.textContent='Jacket starts with the upper color. Tap the jacket and inner layer separately if they differ.'}results.innerHTML=''};
  [upper,lower,jacket,shoes].forEach(el=>el.oninput=()=>edited(el));
  body.querySelectorAll('.copy-pick').forEach(b=>b.onclick=()=>{region=b.dataset.region;status.textContent='Tap the '+region+' clothing color in the photo.'});
  canvas.onpointerdown=e=>{
    if(!region)return;const r=canvas.getBoundingClientRect();
    const x=Math.round((e.clientX-r.left)*canvas.width/r.width),y=Math.round((e.clientY-r.top)*canvas.height/r.height);
    const color=spotColor(base,x,y);if(color){({upper,lower,jacket})[region].value=color;edited(({upper,lower,jacket})[region]);status.textContent=manualNeeded.size?'Choose the other body color too.':'Color updated.';region='';results.innerHTML=''}
  };
  q('.copy-find').onclick=()=>{
    if(!reviewed||!confirm.checked)return;
    const targets=one()?[['one-piece',upper.value]]:[['top',upper.value],['bottom',lower.value]];if(hasJacket.checked)targets.push(['outerwear',jacket.value]);
    const selected=items.find(i=>i.id===shoes.value&&i.category==='shoes');
    const ranked=targets.map(([category,color])=>{
      const lab=colorLab(...rgb(color));
      return {category,color,choices:items.filter(i=>category==='one-piece'?isPreviewDress(i):i.category===category&&!isPreviewDress(i)).map(i=>({i,d:photoLabDistance(lab,colorLab(...rgb(i.color)))})).sort((a,b)=>a.d-b.d)};
    });
    const missing=ranked.filter(r=>!r.choices.length||r.choices[0].d>24);
    if(missing.length){
      results.innerHTML='<h3>No close color match</h3><p>Missing from your closet or no close color found.</p><ul>'+missing.map(r=>'<li>'+esc(colorName(r.color)+' '+(r.category==='outerwear'?'jacket':r.category))+'</li>').join('')+'</ul>';return;
    }
    let options=[{list:[],d:0}];
    for(const r of ranked){
      const next=[];for(const o of options)for(const c of r.choices.slice(0,3))if(c.d<=24)next.push({list:[...o.list,c.i],d:o.d+c.d});
      options=next.sort((a,b)=>a.d-b.d).slice(0,3);
    }
    results.innerHTML='<h3>Color match options</h3><p class="muted">Closest available colors. Preview does not show real fit.</p>'+options.map((o,n)=>{
      const list=selected?[...o.list,selected]:o.list;
      return '<article class="autoLook">'+compactLook(score(list),'<p>'+list.map((i,j)=>esc(i.name)+' · '+esc(describePhotoColor(i.color))+(j<targets.length?' ('+(photoLabDistance(colorLab(...rgb(i.color)),colorLab(...rgb(targets[j][1])))<8?'very close to ':'similar to ')+esc(describePhotoColor(targets[j][1]))+' '+(targets[j][0]==='outerwear'?'jacket':targets[j][0])+')':' (your choice)')).join('<br>')+'</p>')+'</article>';
    }).join('');
    results.querySelectorAll('.autoLook').forEach((el,n)=>wireShare(el,score(selected?[...options[n].list,selected]:options[n].list)));
    wireLookButtons(results);results.scrollIntoView({block:'start'});
  };
  const observer=new MutationObserver(()=>{if(!body.isConnected){alive=false;++generation;stop();observer.disconnect()}});
  observer.observe(document.body,{childList:true,subtree:true});
}
