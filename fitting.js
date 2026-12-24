// Static studio photographs are color-keyed by garment. Only local canvas pixels
// are read. No wardrobe data is sent to a rendering service.
const fittingBases=new Map();
let fittingPreference='shirt';
try{if(localStorage.getItem('cp-form')==='blouse')fittingPreference='blouse'}catch{}
function fittingBase(style){
 if(fittingBases.has(style))return fittingBases.get(style);
 const task=(async()=>{
  const image=new Image();image.src='./studio-'+style+'.png';await image.decode();
  const canvas=document.createElement('canvas');canvas.width=480;canvas.height=720;
  const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,480,720);
  const data=ctx.getImageData(0,0,480,720).data,regions=new Uint8Array(480*720);
  const bins=Array.from({length:5},()=>new Uint32Array(256)),counts=[0,0,0,0,0];
  for(let y=85;y<700;y++)for(let x=115;x<365;x++){
   const p=y*480+x,k=p*4,r=data[k],g=data[k+1],b=data[k+2];
   let zone=0;
   if(y>640&&x>158&&x<316&&g-b>16&&r>b+23)zone=4;
   else if(y>226&&style!=='dress'&&r-g>17&&r-b>20&&g-b<14)zone=2;
   else if(y<570&&b-r>5&&b>g)zone=1;
   else if(y<348&&(style==='jacket'||style==='blazer')&&g-r>=0&&g-b>6)zone=3;
   if(!zone)continue;
   regions[p]=zone;bins[zone][(r+2*g+b)>>2]++;counts[zone]++;
  }
  const mid=bins.map((hist,i)=>{let total=0;for(let j=0;j<256;j++){total+=hist[j];if(total>counts[i]*.5)return j}return 128});
  return {data,regions,mid};
 })();
 if(fittingBases.size>=3)fittingBases.delete(fittingBases.keys().next().value);
 fittingBases.set(style,task);task.catch(()=>fittingBases.delete(style));return task;
}
// Sample a small interior patch of a patterned cutout. Ignore empty backgrounds.
async function fabricPatch(piece){
 if(!piece?.src||piece.i.pattern==='solid')return null;
 const im=new Image();im.src=piece.src;await im.decode();
 const c=document.createElement('canvas');c.width=c.height=64;
 const ctx=c.getContext('2d');ctx.drawImage(im,im.width*.32,im.height*.24,im.width*.36,im.height*.36,0,0,64,64);
 const d=ctx.getImageData(0,0,64,64).data;let sum=[0,0,0],n=0;
 for(let i=0;i<d.length;i+=4)if(d[i+3]>180){for(let j=0;j<3;j++)sum[j]+=d[i+j];n++}
 return n>3000?{d,mean:sum.map(v=>v/n)}:null;
}
async function renderFitting(canvas,style,parts){
 const [{data,regions,mid},patches]=await Promise.all([fittingBase(style),Promise.all(parts.map(fabricPatch))]);
 if(!canvas.isConnected)return;
 const shades=parts.map((p,i)=>rgb(p?.i.color||(i===2?'#96928c':'#e7e3dc')));
 const ctx=canvas.getContext('2d'),out=ctx.createImageData(480,720),d=out.data;d.set(data);
 for(let p=0;p<regions.length;p++){
  const z=regions[p];if(!z)continue;
  const k=p*4,L=(data[k]+2*data[k+1]+data[k+2])/4,ratio=L/mid[z];
  const patch=patches[z],shade=shades[z];
  let u=0;
  if(patch){
   const x=p%480,y=Math.floor(p/480),a=(x+Math.round((ratio-1)*8)+128)%128,b=(y+Math.round((ratio-1)*6)+128)%128;
   u=4*((a<64?a:127-a)+64*(b<64?b:127-b));
  }
  for(let j=0;j<3;j++){
   let tone=shade[j];
   if(patch&&patch.d[u+3]>180)tone+=.72*(patch.d[u+j]-patch.mean[j]);
   d[k+j]=tone*Math.pow(ratio,1.18)+Math.max(0,ratio-1)*36;
  }
 }
 ctx.putImageData(out,0,0);
}
function mountFitting(board,pieces,note){
 const find=cat=>pieces.find(p=>p.i.category===cat);
 const dress=pieces.find(p=>isPreviewDress(p.i)),skirt=/\bskirt\b/i.test(find('bottom')?.i.name||'');
 const jacket=find('outerwear');
 let form=dress?'dress':skirt?'skirt':fittingPreference;
 const controls=document.createElement('div');controls.className='fit-select';board.append(controls);
 const stage=document.createElement('div');stage.className='fit-stage';board.append(stage);
 const gallery=document.createElement('div');gallery.className='fit-gallery';board.append(gallery);
 function paint(){
  const style=form==='dress'||form==='skirt'?form:jacket?(form==='blouse'?'blazer':'jacket'):form;
  const parts=[null,dress||find('top'),form==='dress'?null:find('bottom'),['jacket','blazer'].includes(style)?jacket:null,find('shoes')];
  const canvas=document.createElement('canvas');canvas.width=480;canvas.height=720;canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label','Studio color preview of '+parts.filter(Boolean).map(p=>p.i.name).join(', '));
  stage.replaceChildren(canvas);
  controls.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.value===form));
  gallery.replaceChildren();
  pieces.forEach(p=>{
   const el=document.createElement('figure'),photo=new Image(),label=document.createElement('figcaption');
   photo.src=p.i.photo;photo.alt=p.i.name;
   label.textContent=p.i.name+(parts.includes(p)?'':' · photo only');
   el.append(photo,label);gallery.append(el);
  });
  const missing=[!parts[1]&&'top',!parts[2]&&form!=='dress'&&'trousers',!parts[4]&&'shoes'].filter(Boolean);
  note.textContent='Studio approximation using your colors and fixed garment shapes. Patterns and fit may differ.'+(missing.length?' Neutral placeholders for '+missing.join(', ')+'.':'');
  renderFitting(canvas,style,parts).catch(()=>{if(canvas.isConnected)stage.textContent='Studio image unavailable. Try the Photos view.'});
 }
 if(!dress)for(const [key,name] of [['blouse','Women'],['shirt','Men'],...(skirt||find('bottom')?[['skirt','Skirt']]:[])]){
  const button=document.createElement('button');button.textContent=name;button.value=key;
  button.onclick=()=>{form=key;if(key!=='skirt'){fittingPreference=key;try{localStorage.setItem('cp-form',key)}catch{}}paint()};
  controls.append(button);
 }
 paint();
}
