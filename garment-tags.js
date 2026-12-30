'use strict';
importScripts('./garment-labels.js?v=55','./garment-category.js?v=59');
// Compare each image embedding with the local text vectors. These are
// similarities, not probabilities. A narrow lead is flagged in the editor.
let visionSession;
// GitHub uploads may place the same model folder alongside vendor.
// Resolve against the worker URL so Pages subdirectories work as well.
async function openGarmentModel(){
 let failure;
 for(const path of ['./garment-1/image.onnx','./vendor/garment-1/image.onnx']){
  try{
   const response=await fetch(new URL(path,self.location.href),{mode:'same-origin'});
   if(!response.ok||response.headers.get('content-type')?.includes('text/html'))continue;
   const bytes=new Uint8Array(await response.arrayBuffer());
   if(bytes.byteLength!==8957138)continue; // Pinned TinyCLIP image graph.
   return await self.ort.InferenceSession.create(bytes,{executionProviders:['wasm']});
  }catch(error){failure=error}
 }
 throw failure||new Error('The garment model is missing or incomplete.');
}
const prototypes=Object.fromEntries(Object.entries(garmentLabels).map(([group,entries])=>[
 group,Object.entries(entries).map(([label,encoded])=>{
  const vector=new Int8Array(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)).buffer);
  return {label,vector,norm:Math.hypot(...vector)};
 })
]));
function nearest(group,features,prior={}){
 return prototypes[group].map(({label,vector,norm})=>{
  let dot=0;
  for(let i=0;i<512;i++)dot+=features[i]*vector[i];
  const similarity=dot/norm;
  return {label,similarity,rank:similarity+(prior[label]||0)};
 }).sort((a,b)=>b.rank-a.rank);
}
function fabricBounds(mask){
 let x0=SIDE,y0=SIDE,x1=0,y1=0;
 for(let i=0;i<AREA;i++)if(mask[i]){
  const x=i%SIDE,y=(i/SIDE)|0;
  x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1);
 }
 return {x:x0,y:y0,w:x1-x0+1,h:y1-y0+1};
}
function imageTensor(pixels,mask,box,width,height){
 const side=224,area=side*side,values=new Float32Array(3*area);
 const mean=[.48145466,.4578275,.40821073],std=[.26862954,.26130258,.27577711];
 const scale=212/Math.max(box.w*width,box.h*height);
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const u=Math.floor((x-111.5)/(scale*width)+box.w/2);
  const v=Math.floor((y-111.5)/(scale*height)+box.h/2);
  const p=box.x+u+(box.y+v)*SIDE;
  const inside=u>=0&&u<box.w&&v>=0&&v<box.h&&mask[p];
  for(let c=0;c<3;c++){
   const byte=inside?pixels[4*p+c]:244;
   values[c*area+y*side+x]=(byte/255-mean[c])/std[c];
  }
 }
 return new self.ort.Tensor('float32',values,[1,3,side,side]);
}
// The independent full-frame pass retains sleeve lengths and hems that
// may be missing from the cutout. Use it only for supported category groups.
// These scores are relative evidence and are never presented as probabilities.
const families={
 dress:['Dress','Gown','Jumpsuit'],hat:['Hat'],
 longsleeve:['Sweater','Sweatshirt','Hoodie','Blouse','Shirt','T-shirt'],
 outwear:['Jacket','Coat','Blazer','Puffer','Cardigan','Vest'],
 pants:['Trousers','Jeans','Joggers','Leggings'],shirt:['Shirt','Blouse','Polo'],
 shoes:['Sneakers','Boots','Heels','Sandals','Loafers','Flats'],
 shorts:['Shorts'],skirt:['Skirt'],'t-shirt':['T-shirt','Tank top','Polo']
};
const categoryRows=Object.entries(garmentCategoryWeights).map(([key,[scale,bias,bytes]])=>({
 key,scale,bias,weights:new Int8Array(Uint8Array.from(atob(bytes),v=>v.charCodeAt(0)).buffer)
}));
async function frameCategory(pixels){
 const side=224,n=side*side,values=new Float32Array(3*n);
 const mean=[.48145466,.4578275,.40821073],std=[.26862954,.26130258,.27577711];
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const p=4*(Math.floor((y+.5)*SIDE/side)*SIDE+Math.floor((x+.5)*SIDE/side));
  for(let c=0;c<3;c++){
   const byte=pixels[p+3]<128?244:pixels[p+c];
   values[c*n+y*side+x]=(byte/255-mean[c])/std[c];
  }
 }
 let input,outputs;
 try{
  input=new self.ort.Tensor('float32',values,[1,3,side,side]);
  outputs=await visionSession.run({pixel_values:input});
  const features=outputs.image_embeds.data;
  const ranking=categoryRows.map(({key,scale,bias,weights})=>{
   let dot=0;
   for(let i=0;i<512;i++)dot+=weights[i]*features[i];
   return {key,value:bias+scale*dot};
  }).sort((a,b)=>b.value-a.value);
  // Normalize the new softmax layer only to compare candidates internally.
  // These values are not calibrated confidence estimates.
  const [best,next]=ranking;
  const sum=ranking.reduce((n,r)=>n+Math.exp(r.value-best.value),0);
  // Reuse this pass before disposing the tensor. Full sleeves, cuffs and
  // hems can be more informative than an imperfectly isolated silhouette.
  const fullTypes=best.key==='longsleeve'?nearest('type',features):null;
  return {group:best.key,second:next.key,score:1/sum,lead:(1-Math.exp(next.value-best.value))/sum,fullTypes};
 }finally{
  input?.dispose();if(outputs)for(const t of Object.values(outputs))t.dispose();
 }
}
const clearGroup=frame=>frame?.score>=.55&&frame.lead>=.25;
// Look for repeated, aligned fasteners on the torso. A few spots at the
// neckline of a pullover are not enough. Compare local contrast rather
// than the color of the knit, button or background.
function frontDetails(pixels,at){
 const light=(x,y)=>{
  const i=4*at(x/200,y/200);
  return (pixels[i]+2*pixels[i+1]+pixels[i+2])/4;
 };
 const peaks=[],sides=[[0,1],[1,0],[0,-1],[-1,0],[.7,.7],[.7,-.7],[-.7,-.7],[-.7,.7]];
 let textured=0,seen=0;
 const seam=new Float32Array(65);
 for(let y=45;y<=190;y++)for(let x=68;x<=132;x++){
  const c=light(x,y),left=light(x-1,y),right=light(x+1,y),up=light(x,y-1),down=light(x,y+1);
  if(y<165){
   seen++;
   if(Math.abs(2*c-left-right)+Math.abs(2*c-up-down)>12)textured++;
   seam[x-68]+=Math.min(35,Math.abs(light(x-2,y)-light(x+2,y)));
  }
  const center=(c+left+right+up+down)/5;
  let high=0,low=0,total=0;
  for(const [dx,dy] of sides){
   const diff=center-(light(x+dx*4,y+dy*4)+light(x+dx*5.2,y+dy*5.2))/2;
   high+=diff>28;low+=diff< -28;total+=diff;
  }
  if(high>=7||low>=7)peaks.push({x,y,contrast:Math.abs(total),sign:Math.sign(total)});
 }
 const dots=[];
 for(const p of peaks.sort((a,b)=>b.contrast-a.contrast)){
  if(!dots.some(q=>Math.hypot(q.x-p.x,q.y-p.y)<11))dots.push(p);
  if(dots.length>=24)break;
 }
 let buttons=false;
 for(const a of dots)for(const b of dots){
  if(a.y>95||b.y<130||b.y-a.y<56||Math.abs(b.x-a.x)>(b.y-a.y)*.22)continue;
  const slope=(b.x-a.x)/(b.y-a.y);
  const line=dots.filter(p=>p.y>=a.y&&p.y<=b.y&&Math.abs(p.x-a.x-(p.y-a.y)*slope)<4).sort((a,b)=>a.y-b.y);
  if(dots.length>13||line.length<3)continue;
  // Allow a single obscured button when three strong marks have the
  // same polarity and occupy a regular line.
  if(line.length===3){
   if(line.some(p=>p.sign!==a.sign||p.contrast<320))continue;
   const step=(b.y-a.y)/3,offset=line[1].y-a.y;
   if(step>=23&&step<=42&&Math.min(Math.abs(offset-step),Math.abs(offset-2*step))<step*.14)buttons=true;
  }
  const pitch=(b.y-a.y)/(line.length-1);
  if(pitch<20||pitch>44)continue;
  if(line.every((p,i)=>Math.abs(p.y-(a.y+i*pitch))<pitch*.25))buttons=true;
 }
 seam.sort();
 return {buttons,marks:dots.filter(p=>p.y>90).length,texture:textured/seen,opening:seam[64]>Math.max(1700,seam[32]*2)};
}
function longSleeveChoice(types,frame,first,top){
 const {shape,long}=top;
 if(!shape||!frame)return null;
 const find=label=>types.find(t=>t.label===label);
 const knit=find('Sweater');
 const familySupport=frame.group==='longsleeve'||frame.second==='longsleeve';
 const weak=(frame.group==='longsleeve'&&frame.score<.6||frame.score<.32)&&
   shape.score>3.35&&shape.mid>.9&&shape.shoulder>.8&&shape.hem>.8&&shape.sleeves>.6;
 if(!long&&!weak)return null;
 if(!knit||knit.similarity<.3||types[0].rank-knit.rank>.05)return null;
 const {buttons,texture,opening,marks}=top.front;
 const options=(label,peers)=>({pick:find(label),alternatives:peers});
 if(buttons&&long){
  if(frame.group==='shirt'||first.label==='Shirt')return null;
  if(opening||texture<.48)
   return options('Jacket',['Cardigan','Shirt']);
  return options('Cardigan',['Jacket','Sweater']);
 }
 if(opening&&frame.group==='outwear'&&frame.score>.5)return null;
 // An incomplete outline should at most break a close tie for textured fabric.
 if(!long){
  if(texture<.50||!['Blouse','Coat','Sweater'].includes(first.label)||types[0].rank-knit.rank>.035)return null;
  return options('Sweater',['Sweatshirt','Blouse']);
 }
 // Pale sleeves can blend into the torso. A few visible gaps can
 // break a close tie when the neckline and dense texture agree.
 const knitOutline=shape.splits>=3&&shape.score>4.1&&shape.neck>.7&&
   shape.sleeves>.7&&texture>.6&&!opening&&types[0].rank-knit.rank<.02;
 if(!familySupport&&frame.score>.6&&shape.splits<5&&!knitOutline)return null;
 if(['Hoodie','Sweatshirt','Cardigan','Blazer','Coat','Puffer','Shirt','Polo'].includes(first.label))return null;
 if(frame.group==='outwear'&&first.label==='Jacket'){
  if(frame.score>.8||texture<.5&&marks>=2)return options('Jacket',['Cardigan','Sweater']);
 }
 if(shape.splits<5&&texture<.46)return null;
 const margin=shape.splits>=8&&!opening&&marks<2 ? .045 : .035;
 if(types[0].rank-knit.rank>margin)return null;
 if(first.label==='Sweater'&&clearGroup(frame)&&frame.group==='longsleeve')return null;
 const peers=types.filter(t=>['Sweatshirt','Hoodie','Blouse','Shirt','Jacket','Cardigan'].includes(t.label));
 return options('Sweater',peers.slice(0,2).map(t=>t.label));
}

function chooseType(types,frame,tee){
 const initial=types[0];
 if(!frame)return initial;
 const known=Object.values(families).some(labels=>labels.includes(initial.label));
 // Do not force out-of-scope accessories into one of the ten trained classes.
 if(!known&&frame.score<.74)return initial;
 if(tee&&initial.label==='T-shirt'&&frame.score<.75)return initial;
 if(frame.score<.29)return initial;
 const group=families[frame.group];
 const pick=types.find(t=>group.includes(t.label));
 if(!pick)return initial;
 // Resolve close calls between long-sleeved tops with the original frame.
 // Require a clear group, two plausible candidates and a stronger margin
 // in the second view. Neither view gets a fixed preference for knitwear.
 if(frame.fullTypes&&clearGroup(frame)&&!tee){
  const full=frame.fullTypes.find(t=>group.includes(t.label));
  const rival=types.find(t=>t.label===full?.label);
  const same=frame.fullTypes.find(t=>t.label===pick.label);
  if(rival&&rival!==pick&&same&&pick.rank-rival.rank<=.018){
   const gain=full.similarity-same.similarity;
   if(gain>=.01&&gain>pick.rank-rival.rank+.003)return rival;
  }
 }
 // Prefer broad labels when there is little evidence for a specific cut.
 if(frame.group==='shoes'&&(pick.similarity<.33||pick.rank-types.find(t=>t!==pick&&group.includes(t.label)).rank<.012))
  return {...pick,label:'Shoes'};
 if(frame.group==='dress'&&frame.score>.55&&pick.label!=='Dress'&&pick.similarity<.34)
  return types.find(t=>t.label==='Dress');
 if(frame.group==='t-shirt'&&tee)return types.find(t=>t.label==='T-shirt');
 return pick;
}
function reviewTypes(first,types,frame){
 const next=types.find(t=>t!==first&&t.label!==first.label&&t.label!=='other');
 const uncertain=first.similarity<.34||!frame||frame.lead<.27||
  (first!==types[0]&&frame.score<.8)||first.rank-next.rank<.012;
 if(!uncertain)return {uncertain:false,alternatives:[]};
 // If the group is clear, offer corrections within it. A distant second
 // group (e.g. a skirt for a long-sleeved top) is not a useful shortcut.
 if(clearGroup(frame)&&families[frame.group].includes(first.label)){
  const peers=types.filter(t=>t.label!==first.label&&families[frame.group].includes(t.label));
  if(peers.length)return {uncertain:true,alternatives:peers.slice(0,2)
   .filter((t,i)=>i===0||first.rank-t.rank<=.03).map(t=>t.label)};
 }
 const related=key=>key&&types.find(t=>families[key].includes(t.label))?.label;
 const choices=[related(frame?.group),related(frame?.second),next?.label,types[0].label];
 const alternatives=[...new Set(choices)].filter(x=>x&&x!==first.label&&x!=='other').slice(0,2);
 return {uncertain:true,alternatives};
}
// Check for repeated, aligned contrast changes across the middle of the
// fabric. A zipper or two cuffs alone should not qualify as stripes.
function textile(pixels,mask,b,texture){
 function scan(across){
  const counts=new Uint16Array(64),seen=new Uint16Array(64);
  let hits=0,samples=0,lines=0;
  for(let r=0;r<36;r++){
   let previous=-1,edges=0,last=-5;
   for(let c=0;c<64;c++){
    const along=.16+.68*c/64,cross=.24+.52*r/36;
    const x=b.x+Math.floor(b.w*(across?along:cross));
    const y=b.y+Math.floor(b.h*(across?cross:along));
    const i=x+y*SIDE;
    if(!mask[i]){previous=-1;continue}
    if(previous>=0){
     seen[c]++;samples++;
     const d=Math.hypot(pixels[4*i]-pixels[4*previous],pixels[4*i+1]-pixels[4*previous+1],pixels[4*i+2]-pixels[4*previous+2]);
     if(d>82&&c-last>1){counts[c]++;hits++;edges++;last=c}
    }
    previous=i;
   }
   if(edges>=4)lines++;
  }
  // Slanted fabric shifts an edge by a sample or two. Count a local
  // peak once and require support along several different scan lines.
  let aligned=0,lastPeak=-4;
  for(let i=1;i<counts.length-1;i++){
   if(i-lastPeak<3||counts[i]<counts[i-1]||counts[i]<counts[i+1])continue;
   const center=counts[i],near=center+counts[i-1]+counts[i+1];
   if(center>=10&&center/seen[i]>.42||center>=6&&near>=21&&near/seen[i]>.64){
    aligned++;lastPeak=i;
   }
  }
  return {repeated:aligned>=4&&lines>=14,density:hits/Math.max(1,samples)};
 }
 const a=scan(true),b2=scan(false);
 if(a.repeated&&b2.repeated)return 'checked';
 if(a.repeated||b2.repeated)return 'striped';
 const density=(a.density+b2.density)/2;
 if(density>.085)return 'printed';
 if(texture&&texture[0].label!=='solid'&&texture[0].rank-texture[1].rank>.009&&density>.018)return texture[0].label;
 if(texture&&texture[0].label==='solid'&&texture[0].rank-texture[1].rank>.018)return 'solid';
 return density<.05?'solid':'Not set';
}
async function labelGarment(pixels,mask,width,height,top){
 const box=fabricBounds(mask),ratio=box.w*width/(box.h*height);
 if(box.w<14||box.h<14)return null;
 let input,outputs;
 try{
  if(!self.ort)return null;
  visionSession ||= await openGarmentModel();
  self.postMessage({stage:'tags'});
  input=imageTensor(pixels,mask,box,width,height);
  outputs=await visionSession.run({pixel_values:input});
  const features=outputs.image_embeds.data;
  if(features.length!==512||!features.every(Number.isFinite))return null;
  // Prefer trousers only when the lower portion has two separate legs.
  const at=(x,y)=>mask[(box.y+Math.floor(y*box.h))*SIDE+box.x+Math.floor(x*box.w)];
  let gap=0;
  for(let y=.57;y<.95;y+=.04)if(!at(.5,y)&&at(.25,y)&&at(.75,y))gap++;
  const prior={};
  if(gap>=5&&ratio<.87)for(const label of ['Jeans','Trousers','Leggings','Joggers'])prior[label]=.024;
  if(ratio>.76&&ratio<1.55&&gap<3){
   for(const label of ['Sweater','T-shirt','Shirt','Blouse','Jacket','Blazer','Sweatshirt','Hoodie'])prior[label]=.01;
  }
  // Compare the shoulder and hem spans. A broad upper sleeve with
  // a narrower straight body is strong evidence for a short-sleeved tee.
  function span(y){
   let lo=1,hi=0;
   for(let x=.02;x<=.98;x+=.02)if(at(x,y)){lo=Math.min(x,lo);hi=Math.max(x,hi)}
   return Math.max(0,hi-lo);
  }
  const shoulder=span(.28),hem=span(.78);
  const tee=shoulder>.73&&hem>.27&&hem<shoulder*.72&&ratio>.75&&ratio<1.5;
  if(tee)prior['T-shirt']=.047;
  if(hem>.78&&ratio>.74&&ratio<1.28&&gap<2){
   prior.Sweater=(prior.Sweater||0)+.012;
   prior.Sweatshirt=(prior.Sweatshirt||0)+.01;
  }
  const types=nearest('type',features,prior);
  const frame=await frameCategory(pixels).catch(()=>null);
  const guess=chooseType(types,frame,tee);
  const detail=longSleeveChoice(types,frame,guess,top);
  const first=detail?.pick||guess;
  if(first.label==='other'||first.similarity<.29&&!(frame?.score>.38&&(first.label==='Shoes'||families[frame.group].includes(first.label)))){
   const pattern=textile(pixels,mask,box,null);
   return {type:null,pattern,style:'Not set',uncertain:true};
  }
  const type=first.label;
  const bias={};
  // Garment categories give a small tie-breaker for style, which can be
  // ambiguous from a single photograph.
  if(['Jeans','T-shirt','Shorts','Sweatshirt','Sweater','Sandals'].includes(type))bias.casual=.035;
  if(['Joggers','Leggings','Sneakers'].includes(type))bias.sporty=.025;
  if(['Blazer','Shirt','Blouse','Trousers','Loafers','Polo','Cardigan'].includes(type))bias['smart casual']=.021;
  if(['Gown','Heels'].includes(type))bias.formal=.021;
  if(type==='Hoodie')bias.streetwear=.021;
  const styles=nearest('style',features,bias);
  const pattern=textile(pixels,mask,box,nearest('texture',features));
  const style=styles[0].rank-styles[1].rank<.002?'Not set':styles[0].label;
  const review=detail?{uncertain:true,alternatives:detail.alternatives}:reviewTypes(first,types,frame);
  return {type,pattern,style,...review};
 }catch(e){
  console.warn('Local garment tags unavailable',e.message);
  return null;
 }finally{
  input?.dispose();if(outputs)for(const t of Object.values(outputs))t.dispose();
 }
}
