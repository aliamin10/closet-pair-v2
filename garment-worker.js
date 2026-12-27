'use strict';
// One garment at a time. Coordinates refer to the same 320px sample for
// the source photo, foreground mask and the color measurements.
importScripts('./refine-worker.js?v=54','./color-utils.js?v=61','./cut-worker.js?v=51');
importScripts('./garment-tags.js?v=59');
const SIDE=320, AREA=SIDE*SIDE;

function foreground(pixels,mask){
 const alpha=new Uint8Array(AREA);
 let count=0,edge=0;
 for(let p=0;p<AREA;p++){
  if(pixels[4*p+3]<160||(mask&&mask[p]<165))continue;
  alpha[p]=1;
  count++;
  if(p<SIDE||p>=AREA-SIDE||p%SIDE===0||p%SIDE===SIDE-1)edge++;
 }
 if(count<AREA*.012||count>AREA*.975||edge>SIDE*2.5)return null;
 // Erode the uncertain boundary so pale edge pixels do not tint a dark piece.
 const inner=alpha.slice();
 for(let p=SIDE;p<AREA-SIDE;p++)if(!alpha[p-1]||!alpha[p+1]||!alpha[p-SIDE]||!alpha[p+SIDE])inner[p]=0;
 return {alpha:inner,count};
}
// On a flat product backdrop, check for fabric lost inside the outline.
// Flood only from the outside, never remove similarly colored interior print.
function studioOutline(src){
 const mean=[0,0,0],sq=[0,0,0],queue=new Int32Array(AREA);
 let head=0,tail=0,transparent=0;
 const candidate=src.slice();
 for(let y=0;y<SIDE;y++)for(let x=0;x<SIDE;x++){
  if(x&&y&&x<SIDE-1&&y<SIDE-1)continue;
  const p=y*SIDE+x;
  queue[tail++]=p;
  if(src[p*4+3]<64)transparent++;
  candidate[p*4+3]=0;
  for(let c=0;c<3;c++){const v=src[p*4+c];mean[c]+=v;sq[c]+=v*v}
 }
 if(transparent===tail)return foreground(src);
 for(let c=0;c<3;c++){
  mean[c]/=tail;
  if(sq[c]/tail-mean[c]**2>9)return null;
 }
 while(head<tail){
  const p=queue[head++];
  for(const q of [p-1,p+1,p-SIDE,p+SIDE]){
   const k=q*4;
   if(!candidate[k+3])continue;
   if(Math.abs(src[k]-mean[0])+Math.abs(src[k+1]-mean[1])+Math.abs(src[k+2]-mean[2])>19)continue;
   queue[tail++]=q;candidate[k+3]=0;
  }
 }
 const result=foreground(candidate);
 if(result&&!transparent)result.backdrop=mean;
 return result;
}
// Only correct a mild warm/cool cast when all four edges agree on a
// light, nearly neutral background. Preserve the source photo and texture.
function balanceLight(pixels,mask){
 const sums=[0,0,0],squares=[0,0,0];
 let count=0;
 for(let i=0;i<SIDE;i+=3){
  for(const p of [i,AREA-1-i,i*SIDE,(i+1)*SIDE-1]){
   if(mask[p]||pixels[p*4+3]<245)continue;
   count++;
   for(let c=0;c<3;c++){
    const v=pixels[p*4+c];sums[c]+=v;squares[c]+=v*v;
   }
  }
 }
 if(count<360)return pixels;
 const mean=sums.map(v=>v/count);
 const [r,g,b]=mean,spread=Math.max(...mean)-Math.min(...mean);
 if(Math.min(...mean)<175||spread<7||spread>40||Math.abs(g-(r+b)/2)>8||
    mean.some((v,c)=>squares[c]/count-v*v>100))return pixels;
 const mid=(r+g+b)/3;
 const gain=mean.map(v=>Math.min(1.07,Math.max(.93,1+.75*(mid/v-1))));
 // A warm wall is not always warm lighting. If near-neutral patches
 // already look less tinted than the proposed correction, leave them alone.
 let seen=0,neutral=0,change=0;
 for(let p=0;p<AREA;p+=7)if(mask[p]){
  seen++;
  const r=pixels[4*p],g=pixels[4*p+1],b=pixels[4*p+2];
  const hi=Math.max(r,g,b),before=hi-Math.min(r,g,b);
  if(hi<40||before>hi*.06)continue;
  const rr=r*gain[0],gg=g*gain[1],bb=b*gain[2];
  change+=Math.max(rr,gg,bb)-Math.min(rr,gg,bb)-before;
  neutral++;
 }
 if(neutral>=seen*.15&&change>neutral)return pixels;
 const balanced=pixels.slice();
 for(let p=0;p<AREA;p++)if(mask[p]){
  for(let c=0;c<3;c++)balanced[4*p+c]*=gain[c];
 }
 return balanced;
}
function paletteOf(pixels,mask){
 const bins=new Map();
 let total=0;
 for(let p=0;p<AREA;p++){
  if(!mask[p]||pixels[4*p+3]<160)continue;
  const i=4*p,r=pixels[i],g=pixels[i+1],b=pixels[i+2];
  const key=((r>>3)<<10)|((g>>3)<<5)|(b>>3);
  let bin=bins.get(key);
  if(!bin){bin={n:0,sum:[0,0,0]};bins.set(key,bin)}
  bin.n++;bin.sum[0]+=r;bin.sum[1]+=g;bin.sum[2]+=b;total++;
 }
 if(total<350)return [];
 // The lightness dimension carries less weight than fabric hue. Merge
 // ordinary folds but keep large light/dark blocks and contrasting trims.
 const groups=[];
 for(const {n,sum} of [...bins.values()].sort((a,b)=>b.n-a.n)){
  const lab=colorLab(...sum.map(v=>v/n));
  let best=null,dist=14;
  for(const g of groups){
   const d=Math.hypot(.57*(lab[0]-g.lab[0]),lab[1]-g.lab[1],lab[2]-g.lab[2]);
   if(d<dist&&!distinctFabric(g.lab,lab)){dist=d;best=g}
  }
  if(!best){groups.push({n,sum,lab});continue}
  best.n+=n;
  for(let i=0;i<3;i++)best.sum[i]+=sum[i];
  best.lab=colorLab(...best.sum.map(v=>v/best.n));
 }
 groups.sort((a,b)=>b.n-a.n);
 const keep=groups.filter(g=>g.n/total>=.05).slice(0,4);
 // Count only measured garment pixels. Reserve a share for smaller colors.
 let running=0;
 return keep.map(g=>{
  const start=Math.round(100*running/total);
  running+=g.n;
  const color='#'+g.sum.map(v=>Math.round(v/g.n).toString(16).padStart(2,'0')).join('');
  return {color,percent:Math.round(100*running/total)-start};
 });
}
// A shadow can be included even by the first foreground mask. On a
// uniform light backdrop, test whether a shallow drop in all channels
// forms a border around a substantially different central piece.
// Never trim a solid pale garment, an internal panel or a small print.
function fabricInterior(src,alpha,backdrop){
 if(!backdrop||Math.min(...backdrop)<185)return alpha;
 const clean=alpha.slice(),[r,g,b]=backdrop;
 let x0=SIDE,x1=0,y0=SIDE,y1=0,cx0=SIDE,cx1=0,cy0=SIDE,cy1=0;
 let area=0,core=0,rim=0,shaded=0;
 for(let p=0;p<AREA;p++){
  if(!alpha[p])continue;
  const x=p%SIDE,y=Math.floor(p/SIDE),k=4*p;
  const dr=r-src[k],dg=g-src[k+1],db=b-src[k+2];
  const lo=Math.min(dr,dg,db),hi=Math.max(dr,dg,db);
  const shadow=lo>=-2&&hi<=42&&hi-lo<=8;
  const edge=!x||x===SIDE-1||!alpha[p-1]||!alpha[p+1]||!alpha[p-SIDE]||!alpha[p+SIDE];
  if(edge){rim++;if(shadow)shaded++}
  x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
  area++;
  if(shadow){clean[p]=0;continue}
  cx0=Math.min(cx0,x);cx1=Math.max(cx1,x);cy0=Math.min(cy0,y);cy1=Math.max(cy1,y);
  core++;
 }
 if(core<Math.max(350,area*.14)||core>area*.9||shaded<rim*.65)return alpha;
 const w=cx1-cx0+1,h=cy1-cy0+1;
 if(core<w*h*.35||Math.max(w/(x1-x0+1),h/(y1-y0+1))<.85)return alpha;
 return clean;
}
async function analyse({pixels,width,height,standardOnly}){
 let selection=null,method='standard';
 if(!standardOnly){
  try{
   const mask=await inferMask(pixels);
   selection=foreground(pixels,mask);
   if(selection)method='ai';
  }catch{method='offline'}
 }
 self.postMessage({stage:'colors'});
 const flat=studioOutline(pixels);
 if(flat&&selection){
  let overlap=0,inside=0;
  for(let p=0;p<AREA;p++)if(selection.alpha[p]){inside++;overlap+=flat.alpha[p]}
  if(overlap>inside*.85&&flat.count>selection.count*1.15&&flat.count<selection.count*4)selection=flat;
 }else if(flat)selection=flat;
 if(!selection){
  const copy={data:pixels.slice(),width:SIDE,height:SIDE};
  if(isolate(copy))selection=foreground(copy.data);
  else if(pixels.some((v,i)=>i%4===3&&v<128))selection=foreground(pixels);
 }
 if(!selection)return {palette:[],method:'uncertain'};
 const fabric=fabricInterior(pixels,selection.alpha,flat?.backdrop);
 const palette=paletteOf(balanceLight(pixels,fabric),fabric);
 self.postMessage({stage:'model',partial:{palette,method}});
 const tags=await labelGarment(pixels,selection.alpha,width,height);
 // Multiple saturated blocks can be a pattern without repeating stripes.
 const vivid=palette.filter(({color,percent})=>{
  const rgb=[1,3,5].map(n=>parseInt(color.slice(n,n+2),16));
  return percent>=10&&Math.max(...rgb)-Math.min(...rgb)>65;
 });
 if(tags&&tags.pattern==='solid'&&vivid.length>=3)tags.pattern='patterned';
 return {palette,method,tags};
}
self.onmessage=async({data})=>{
 try{self.postMessage({analysis:await analyse(data)})}
 catch{self.postMessage({analysis:{palette:[],method:'uncertain'}})}
};
