'use strict';
// Share button under the score. The card is drawn on this device; nothing is sent until you share it.
function loadShareImage(src){return new Promise(r=>{let i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=src})}
async function makeShareCard(list,result,pictures){
  const c=document.createElement('canvas');c.width=1080;c.height=1350;const x=c.getContext('2d');
  const palette=getComputedStyle(document.body),tone=key=>palette.getPropertyValue('--'+key).trim();
  x.fillStyle=tone('paper');x.fillRect(0,0,1080,1350);x.textAlign='center';
  const font=(w,s)=>{x.font=w+' '+s+'px system-ui'};
  x.fillStyle=tone('accent');font(800,46);x.fillText('CLOSET PAIR',540,90);
  if(pictures.length){
    const cols=Math.ceil(Math.sqrt(pictures.length*1.4)),count=Math.min(cols,pictures.length),rows=Math.ceil(pictures.length/count);
    const w=960/count,h=620/rows;
    pictures.forEach((p,n)=>{
      const scale=Math.min(w*.94/p.width,h*.94/p.height);
      const left=60+(n%count)*w,top=130+Math.floor(n/count)*h;
      x.drawImage(p,left+(w-p.width*scale)/2,top+(h-p.height*scale)/2,p.width*scale,p.height*scale);
    });
  }
  const top=pictures.length?0:-300;
  x.fillStyle=tone('accent');font(800,200);x.fillText(String(result.points),540,960+top);
  x.fillStyle=tone('muted');font(600,36);x.fillText('MATCH SCORE OUT OF 100',540,1015+top);
  const colors=list.slice(0,6);let left=540-(colors.length*90-20)/2;
  for(const i of colors){x.fillStyle=i.color;x.beginPath();x.arc(left+35,1085+top,35,0,7);x.fill();x.strokeStyle='#fff';x.lineWidth=3;x.stroke();left+=90}
  x.fillStyle=tone('ink');font(500,34);let y=1180+top,line='';
  for(const word of result.first.split(' ')){if(x.measureText(line+word).width>940){x.fillText(line,540,y);line='';y+=46}line+=word+' '}
  x.fillText(line,540,y);
  return new Promise(r=>c.toBlob(r,'image/png'));
}
// Prepare only cards close to the viewport so a long outfit list stays light.
function wireShare(panel,result,source=null){
 const share=panel.querySelector('[data-share]'),download=panel.querySelector('[data-card-save]');
 const toggle=panel.querySelector('#sharePhoto');
 if(panel.closest('#checkResult'))share.id='shareScore';
 const preview=panel.querySelector('.card-preview img');
 const list=result.list;
 let file=null,version=0;
 function ready(value){share.disabled=!value;if(download)download.disabled=!value}
 async function prepare(){
  const ticket=++version;
  preview?.removeAttribute("src");
  ready(false);
  try{
   const images=source?(toggle.checked?[source]:[]):(await Promise.all(list.map(async i=>i.photo?loadShareImage(await pieceCutout(i)||i.photo):null))).filter(Boolean);
   if(ticket!==version||!panel.isConnected)return;
   const blob=await makeShareCard(list,result,images);
   if(ticket!==version||!panel.isConnected)return;
   if(!blob)throw Error();
   file=new File([blob],'closet-pair-score.png',{type:'image/png'});
   if(preview){
    const reader=new FileReader();
    reader.onload=()=>{if(ticket===version&&panel.isConnected)preview.src=reader.result};
    reader.readAsDataURL(blob);
   }
   ready(true);
  }catch{if(panel.isConnected)note('Could not prepare the card. Try checking the look again.')}
 }
 function saveCard(){
  const url=URL.createObjectURL(file),a=document.createElement('a');
  a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
 }
 if(download)download.onclick=saveCard;
 if(toggle)toggle.onchange=prepare;
 share.onclick=async()=>{
  try{
   if(navigator.canShare?.({files:[file]})){
    await navigator.share({files:[file],title:'My Closet Pair score'});return;
   }
  }catch(e){if(e.name==='AbortError')return}
  saveCard();note('Sharing is unavailable. Downloading the card instead.');
 };
 ready(false);
 if(panel.closest('#checkResult')||!window.IntersectionObserver)prepare();
 else{
  const observer=new IntersectionObserver(entries=>{
   if(!panel.isConnected||entries.some(e=>e.isIntersecting)){
    observer.disconnect();if(panel.isConnected)prepare();
   }
  },{rootMargin:'160px'});
  observer.observe(panel);
 }
}
