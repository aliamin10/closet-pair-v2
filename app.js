'use strict';
const $=s=>document.querySelector(s), main=$('#main');
const cats=['top','bottom','shoes','outerwear','accessory'], patterns=['solid','striped','patterned'], forms=['casual','smart casual','formal'];
let db, items=[], dislikes={}, high=false, draft=null, editing=null, catFilter='', colorFilter='', searchTerm='', savedKeys=[], outfitTab='all', wearHistory=[], preferredForm='any';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>crypto.randomUUID();
function note(s){$('#notice').textContent=s;clearTimeout(note.timer);note.timer=setTimeout(()=>$('#notice').textContent='',3000)}
function openDB(){return new Promise((resolve,reject)=>{let r=indexedDB.open('closet-pair',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function read(){return new Promise((resolve,reject)=>{let r=db.transaction('state').objectStore('state').get('wardrobe');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function save(){return new Promise((resolve,reject)=>{let t=db.transaction('state','readwrite');t.objectStore('state').put({items,dislikes,high,savedKeys,wearHistory,preferredForm,reduceMotion},'wardrobe');t.oncomplete=resolve;t.onerror=()=>reject(t.error)})}
function rgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))}
function hsv(hex){let [r,g,b]=rgb(hex).map(x=>x/255),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,h=d===0?0:max===r?((g-b)/d)%6:max===g?(b-r)/d+2:(r-g)/d+4;return [(h*60+360)%360,max?d/max:0,max]}
function isWarmNeutral(h,s,v){return h>=20&&h<=70&&s>=.12&&s<=.45&&v>.55}
function family(hex){
  let [h,s,v]=hsv(hex),[r,g,b]=rgb(hex),hi=Math.max(r,g,b),chroma=hi-Math.min(r,g,b);
  // Dark dyed fabric can retain meaningful hue even below 16% brightness.
  // Perceived color strength (Lab) keeps muted dark fabric from reading as charcoal.
  // Dark greens need less of it than dark blues or browns, which grays often drift toward.
  const lab=colorLab(r,g,b),strength=Math.hypot(lab[1],lab[2]);
  const darkChroma=(v<.22&&hi>=20&&chroma>=6&&s>=.16)||lab[0]<42&&hi>=20&&s>=.1&&strength>=(h>=75&&h<195?3.8:8);
  if(v<.46&&hi>=19&&chroma>=5&&s>=.10&&g-r>=5&&g-b>=3&&strength>=3)return 'green';
  if((v<.16&&!darkChroma)||s<.12||isWarmNeutral(h,s,v)||(s<.18&&!darkChroma&&!(h>=20&&h<=70)))return 'neutral';
  return h<18||h>=345?'red':h<48?'orange':h<70?'yellow':h<165?'green':h<200?'teal':h<255?'blue':h<290?'purple':'pink';
}
function colorName(hex){
  let [h,s,v]=hsv(hex),f=family(hex);
  if(isWarmNeutral(h,s,v)){if(v>=.9)return 'cream';if(h>=48)return 'khaki';return v>=.79?'beige':'tan'}
  if(h>=325&&h<358&&v<.6&&s>.28)return 'burgundy';
  if(f==='green'&&h>=95&&v<.44)return v<.23?'dark green':'forest green';
  if(f==='neutral')return v<.125?'black':v<.29?'charcoal':v>.88?'off white':v>.6?'light gray':'gray';
  if(f==='blue'&&v<.55)return 'navy blue';
  if((f==='green'||f==='yellow'&&h>=50&&v<.58)&&h<95)return v<.5?'dark olive green':'olive green';
  if(f==='orange'&&v<.62)return 'brown';
  return (v<.5?'dark ':s<.4?'muted ':'')+f;
}
function samplePhoto(cat,hex,pattern){let c=document.createElement('canvas');c.width=c.height=320;let x=c.getContext('2d');x.fillStyle=hex;x.strokeStyle='#38303b55';x.lineWidth=3;x.beginPath();
let paths={top:[[105,58],[65,73],[30,125],[73,150],[92,125],[92,265],[228,265],[228,125],[247,150],[290,125],[255,73],[215,58],[185,78],[135,78]],bottom:[[101,37],[219,37],[237,279],[174,279],[160,144],[146,279],[83,279]],shoes:[[42,172],[91,151],[130,176],[201,192],[263,205],[278,238],[37,238]],outerwear:[[105,48],[55,77],[30,250],[76,260],[98,140],[94,275],[226,275],[222,140],[244,260],[290,250],[265,77],[215,48],[160,80]],accessory:[[95,90],[225,90],[245,240],[75,240]]};paths[cat].forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.closePath();x.fill();x.stroke();x.save();x.clip();if(pattern!=='solid'){x.strokeStyle='#ffffff65';x.lineWidth=pattern==='striped'?9:4;for(let i=-320;i<640;i+=24){x.beginPath();x.moveTo(i,0);x.lineTo(i+(pattern==='striped'?0:320),320);x.stroke()}}x.restore();return c.toDataURL('image/png')}
function samples(){return [['top','#263957','solid','smart casual'],['top','#d99a6c','striped','casual'],['top','#e6e0d2','solid','formal'],['bottom','#535c39','solid','casual'],['bottom','#33343b','solid','formal'],['shoes','#70452f','solid','smart casual'],['shoes','#ece6d9','solid','casual'],['outerwear','#805da1','solid','smart casual']].map(([category,color,pattern,formality])=>({id:uid(),name:'Sample '+category,color,category,pattern,formality,photo:samplePhoto(category,color,pattern)}))}
function go(page){location.hash=page;render()}
let checkMode='items';
function render(){

let raw=location.hash.slice(1)||'check';
let page=({home:'check',match:'check','photo-check':'check',studio:'check',planner:'check',insights:'check',history:'check',wardrobe:'closet'})[raw]||raw;
if(!['check','closet','add','outfits','swap','settings'].includes(page))page='check';
if(page!=='add'){draft=null;editing=null;source=null}
document.body.classList.toggle('contrast',high);document.body.classList.toggle('reduce-motion',reduceMotion);
let active=page==='add'?'closet':page==='swap'?'outfits':page;
document.querySelectorAll('nav a').forEach(a=>{let on=a.hash==='#'+active;a.classList.toggle('active',on);if(on)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
if(page==='add')addPage();else if(page==='closet')wardrobe();else if(page==='outfits')outfits();else if(page==='swap')swapPage();else if(page==='settings')settings();else {if(raw==='photo-check')checkMode='photo';checkPage()}
}
function heading(k,t){return '<div class="eyebrow">'+k+'</div><h1>'+t+'</h1>'}
function home(){
let picks=(items.length?items:samples()), stage=[...picks].sort((a,b)=>['top','bottom','shoes'].indexOf(a.category)-['top','bottom','shoes'].indexOf(b.category));
let hero=['top','bottom','shoes'].map(c=>stage.find(i=>i.category===c)).filter(Boolean);
if(hero.length<3)hero=picks.slice(0,3);
main.innerHTML='<div class="eyebrow">The personal wardrobe studio</div><h1>Your closet</h1><section class="hero homehero"><div class="herostage">'+hero.map(i=>'<img alt="'+esc(i.name)+'" src="'+i.photo+'">').join('')+'</div><div class="herocopy"><div class="eyebrow">Style notes · 01</div><h2>Outfits, thoughtfully paired.</h2><p>Discover color combinations from your own wardrobe.</p><div class="actions"><button onclick="go(\'outfits\')">Explore outfits →</button><button class="secondary" onclick="startAdd()">Add item</button></div></div></section>'+
dashboardPick()+'<div class="sectionhead"><h2>'+(items.length?'Your collection':'Explore the sample closet')+'</h2>'+(items.length?'<a href="#wardrobe">View all →</a>':'')+'</div><div class="grid homefoot">'+picks.slice(0,4).map(i=>'<article class="card"><img alt="'+esc(i.name)+'" src="'+i.photo+'"><div class="info"><strong>'+esc(i.category[0].toUpperCase()+i.category.slice(1))+'</strong><div class="muted"><span class="swatch" style="background:'+i.color+'"></span>'+colorName(i.color)+'</div></div></article>').join('')+'</div>'+
(items.length?'':'<p class="muted">These sample pieces are a preview. Add them to your wardrobe to try matching.</p><button class="secondary" onclick="loadSamples()">Try sample clothes</button>')}
function dashboardPick(){
if(!items.length)return '';
let best=combinations(items)[0];if(!best)return '<section class="panel homefoot"><div class="eyebrow">Next step</div><p>Add a top, bottom and shoes to unlock outfit picks.</p><a href="#add">Add clothing →</a></section>';
return '<section class="dashboardpick"><div class="sectionhead"><div><div class="eyebrow">Daily edit</div><h2>Today’s suggestion</h2></div><a href="#outfits">All looks →</a></div><div class="minioutfit">'+best.list.map(i=>'<img alt="'+esc(i.name)+'" src="'+i.photo+'">').join('')+'</div><p class="muted">'+esc(best.why==='.'?'A starting combination from your closet.':best.why)+'</p></section>'
}
async function loadSamples(){items.push(...samples());await save();render();note('Sample clothes added')}
function opts(arr,val){return arr.map(v=>'<option '+(v===val?'selected':'')+' value="'+esc(v)+'">'+esc(v)+'</option>').join('')}
// Types describe the piece. The five existing categories remain the storage
// and scoring contract, including for backups made before types existed.
const typeGroups=[
 ['Tops','top',['Top','Shirt','T-shirt','Blouse','Polo','Tank top','Camisole','Crop top','Bodysuit','Tunic','Sweater','Sweatshirt','Hoodie']],
 ['Bottoms','bottom',['Bottom','Jeans','Trousers','Shorts','Skirt','Leggings','Joggers','Culottes']],
 ['One-pieces','top',['Dress','Gown','Jumpsuit','Romper','Abaya','Kaftan']],
 ['Layers','outerwear',['Outerwear','Cardigan','Vest','Blazer','Jacket','Coat','Long coat','Trench coat','Puffer','Cape','Kimono','Cover-up','Shawl']],
 ['Footwear','shoes',['Shoes','Sneakers','Boots','Heels','Flats','Sandals','Loafers']],
 ['Bags','accessory',['Bag','Handbag','Clutch','Backpack','Tote']],
 ['Accessories','accessory',['Accessory','Scarf','Hijab','Hat','Belt','Sunglasses','Watch','Necklace','Earrings','Bracelet','Ring','Tights','Gloves','Hair accessory']]
];
const typeCatalog=new Map(typeGroups.flatMap(([group,category,names])=>names.map(name=>[name,{category,group}])));
function pieceType(item){
 if(typeCatalog.get(item.garmentType)?.category===item.category)return item.garmentType;
 const name=String(item.name||'').trim().toLowerCase();
 for(const [type,info] of typeCatalog)if(info.category===item.category&&type.toLowerCase()===name)return type;
 if(item.category==='top'&&/\b(dress|gown|jumpsuit|romper|abaya|kaftan)\b/i.test(name)&&!/\bdress (shirt|shoes|pants|trousers)\b/i.test(name))return 'Dress';
 return typeGroups.find(([,category])=>category===item.category)?.[2][0]||'Accessory';
}
function typeOptions(selected,filter=false){
 return typeGroups.map(([group,category,names])=>{
  const all=filter?'<option value="group-'+group+'">All '+group.toLowerCase()+'</option>':'';
  return '<optgroup label="'+group+'">'+all+opts(names,selected)+'</optgroup>';
 }).join('');
}
function pieceSlot(item){
 const type=pieceType(item);
 if(typeCatalog.get(type).group==='One-pieces')return 'one-piece';
 if(item.category==='outerwear')return ['Vest','Cardigan','Blazer'].includes(type)?'mid-layer':'outerwear';
 if(item.category!=='accessory')return item.category;
 if(typeCatalog.get(type).group==='Bags')return 'bag';
 if(['Hijab','Hat','Hair accessory'].includes(type))return 'headwear';
 if(['Scarf','Belt','Tights','Gloves','Accessory'].includes(type))return type;
 return 'jewelry';
}

function startAdd(id){editing=id||null;draft=id?{...items.find(i=>i.id===id)}:{name:'',category:'top',pattern:'solid',formality:'casual',color:'#536b8a',photo:''};go('add')}
let source=null, cropScale=1;
function addPage(){if(!draft){editing=null;draft={name:'',category:'top',pattern:'solid',formality:'casual',color:'#536b8a',photo:''}}main.innerHTML=heading('Wardrobe studio',editing?'Edit item':'Add an item')+'<section class="panel"><label>Take or choose a photo</label><input id="file" type="file" accept="image/*"><p class="muted">On phones, choose the camera or photo library.</p><canvas id="crop" width="400" height="400" hidden></canvas><div id="cropControls" hidden><label>Crop zoom</label><input id="zoom" type="range" min="1" max="3" step=".05" value="1"><label>Horizontal position</label><input id="posX" type="range" min="0" max="100" value="50"><label>Vertical position</label><input id="posY" type="range" min="0" max="100" value="50"><label><input id="cleanBg" type="checkbox"> Remove simple background</label><p class="muted">Best with a plain background. Check the result before saving.</p><button id="applyCrop">Apply crop & detect color</button></div><img id="preview" alt="Cropped clothing photo; tap to pick a color" style="width:100%;max-width:250px;border-radius:12px" '+(draft.photo?'src="'+draft.photo+'"':'hidden')+'><p class="muted" id="pickHint" '+(draft.photo?'':'hidden')+'>Tap the cropped photo to pick a color.</p><label>Item name</label><input id="itemName" maxlength="60" value="'+esc(draft.name)+'"><label for="category">Category</label><select id="category">'+typeOptions(pieceType(draft))+'</select><label>Pattern</label><select id="pattern">'+opts(patterns,draft.pattern)+'</select><label>Formality</label><select id="formality">'+opts(forms,draft.formality)+'</select><label for="color">Color · tap to correct</label><input id="color" type="color" value="'+draft.color+'"> <span id="colorLabel">'+colorName(draft.color)+'</span><p class="muted">Adjust the color if the background affected detection.</p><button id="saveItem">Save item</button></section>';
const category=$('#category');
const review=()=>$('#saveItem').textContent='Save as '+category.selectedOptions[0].text;
category.onchange=review;review();
source=null;$('#file').onchange=async e=>{let f=e.target.files[0];if(!f)return;let url=URL.createObjectURL(f),im=new Image();im.onload=()=>{URL.revokeObjectURL(url);if(location.hash!=='#add')return;source=im;$('#crop').hidden=false;$('#cropControls').hidden=false;$('#zoom').value=1;$('#posX').value=$('#posY').value=50;drawCrop()};im.onerror=()=>{URL.revokeObjectURL(url);note('Could not open this photo. Try a JPEG or PNG.')};im.src=url};
['zoom','posX','posY'].forEach(id=>$('#'+id).oninput=drawCrop);
$('#applyCrop').onclick=()=>{drawCrop();let c=$('#crop');delete draft.originalPhoto;
if($('#cleanBg').checked){draft.originalPhoto=c.toDataURL('image/png');if(!removeBackground(c))delete draft.originalPhoto;draft.photo=c.toDataURL('image/png')}else{draft.photo=c.toDataURL('image/jpeg',.92)}
let detected=$('#cleanBg').checked&&!draft.originalPhoto?null:detect(c);if(detected){draft.color=detected;$('#color').value=detected;$('#colorLabel').textContent=colorName(detected)}else{draft.color=$('#color').value;note('Could not isolate clothing. Current color kept. Tap to correct.')}
$('#preview').src=draft.photo;$('#preview').hidden=false;$('#pickHint').hidden=false;c.hidden=true;$('#cropControls').hidden=true;source=null};
$('#preview').onclick=e=>{let picked=pickPhotoColor(e.currentTarget,e.clientX,e.clientY);if(!picked){note('That spot is transparent. Tap the garment.');return}draft.color=picked;$('#color').value=picked;$('#colorLabel').textContent=colorName(picked);note('Color selected')};
$('#color').oninput=e=>$('#colorLabel').textContent=colorName(e.target.value);
$('#saveItem').onclick=async()=>{if(source){note('Apply the crop first');return}if(!draft.photo){note('Choose and crop a photo first');return}let item={...draft,id:draft.id||uid(),name:$('#itemName').value.trim()||category.value,garmentType:category.value,category:typeCatalog.get(category.value).category,pattern:$('#pattern').value,formality:$('#formality').value,color:$('#color').value};if(editing&&item.name===draft.name&&draft.name.toLowerCase()===pieceType(draft).toLowerCase()&&item.garmentType!==pieceType(draft))item.name=item.garmentType;
const previous=items;items=editing?items.map(i=>i.id===item.id?item:i):[...items,item];
try{await save()}catch{items=previous;note('Could not save. Check device storage.');return}draft=null;editing=null;go('wardrobe');note('Item saved')}}
function drawCrop(){if(!source)return;let size=Math.min(source.width,source.height)/Number($('#zoom').value),x=(source.width-size)*$('#posX').value/100,y=(source.height-size)*$('#posY').value/100;$('#crop').getContext('2d').drawImage(source,x,y,size,size,0,0,400,400)}
// Use the same conservative cutout for the crop and outfit board.
function removeBackground(canvas){
 const ctx=canvas.getContext('2d');
 const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
 if(!isolate(pixels))return false;
 ctx.putImageData(pixels,0,0);
 return true;
}
// Sample visible pixels in the central crop using the same color grouping as Photo Check.
function detect(c){
  const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  return samplePalette(d,c.width,c.height,{bounds:[.2,.2,.8,.8],limit:1,step:2,preferChroma:true})[0]||null;
}
function pickPhotoColor(img,clientX,clientY){
  let rect=img.getBoundingClientRect();if(!img.complete||!img.naturalWidth||!rect.width||!rect.height)return null;
  let x=Math.max(0,Math.min(img.naturalWidth-1,Math.floor((clientX-rect.left)*img.naturalWidth/rect.width)));
  let y=Math.max(0,Math.min(img.naturalHeight-1,Math.floor((clientY-rect.top)*img.naturalHeight/rect.height)));
  let c=document.createElement('canvas');c.width=c.height=9;let ctx=c.getContext('2d');
  ctx.drawImage(img,x-4,y-4,9,9,0,0,9,9);
  return samplePalette(ctx.getImageData(0,0,9,9).data,9,9,{limit:1,step:1,preferChroma:true})[0]||null;
}

function wardrobe(){
main.innerHTML='<div class="sectionhead">'+'<h1>Closet</h1>'+'<button onclick="startAdd()">+ Add</button></div><label for="search">Search your closet</label><input id="search" type="search" placeholder="Name, color or style" value="'+esc(searchTerm)+'"><div class="filters"><select id="catF" aria-label="Filter by category"><option value="">All categories</option>'+typeOptions(catFilter,true)+'</select><select id="colF" aria-label="Filter by color"><option value="">All colors</option>'+opts(['neutral','red','orange','yellow','green','teal','blue','purple','pink'],colorFilter)+'</select></div><div id="cards" class="grid"></div>';
$('#search').oninput=e=>{searchTerm=e.target.value;cards()};$('#catF').value=catFilter;$('#colF').value=colorFilter;$('#catF').onchange=e=>{catFilter=e.target.value;cards()};$('#colF').onchange=e=>{colorFilter=e.target.value;cards()};cards()}
function cards(){if(!items.length){$('#cards').innerHTML='<div class="empty-closet">'+glyph('pieces')+'<h2>Your closet is empty</h2><p>Add your first piece or try the samples.</p><button class="secondary" onclick="loadSamples()">Try sample clothes</button></div>';return}let list=items.filter(i=>(!searchTerm||[i.name,pieceType(i),i.category,i.pattern,i.formality,colorName(i.color)].join(' ').toLowerCase().includes(searchTerm.trim().toLowerCase()))&&(!catFilter||'group-'+typeCatalog.get(pieceType(i)).group===catFilter||pieceType(i)===catFilter)&&(!colorFilter||family(i.color)===colorFilter));$('#cards').innerHTML=list.map(i=>'<article class="card"><img alt="'+esc(i.name)+'" src="'+i.photo+'"><div class="info"><strong>'+esc(i.name)+'</strong><div class="muted"><span class="swatch" style="background:'+i.color+'"></span>'+colorName(i.color)+(i.name===pieceType(i)?'':' · '+esc(pieceType(i)))+'</div><div class="muted">'+i.pattern+' · '+i.formality+'</div><div class="actions"><button class="secondary" onclick="startAdd(\''+i.id+'\')">Edit</button><button class="danger" onclick="removeItem(\''+i.id+'\')">Delete</button></div></div></article>').join('')||'<p>No matches. Try a different search or filter.</p>'}
async function removeItem(id){if(!confirm('Delete this item?'))return;items=items.filter(i=>i.id!==id);await save();render()}
function setCheckMode(mode){checkMode=mode;checkPage()}
function checkPage(){
main.innerHTML='<h1>Do these match?</h1><div class="checkchoices" aria-label="Check method"><button class="'+(checkMode==='items'?'':'secondary')+'" aria-pressed="'+(checkMode==='items')+'" onclick="setCheckMode(\'items\')">' +glyph('pieces')+'Pick pieces</button><button class="'+(checkMode==='photo'?'':'secondary')+'" aria-pressed="'+(checkMode==='photo')+'" onclick="setCheckMode(\'photo\')">' +glyph('photo')+'Check a photo</button><button class="'+(checkMode==='copy'?'':'secondary')+'" aria-pressed="'+(checkMode==='copy')+'" onclick="setCheckMode(\'copy\')">' +glyph('copy')+'Copy this look</button></div><div id="checkBody"></div>';
let body=$('#checkBody');
if(checkMode==='items'){
body.innerHTML='<section class="panel"><div class="sectionhead"><h2>Your outfit</h2><span class="score" id="selectedCount">0 selected</span></div><p class="muted">Pick two or more items from your phone or closet.</p><button id="autoMatch">Auto-match my closet</button><div id="autoResults" aria-live="polite"></div><div class="matchgrid">'+items.map(i=>'<label class="matchitem"><input type="checkbox" value="'+i.id+'"><img alt="" src="'+i.photo+'"><strong>'+esc(i.name)+'</strong><span class="muted">'+esc(pieceType(i))+' · '+colorName(i.color)+'</span></label>').join('')+'</div><div class="actions"><button id="tryMatch" disabled>Check match</button><button class="secondary" id="clearMatch">Clear</button></div><div id="checkResult" role="status"></div></section>';
let boxes=[...document.querySelectorAll('.matchitem input')];
const selected=()=>items.filter(i=>boxes.some(b=>b.checked&&b.value===i.id));
const clearDevice=mountDevicePieces(body,update,selected,()=>{
  checkPage();
});
function update(){let count=boxes.filter(b=>b.checked).length+body.devicePieces.size;$('#selectedCount').textContent=count+' selected';$('#tryMatch').disabled=count<2||!!body.preparing;
const quick=body.querySelector('#quickMatch');
quick.disabled=$('#tryMatch').disabled;quick.hidden=!body.devicePieces.size;
quick.textContent='Check match ('+count+')';$('#checkResult').innerHTML='';
const live=body.querySelector('#liveLayers');
body.querySelector('.panel').classList.toggle('has-device',body.devicePieces.size>0);
if(!body.preparing){
 const pieces=[...selected(),...body.devicePieces.values()];
 live.innerHTML=pieces.length?mannequinMarkup(pieces):'';
 live.hidden=!pieces.length;

}
boxes.forEach(b=>b.closest('label').classList.toggle('chosen',b.checked))}
$('#autoMatch').onclick=async()=>{
let button=$('#autoMatch'),result=$('#autoResults');
button.disabled=true;button.textContent='Matching your pieces…';result.innerHTML='<p>Matching your pieces…</p>';
let suggestions;
try{suggestions=await autoSuggestions(items)}finally{button.disabled=false;button.textContent='Auto-match my closet'}
if(!result.isConnected)return;
if(!suggestions.length){result.innerHTML='<p>Try a different pair or add another piece.</p>';return}
let partial=!items.some(i=>i.category==='shoes')||!(items.some(isPreviewDress)||['top','bottom'].every(c=>items.some(i=>i.category===c)));
result.innerHTML='<section class="autoResults"><h2>Suggested matches</h2>'+(partial?'<p class="muted">These looks use the pieces you have.</p>':'')+suggestions.map((r,n)=>'<article class="autoLook">'+compactLook(r,'<button class="secondary" data-auto="'+n+'">Use this match</button>')+'</article>').join('')+'</section>';
result.querySelectorAll('.autoLook').forEach((el,n)=>wireShare(el,suggestions[n]));
wireLookButtons(result);
result.querySelectorAll('[data-auto]').forEach(b=>b.onclick=()=>{
let r=suggestions[Number(b.dataset.auto)],ids=new Set(r.list.map(i=>i.id));
if(r.list.some(i=>!boxes.some(b=>b.value===i.id))){
 checkPage();const inputs=[...main.querySelectorAll('.matchitem input')];inputs.forEach(b=>b.checked=ids.has(b.value));inputs[0]?.dispatchEvent(new Event('change'));showCheckResult(r.list,false);return;
}
clearDevice(false);boxes.forEach(box=>box.checked=ids.has(box.value));update();body.querySelector('#liveLayers').replaceChildren();showCheckResult(r.list,false);

});
};
boxes.forEach(b=>b.onchange=update);$('#clearMatch').onclick=()=>{boxes.forEach(b=>b.checked=false);clearDevice(true);if(body.isConnected)update()};
$('#tryMatch').onclick=()=>{let list=[...selected(),...body.devicePieces.values()];if(list.length>=2){
 try{
 const result=body.querySelector('#checkResult');
 body.querySelector('#liveLayers').replaceChildren();
 if(body.devicePieces.size)body.querySelector('#deviceResultSlot').append(result);
 else body.querySelector('.panel').append(result);
 showCheckResult(list,false)}catch(error){
 console.error(error);const result=body.querySelector('#checkResult');
 if(!result.querySelector('.matchresult'))result.innerHTML=mannequinMarkup(list)+'<p>Your pieces are still here. Tap Check match to retry.</p>';
 result.scrollIntoView({block:'start'});
 }
}}
}
else if(checkMode==='copy'){mountCopyLook(body)}
else{mountPhotoCheck(body)}
if(!items.length)body.insertAdjacentHTML('beforeend','<div class="actions emptyActions"><p>Your closet is empty. Add a piece or try the samples.</p><button class="secondary" onclick="startAdd()">Add an item</button><button class="secondary" onclick="loadSamples()">Try sample clothes</button></div>')
}
// Dominant color in a small square around the tapped spot.
function spotColor(canvas,x,y){
  const left=Math.max(0,Math.min(canvas.width-9,x-4)),top=Math.max(0,Math.min(canvas.height-9,y-4));
  const d=canvas.getContext('2d').getImageData(left,top,9,9).data;
  return samplePalette(d,9,9,{limit:1,step:1,preferChroma:true})[0]||null;
}

const marks={
 pieces:'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v5H3zM14 15h7v5h-7z',
 photo:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 copy:'M8 8h12v13H8z M4 16H3V3h12v1',
 shop:'M4 7h16l1 14H3z M8 10V7a4 4 0 0 1 8 0v3',
 
 share:'M12 15V3m-5 5 5-5 5 5M5 12v9h14v-9',
 tip:'M12 2v4m0 12v4M2 12h4m12 0h4M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2'
};
function glyph(key){return '<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="'+marks[key]+'"/></svg>'}
function matchSummary(r,tip){
 return '<div class="scoreSummary"><div class="checkRing" data-check-score="'+r.points+'"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="ringTrack" cx="60" cy="60" r="51"/><circle class="ringProgress" cx="60" cy="60" r="51" pathLength="100" stroke-dasharray="100" stroke-dashoffset="'+(100-r.points)+'"/></svg><div aria-hidden="true"><strong class="ringNumber">'+r.points+'</strong><small>/100</small></div></div><div><div class="eyebrow">Match score</div><span class="srOnly">'+r.points+' out of 100</span><p>'+esc(r.first)+'</p></div></div><div class="one-tip">'+glyph('tip')+'<p>'+esc(tip||r.change)+'</p></div>';
}
function scoreDetails(r){
 return '<p>'+esc(r.second)+'</p><dl>'+r.details.map(d=>'<div><dt>'+esc(d.label)+'</dt><dd>'+esc(d.text)+'</dd></div>').join('')+'</dl>';
}
function actionsFor(r,photo=false,outfitIndex=null){
 const card=photo||r.list.some(i=>i.temporary);
 const save=card?'<button data-card-save>Save card</button>':outfitIndex===null?lookButton(r.list):
  '<button data-outfit-save="'+outfitIndex+'" onclick="toggleSaved('+outfitIndex+')">'+(savedKeys.includes(r.key)?'Saved':'Save look')+'</button>';
 return '<div class="result-actions">'+save+'<button type="button" class="secondary" data-share>'+glyph('share')+'Share</button></div>';
}
function compactLook(r,extra='',n=null){
 return mannequinMarkup(r.list)+matchSummary(r)+actionsFor(r,false,n)+'<details class="more-details"><summary>More details</summary>'+extra+scoreDetails(r)+'</details>';
}
function showCheckResult(list,photo,photoReport=null){
 const r=score(list,{photo:photo||list.some(i=>i.temporary),weights:photoReport?.weights});
 const ideas=personalIdeas(suggestColorChanges(list,{photo,weights:photoReport?.weights,preferred:preferredForm,penalty:photo?0:Math.min(40,(dislikes[r.key]||0)*12)}),list,photo,photoReport?.weights);
 const styleIssue=!photo&&r.details.some(d=>d.label==='Style and formality'&&d.text===r.first);
 const tip=styleIssue?r.change:ideas[0]?.text.match(/^.*?[.!?](?=\s|$)/)?.[0]||ideas[0]?.text;
 const explanation=styleIssue?'':tip?ideas[0].text.slice(tip.length).trim():'';
 const otherIdeas=styleIssue?ideas:ideas.slice(1);
 const suggestions=otherIdeas.length?'<h3>Other ideas</h3><ul class="color-ideas">'+otherIdeas.map(i=>'<li><i class="swatch" style="background:'+i.color+'"></i><div>'+esc(i.text)+(i.gain>0&&!photo&&!i.owned?'<small>Estimated +'+i.gain+' points</small>':'')+'</div></li>').join('')+'</ul>':'';
 const source=photo?window.shareSource:null;
 const picture=photo?(source?'<img class="result-photo" alt="Your cropped outfit">':''):mannequinMarkup(list);
 const include=source?'<label class="include-photo"><input type="checkbox" checked id="sharePhoto"> Include photo on card</label>':'';
 $('#checkResult').innerHTML='<section class="matchresult">'+picture+matchSummary(r,tip)+actionsFor(r,photo)+include+
  '<details class="more-details"><summary>More details</summary>'+(explanation?'<p>'+esc(explanation)+'</p>':'')+renderOutfitInsights(photoReport)+scoreDetails(r)+suggestions+'<p class="muted">'+
  (photo?'Lighting can change the colors in a photo.':list.some(i=>i.temporary)?'This check uses color only. Save the pieces to your closet to save the look.':'This check uses color, pattern and formality.')+'</p></details></section>';
 const resultPanel=$('#checkResult .matchresult');
 if(source)resultPanel.querySelector('.result-photo').src=source.toDataURL('image/jpeg',.91);
 wireShare(resultPanel,r,source);
 if(!photo){
 const edits=document.createElement('details');edits.className='piece-colors';
 edits.innerHTML='<summary>Correct colors</summary><p class="muted">Changes to saved pieces also update your closet.</p>';
 list.forEach((item,n)=>{
  const label=document.createElement('label'),input=document.createElement('input');
  input.type='color';input.value=item.color;input.setAttribute('aria-label','Correct '+item.name);
  label.append(input,document.createTextNode(item.name+' · '+colorName(item.color)));edits.append(label);
  input.onchange=async()=>{
   const old=item.color;
   item.color=input.value;
   const row=Array.from(document.querySelectorAll('.device-row')).find(row=>row.dataset.piece===item.id);
   if(!item.temporary)try{await save()}catch{item.color=old;input.value=old;note('Could not save your correction.');return}
   if(!edits.isConnected)return;
   if(row){row.querySelector('input').value=item.color;row.querySelector('span').textContent=colorName(item.color)}
   const box=Array.from(document.querySelectorAll('.matchitem input')).find(el=>el.value===item.id);
   if(box)box.closest('label').querySelector('.muted').textContent=pieceType(item)+' · '+colorName(item.color);
   $('#autoResults').replaceChildren();
   showCheckResult(list,false);
   $('#checkResult .more-details').open=true;$('#checkResult .piece-colors').open=true;
  };
 });
 resultPanel.querySelector('.more-details summary').after(edits);
}
wireLookButtons($('#checkResult'));animateCheckScore($('#checkResult'));
$('#checkResult').scrollIntoView({behavior:motionReduced()?'auto':'smooth',block:'start'})
}
function distance(a,b){let d=Math.abs(a-b)%360;return Math.min(d,360-d)}
function score(list,{photo=false,weights=null}={}){
let key=list.map(i=>i.id).sort().join('|');
return {list,key,...evaluateLook(list,{photo,weights,preferred:preferredForm,penalty:photo?0:(dislikes[key]||0)*12})}
}
// Keep only a small beam of the best candidates at each category.
const SEARCH_BEAM=32;
function compareLooks(a,b){return b.points-a.points||(a.key<b.key?-1:a.key>b.key?1:0)}
function itemSignature(i){return [i.category,pieceType(i),i.color.toLowerCase(),i.pattern,i.formality,i.name].join(':')}
function coreSignature(r){let core=r.list.filter(i=>!['outerwear','accessory'].includes(i.category));return (core.length?core:r.list).map(itemSignature).sort().join('|')}
function retainLook(beam,r,limit,uniqueCore=false){
let match=beam.findIndex(x=>x.key===r.key||(uniqueCore&&coreSignature(x)===coreSignature(r)));
if(match>=0){if(compareLooks(r,beam[match])>=0)return;beam.splice(match,1)}
if(beam.length===limit&&compareLooks(r,beam[beam.length-1])>=0)return;
let lo=0,hi=beam.length;
while(lo<hi){let mid=(lo+hi)>>>1;if(compareLooks(r,beam[mid])<0)hi=mid;else lo=mid+1}
beam.splice(lo,0,r);if(beam.length>limit)beam.pop()
}
// Yield between stages so Auto-match can paint and remain responsive.
function* searchLooks(collection,{completeOnly=false,accessories=true,limit=SEARCH_BEAM}={}){
const buckets=new Map();
for(const item of collection){
 const role=pieceSlot(item);
 if(!buckets.has(role))buckets.set(role,[]);
 buckets.get(role).push(item);
}
const get=role=>buckets.get(role)||[];
const layers=[get('mid-layer'),get('outerwear')];
const extras=accessories?[...buckets.values()].filter(group=>group[0].category==='accessory'):[];
const optional=[...layers,...extras].filter(group=>group.length);
const separates=[get('top'),get('bottom'),get('shoes')];
const onePiece=[get('one-piece'),get('shoes')];
const bases=[separates,onePiece].filter(base=>base.every(group=>group.length));
if(completeOnly&&!bases.length)return [];
const result=[];
if(!bases.length){
 if(get('one-piece').length&&optional.length)bases.push([get('one-piece'),...optional]);
 const partial=[...separates,...optional].filter(group=>group.length);
 if(partial.length)bases.push(partial);
}
for(const base of bases){
 const complete=base===onePiece||base===separates;
 const stages=complete?[...base,...optional]:base;
 if(!stages.length)continue;
 const matches=yield* buildCandidates(stages,complete?base.length:stages.length,limit);
 for(const match of matches)retainLook(result,match,limit);
}
return result;
}
function* buildCandidates(stages,required,limit){
let beam=[],work=0;
for(let i of stages[0]){retainLook(beam,score([i]),limit);if(++work%128===0)yield}
yield;
if(stages.length===1){
let pairs=[];
for(let r of beam)for(let i of stages[0])if(i.id!==r.list[0].id){
retainLook(pairs,score([...r.list,i]),limit);if(++work%128===0)yield
}
return pairs
}
for(let n=1;n<stages.length;n++){
// Retain the best optional variation of each base combination.
const optional=n>=required,next=[];
for(const r of beam){
 let best=r;
 for(const i of stages[n]){
  const candidate=score([...r.list,i]);
  if(!optional)retainLook(next,candidate,limit);
  else if(compareLooks(candidate,best)<0)best=candidate;
  if(++work%128===0)yield;
 }
 if(optional)retainLook(next,best,limit,true);
}
beam=next;yield
}
return beam
}
function runSearch(collection,options){let it=searchLooks(collection,options),step;do{step=it.next()}while(!step.done);return step.value}
async function autoSuggestions(collection){
if(collection.length<2)return [];
let it=searchLooks(collection),step;
do{step=it.next();if(!step.done)await new Promise(resolve=>setTimeout(resolve,0))}while(!step.done);
let candidates=step.value,chosen=[],used=new Set();
while(chosen.length<3){
let best=null,bestValue=-Infinity;
for(let r of candidates){
let core=coreSignature(r);if(used.has(core))continue;
let overlap=chosen.reduce((sum,c)=>sum+r.list.filter(i=>c.list.some(x=>itemSignature(x)===itemSignature(i))).length,0);
let value=r.points-overlap*3;if(value>bestValue){best=r;bestValue=value}
}
if(!best)break;used.add(coreSignature(best));chosen.push(best)
}
return chosen
}
function savedLooks(){
let byId=new Map(items.map(i=>[i.id,i])),seen=new Set();
return savedKeys.map(key=>{
let ids=key.split('|');if(ids.length<2||new Set(ids).size!==ids.length)return null;
let list=ids.map(id=>byId.get(id));if(list.some(i=>!i))return null;
list.sort((a,b)=>cats.indexOf(a.category)-cats.indexOf(b.category)||a.id.localeCompare(b.id));
let r=score(list);if(seen.has(r.key))return null;seen.add(r.key);return r
}).filter(Boolean)
}
function lookButton(list){
if(list.some(i=>i.temporary))return '<p class="muted">This preview is temporary. Add the photos to Closet to save a look.</p>';
let key=list.map(i=>i.id).sort().join('|');
return '<button data-save-key="'+esc(key)+'">'+(savedKeys.includes(key)?'Saved':'Save look')+'</button>'
}
function wireLookButtons(root){
root.querySelectorAll('[data-save-key]').forEach(b=>b.onclick=async()=>{
let key=b.dataset.saveKey;
if(savedKeys.includes(key))savedKeys=savedKeys.filter(k=>k!==key);else savedKeys.push(key);
await save();
if(savedKeys.includes(key))playSaveFeedback(b);
document.querySelectorAll('[data-save-key]').forEach(x=>{if(x.dataset.saveKey===key)x.textContent=savedKeys.includes(key)?'Saved':'Save look'});
note(savedKeys.includes(key)?'Look saved':'Look removed')
})
}
// Other views use the same bounded complete-look search.
function combinations(collection){return runSearch(collection,{completeOnly:true,accessories:false})}
let ranked=[];
function outfits(){
let saved=savedLooks();
ranked=outfitTab==='saved'?saved:runSearch(items,{completeOnly:true,accessories:true}).slice(0,10);
main.innerHTML='<h1>Outfits</h1>'+'<div class="tabs"><button class="'+(outfitTab==='all'?'':'secondary')+'" onclick="setOutfitTab(\'all\')">Top picks</button><button class="'+(outfitTab==='saved'?'':'secondary')+'" onclick="setOutfitTab(\'saved\')">Saved ('+saved.length+')</button></div><p class="muted">'+(outfitTab==='saved'?'Your bookmarked combinations.':'Ranked by color harmony and formality.')+'</p>'+
(ranked.length?ranked.map((r,n)=>'<section class="panel outfit">'+compactLook(r,'<div class="actions"><button class="secondary" onclick="openSwap('+n+')">Swap a piece</button><button onclick="wear('+n+')">Wear today</button><button class="secondary" onclick="dislike('+n+')">Dislike</button></div>',n)+'</section>').join(''):'<section class="panel">'+(outfitTab==='saved'?'No saved looks yet. Tap Save look on a match to keep it here.':'Pair shoes with a one-piece or a top and bottom to see outfits.')+'</section>')+(outfitTab==='all'&&ranked.length?missingTip():'');
main.querySelectorAll('.outfit').forEach((el,n)=>wireShare(el,ranked[n]));}

function setOutfitTab(tab){outfitTab=tab;outfits()}
async function toggleSaved(n){let key=ranked[n].key;savedKeys=savedKeys.includes(key)?savedKeys.filter(k=>k!==key):[...savedKeys,key];await save();outfits();if(savedKeys.includes(key)){let b=main.querySelector('[data-outfit-save="'+n+'"]');if(b)playSaveFeedback(b)}note(savedKeys.includes(key)?'Look saved':'Look removed')}
function missingTip(){
let counts=Object.fromEntries(cats.map(c=>[c,items.filter(i=>i.category===c).length]));
const dresses=items.filter(isPreviewDress).length;
const mid=items.filter(i=>pieceSlot(i)==='mid-layer').length;
function count(c){let v={...counts};if(c)v[c]++;return ((v.top-dresses)*v.bottom+dresses)*v.shoes*(1+mid)*(1+v.outerwear-mid)}
let base=count();
let best=['top','bottom','shoes','outerwear'].map(category=>({category,gain:count(category)-base})).sort((a,b)=>b.gain-a.gain)[0];
return '<section class="hero"><div class="eyebrow">What’s missing</div><h2>Consider a neutral '+best.category+'</h2><p>It could add '+best.gain+' combinations using your current wardrobe. This estimate counts combinations, regardless of score.</p></section>'
}
async function dislike(n){let r=ranked[n];dislikes[r.key]=(dislikes[r.key]||0)+1;await save();outfits();note('Feedback saved')}
async function wear(n){let r=ranked[n];wearHistory.unshift({key:r.key,date:new Date().toISOString(),names:r.list.map(i=>i.name)});wearHistory=wearHistory.slice(0,100);await save();note('Added to wear history')}
function historyMarkup(){return wearHistory.length?wearHistory.map(h=>'<section class="panel historyrow"><div class="eyebrow">'+esc(new Date(h.date).toLocaleDateString())+'</div><p>'+esc(h.names.join(' · '))+'</p></section>').join(''):'<p class="muted">Tap Wear today on an outfit to start your journal.</p>'}
function appearanceSettings(){
 const active=document.documentElement.dataset.theme;
 return '<section class="panel appearance"><h2 id="appearance-title">Appearance</h2><div class="theme-choices" role="group" aria-labelledby="appearance-title">'+
 ['original','dark'].map(theme=>'<button type="button" data-appearance="'+theme+'" aria-pressed="'+(theme===active)+'"><span class="theme-sample" aria-hidden="true"><i></i><i></i><i></i></span>'+(theme==='dark'?'Dark':'Original')+'</button>').join('')+'</div></section>';
}
function selectAppearance(theme){
 document.documentElement.dataset.theme=theme;
 document.querySelector('meta[name="theme-color"]').content=theme==='dark'?'#101211':'#f6f3ed';
 main.querySelectorAll('[data-appearance]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.appearance===theme));
 try{localStorage.setItem('closet-pair-theme',theme)}
 catch{note('Appearance changed for this session only.')}
}
function settings(){main.innerHTML='<h1>Settings</h1>'+appearanceSettings()+'<section class="panel preferences"><label><input id="contrast"  type="checkbox" '+(high?'checked':'')+'> High contrast display</label><p class="muted">Color names are always shown alongside swatches.</p><label><input id="reduceMotion" type="checkbox" '+(reduceMotion?'checked':'')+'> Reduce motion</label><p class="muted">Your device’s reduced-motion setting is always respected.</p><h2>Style preferences</h2><label for="preferred">Preferred formality</label><select id="preferred">'+opts(['any',...forms],preferredForm)+'</select><h2>Wear history</h2>'+historyMarkup()+'<h2>Backup</h2><div class="actions"><button id="export">Export JSON</button><label class="button secondary">Import JSON<input id="import" type="file" accept=".json,application/json" hidden></label></div><p class="muted">Import replaces the current wardrobe after confirmation.</p><button class="secondary" onclick="loadSamples()">Add sample clothes</button></section>';main.querySelectorAll('[data-appearance]').forEach(b=>b.onclick=()=>selectAppearance(b.dataset.appearance));
$('#reduceMotion').onchange=async e=>{reduceMotion=e.target.checked;document.body.classList.toggle('reduce-motion',reduceMotion);if(reduceMotion)finishScoreAnimations();await save()};$('#preferred').onchange=async e=>{preferredForm=e.target.value;await save();note('Preference saved')};$('#contrast').onchange=async e=>{high=e.target.checked;await save();document.body.classList.toggle('contrast',high)};$('#export').onclick=()=>{let u=URL.createObjectURL(new Blob([JSON.stringify({version:1,items,dislikes,high,savedKeys,wearHistory,preferredForm,studioPrefs,plans,reduceMotion},null,2)],{type:'application/json'}));let a=document.createElement('a');a.href=u;a.download='closet-pair-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};$('#import').onchange=async e=>{try{let data=JSON.parse(await e.target.files[0].text());if(data.version!==1||!Array.isArray(data.items)||!data.items.every(i=>typeof i.id==='string'&&/^[a-zA-Z0-9-]+$/.test(i.id)&&typeof i.name==='string'&&cats.includes(i.category)&&patterns.includes(i.pattern)&&forms.includes(i.formality)&&/^#[0-9a-f]{6}$/i.test(i.color)&&typeof i.photo==='string'&&/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(i.photo)))throw Error();if(!confirm('Replace your current wardrobe with this backup?'))return;items=data.items;dislikes=Object.fromEntries(Object.entries(data.dislikes||{}).filter(([k,v])=>typeof v==='number'&&v>0));high=!!data.high;reduceMotion=!!data.reduceMotion;preferredForm=forms.includes(data.preferredForm)?data.preferredForm:'any';wearHistory=Array.isArray(data.wearHistory)?data.wearHistory.filter(h=>h&&typeof h.date==='string'&&Array.isArray(h.names)&&h.names.every(n=>typeof n==='string')).slice(0,100):[];savedKeys=Array.isArray(data.savedKeys)?data.savedKeys.filter(k=>typeof k==='string'):[];await save();if(data.studioPrefs&&styleOptions.includes(data.studioPrefs.style)&&goals.includes(data.studioPrefs.goal)){studioPrefs={style:data.studioPrefs.style,goal:data.studioPrefs.goal,ratings:data.studioPrefs.ratings||{}};await studioSave()}plans=Array.isArray(data.plans)?data.plans.filter(p=>p&&typeof p.key==='string'&&typeof p.occasion==='string'&&typeof p.form==='string'&&typeof p.date==='string'):[];await featureSave();render();note('Backup restored')}catch{note('Could not open this backup. Choose a Closet Pair JSON file.')}}}
window.addEventListener('hashchange',render);
window.addEventListener('DOMContentLoaded',async()=>{try{db=await openDB();let state=await read();if(state){items=state.items||[];dislikes=state.dislikes||{};high=!!state.high;reduceMotion=!!state.reduceMotion;preferredForm=forms.includes(state.preferredForm)?state.preferredForm:'any';wearHistory=Array.isArray(state.wearHistory)?state.wearHistory:[];savedKeys=Array.isArray(state.savedKeys)?state.savedKeys:[]}render();if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>note('Offline setup unavailable'))}catch{main.textContent='Browser storage is unavailable. Enable site storage to use Closet Pair.'}});

// Device photos belong only to the current Check screen, outside IndexedDB.
function mountDevicePieces(body,update,selected,refresh){
 const panel=body.querySelector('.panel'),button=body.querySelector('#autoMatch');
 const temp=body.devicePieces=new Map();
 button.hidden=items.length<2;
 button.insertAdjacentHTML('beforebegin','<label class="button device-pick">Choose photos<input type="file" id="devicePhotos" accept="image/*" multiple></label><p class="muted">Check the category and color before saving.</p><p id="deviceStatus" role="status"></p><div id="deviceList"></div><button id="saveDevice" hidden>Save to Closet</button><button id="quickMatch" hidden disabled>Check match</button><div id="deviceResultSlot"></div>'+(items.length?'<h3>From your closet</h3>':''));
 const input=panel.querySelector('#devicePhotos'),status=panel.querySelector('#deviceStatus'),list=panel.querySelector('#deviceList');
 const commit=panel.querySelector('#saveDevice'),quick=panel.querySelector('#quickMatch');
 const hint=input.closest('label').nextElementSibling;
 panel.classList.add('picker-panel');
 function emptyState(){panel.classList.toggle('no-pieces',!items.length&&!temp.size)}
 emptyState();
 hint.after(list,commit,status,quick);
 quick.insertAdjacentHTML('beforebegin','<div id="liveLayers" hidden></div>');
 const pending=()=>Array.from(temp.values()).filter(i=>i.temporary);
 function syncSave(){
  emptyState();
  const n=pending().length;
  commit.hidden=!n;
  commit.textContent='Save '+n+(n===1?' piece':' pieces')+' to Closet';
 }
 function refreshResult(){
  const checked=!!body.querySelector('#checkResult .matchresult');
  update();
  if(checked&&body.isConnected)panel.querySelector('#tryMatch').click();
 }
 commit.onclick=async()=>{
  const batch=pending();if(!batch.length||body.preparing)return;
  const controls=[input,commit,button,panel.querySelector('#clearMatch'),...list.querySelectorAll('button,select,input')];
  controls.push(...body.querySelectorAll('.piece-colors input'));
  controls.forEach(c=>c.disabled=true);
  body.preparing=true;
  quick.disabled=panel.querySelector('#tryMatch').disabled=true;
  const ids=new Set(batch.map(i=>i.id));
  items.push(...batch.map(({temporary,...item})=>item));
  try{
   await save();
   for(const i of batch){
    delete i.temporary;
    const n=items.findIndex(item=>item.id===i.id);
    if(n>=0)items[n]=i;
   }
   notice();syncSave();button.hidden=items.length<2;body.querySelector('.emptyActions')?.remove();
  }catch{
   items=items.filter(i=>!ids.has(i.id));
   status.textContent='Could not save. Check device storage and try again.';
  }finally{
   body.preparing=false;controls.forEach(c=>c.disabled=false);
   if(body.isConnected)refreshResult();
  }
 };
 quick.onclick=()=>panel.querySelector('#tryMatch').click();
 const notice=()=>{const saved=[...temp.values()].filter(i=>!i.temporary).length;
 status.textContent=[saved?saved+' saved to Closet.':'',temp.size>saved?(temp.size-saved)+' temporary.':''].join(' ').trim()};
 const defaults=['Top','Bottom','Jacket','Shoes','Accessory'];
 input.onchange=async()=>{
  const files=Array.from(input.files||[]);if(!files.length)return;
  input.disabled=true;commit.disabled=true;body.preparing=true;
  panel.querySelector('#clearMatch').disabled=true;button.disabled=true;
  update();const added=[];
  try{
  let errors=0;
  for(const file of files){
   if(!body.isConnected)break;
   status.textContent='Preparing photo '+(added.length+errors+1)+' of '+files.length+'…';
   const url=URL.createObjectURL(file);
   try{
    const im=new Image();
    await new Promise((ok,fail)=>{im.onload=ok;im.onerror=fail;im.src=url});
    const c=document.createElement('canvas'),s=Math.min(1,850/Math.max(im.width,im.height));
    c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);
    c.getContext('2d').drawImage(im,0,0,c.width,c.height);
    const photo=file.type==='image/png'?c.toDataURL('image/png'):c.toDataURL('image/jpeg',.91);
    if(!photo.startsWith('data:image/'))throw Error('Image could not be read');
    const cut=await makeCutout(photo).catch(()=>null);
    if(!body.isConnected)break;
    let color='#777777';
    let narrow=false;
    try{
     const garment=cut?await garmentCanvas(cut):c;
     narrow=!!cut&&garment.width<garment.height*.6;
     color=detect(garment)||color;
    }catch{}
    im.src='';c.width=c.height=1;
    const occupied=new Set([...selected(),...temp.values()].map(i=>i.category));
    const name=narrow&&!occupied.has('bottom')?'Bottom':defaults.find(k=>!occupied.has(typeCatalog.get(k).category))||'Accessory';
    const i={id:uid(),category:typeCatalog.get(name).category,garmentType:name,name,color,photo,pattern:'solid',formality:'casual',temporary:true};
    temp.set(i.id,i);added.push(i);
    const row=document.createElement('div');row.className='device-row';row.dataset.piece=i.id;
    row.innerHTML='<img alt="Selected garment"><div><label>Category<select>'+typeOptions(name)+'</select></label><label>Color <input type="color" value="'+color+'"> <span>'+esc(colorName(color))+'</span></label><button class="secondary">Remove</button></div>';
    row.querySelector('img').src=photo;
    const changed=async()=>{
     row.querySelector('span').textContent=colorName(i.color);
     body.querySelector('#autoResults').replaceChildren();
     refreshResult();
     if(!i.temporary)try{await save()}catch{status.textContent='Could not save the latest edit. Check available device storage.'}
    };
    row.querySelector('select').onchange=e=>{i.name=i.garmentType=e.target.value;i.category=typeCatalog.get(i.name).category;changed()};
    row.querySelector('input').onchange=e=>{i.color=e.target.value;changed()};
    row.querySelector('button').textContent='Unselect';row.querySelector('button').onclick=()=>{temp.delete(i.id);cutoutCache.delete(photo);row.remove();syncSave();update();notice();if(!i.temporary)note('Removed from this match. Still saved in Closet.')};
    if(!cut)row.insertAdjacentHTML('beforeend','<small>Using the original photo. Check the color.</small>');
    list.append(row);update();
   }catch(e){console.warn('Could not open garment',e);errors++}finally{URL.revokeObjectURL(url)}
  }
  if(!body.isConnected)return;
  notice();
  if(errors)status.textContent+=' '+errors+' could not open. Try JPEG or PNG.';

  }finally{
    input.value='';input.disabled=false;commit.disabled=false;syncSave();body.preparing=false;
    panel.querySelector('#clearMatch').disabled=false;button.disabled=false;
    if(body.isConnected){button.hidden=items.length<2;update();if(items.length)body.querySelector('.emptyActions')?.remove()}
  }
 };
 return (redraw)=>{for(const i of temp.values())cutoutCache.delete(i.photo);temp.clear();syncSave();list.replaceChildren();status.textContent='';if(redraw)refresh()};
}
