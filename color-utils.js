// Perceptual color grouping shared by wardrobe crops, photo checks and tap picking.
function colorLab(r,g,b) {
  const linear=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};
  r=linear(r);g=linear(g);b=linear(b);
  const f=v=>v>216/24389?Math.cbrt(v):(24389/27*v+16)/116;
  const x=f((.4124564*r+.3575761*g+.1804375*b)/.95047);
  const y=f(.2126729*r+.7151522*g+.072175*b);
  const z=f((.0193339*r+.119192*g+.9503041*b)/1.08883);
  return [116*y-16,500*(x-y),200*(y-z)];
}
function samplePalette(data,width,height,{mask=null,bounds=[0,0,1,1],limit=4,step=2,preferChroma=false}={}) {
  const bins=new Map(),x0=Math.floor(bounds[0]*width),y0=Math.floor(bounds[1]*height);
  const x1=Math.ceil(bounds[2]*width),y1=Math.ceil(bounds[3]*height);
  for(let y=y0;y<y1;y+=step)for(let x=x0;x<x1;x+=step){
    const p=y*width+x,i=p*4;if((mask&&!mask[p])||data[i+3]<128)continue;
    const r=data[i],g=data[i+1],b=data[i+2],size=Math.max(r,g,b)<96?8:16;
    const key=[size,Math.floor(r/size),Math.floor(g/size),Math.floor(b/size)].join(',');
    const bin=bins.get(key)||[0,0,0,0];bin[0]++;bin[1]+=r;bin[2]+=g;bin[3]+=b;bins.set(key,bin);
  }
  const ranked=[...bins.values()].sort((a,b)=>b[0]-a[0]);
  const total=ranked.reduce((n,b)=>n+b[0],0),clusters=[];
  for(const [count,r,g,b] of ranked.slice(0,128)){
    if(count<Math.max(1,total*.001))continue;
    const color=[r/count,g/count,b/count],hex='#'+color.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
    const group=family(hex),lab=colorLab(...color);
    const close=clusters.find(c=>c.group===group&&!distinctFabric(c.lab,lab)&&Math.hypot(...c.lab.map((v,i)=>v-lab[i]))<20);
    if(close){const sum=close.count+count;close.rgb=close.rgb.map((v,i)=>(v*close.count+color[i]*count)/sum);
      close.lab=colorLab(...close.rgb);close.count=sum}
    else clusters.push({count,rgb:color,lab,group});
  }
  clusters.sort((a,b)=>b.count-a.count);
  // A near-black shadow should not erase a similarly prevalent dyed fabric.
  if(preferChroma&&clusters[0]?.group==='neutral'&&Math.max(...clusters[0].rgb)<57){
    const chrom=clusters.find(c=>c.group!=='neutral'&&c.count>=clusters[0].count*.65);
    if(chrom)clusters.splice(0,0,...clusters.splice(clusters.indexOf(chrom),1));
  }
  return clusters.filter(c=>c.count>=Math.max(1,total*.035)).slice(0,limit)
    .map(c=>'#'+c.rgb.map(v=>Math.round(v).toString(16).padStart(2,'0')).join(''));
}

// Keep dark dyes apart from neutrals even when their lightness is similar.
// Compare chromatic axes separately so a fold in one fabric can still merge.
function distinctFabric(a,b){
  const ac=Math.hypot(a[1],a[2]),bc=Math.hypot(b[1],b[2]);
  const delta=Math.hypot(a[1]-b[1],a[2]-b[2]);
  if(Math.min(ac,bc)<3&&Math.max(ac,bc)>=5.5&&delta>=5)return true;
  return Math.min(ac,bc)>=4&&delta>=7&&a[1]*b[1]+a[2]*b[2]<.48*ac*bc;
}

// Use a local median near the tap to ignore isolated specks. Keep just
// nearby pixels of that shade so a seam cannot pull in a nearby wall.
function fabricSpot(data){
  const center=4*(4*9+4);
  if(data[center+3]<160)return null;
  const seed=[0,1,2].map(k=>{
    const values=[];
    for(let y=3;y<=5;y++)for(let x=3;x<=5;x++){
      const i=4*(y*9+x);
      if(data[i+3]>=160)values.push(data[i+k]);
    }
    return values.sort((a,b)=>a-b)[values.length>>1];
  });
  const lab=colorLab(...seed),sum=[0,0,0];
  let total=0;
  for(let p=0;p<81;p++){
    const i=4*p;
    if(data[i+3]<160)continue;
    const l=colorLab(data[i],data[i+1],data[i+2]);
    const d=Math.hypot(l[0]-lab[0],l[1]-lab[1],l[2]-lab[2]);
    if(d>15||distinctFabric(l,lab))continue;
    const x=p%9-4,y=Math.floor(p/9)-4;
    const weight=1/(1+(x*x+y*y)/6+(d*d)/64);
    total+=weight;
    for(let k=0;k<3;k++)sum[k]+=weight*data[i+k];
  }
  const mean=total?sum.map(v=>v/total):seed;
  return '#'+mean.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
}

// Highlight only the surroundings. The selected fabric stays true to the
// unmodified photo used for sampling. Never write back into the source.
function highlightClothes(ctx,mask){
  const {width,height}=ctx.canvas,im=ctx.getImageData(0,0,width,height),d=im.data;
  for(let p=0;p<mask.length;p++){
    if(mask[p])continue;
    const border=(p%width>0&&mask[p-1])||(p%width<width-1&&mask[p+1])||mask[p-width]||mask[p+width];
    for(let k=0;k<3;k++)d[4*p+k]=border?245:d[4*p+k]*.48;
  }
  ctx.putImageData(im,0,0);
}
