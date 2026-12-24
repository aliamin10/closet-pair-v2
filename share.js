'use strict';
// Share button under the score. The card is drawn on this device; nothing is sent until you share it.
function loadShareImage(src){return new Promise(r=>{let i=new Image();i.onload=()=>r(i);i.onerror=()=>r(null);i.src=src})}
async function makeShareCard(list,result,pictures){
  const c=document.createElement('canvas');c.width=1080;c.height=1350;const x=c.getContext('2d');
  x.fillStyle='#f6f3ed';x.fillRect(0,0,1080,1350);x.textAlign='center';
  const font=(w,s)=>{x.font=w+' '+s+'px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'};
  x.fillStyle='#783d30';font(800,46);x.fillText('CLOSET PAIR',540,90);
  if(pictures.length){
    const w=Math.min(600,(960-20*(pictures.length-1))/pictures.length);let left=540-(w*pictures.length+20*(pictures.length-1))/2;
    for(const p of pictures){const s=Math.min(w/p.width,620/p.height);x.drawImage(p,left+(w-p.width*s)/2,130+(620-p.height*s)/2,p.width*s,p.height*s);left+=w+20}
  }
  const top=pictures.length?0:-300;
  x.fillStyle='#783d30';font(800,200);x.fillText(String(result.points),540,960+top);
  x.fillStyle='#696157';font(600,36);x.fillText('MATCH SCORE OUT OF 100',540,1015+top);
  const colors=list.slice(0,6);let left=540-(colors.length*90-20)/2;
  for(const i of colors){x.fillStyle=i.color;x.beginPath();x.arc(left+35,1085+top,35,0,7);x.fill();x.strokeStyle='#fff';x.lineWidth=3;x.stroke();left+=90}
  x.fillStyle='#26231f';font(500,34);let y=1180+top,line='';
  for(const word of result.first.split(' ')){if(x.measureText(line+word).width>940){x.fillText(line,540,y);line='';y+=46}line+=word+' '}
  x.fillText(line,540,y);
  return new Promise(r=>c.toBlob(r,'image/png'));
}
const baseShowCheckResult=showCheckResult;
showCheckResult=function(list,photo,photoReport=null){
  baseShowCheckResult(list,photo,photoReport);
  const summary=document.querySelector('#checkResult .scoreSummary');if(!summary)return;
  const result=score(list,{photo:photo||list.some(i=>i.temporary),weights:photoReport?.weights}),source=photo?window.shareSource:null;
  summary.insertAdjacentHTML('afterend','<div class="shareRow"><button type="button" id="shareScore" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5M5 12v9h14v-9"/></svg>Share</button>'+(source?'<label><input type="checkbox" id="sharePhoto" checked> Include my photo</label>':'')+'</div>');
  const button=$('#shareScore'),toggle=$('#sharePhoto');let file=null,turn=0;
  // Prepare the image ahead of the tap: phones only open the share sheet straight from a tap.
  async function prepare(){
    const mine=++turn;button.disabled=true;
    let pictures=photo?(source&&toggle.checked?[source]:[]):(await Promise.all(list.slice(0,4).map(i=>i.photo?loadShareImage(i.photo):null))).filter(Boolean);
    const blob=await makeShareCard(list,result,pictures);
    if(mine!==turn||!blob)return;
    file=new File([blob],'closet-pair-score.png',{type:'image/png'});button.disabled=false;
  }
  if(toggle)toggle.onchange=prepare;
  button.onclick=async()=>{
    if(navigator.canShare?.({files:[file]})){
      try{await navigator.share({files:[file],title:'My Closet Pair score'});return}catch(e){if(e.name==='AbortError')return}
    }
    const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);note('Score card saved to your downloads');
  };
  prepare();
};
