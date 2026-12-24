// Estimate distinct, area-weighted colors inside the reviewed clothing mask.
// Lab distance is used to separate hues while reducing small lighting variations.
function photoLabDistance(a,b) {
  const chroma=Math.min(a[0],b[0])<35?1.4:1;
  return Math.hypot((a[0]-b[0])*.72,(a[1]-b[1])*chroma,(a[2]-b[2])*chroma);
}
function extractPhotoPalette(pixels,mask,maxColors=8) {
  const {data,width:w,height:h}=pixels,bins=new Map();
  let total=0;
  for(let y=0;y<h;y+=3)for(let x=(y/3)%3;x<w;x+=3){
    const p=y*w+x,i=p*4;if(!mask[p]||data[i+3]<128)continue;
    const r=data[i],g=data[i+1],b=data[i+2],key=((r>>3)<<10)|((g>>3)<<5)|(b>>3);
    const bin=bins.get(key)||[0,0,0,0];bin[0]++;bin[1]+=r;bin[2]+=g;bin[3]+=b;bins.set(key,bin);total++;
  }
  if(!total)return [];
  const points=[...bins.values()].sort((a,b)=>b[0]-a[0]).slice(0,1600).map(([n,r,g,b])=>{
    const rgb=[r/n,g/n,b/n];return {n,rgb,lab:colorLab(...rgb)};
  });
  const centers=[points[0].lab.slice()];
  while(centers.length<maxColors){
    let best=null,rank=0;
    for(const p of points){
      if(p.n<Math.max(3,total*.003))continue;
      const d=Math.min(...centers.map(c=>photoLabDistance(c,p.lab)));
      const value=d*d*Math.sqrt(p.n);
      if((d>=11||d>=5&&centers.every(c=>Math.hypot(c[1],c[2])<3)!==(Math.hypot(p.lab[1],p.lab[2])<3))&&value>rank){rank=value;best=p}
    }
    if(!best)break;centers.push(best.lab.slice());
  }
  let groups=[];
  for(let pass=0;pass<9;pass++){
    groups=centers.map(()=>({n:0,lab:[0,0,0],rgb:[0,0,0]}));
    for(const p of points){
      let best=0,d=Infinity;
      centers.forEach((c,i)=>{const v=photoLabDistance(c,p.lab);if(v<d){d=v;best=i}});
      const g=groups[best];g.n+=p.n;
      for(let k=0;k<3;k++){g.lab[k]+=p.lab[k]*p.n;g.rgb[k]+=p.rgb[k]*p.n}
    }
    groups=groups.filter(g=>g.n);
    for(const g of groups)for(let k=0;k<3;k++){g.lab[k]/=g.n;g.rgb[k]/=g.n}
    for(let i=0;i<groups.length;i++)centers[i]=groups[i].lab.slice();
    centers.length=groups.length;
  }
  const hexOf=rgb=>'#'+rgb.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
  groups.sort((a,b)=>b.n-a.n);
  const merged=[];
  for(const g of groups){
    const close=merged.find(m=>{
      const a=hexOf(m.rgb),b=hexOf(g.rgb),f=family(a),k=family(b);
      const d=photoLabDistance(m.lab,g.lab);
      if(f!==k&&[f,k].includes('neutral'))return d<4;
      return d<11||(f===k&&f!=='neutral'&&distance(hsv(a)[0],hsv(b)[0])<12&&d<17);
    });
    if(!close){merged.push(g);continue}
    const n=close.n+g.n;
    close.rgb=close.rgb.map((v,k)=>(v*close.n+g.rgb[k]*g.n)/n);
    close.lab=colorLab(...close.rgb);close.n=n;
  }
  const kept=merged.sort((a,b)=>b.n-a.n).filter(g=>g.n>=Math.max(3,total*.004));
  const sum=kept.reduce((s,g)=>s+g.n,0);
  return kept.slice(0,maxColors).map(g=>({color:hexOf(g.rgb),weight:g.n/sum}));
}
// A small named reference set makes photo labels more descriptive.
const PHOTO_COLOR_NAMES=[
  ['dark blue','#143b83'],['khaki','#bcb484'],['ivory','#eee9d7'],['cream','#f4e8cc'],['beige','#d8c3a5'],['camel','#b58c59'],
  ['tan','#c3a783'],['brown','#70452f'],['chocolate brown','#493024'],['rust','#aa5837'],
  ['terracotta','#bf735b'],['mustard','#b18b34'],['gold','#d4a63e'],['yellow','#e5c238'],
  ['olive green','#727a45'],['sage green','#8a9b7e'],['forest green','#28523a'],
  ['dark green','#14251a'],['emerald green','#16835a'],['mint green','#9bc8ac'],
  ['teal','#267a78'],['turquoise','#42aeb4'],['sky blue','#83b4d5'],['denim blue','#567ca2'],
  ['navy blue','#243a5e'],['cobalt blue','#3259ad'],['lavender','#a697c9'],
  ['plum','#68436c'],['burgundy','#742d43'],['dusty rose','#bf8191'],['pink','#e59cb8'],
  ['red','#c53d3b'],['charcoal','#343434'],['gray','#777777'],['light gray','#c8c9c7'],
  ['black','#171717'],['white','#f8f8f4'],['off-white','#f2eee3']
];
function describePhotoColor(hex) {
  if(colorName(hex)==='tan'||colorName(hex)==='khaki')return colorName(hex);
  if(family(hex)==='green'&&hsv(hex)[2]<.23)return colorName(hex);
  const lab=colorLab(...rgb(hex));let best=null,dist=Infinity;
  for(const [name,c] of PHOTO_COLOR_NAMES){
    const cl=colorLab(...rgb(c));
    if(family(c)!==family(hex)&&!(family(c)==='neutral'&&family(hex)==='neutral'))continue;
    const d=photoLabDistance(lab,cl);
    if(d<dist){dist=d;best=name}
  }
  return dist<22?best:colorName(hex);
}

// Distinguish two sampled shades that share the same nearest color name.
function describePhotoPalette(colors) {
  const names=colors.map(describePhotoColor),out=names.slice();
  for(const name of new Set(names)){
    const group=names.map((n,i)=>n===name?i:-1).filter(i=>i>=0);
    if(group.length<2)continue;
    group.sort((a,b)=>colorLab(...rgb(colors[a]))[0]-colorLab(...rgb(colors[b]))[0]);
    group.forEach((i,n)=>{out[i]=(n===0?'darker ':n===group.length-1?'lighter ':'mid-tone ')+name});
  }
  return out;
}
