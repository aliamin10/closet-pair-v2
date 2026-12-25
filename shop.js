'use strict';
// Shop check: tap an item seen in a store and rank the closet pieces that go with it. Nothing is saved.
function openShop(){
  const choices=main.querySelector('.checkchoices');
  choices.querySelectorAll('button').forEach(b=>{const active=b.id==='shopOpen';b.classList.toggle('secondary',!active);b.setAttribute('aria-pressed',active)});
  let next=choices.nextElementSibling;while(next){const n=next.nextElementSibling;next.remove();next=n}
  choices.insertAdjacentHTML('afterend','<section class="panel" id="shopPanel"><h2>Shop check</h2><p class="muted">Choose a photo, then tap the item to match its color.</p><label for="shopPhoto">Take or choose a photo</label><input id="shopPhoto" type="file" accept="image/*"><canvas id="shopCanvas" hidden></canvas><div id="shopForm" hidden><p id="shopHint" aria-live="polite">Tap the item to pick its color.</p><label for="shopColor">Color (change it if it looks wrong)</label><input type="color" id="shopColor" value="#777777"> <span id="shopColorName"></span><label for="shopCat">What is it?</label><select id="shopCat">'+typeOptions('Top')+'</select><label for="shopPattern">Pattern</label><select id="shopPattern">'+opts(patterns,'solid')+'</select><label for="shopFormality">Formality</label><select id="shopFormality">'+opts(forms,'casual')+'</select><p><button type="button" id="shopFind" disabled>Show what goes with it</button></p></div><div id="shopResult" role="status"></div></section>');
  const canvas=$('#shopCanvas'),base=document.createElement('canvas'),color=$('#shopColor');let load=0,spot=null;
  function paint(){const x=canvas.getContext('2d');x.drawImage(base,0,0);if(spot){x.beginPath();x.arc(spot.x,spot.y,12,0,7);x.lineWidth=5;x.strokeStyle='#111';x.stroke();x.lineWidth=2;x.strokeStyle='#fff';x.stroke()}}
  function picked(){$('#shopColorName').textContent=colorName(color.value);$('#shopFind').disabled=false;refresh()}
  $('#shopPhoto').onchange=e=>{const f=e.target.files[0],id=++load;spot=null;canvas.hidden=true;$('#shopForm').hidden=true;$('#shopResult').innerHTML='';$('#shopFind').disabled=true;$('#shopColorName').textContent='';if(!f)return;const url=URL.createObjectURL(f),im=new Image();
    im.onload=()=>{URL.revokeObjectURL(url);if(id!==load||!canvas.isConnected)return;const s=Math.min(1,640/Math.max(im.width,im.height));canvas.width=base.width=Math.max(1,Math.round(im.width*s));canvas.height=base.height=Math.max(1,Math.round(im.height*s));base.getContext('2d').drawImage(im,0,0,base.width,base.height);canvas.hidden=false;$('#shopForm').hidden=false;paint()};
    im.onerror=()=>{URL.revokeObjectURL(url);note('Could not open this photo')};im.src=url};
  canvas.onclick=e=>{const r=canvas.getBoundingClientRect(),x=Math.round((e.clientX-r.left)*canvas.width/r.width),y=Math.round((e.clientY-r.top)*canvas.height/r.height),c=spotColor(base,x,y);if(!c)return;spot={x,y};color.value=c;paint();picked()};
  function refresh(){if($('#shopResult .matchresult'))rankShop(false)}
  color.oninput=()=>{spot=null;paint();picked()};
  color.onchange=color.oninput;
  $('#shopCat').onchange=$('#shopPattern').onchange=$('#shopFormality').onchange=refresh;
  $('#shopFind').onclick=()=>rankShop(true);
  function rankShop(scroll){
    const item={id:'shop-item',name:'Store item',category:typeCatalog.get($('#shopCat').value).category,garmentType:$('#shopCat').value,pattern:$('#shopPattern').value,formality:$('#shopFormality').value,color:color.value};
    const found=items.filter(i=>pieceSlot(i)!==pieceSlot(item)&&!(isPreviewDress(item)&&['top','bottom'].includes(pieceSlot(i)))&&!(isPreviewDress(i)&&['top','bottom'].includes(pieceSlot(item)))).map(i=>({i,points:score([item,i]).points})).sort((a,b)=>b.points-a.points).slice(0,6);
    const similar=items.filter(i=>pieceSlot(i)===pieceSlot(item)&&colorName(i.color)===colorName(item.color));
    $('#shopResult').innerHTML='<section class="matchresult">'+(similar.length?'<p><strong>You may already own something like this:</strong> '+similar.slice(0,3).map(i=>esc(i.name)).join(', ')+'.</p>':'')+
      (found.length?'<h3>Goes best with</h3>'+found.map(m=>'<article class="optionrow"><img alt="" src="'+m.i.photo+'"><div><strong>'+esc(m.i.name)+'</strong><div class="muted">'+esc(pieceType(m.i))+' · '+esc(colorName(m.i.color))+'</div></div><strong>'+m.points+'/100</strong></article>').join('')+'<p class="muted">Scores compare the store item with one piece at a time, using color, pattern and formality. Fit is not checked.</p>':'<p>Add clothes of other types to your closet first, then try again.</p>')+'</section>';
    if(scroll)$('#shopResult').scrollIntoView({behavior:motionReduced()?'auto':'smooth',block:'nearest'});
  };
  $('#shopPanel').scrollIntoView({behavior:motionReduced()?'auto':'smooth',block:'start'});
}
const baseShopCheck=checkPage;
checkPage=function(){
  baseShopCheck();
  const choices=main.querySelector('.checkchoices');if(!choices)return;
  choices.insertAdjacentHTML('beforeend','<button type="button" class="secondary" id="shopOpen">'+glyph('shop')+'Shop check</button>');
  $('#shopOpen').onclick=openShop;
  // The other two choices redraw the page, so the shop panel closes cleanly.
  choices.querySelectorAll('button:not(#shopOpen)').forEach(b=>b.addEventListener('click',()=>{if($('#shopPanel'))render()}));
};
