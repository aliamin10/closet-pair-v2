// Preview-only cutouts. Never write image changes to the wardrobe.
const cutoutCache=new Map();
function makeCutout(src){
  if(cutoutCache.has(src))return cutoutCache.get(src);
  const task=new Promise(resolve=>{
    if(typeof src!=='string'||!/^data:image\/(jpeg|png|webp|gif);/i.test(src)){resolve(null);return}
    const image=new Image();
    image.onerror=()=>resolve(null);
    image.onload=()=>{
      try{
        const scale=Math.min(1,400/Math.max(image.width,image.height));
        const w=Math.max(1,Math.round(image.width*scale)),h=Math.max(1,Math.round(image.height*scale));
        if(w<12||h<12){resolve(null);return}
        const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,w,h);
        const pixels=ctx.getImageData(0,0,w,h),d=pixels.data,n=w*h;
        let transparent=0;for(let p=0;p<n;p++)if(d[p*4+3]<128)transparent++;
        if(transparent<n*.01){
          const border=[];
          for(let x=0;x<w;x++){border.push(x,(h-1)*w+x)}
          for(let y=1;y<h-1;y++){border.push(y*w,y*w+w-1)}
          const med=[0,1,2].map(k=>border.map(p=>d[p*4+k]).sort((a,b)=>a-b)[Math.floor(border.length/2)]);
          const close=p=>Math.hypot(d[p*4]-med[0],d[p*4+1]-med[1],d[p*4+2]-med[2])<42;
          if(border.filter(close).length<border.length*.75){resolve(null);return}
          const seen=new Uint8Array(n),queue=new Int32Array(n);let head=0,tail=0;
          const visit=p=>{if(!seen[p]&&close(p)){seen[p]=1;queue[tail++]=p}};
          border.forEach(visit);
          while(head<tail){const p=queue[head++],x=p%w,y=Math.floor(p/w);
            d[p*4+3]=0;if(x)visit(p-1);if(x+1<w)visit(p+1);if(y)visit(p-w);if(y+1<h)visit(p+w);
          }
        }
        // Keep the largest connected foreground region, removing tiny background remnants.
        const seen=new Uint8Array(n),queue=new Int32Array(n),parts=[];
        for(let start=0;start<n;start++){
          if(seen[start]||d[start*4+3]<128)continue;
          let head=0,tail=1;queue[0]=start;seen[start]=1;
          while(head<tail){const p=queue[head++],x=p%w,y=Math.floor(p/w);
            const visit=q=>{if(!seen[q]&&d[q*4+3]>=128){seen[q]=1;queue[tail++]=q}};
            if(x)visit(p-1);if(x+1<w)visit(p+1);if(y)visit(p-w);if(y+1<h)visit(p+w);
          }
          if(tail>=n*.006){
            parts.push(queue.slice(0,tail));parts.sort((a,b)=>b.length-a.length);
            if(parts.length>4)parts.pop();
          }
        }
        if(!parts.length){resolve(null);return}
        const selected=parts.filter(p=>p.length>=parts[0].length*.25);
        const size=selected.reduce((sum,p)=>sum+p.length,0);
        if(size<n*.025||size>n*.88){resolve(null);return}
        const keep=new Uint8Array(n);let x0=w,y0=h,x1=0,y1=0;
        for(const part of selected)for(const p of part){keep[p]=1;const x=p%w,y=Math.floor(p/w);x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)}
        if(x1-x0<5||y1-y0<5){resolve(null);return}
        for(let p=0;p<n;p++)if(!keep[p])d[p*4+3]=0;
        ctx.putImageData(pixels,0,0);
        const out=document.createElement('canvas');out.width=x1-x0+1;out.height=y1-y0+1;
        out.getContext('2d').drawImage(canvas,x0,y0,out.width,out.height,0,0,out.width,out.height);
        resolve(out.toDataURL('image/png'));
      }catch(_){resolve(null)}
    };image.src=src;
  });
  if(cutoutCache.size>=32)cutoutCache.delete(cutoutCache.keys().next().value);
  cutoutCache.set(src,task);return task;
}
const figureArt='<svg class="figure-art" viewBox="0 0 240 420" aria-hidden="true"><g fill="#b8b8bd" stroke="#777780" stroke-width="2" stroke-linejoin="round"><ellipse cx="120" cy="38" rx="23" ry="29"/><path d="M109 60 L108 78 76 88 Q61 94 55 118 L39 192 Q36 205 44 211 Q52 214 57 200 L78 144 85 128 87 178 78 211 Q75 229 82 257 L88 344 81 368 Q75 380 91 383 L104 379 112 349 120 257 128 349 136 379 149 383 Q165 380 159 368 L152 344 158 257 Q165 229 162 211 L153 178 155 128 162 144 183 200 Q188 214 196 211 Q204 205 201 192 L185 118 Q179 94 164 88 L132 78 131 60 Z"/></g></svg>';
function isPreviewDress(i){return i.category==='top'&&/\b(dress|gown|jumpsuit|romper)\b/i.test(i.name)&&! /\bdress\s+shirt\b/i.test(i.name)}
// A clearly illustrated substitute when the photo cannot be cut out cleanly.
function illustratedGarment(i){
  const color=/^#[0-9a-f]{6}$/i.test(i.color)?i.color:'#777777';
  let shape;
  if(isPreviewDress(i))shape='M33 5 L42 2 Q50 15 58 2 L67 5 90 28 79 38 70 29 67 46 85 96 Q50 100 15 96 L33 46 30 29 21 38 10 28 Z';
  else if(i.category==='bottom'&&/\bskirt\b/i.test(i.name))shape='M26 4 L74 4 91 94 Q50 100 9 94 Z';
  else if(i.category==='bottom')shape='M20 3 L80 3 85 96 57 96 50 43 43 96 15 96 Z';
  else if(i.category==='shoes')shape='M4 55 L18 38 32 45 46 65 48 83 4 83 Z M52 55 L66 38 80 45 95 65 97 83 52 83 Z';
  else if(i.category==='outerwear')shape='M31 4 L44 2 50 15 56 2 69 4 86 15 98 68 85 73 73 36 77 97 54 97 50 32 46 97 23 97 27 36 15 73 2 68 14 15 Z';
  else if(i.category==='accessory')shape='M18 34 L32 34 Q32 5 50 5 Q68 5 68 34 L82 34 91 94 9 94 Z M39 34 L61 34 Q61 14 50 14 Q39 14 39 34 Z';
  else shape='M31 5 L43 2 Q50 14 57 2 L69 5 96 24 85 43 72 35 73 96 27 96 28 35 15 43 4 24 Z';
  const pattern=i.pattern==='striped'?'<pattern id="p" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0 3H12" stroke="white" stroke-opacity=".35" stroke-width="3"/></pattern>':
    i.pattern==='patterned'?'<pattern id="p" width="15" height="15" patternUnits="userSpaceOnUse"><circle cx="7" cy="7" r="2.5" fill="white" fill-opacity=".35"/></pattern>':'';
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><defs>'+pattern+'</defs><path d="'+shape+'" fill="'+color+'" fill-rule="evenodd" stroke="#333333" stroke-opacity=".45" stroke-width="1.2" stroke-linejoin="round"/>'+(pattern?'<path d="'+shape+'" fill="url(#p)" fill-rule="evenodd"/>':'')+'</svg>';
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
}
function mannequinMarkup(list){
  return '<div class="mannequin" data-mannequin="'+esc(JSON.stringify(list.map(i=>i.id)))+'"><p class="muted">Preparing preview…</p></div>';
}
function mountMannequin(root){
  if(root.dataset.mounted)return;root.dataset.mounted='1';
  let ids;try{ids=JSON.parse(root.dataset.mannequin)}catch(_){return}
  const list=ids.map(id=>items.find(i=>i.id===id)).filter(Boolean);
  const fallback=()=>{root.innerHTML='<p class="muted">A clear cutout was unavailable. Showing the original photos.</p><div class="autoPieces">'+list.map(i=>'<div><img alt="'+esc(i.name)+'" src="'+esc(i.photo)+'"><span>'+esc(i.name)+'</span></div>').join('')+'</div>'};
  if(!list.length){fallback();return}
  const hasDress=list.some(isPreviewDress);
  const visible=list.filter(i=>!hasDress||i.category!=='bottom');
  Promise.all(visible.map(i=>makeCutout(i.photo))).then(cuts=>{
    if(!root.isConnected)return;
    const boxes={bottom:[77,177,86,185],shoes:[64,345,112,46],top:[55,90,130,117],outerwear:[48,84,144,138],accessory:[0,0,0,0]};
    const ordered=visible.map((i,n)=>({i,src:cuts[n]||illustratedGarment(i),illustrated:!cuts[n],offset:{x:0,y:0,scale:1}})).sort((a,b)=>['bottom','shoes','top','outerwear','accessory'].indexOf(a.i.category)-['bottom','shoes','top','outerwear','accessory'].indexOf(b.i.category));
    root.innerHTML='<h3 class="figure-title">Mannequin preview</h3><div class="figure-preview"><div class="figure-stage">'+figureArt+'</div><div class="figure-accessories"></div></div><p class="muted">Preview only. This does not show real fit.</p><p class="muted figure-note"></p><details class="figure-controls"><summary>Adjust pieces</summary><label>Piece<select></select></label><div class="figure-move"><button type="button" class="secondary" data-move="left" aria-label="Move left">←</button><button type="button" class="secondary" data-move="up" aria-label="Move up">↑</button><button type="button" class="secondary" data-move="down" aria-label="Move down">↓</button><button type="button" class="secondary" data-move="right" aria-label="Move right">→</button></div><label>Size<input type="range" min="50" max="160" value="100"></label><button type="button" class="secondary figure-reset">Reset piece</button></details><button type="button" class="secondary figure-toggle">Show original photos</button>';
    const illustrated=ordered.filter(p=>p.illustrated);
    root.querySelector('.figure-note').textContent=illustrated.length?'Illustrated using saved colors where a clean cutout was unavailable: '+illustrated.map(p=>p.i.name).join(', ')+'. Use Show original photos to compare.':'Garment cutouts from your closet photos.';
    const stage=root.querySelector('.figure-stage'),side=root.querySelector('.figure-accessories'),select=root.querySelector('select'),range=root.querySelector('input');
    ordered.forEach((p,n)=>{
      const option=document.createElement('option');option.value=n;option.textContent=p.i.name;select.append(option);
      const img=document.createElement('img');img.src=p.src;img.alt=p.i.name+(p.illustrated?' (color illustration)':'');p.node=img;
      if(p.illustrated)img.classList.add('figure-illustrated');
      if(p.i.category==='accessory'){side.append(img);img.classList.add('figure-accessory')}
      else{
        img.classList.add('figure-piece');
        const [x,y,w,h]=isPreviewDress(p.i)?[55,88,130,235]:boxes[p.i.category];
        Object.assign(img.style,{left:x/240*100+'%',top:y/420*100+'%',width:w/240*100+'%',height:h/420*100+'%'});stage.append(img);
      }
    });
    if(!side.children.length)side.hidden=true;
    if(hasDress&&list.some(i=>i.category==='bottom'))root.insertAdjacentHTML('beforeend','<p class="muted">The bottom is hidden under the one-piece garment in this preview.</p>');
    const update=()=>{const p=ordered[Number(select.value)||0];range.value=Math.round(p.offset.scale*100)};
    const apply=p=>{p.node.style.transform='translate('+p.offset.x+'px,'+p.offset.y+'px) scale('+p.offset.scale+')'};
    select.onchange=update;range.oninput=()=>{const p=ordered[Number(select.value)||0];p.offset.scale=Number(range.value)/100;apply(p)};
    root.querySelectorAll('[data-move]').forEach(b=>b.onclick=()=>{const p=ordered[Number(select.value)||0];const d=b.dataset.move;p.offset.x+=d==='left'?-3:d==='right'?3:0;p.offset.y+=d==='up'?-3:d==='down'?3:0;apply(p)});
    root.querySelector('.figure-reset').onclick=()=>{const p=ordered[Number(select.value)||0];p.offset={x:0,y:0,scale:1};apply(p);update()};
    root.querySelector('.figure-toggle').onclick=()=>{root.innerHTML='<div class="autoPieces">'+list.map(i=>'<div><img alt="'+esc(i.name)+'" src="'+esc(i.photo)+'"><span>'+esc(i.name)+'</span></div>').join('')+'</div><button type="button" class="secondary figure-back">Show mannequin</button>';root.querySelector('.figure-back').onclick=()=>{delete root.dataset.mounted;mountMannequin(root)}};
    if(illustrated.length)root.querySelector('.figure-toggle').textContent='Show original photos';
    update();
  }).catch(()=>{if(root.isConnected)fallback()});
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
