'use strict';
// One garment at a time. Coordinates refer to the same 320px sample for
// the source photo, foreground mask and the color measurements.
importScripts('./refine-worker.js?v=54','./color-utils.js?v=61','./cut-worker.js?v=51');
importScripts('./garment-tags.js?v=65');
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
// The same fabric can cross several color bins in shadow. Only combine
// similar hues when the tones between them are present in the garment.
// A sharp split (e.g. black and navy panels) should remain two colors.
function joinShades(groups){
 const chroma=g=>Math.hypot(g.lab[1],g.lab[2]);
 for(let i=0;i<groups.length;i++){
  const a=groups[i];
  for(let j=groups.length-1;j>i;j--){
   const b=groups[j],lo=Math.min(a.lab[0],b.lab[0]),hi=Math.max(a.lab[0],b.lab[0]);
   if(hi-lo>26)continue;
   const ca=chroma(a),cb=chroma(b);
   const similar=ca>4&&cb>4&&(a.lab[1]*b.lab[1]+a.lab[2]*b.lab[2])>.92*ca*cb;
   const muted=Math.max(ca,cb)<13&&Math.min(ca,cb)<8;
   if(!similar&&!muted)continue;
   const mid=(lo+hi)/2;
   if(hi-lo>5){
    const bridge=parts=>parts.reduce((n,p)=>n+(Math.abs(p.lab[0]-mid)<(hi-lo)*.25?p.n:0),0);
    if(bridge(a.parts)+bridge(b.parts)<Math.min(a.n,b.n)*.18)continue;
   }else if(Math.hypot(a.lab[1]-b.lab[1],a.lab[2]-b.lab[2])>8)continue;
   a.n+=b.n;
   for(let k=0;k<3;k++)a.sum[k]+=b.sum[k];
   a.parts.push(...b.parts);
   a.lab=colorLab(...a.sum.map(x=>x/a.n));
   groups.splice(j,1);
  }
 }
 groups.sort((a,b)=>b.n-a.n);
}
// Compare shadows with the better lit midtones. A blue reflection can
// dominate a black knit in mixed light. Actual navy retains a blue hue
// even in its darker folds. Return a measured shadow color in this case.
function fabricTone(group,background){
 const {parts,n}=group;
 parts.sort((a,b)=>a.lab[0]-b.lab[0]);
 function interval(low,high){
  const sum=[0,0,0];
  let position=0;
  for(const p of parts){
   const portion=Math.min(position+p.n,n*high)-Math.max(position,n*low);
   if(portion>0)for(let c=0;c<3;c++)sum[c]+=p.rgb[c]*portion;
   position+=p.n;
   if(position>=n*high)break;
  }
  return sum.map(x=>x/(n*(high-low)));
 }
 const shadow=interval(.08,.28),lit=interval(.64,.84);
 const span=rgb=>Math.max(...rgb)-Math.min(...rgb);
 const blue=rgb=>rgb[2]-rgb[0];
 if(Math.max(...shadow)<36&&span(shadow)<6&&lit[1]<58&&blue(lit)>10&&blue(lit)<40&&
    blue(lit)-blue(shadow)>9&&lit[2]<86)return shadow;
 const middle=interval(.32,.88);
 // Lift a pale garment only when the scene is also dim, the lightest
 // fabric is close to white and both warm and cool casts are present.
 if(background>0&&background<173&&Math.min(...middle)>145&&span(middle)<19){
  const bright=interval(.93,.99);
  if(Math.min(...bright)>188&&Math.min(...bright)<214&&Math.max(...bright)>215&&blue(shadow)<-6&&blue(bright)>6){
   const neutral=(bright[0]+bright[1]+bright[2])/3;
   return bright.map(c=>Math.min(244,(neutral*.75+c*.25)*1.09));
  }
 }
 return middle;
}

function paletteOf(pixels,mask){
 const bins=new Map();
 let ambient=0,outside=0,brightArea=0;
 let total=0;
 for(let p=0;p<AREA;p++){
  if(pixels[4*p+3]<160)continue;
  if(!mask[p]){
   const light=(pixels[4*p]+2*pixels[4*p+1]+pixels[4*p+2])/4;
   ambient+=light;
   if(light>185)brightArea++;
   outside++;
   continue;
  }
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
  const part={n,lab,rgb:sum.map(x=>x/n)};
  if(!best){groups.push({n,sum,lab,parts:[part]});continue}
  best.parts.push(part);
  best.n+=n;
  for(let i=0;i<3;i++)best.sum[i]+=sum[i];
  best.lab=colorLab(...best.sum.map(v=>v/best.n));
 }
 groups.sort((a,b)=>b.n-a.n);
 joinShades(groups);
 const keep=groups.filter(g=>g.n/total>=.05).slice(0,4);
 // Count only measured garment pixels. Reserve a share for smaller colors.
 let running=0;
 return keep.map(g=>{
  const start=Math.round(100*running/total);
  running+=g.n;
  const color='#'+fabricTone(g,outside>AREA*.06&&brightArea<outside*.09?ambient/outside:0).map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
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
// A second item near the edge can change both the bounding box and the
// palette. Only remove disconnected specks if one piece dominates.
function mainPiece(mask){
 const queue=new Int32Array(AREA),seen=new Uint8Array(AREA);
 let n=0,best=0,first=0,other=0;
 for(let i=0;i<AREA;i++){
  if(!mask[i]||seen[i])continue;
  const start=n;queue[n++]=i;seen[i]=1;
  for(let p=start;p<n;p++){
   const j=queue[p];
   for(const k of [j-SIDE,j+SIDE,j-1,j+1]){
    if(!mask[k]||seen[k]||Math.abs(j%SIDE-k%SIDE)>1)continue;
    queue[n++]=k;seen[k]=1;
   }
  }
  const size=n-start;
  if(size>best){other=best;first=start;best=size}
  else other=Math.max(other,size);
 }
 if(best===n||best<n*.84||other>best*.12)return mask;
 seen.fill(0);
 for(let p=first;p<first+best;p++)seen[queue[p]]=1;
 return seen;
}
// Read a garment outline from four directions before interpreting the hem.
// Look for a narrow, centered neck, shoulders, torso and two long sides.
function topShape(mask,w,h){
 const b=fabricBounds(mask);
 const candidates=[];
 for(let turn=0;turn<4;turn++){
  const at=(x,y)=>{
   let u=turn===0?x:turn===1?1-y:turn===2?1-x:y;
   let v=turn===0?y:turn===1?x:turn===2?1-y:1-x;
   return (b.y+Math.min(b.h-1,Math.floor(v*b.h)))*SIDE+b.x+Math.min(b.w-1,Math.floor(u*b.w));
  };
  const ratio=turn%2?b.h*h/(b.w*w):b.w*w/(b.h*h);
  if(ratio<.7||ratio>1.75)continue;
  const band=(x0,x1,y0,y1)=>{
   let sum=0;
   for(let y=0;y<12;y++)for(let x=0;x<12;x++)
    sum+=mask[at(x0+(x+.5)/12*(x1-x0),y0+(y+.5)/12*(y1-y0))];
   return sum/144;
  };
  const sides=(x0,x1,y0,y1)=>[band(x0,x1,y0,y1),band(1-x1,1-x0,y0,y1)];
  const neck=band(.42,.58,.02,.16),corners=Math.max(...sides(.01,.28,0,.14));
  const mid=band(.33,.67,.23,.84);
  const shoulder=Math.min(...sides(.17,.32,.22,.42));
  // One cuff is often missed against a similarly colored surface.
  const leftRight=sides(.035,.15,.57,.83);
  const sleeves=.68*Math.min(...leftRight)+.32*Math.max(...leftRight);
  const hem=band(.32,.68,.79,.92);
  let splits=0;
  for(let yi=0;yi<20;yi++){
   const y=.42+yi*.026;
   for(const sign of [-1,1]){
    let run=0,gap=0;
    for(let x=.47;x>.19;x-=.01){
     if(mask[at(.5+sign*x,y)])run++;
     else if(run>=4)gap++;
    }
    if(gap>=2)splits++;
   }
  }
  const score=neck-corners+shoulder+sleeves+mid+hem*.5+Math.min(.4,splits*.03);
  candidates.push({score,turn,at,neck,corners,mid,shoulder,sleeves,hem,splits});
 }
 return candidates.sort((a,b)=>b.score-a.score)[0];
}
// The square model input has no orientation metadata. Only turn it if a
// clear garment outline supports that direction. Never rotate a saved photo.
function alignTop(pixels,mask,width,height){
 const shape=topShape(mask,width,height);
 // A skirt can also flare out below a narrow waist. Without visible gaps
 // between the cuffs and body, require broad shoulders and sides together.
 const sides=shape&&(shape.splits>=3
  ? shape.sleeves>.47||shape.sleeves>.35&&shape.neck>.8
  : shape.sleeves>.82&&shape.shoulder>.85);
 const long=!!(sides&&shape.score>3.85&&shape.mid>.86&&shape.shoulder>.6&&shape.hem>.55);
 const turn=long?shape.turn:0;
 if(!turn)return {pixels,mask,width,height,shape,long};
 const upright=new Uint8ClampedArray(pixels.length),alpha=new Uint8Array(AREA);
 const from=new Uint32Array(pixels.buffer,pixels.byteOffset,AREA),to=new Uint32Array(upright.buffer);
 for(let y=0;y<SIDE;y++)for(let x=0;x<SIDE;x++){
  const p=y*SIDE+x,q=turn===1?x*SIDE+SIDE-1-y:turn===2?AREA-1-p:(SIDE-1-x)*SIDE+y;
  to[p]=from[q];alpha[p]=mask[q];
 }
 return {pixels:upright,mask:alpha,width:turn%2?height:width,height:turn%2?width:height,shape,long};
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
 selection.alpha=mainPiece(selection.alpha);
 const fabric=fabricInterior(pixels,selection.alpha,flat?.backdrop);
 const palette=paletteOf(balanceLight(pixels,fabric),fabric);
 self.postMessage({stage:'model',partial:{palette,method}});
 const top=alignTop(pixels,selection.alpha,width,height);
 if(top.shape&&top.shape.score>3.35)top.front=frontDetails(pixels,top.shape.at);
 const tags=await labelGarment(top.pixels,top.mask,top.width,top.height,top);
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
