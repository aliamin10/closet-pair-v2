// Coordinates are normalized to the original image so recropping stays lossless.
function mountOutfitCrop(root,source,initial,onApply) {
  let box={...initial},drag=null,drawNew=false;
  root.hidden=false;
  root.innerHTML='<h3>Crop your outfit</h3><p class="muted">Keep only the person you want to analyze inside the box. Drag the corners, move the box, or draw a new one.</p><canvas class="crop-preview" aria-label="Outfit crop preview"></canvas><div class="photo-actions"><button type="button" class="secondary crop-draw">Draw new box</button><button type="button" class="secondary crop-reset">Reset crop</button></div><details><summary>Adjust crop with controls</summary><div class="crop-sliders"></div></details><button type="button" class="crop-apply">Analyze this crop</button>';
  const canvas=root.querySelector('canvas'),ctx=canvas.getContext('2d');
  const scale=Math.min(1,640/Math.max(source.width,source.height));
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
    ctx.strokeStyle='#c8ff3d';ctx.lineWidth=3;ctx.strokeRect(x+1,y+1,w-2,h-2);
    ctx.fillStyle='#c8ff3d';for(const cx of [x,x+w])for(const cy of [y,y+h]){ctx.beginPath();ctx.arc(cx,cy,6,0,Math.PI*2);ctx.fill()}
    for(const key of Object.keys(sliders))sliders[key].value=Math.round(box[key]*100);
    root.querySelector('.crop-draw').setAttribute('aria-pressed',String(drawNew));
  }
  function point(e){const r=canvas.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))}}
  canvas.onpointerdown=e=>{
    const p=point(e),corners=[['tl',box.x,box.y],['tr',box.x+box.w,box.y],['bl',box.x,box.y+box.h],['br',box.x+box.w,box.y+box.h]];
    const hit=corners.sort((a,b)=>Math.hypot((a[1]-p.x)*canvas.width,(a[2]-p.y)*canvas.height)-Math.hypot((b[1]-p.x)*canvas.width,(b[2]-p.y)*canvas.height))[0];
    const near=Math.hypot((hit[1]-p.x)*canvas.width,(hit[2]-p.y)*canvas.height)<24;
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
