// Estimate each edge's backdrop from nearby border samples, then remove only
// connected pixels. A conservative rejection leaves the original available.
function isolate(pixels){
 const original=pixels.data.slice();
 const {data:d,width:w,height:h}=pixels;
 // Do not erode a cutout again when an already transparent item is reused.
 const transparent=[0,w-1,(h-1)*w,w*h-1].every(p=>d[4*p+3]<64);
 let box=connectedCutout(pixels);
 if(box&&isWhole(pixels,box)){
  if(!transparent){
   trimStudioShadow(pixels,original);
   smoothContour(pixels,original);
   refineEdges(pixels);
   // Re-measure after trimming and discard detached shadow fragments.
   box=connectedCutout(pixels,true);
   if(!box||!isWhole(pixels,box)){pixels.data.set(original);return null}
  }
  return box;
 }
 pixels.data.set(original);
 if(transparent)return null;
 box=paleStudioCutout(pixels);
 if(!box||!isWhole(pixels,box)){pixels.data.set(original);return null}
 smoothContour(pixels,original);
 refineEdges(pixels);
 return connectedCutout(pixels,true);
}

// Feather the mask without mixing white background pixels into the fabric.
// Sample only opaque neighbors lying farther inside the garment.
function refineEdges({data:d,width:w,height:h}){
 const src=d.slice();
 for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
  const p=y*w+x,k=p*4;
  if(!src[k+3])continue;
  let count=0,dx=0,dy=0;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
   if(src[(p+j*w+i)*4+3]>128){count++;dx+=i;dy+=j}
  }
  if(count===9)continue;
  if(count<3){d[k+3]=0;continue}
  const nx=Math.sign(dx),ny=Math.sign(dy);
  const tx=x+nx*2,ty=y+ny*2;
  if(tx>=0&&tx<w&&ty>=0&&ty<h){
   const inside=(ty*w+tx)*4;
   if(src[inside+3]===255){
    // Replace contaminated edge colors with fabric samples from just inside.
    // Leave the interior untouched, including stitching and printed details.
    const delta=src[k+1]-src[inside+1];
    const neutral=Math.abs(src[k]-src[k+2])<12;
    const blend=delta>12||neutral&&Math.abs(delta)>7?.90:.37;
    for(let c=0;c<3;c++)d[k+c]=Math.round((1-blend)*src[k+c]+blend*src[inside+c]);
   }
  }
  d[k+3]=Math.min(src[k+3],Math.round(255*Math.max(0,(count-3)/5)));
 }
}
// A cutout that ate into pale fabric is left as strips and specks. Real garments
// are mostly thick, so most of their pixels survive shaving a few off every edge.
function isWhole({data:d,width:w,height:h},box){
 const r=Math.min(Math.max(1,Math.floor(Math.min(box[2],box[3])/12)),Math.max(2,Math.round(Math.max(w,h)/110))),sum=new Int32Array((w+1)*(h+1));
 for(let y=0;y<h;y++)for(let x=0;x<w;x++)
  sum[(y+1)*(w+1)+x+1]=sum[y*(w+1)+x+1]+sum[(y+1)*(w+1)+x]-sum[y*(w+1)+x]+(d[(y*w+x)*4+3]>=128?1:0);
 let area=0,core=0;const full=(2*r+1)**2;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  if(d[(y*w+x)*4+3]<128)continue;area++;
  if(x<r||y<r||x+r>=w||y+r>=h)continue;
  const a=(y-r)*(w+1)+x-r,b=a+2*r+1,c=a+(2*r+1)*(w+1),e=c+2*r+1;
  if(sum[e]-sum[b]-sum[c]+sum[a]===full)core++;
 }
 return area>0&&core/area>=.72;
}
function connectedCutout({data:d,width:w,height:h},maskOnly=false){
 const n=w*h,edge=[],queue=new Int32Array(n),seen=new Uint8Array(n);
 for(let x=0;x<w;x++)edge.push(x,n-w+x);
 for(let y=1;y<h-1;y++)edge.push(y*w,y*w+w-1);
 const transparent=edge.filter(p=>d[p*4+3]<80).length/edge.length;
 if(!maskOnly&&transparent<.45){
   const median=a=>a.sort((x,y)=>x-y)[a.length>>1];
   const bg=[0,1,2].map(k=>median(edge.map(p=>d[p*4+k])));
   const difference=(p,c)=>Math.hypot(d[p*4]-c[0],d[p*4+1]-c[1],d[p*4+2]-c[2]);
   let dist=p=>difference(p,bg);
   const noise=median(edge.map(dist));
   // Uniform light backdrops need a tighter threshold for off-white fabric.
   const pale=Math.min(...bg)>175&&noise<3;
   let limit=Math.min(44,Math.max(pale?3:8,noise*(pale?1.5:3)+(pale?3:6)));
   if(edge.filter(p=>dist(p)<limit).length<edge.length*.78||noise>13){
     // Fit the changing light across a plain wall using four corner patches.
     const corners=[];
     const size=Math.max(1,Math.floor(Math.min(w,h)*.055));
     for(const y of [0,h-size])for(const x of [0,w-size]){
       const samples=[];
       for(let j=y;j<y+size;j++)for(let i=x;i<x+size;i++)samples.push(j*w+i);
       corners.push([0,1,2].map(k=>median(samples.map(p=>d[p*4+k]))));
     }
     const color=[0,0,0];
     dist=p=>{
       const x=p%w/w,y=Math.floor(p/w)/h;
       for(let k=0;k<3;k++)color[k]=(1-y)*((1-x)*corners[0][k]+x*corners[1][k])+y*((1-x)*corners[2][k]+x*corners[3][k]);
       return difference(p,color);
     };
     limit=Math.min(52,Math.max(14,median(edge.map(dist))*3+8));
     if(edge.filter(p=>dist(p)<limit).length<edge.length*.72)return null;
   }
   let a=0,b=0;
   function add(p){
     if(seen[p])return;seen[p]=1;
     const j=p*4+3,r=dist(p);
     // A warm shearling collar can be almost as bright as the paper.
     // Compare channel separation, not only overall distance from white.
     const warmTrim=protectTrim&&d[j-2]>162&&d[j-3]-d[j-1]>Math.max(8,bg[0]-bg[2]+6);
     if((r<=limit&&!warmTrim)||d[j]<50){d[j]=0;queue[b++]=p}
     else if(!warmTrim&&r<limit+4)d[j]*=(r-limit)/4;
   }
   // A light matte around dark clothing often extends several pixels past
   // the seam. Only relax the threshold when the center is clearly darker.
   let dark=0,samples=0;
   for(let y=Math.floor(h*.25);y<h*.75;y+=5)for(let x=Math.floor(w*.3);x<w*.7;x+=5){
     const k=(y*w+x)*4;samples++;
     if((d[k]+d[k+1]+d[k+2])/3<162)dark++;
   }
   const protectTrim=Math.min(...bg)>205&&dark>samples*.25;
   if(protectTrim&&Math.min(...bg)>225&&dark>samples*.56)limit=Math.max(limit,31);
   edge.forEach(add);
   while(a<b){const p=queue[a++];if(p%w)add(p-1);if(p%w<w-1)add(p+1);if(p>=w)add(p-w);if(p<n-w)add(p+w)}
 }
 seen.fill(0);let area=0,parts=0,left=w,right=0,top=h,bottom=0;
 for(let i=0;i<n;i++){
   if(seen[i]||d[4*i+3]<32)continue;
   let a=0,b=0;
   const add=p=>{if(!seen[p]&&d[4*p+3]>=32){seen[p]=1;queue[b++]=p}};
   add(i);
   while(a<b){const p=queue[a++];if(p%w)add(p-1);if(p%w<w-1)add(p+1);if(p>=w)add(p-w);if(p<n-w)add(p+w)}
   if(b>n*.008)parts++;
   for(let j=0;j<b;j++){
     const p=queue[j],x=p%w,y=Math.floor(p/w);
     if(b<n*.001){d[p*4+3]=0;continue}
     area++;left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
   }
 }
 const width=right-left+1,height=bottom-top+1;
 if(parts>4||area<n*.025||area>n*.83||area/(width*height)<.19||width<8||height<8)return null;
 return [left,top,width,height];
}
if(typeof document==="undefined")self.onmessage=({data})=>{
 const box=isolate(data);
 self.postMessage({box,data},[data.data.buffer]);
};

// Low contrast studio photos can have a brighter, warmer knit than the
// surrounding grey paper. Compare against the sides of each scan line.
function paleStudioCutout({data:d,width:w,height:h}){
 const mask=new Uint8Array(w*h);
 let votes=0,rows=0,light=0,total=0;
 for(let y=Math.floor(h*.32);y<h*.68;y+=3)for(let x=Math.floor(w*.3);x<w*.7;x+=3){
  const k=4*(y*w+x);total++;
  if(d[k]>175&&d[k+1]>165&&d[k+2]>150&&d[k+3]>240)light++;
 }
 if(light<.85*total)return null;
 for(let y=0;y<h;y++){
  const row=y*w, k=row*4, end=k+4*(w-1);
  if(d[k+3]<240||d[end+3]<240||Math.min(d[k],d[end])<170)continue;
  rows++;
  for(let x=2;x<w-2;x++){
   const j=k+4*x, t=x/w;
   const red=d[k]*(1-t)+d[end]*t, blue=d[k+2]*(1-t)+d[end+2]*t;
   const warmth=d[j]-d[j+2]-red+blue;
   if(d[j]>162 && (warmth>5 || (d[j]-red>9 && warmth>1) || d[j]-red>15)){
    mask[row+x]=1;votes++;
   }
  }
 }
 if(rows<h*.92||votes<w*h*.06||votes>w*h*.57)return null;
 let left=w,right=0,top=h,bottom=0;
 const bounds=[],solid=new Uint8Array(w*h);
 for(let y=2;y<h-2;y++){
  let l=w,r=0;
  for(let x=2;x<w-2;x++){
   let count=0;
   for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)count+=mask[(y+dy)*w+x+dx];
   if(count>=14){solid[y*w+x]=1;l=Math.min(l,x);r=x}
  }
  if(r-l<w*.09||l<w*.02||r>w*.98)continue;
  bounds[y]=[l,r];top=Math.min(top,y);bottom=y;
  left=Math.min(l,left);right=Math.max(r,right);
 }
 if(top<h*.025||bottom>h*.975||bottom-top<h*.23||right-left<w*.24||bounds.filter(Boolean).length<(bottom-top)*.93)return null;
 // Close short gaps caused by ribbing or creases. Long gaps between
 // sleeves and torso must remain background, even on pale knits.
 const maxGap=Math.max(2,Math.round((right-left)*.012));
 for(let y=top;y<=bottom;y++){
  let prev=-1;
  for(let x=left;x<=right;x++)if(solid[y*w+x]){
   if(prev>=0&&x-prev<=maxGap)solid.fill(1,y*w+prev,y*w+x);
   prev=x;
  }
 }
 for(let x=left;x<=right;x++){
  let prev=-1;
  for(let y=top;y<=bottom;y++)if(solid[y*w+x]){
   if(prev>=0&&y-prev<=maxGap)for(let a=prev+1;a<y;a++)solid[a*w+x]=1;
   prev=y;
  }
 }
 // Discard narrow shadow threads along the inside of a cuff.
 for(let y=top;y<=bottom;y++){
  let start=-1;
  for(let x=left;x<=right+1;x++){
   if(x<=right&&solid[y*w+x]){if(start<0)start=x}
   else if(start>=0){
    if(x-start<=maxGap)solid.fill(0,y*w+start,y*w+x);
    start=-1;
   }
  }
 }
 // Fill enclosed interior holes while retaining gaps open to the backdrop.
 const q=new Int32Array(w*h);let a=0,b=0;
 function add(p){if(!solid[p]){solid[p]=2;q[b++]=p}}
 add(0);
 while(a<b){
  const p=q[a++];d[4*p+3]=0;
  if(p%w)add(p-1);if(p%w<w-1)add(p+1);if(p>=w)add(p-w);if(p<w*(h-1))add(p+w);
 }
 return connectedCutout({data:d,width:w,height:h});
}
// Neutral shadows on light studio paper can survive the initial flood fill.
// Remove only connected grey fringe near a contrasting inner seam. Protect
// pale fabric by requiring a darker or warmer neighbour in the same direction.
function trimStudioShadow({data:d,width:w,height:h},source){
 const corners=[0,w-1,w*(h-1),w*h-1];
 if(corners.some(p=>Math.min(source[p*4],source[p*4+1],source[p*4+2])<185||source[p*4+3]<240))return;
 const n=w*h,limit=Math.max(2,Math.round(Math.min(w,h)*.039));
 const dark=new Uint8Array(n);
 let count=0,opaque=0;
 for(let p=0;p<n;p++){
  const k=p*4;
  if(!d[k+3])continue;
  opaque++;
  if(d[k+1]<145){dark[p]=1;count++}
 }
 if(count<opaque*.32)return;
 // Grow a narrow band from the exterior so diagonal edges stay connected.
 // Keep neutral areas with no nearby fabric evidence.
 const fringe=new Uint8Array(n),distance=new Uint16Array(n);
 const queue=new Int32Array(n);
 let a=0,b=0;
 for(let p=0;p<n;p++){
  const k=p*4,r=d[k],g=d[k+1],blue=d[k+2];
  if(d[k+3]<32)continue;
  if(dark[p]||r-blue>9){distance[p]=1;queue[b++]=p}
  else if(Math.max(r,g,blue)-Math.min(r,g,blue)<=10)fringe[p]=1;
 }
 function near(q,depth){
  if(fringe[q]&&!distance[q]){distance[q]=depth;queue[b++]=q}
 }
 while(a<b){
  const p=queue[a++],depth=distance[p]+1;
  if(depth>limit+1)continue;
  if(p%w)near(p-1,depth);if(p%w<w-1)near(p+1,depth);
  if(p>=w)near(p-w,depth);if(p<n-w)near(p+w,depth);
 }
 a=0;b=0;
 // Limit growth by distance from the exterior, so a change in trim color
 // along a curved cuff cannot leave wedges of the original shadow.
 const outside=new Uint8Array(n);
 function clear(q,step){
  if(!fringe[q]||outside[q]||step>limit)return;
  outside[q]=step;queue[b++]=q;
 }
 for(let p=0;p<n;p++){
  if(!fringe[p]||!distance[p])continue;
  if((p%w&&d[4*(p-1)+3]<32)||(p%w<w-1&&d[4*(p+1)+3]<32)||
     (p>=w&&d[4*(p-w)+3]<32)||(p<n-w&&d[4*(p+w)+3]<32))clear(p,1);
 }
 while(a<b){
  const p=queue[a++],step=outside[p]+1;
  d[p*4+3]=0;
  if(p%w)clear(p-1,step);if(p%w<w-1)clear(p+1,step);
  if(p>=w)clear(p-w,step);if(p<n-w)clear(p+w,step);
 }
}

// Local majority filtering smooths jagged edge pixels without a uniform
// erosion that would shrink a hem or erase a thin strap.
function smoothContour({data:d,width:w,height:h},original){
 const src=d.slice();
 for(let y=2;y<h-2;y++)for(let x=2;x<w-2;x++){
  const p=y*w+x,k=4*p,opaque=src[k+3]>=128;
  if([p-1,p+1,p-w,p+w].every(i=>(src[4*i+3]>=128)===opaque))continue;
  let count=0;
  for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++)if(src[4*(p+j*w+i)+3]>=128)count++;
  if(count<=7)d[k+3]=0;
  else if(count>=17)d[k+3]=original[k+3];
 }
}
