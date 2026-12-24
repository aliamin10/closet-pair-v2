// Estimate each edge's backdrop from nearby border samples, then remove only
// connected pixels. A conservative rejection leaves the original available.
function isolate(pixels){
 const original=pixels.data.slice();
 let box=connectedCutout(pixels);
 if(box&&isWhole(pixels))return box;
 pixels.data.set(original);
 box=paleStudioCutout(pixels);
 return box&&isWhole(pixels)?box:null;
}
// A cutout that ate into pale fabric is left as strips and specks. Real garments
// are mostly thick, so most of their pixels survive shaving a few off every edge.
function isWhole({data:d,width:w,height:h}){
 const r=Math.max(2,Math.round(Math.max(w,h)/110)),sum=new Int32Array((w+1)*(h+1));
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
function connectedCutout({data:d,width:w,height:h}){
 const n=w*h,edge=[],queue=new Int32Array(n),seen=new Uint8Array(n);
 for(let x=0;x<w;x++)edge.push(x,n-w+x);
 for(let y=1;y<h-1;y++)edge.push(y*w,y*w+w-1);
 const transparent=edge.filter(p=>d[p*4+3]<80).length/edge.length;
 if(transparent<.45){
   const median=a=>a.sort((x,y)=>x-y)[a.length>>1];
   const bg=[0,1,2].map(k=>median(edge.map(p=>d[p*4+k])));
   const difference=(p,c)=>Math.hypot(d[p*4]-c[0],d[p*4+1]-c[1],d[p*4+2]-c[2]);
   let dist=p=>difference(p,bg);
   const noise=median(edge.map(dist));
   let limit=Math.min(44,Math.max(8,noise*3+6));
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
     if(r<=limit||d[j]<50){d[j]=0;queue[b++]=p}
     else if(r<limit+4)d[j]*=(r-limit)/4;
   }
   // A light matte around dark clothing often extends several pixels past
   // the seam. Only relax the threshold when the center is clearly darker.
   let dark=0,samples=0;
   for(let y=Math.floor(h*.25);y<h*.75;y+=5)for(let x=Math.floor(w*.3);x<w*.7;x+=5){
     const k=(y*w+x)*4;samples++;
     if((d[k]+d[k+1]+d[k+2])/3<162)dark++;
   }
   if(Math.min(...bg)>225&&dark>samples*.56)limit=Math.max(limit,29);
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
   if(d[j]>162 && (warmth>6 || (d[j]-red>10 && warmth>2))){
    mask[row+x]=1;votes++;
   }
  }
 }
 if(rows<h*.92||votes<w*h*.06||votes>w*h*.57)return null;
 let left=w,right=0,top=h,bottom=0;
 const bounds=[];
 for(let y=2;y<h-2;y++){
  let l=w,r=0;
  for(let x=2;x<w-2;x++){
   let count=0;
   for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++)count+=mask[(y+dy)*w+x+dx];
   if(count>=16){l=Math.min(l,x);r=x}
  }
  if(r-l<w*.09||l<w*.02||r>w*.98)continue;
  bounds[y]=[l,r];top=Math.min(top,y);bottom=y;
  left=Math.min(l,left);right=Math.max(r,right);
 }
 if(top<h*.025||bottom>h*.975||bottom-top<h*.23||right-left<w*.24||bounds.filter(Boolean).length<(bottom-top)*.93)return null;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const b=bounds[y];
  if(!b||x<b[0]||x>b[1]||(y>top+.88*(bottom-top)&&!mask[y*w+x]&& !mask[(y-1)*w+x]&&!mask[y*w+x+1]))d[(y*w+x)*4+3]=0;
 }
 return [left,top,right-left+1,bottom-top+1];
}
