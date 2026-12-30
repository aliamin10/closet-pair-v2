'use strict';
const $=s=>document.querySelector(s), main=$('#main');
const cats=['top','bottom','shoes','outerwear','accessory'], patterns=['solid','striped','patterned'], forms=['casual','smart casual','formal'];
let db, items=[], dislikes={}, high=false, draft=null, editing=null, catFilter='', colorFilter='', searchTerm='', savedKeys=[], outfitTab='all', wearHistory=[], preferredForm='any', personalize=true;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid=()=>crypto.randomUUID();
function note(message,undo){
 const el=$('#notice');
 el.replaceChildren(message);
 clearTimeout(note.timer);
 if(undo){
  const b=document.createElement('button');
  b.textContent='Undo';
  b.onclick=async()=>{b.disabled=true;await undo();note('Undone')};
  el.append(b);
 }
 note.timer=setTimeout(()=>el.replaceChildren(),undo?7500:3000);
}
function openDB(){return new Promise((resolve,reject)=>{let r=indexedDB.open('closet-pair',1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function read(){return new Promise((resolve,reject)=>{let r=db.transaction('state').objectStore('state').get('wardrobe');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
// Serialize writes across tabs. A settings change patches the latest snapshot.
// Never replace a newer closet with an older tab's in-memory copy.
let revision=0;
function restoreState(state={}){
 revision=state.revision||0;
 items=state.items||[];dislikes=state.dislikes||{};high=!!state.high;
 savedKeys=state.savedKeys||[];wearHistory=state.wearHistory||[];
 preferredForm=state.preferredForm||'any';personalize=state.personalize!==false;reduceMotion=!!state.reduceMotion;
}
function save(setting=null,backup=null,restored=null){
 const values=restored||{items,dislikes,high,savedKeys,wearHistory,preferredForm,personalize,reduceMotion};
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('state','readwrite'),store=tx.objectStore('state');
  const get=store.get('wardrobe');
  let next,refresh=false,conflict=false;
  get.onsuccess=()=>{
   const latest=get.result||{};
   const version=latest.revision||0;
   refresh=version!==revision;
   if(refresh&&!setting){conflict=true;tx.abort();return}
   next=setting?{...latest,[setting]:values[setting]}:values;
   next.revision=version+1;
   store.put(next,'wardrobe');
   if(backup){
    store.put(backup.plans,'plans');
    store.put(backup.studioPrefs,'studio');
   }
  };
  tx.oncomplete=()=>{
   revision=next.revision;
   if(refresh){restoreState(next);render()}
   resolve();
  };
  tx.onabort=()=>{
   if(conflict){
    alert('Your closet changed in another tab. This change was not saved. Please retry after the refresh.');
    location.reload();
   }else note('Could not save. Check available storage and try again.');
   reject(tx.error||new Error('Closet changed in another tab'));
  };
 });
}
function rgb(hex){return [1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))}
function hsv(hex){let [r,g,b]=rgb(hex).map(x=>x/255),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min,h=d===0?0:max===r?((g-b)/d)%6:max===g?(b-r)/d+2:(r-g)/d+4;return [(h*60+360)%360,max?d/max:0,max]}
function isWarmNeutral(h,s,v){return h>=20&&h<=70&&s>=.12&&s<=.45&&v>.55}
function family(hex){
  const [h,s,v]=hsv(hex),[r,g,b]=rgb(hex),hi=Math.max(r,g,b),spread=hi-Math.min(r,g,b);
  if(hi<18||spread<5||isWarmNeutral(h,s,v))return 'neutral';
  const [l,a,z]=colorLab(r,g,b),strength=Math.hypot(a,z);
  // Small channel differences in shadows can be camera noise. Require
  // a measurable tint before naming a near-neutral fabric.
  if(h>=82&&h<165&&g-r>=4&&g-b>=2&&a<=-2.7&&
     ((l<42&&s>=.065)||(s>=.09&&strength>=6)))return 'green';
  if(h>=198&&h<246&&b-r>=9&&z<=-5.5&&s>=.10)return 'blue';
  if(h>=165&&h<198&&s>=.11&&a<-5&&strength>=6)return 'teal';
  // Weak red and violet casts are common on dark neutrals under indoor light.
  if(l<32&&(h>=255||h<12)&&strength<8&&s<.27)return 'neutral';
  if(h>=20&&h<=70&&v<=.55&&s<.18)return 'neutral';
  const darkDye=hi>=20&&spread>=6&&s>=.16&&strength>=5;
  if((v<.16&&!darkDye)||s<.12||(s<.18&&!darkDye&&!(h>=20&&h<=70)))return 'neutral';
  if((h>=315&&h<353&&v>=.6)||(v>.72&&s<.48&&(h>=345||h<9)))return 'pink';
  if(h>=12&&h<48&&v<.63)return 'orange';
  if(h>=50&&h<70&&v<.60)return 'green';
  return h<18||h>=345?'red':h<48?'orange':h<70?'yellow':h<165?'green':h<198?'teal':h<255?'blue':h<315?'purple':'pink';
}
// Use the same vocabulary for a measured color wherever it appears.
function colorName(hex){
  const [h,s,v]=hsv(hex),f=family(hex);
  // Give muted warm grays and dusty purples the same name on either
  // side of the neutral threshold. Keep the scoring families intact.
  if(h>=20&&h<48&&v>.55&&v<.76&&s>=.09&&s<.2)return 'taupe';
  if(h>=300&&h<=340&&v>=.28&&v<.5&&s>=.16&&s<=.28)return 'plum';
  if(isWarmNeutral(h,s,v)){
    if(v>=.90)return s>.31&&h<40?'peach':'cream';
    if(h>=48)return 'khaki';
    return v>=.79?'beige':'tan';
  }
  if(f==='neutral'){
    if(v<.15)return 'black';
    if(h>=20&&h<=70&&v>=.38&&s>=.12)return 'warm gray';
    if(v<.29)return 'charcoal';
    if(v>.94&&s<.035)return 'white';
    if(v>.88)return 'off white';
    return v>.63?'light gray':'gray';
  }
  if(h>=325&&h<358&&v<.6&&s>.28)return 'burgundy';
  if(f==='green'){
    if(h<90&&s>.65&&v>.64)return 'lime green';
    if(h<95&&v<.78)return v<.4?'dark olive green':'olive green';
    if(h<90&&s>.6)return 'lime green';
    if(v<.26||v<.31&&s<.23)return 'dark green';
    if(v<.46)return 'forest green';
    if(s<.38)return v>.74?'mint green':'sage green';
    if(h>=143&&s>.62&&v<.76)return 'emerald green';
  }
  if(f==='teal')return s<.20?'blue gray':v>.68?'turquoise':'teal';
  if(f==='blue'){
    if(h>=210&&h<=245&&s>.68&&v>=.48)return 'royal blue';
    if((v<.45&&s>=.20)||(v<.55&&s>=.35))return 'navy blue';
    if(s<.2)return 'blue gray';
    if(v>.74&&s<.53)return 'sky blue';
    if(v<.73&&s<.6)return 'denim blue';
  }
  if(f==='purple'&&s<.48&&v>.64)return 'lavender';
  if(f==='purple'&&v<.5&&s<.6)return 'plum';
  if(f==='orange'){
    if(h>=37&&s>.5&&v<.80)return 'mustard';
    if(v<.63)return 'brown';
    if(h<25&&v<.79&&s>.5)return 'rust';
    if(h>=25&&h<40&&s<=.57&&v<.86)return 'camel';
  }
  if(f==='pink')return v<.5?'plum':v<.72&&s<.50?'dusty rose':'pink';
  if(f==='yellow'&&v<.78)return 'mustard';
  return (v<.5?'dark ':s<.4?'muted ':'')+f;
}
function samplePhoto(cat,hex,pattern){return CollectionArt.sample(cat,hex,pattern)}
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
async function loadSamples(){
 const additions=samples().filter(s=>!items.some(i=>i.name===s.name&&i.color===s.color&&i.category===s.category));
 if(!additions.length){note('Sample clothes are already in your closet.');return}
 items.push(...additions);
 await save();render();note('Sample clothes added');
}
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
 return type;
}

function startAdd(id){editing=id||null;draft=id?{...items.find(i=>i.id===id)}:{name:'',category:'top',pattern:'solid',formality:'casual',color:'#536b8a',photo:''};go('add')}
let source=null;
function addPage(){if(!draft){editing=null;draft={name:'',category:'top',pattern:'solid',formality:'casual',color:'#536b8a',photo:''}}main.innerHTML=heading('Wardrobe studio',editing?'Edit item':'Add an item')+'<section class="panel"><label class="button device-pick add-photo">'+glyph('photo')+'Take or choose a photo<input id="file" type="file" accept="image/*"></label><p class="muted">Crop one piece to check its colors, category and style on this device. First use loads about 25 MB.</p><div id="cropControls" hidden><div id="cropWorkspace"></div><label><input id="cleanBg" type="checkbox"> Remove simple background</label><button id="applyCrop">Apply crop &amp; analyze</button></div><img id="preview" alt="Cropped clothing photo; tap to pick a color"  '+(draft.photo?'src="'+draft.photo+'"':'hidden')+'><p class="muted" id="pickHint" '+(draft.photo?'':'hidden')+'>Tap the photo to pick a color.</p><button id="inspectPhoto" type="button" class="secondary" '+(draft.photo?'':'hidden')+'>'+PhotoZoom.expand+' Zoom photo</button><div id="refineItem"></div><p role="status" id="garmentStatus"></p><div class="garment-read" id="garmentRead"></div><button class="secondary" id="readAgain" hidden>Recheck photo</button><label>Item name</label><input id="itemName" maxlength="60" value="'+esc(draft.name)+'"><label for="category">Category</label><select id="category">'+typeOptions(pieceType(draft))+'</select><label>Pattern</label><select id="pattern">'+opts(['Not set',...patterns],draft.patternKnown===false?'Not set':draft.pattern)+'</select><label for="formality">Style and formality</label><select id="formality">'+opts(['Not set',...forms],draft.formalityKnown===false?'Not set':draft.formality)+'</select><label for="color">Color · tap to correct</label><input id="color" type="color" value="'+draft.color+'"> <span id="colorLabel">'+colorName(draft.color)+'</span><p class="muted">Adjust the color if the background affected detection.</p><button id="saveItem">Save item</button></section>';
const category=$('#category');
 const refinement=$('#refineItem');
 function refreshRefine(){
  refinement.replaceChildren();
  if(!draft.photo)return;
  $('#preview').src=refinedPhoto(draft)||draft.photo;
  addRefinement(refinement,draft,async choice=>{
   if(choice)draft.aiCutout=choice;else delete draft.aiCutout;
   $('#preview').src=choice||draft.photo;
   note('Preview changed. Save the item to keep it.');
  });
 }
 refreshRefine();
const review=()=>$('#saveItem').textContent='Save as '+category.selectedOptions[0].text;
category.onchange=review;review();
GarmentFields.build($('#pattern'),$('#formality'),draft);
const reader=GarmentAnalysis.mountEditor(draft,review);
source=null;
const workspace=$('#cropWorkspace');
let selection,request=0;
$('#inspectPhoto').onclick=()=>PhotoZoom.inspect(draft.originalPhoto||draft.photo,draft.name||'Photo detail');
$('#file').onchange=e=>{
 const file=e.target.files[0];if(!file)return;
 e.target.value=''; // Let the user crop the same original again.
 const current=++request,url=URL.createObjectURL(file),im=new Image();
 im.onload=()=>{
  URL.revokeObjectURL(url);
  if(!workspace.isConnected||current!==request)return;
  source=im;refinement.replaceChildren();
  $('#preview').hidden=$('#pickHint').hidden=$('#inspectPhoto').hidden=true;
  $('#cropControls').hidden=false;
  selection=PhotoZoom.mount(workspace,im,{inline:true});
  requestAnimationFrame(()=>{
   if(workspace.isConnected&&source===im&&$('#applyCrop').getBoundingClientRect().bottom>innerHeight-84)
    workspace.scrollIntoView({block:'start',behavior:'instant'});
  });
 };
 im.onerror=()=>{URL.revokeObjectURL(url);if(workspace.isConnected&&current===request)note('Could not open this photo. Try a JPEG or PNG.')};
 im.src=url;
};
$('#applyCrop').onclick=()=>{
 if(!source||!selection)return;
 const box=selection(),c=document.createElement('canvas');
 // Keep the model input and cleanup work bounded independently of the display.
 const analysisCanvas=document.createElement('canvas');
 PhotoZoom.draw(analysisCanvas,source,box,850);
 if($('#cleanBg').checked){
  c.width=analysisCanvas.width;c.height=analysisCanvas.height;
  c.getContext('2d').drawImage(analysisCanvas,0,0);
 }else PhotoZoom.draw(c,source,box,1440);
delete draft.originalPhoto;delete draft.aiCutout;
if($('#cleanBg').checked){draft.originalPhoto=c.toDataURL('image/png');if(!removeBackground(c))delete draft.originalPhoto;draft.photo=c.toDataURL('image/png')}else{draft.photo=c.toDataURL('image/jpeg',.92)}
let detected;
if($('#cleanBg').checked)detected=draft.originalPhoto?detect(c):null;
else{
 const sample=document.createElement('canvas');sample.width=analysisCanvas.width;sample.height=analysisCanvas.height;
 sample.getContext('2d').drawImage(analysisCanvas,0,0);removeBackground(sample);
 detected=detect(sample);
}if(detected){draft.color=detected;$('#color').value=detected;$('#colorLabel').textContent=colorName(detected)}else{draft.color=$('#color').value;note('Could not isolate clothing. Current color kept. Tap to correct.')}
refreshRefine();$('#preview').hidden=$('#pickHint').hidden=$('#inspectPhoto').hidden=false;
$('#cropControls').hidden=true;workspace.replaceChildren();selection=null;source=null;
reader.run(analysisCanvas)};
$('#preview').onclick=e=>{let picked=pickPhotoColor(e.currentTarget,e.clientX,e.clientY);if(!picked){note('That spot is transparent. Tap the garment.');return}$('#color').value=picked;$('#color').dispatchEvent(new Event('input'));note('Color selected')};
$('#color').oninput=e=>{draft.color=e.target.value;$('#colorLabel').textContent=colorName(draft.color);reader.render()};
$('#saveItem').onclick=async()=>{if(source){note('Apply the crop first');return}if(!draft.photo){note('Choose and crop a photo first');return}let item={...draft,id:draft.id||uid(),name:$('#itemName').value.trim()||category.value,garmentType:category.value,category:typeCatalog.get(category.value).category,patternKnown:$('#pattern').value!=='Not set',formalityKnown:$('#formality').value!=='Not set',pattern:patterns.includes($('#pattern').value)?$('#pattern').value:'solid',formality:forms.includes($('#formality').value)?$('#formality').value:'casual',color:$('#color').value};
GarmentFields.store(item,$('#pattern').value,$('#formality').value);
// Recheck can change the draft type. Compare the automatic name against
// the original saved item so the old guess does not remain on its card.
const original=editing&&items.find(i=>i.id===editing);
if(original&&item.name===original.name&&original.name.toLowerCase()===pieceType(original).toLowerCase()&&item.garmentType!==pieceType(original))item.name=item.garmentType;
const previous=items;items=editing?items.map(i=>i.id===item.id?item:i):[...items,item];
try{await save()}catch{items=previous;note('Could not save. Check device storage.');return}draft=null;editing=null;go('wardrobe');note('Item saved')}}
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
  const rect=img.getBoundingClientRect(),style=getComputedStyle(img);
  if(!img.complete||!img.naturalWidth||!rect.width||!rect.height)return null;
  // Both Add and Pick pieces center the image with object-fit: contain.
  // Ignore padding and letterboxing, especially on tall product photos.
  const inset=side=>parseFloat(style['padding'+side])+parseFloat(style['border'+side+'Width']);
  const w=rect.width-inset('Left')-inset('Right'),h=rect.height-inset('Top')-inset('Bottom');
  const scale=Math.min(w/img.naturalWidth,h/img.naturalHeight);
  if(!(scale>0))return null;
  const x=Math.floor((clientX-rect.left-inset('Left')-w/2)/scale+img.naturalWidth/2);
  const y=Math.floor((clientY-rect.top-inset('Top')-h/2)/scale+img.naturalHeight/2);
  if(x<0||y<0||x>=img.naturalWidth||y>=img.naturalHeight)return null;
  const c=document.createElement('canvas');c.width=c.height=9;
  const ctx=c.getContext('2d');
  ctx.drawImage(img,4-x,4-y);
  return fabricSpot(ctx.getImageData(0,0,9,9).data);
}

function wardrobe(){
main.innerHTML='<div class="sectionhead">'+'<h1>Closet <small class="index-count">'+items.length+'</small></h1>'+'<button onclick="startAdd()">+ Add item</button></div><label class="srOnly" for="search">Search your closet</label><input id="search" type="search" placeholder="Search by name, color or style" value="'+esc(searchTerm)+'"><div class="filters"><select id="catF" aria-label="Filter by category"><option value="">All categories</option>'+typeOptions(catFilter,true)+'</select><select id="colF" aria-label="Filter by color"><option value="">All colors</option>'+opts(['neutral','red','orange','yellow','green','teal','blue','purple','pink'],colorFilter)+'</select></div><div id="cards" class="grid"></div>';
$('#cards').onclick=e=>{
 const thumb=e.target.closest('.inspect-piece');
 if(!thumb)return;
 const item=items.find(i=>i.id===thumb.querySelector('img').dataset.closetPiece);
 if(item)PhotoZoom.inspect(item.originalPhoto||item.photo,item.name);
};
$('#search').oninput=e=>{searchTerm=e.target.value;cards()};$('#catF').value=catFilter;$('#colF').value=colorFilter;$('#catF').onchange=e=>{catFilter=e.target.value;cards()};$('#colF').onchange=e=>{colorFilter=e.target.value;cards()};cards()}
function cards(){if(!items.length){$('#cards').innerHTML='<div class="empty-closet"><div class="collection-art" aria-hidden="true"><canvas width="990" height="540"></canvas></div><h2>Your closet is empty</h2><p>Add your first piece or try the samples.</p><button class="secondary" onclick="loadSamples()">Try sample clothes</button></div>';CollectionArt.cover($('#cards canvas'));return}let list=items.filter(i=>(!searchTerm||[i.name,pieceType(i),i.category,i.patternKnown===false?'':GarmentFields.textureOf(i),i.formalityKnown===false?'':GarmentFields.styleOf(i),colorName(i.color)].join(' ').toLowerCase().includes(searchTerm.trim().toLowerCase()))&&(!catFilter||'group-'+typeCatalog.get(pieceType(i)).group===catFilter||pieceType(i)===catFilter)&&(!colorFilter||family(i.color)===colorFilter));$('#cards').innerHTML=list.map(i=>'<article class="card"><button class="inspect-piece" type="button" aria-label="Zoom photo of '+esc(i.name)+'"><img data-closet-piece="'+esc(i.id)+'" loading="lazy" alt="'+esc(i.name)+'" src="'+i.photo+'">'+PhotoZoom.expand+'</button><div class="info"><strong>'+esc(i.name)+'</strong><div class="muted"><span class="swatch" style="background:'+i.color+'"></span>'+colorName(i.color)+(i.name===pieceType(i)?'':' · '+esc(pieceType(i)))+'</div><div class="muted">'+[i.patternKnown===false?'':GarmentFields.textureOf(i),i.formalityKnown===false?'':GarmentFields.styleOf(i)].filter(Boolean).join(' · ')+'</div><div class="actions"><button class="secondary" onclick="startAdd(\''+i.id+'\')">Edit</button><button class="danger" onclick="removeItem(\''+i.id+'\')">Delete</button></div></div></article>').join('')||'<p>No matches. Try a different search or filter.</p>'}
async function removeItem(id){
 const n=items.findIndex(i=>i.id===id);
 if(n<0)return;
 const affected=savedKeys.filter(key=>key.split('|').includes(id));
 if(!confirm('Delete this item?'+(affected.length?' This will also remove '+affected.length+' saved '+(affected.length===1?'look.':'looks.') :'')))return;
 const [removed]=items.splice(n,1);
 savedKeys=savedKeys.filter(k=>!affected.includes(k));
 await save();render();note('Item deleted',async()=>{
  if(items.some(i=>i.id===id))return;
  items.splice(n,0,removed);savedKeys.push(...affected.filter(k=>!savedKeys.includes(k)));
  await save();render();
 });
}
function setCheckMode(mode){
 if(mode===checkMode&&$('#checkBody'))return;
 checkMode=mode;checkPage();
}
function checkPage(){
main.innerHTML='<h1 class="check-title">Do these <em>match?</em></h1><div class="checkchoices" aria-label="Check method"><button class="'+(checkMode==='items'?'':'secondary')+'" aria-pressed="'+(checkMode==='items')+'" onclick="setCheckMode(\'items\')">' +glyph('pieces')+'Pick pieces</button><button class="'+(checkMode==='photo'?'':'secondary')+'" aria-pressed="'+(checkMode==='photo')+'" onclick="setCheckMode(\'photo\')">' +glyph('photo')+'Check a photo</button><button class="'+(checkMode==='copy'?'':'secondary')+'" aria-pressed="'+(checkMode==='copy')+'" onclick="setCheckMode(\'copy\')">' +glyph('copy')+'Copy this look</button></div><div id="checkBody"></div>';
let body=$('#checkBody');
if(checkMode==='items'){
body.innerHTML=`<section class="panel picker-panel">
 <div class="sectionhead">
  <h2>${items.length?'Build a look':'Start with photos'}</h2>
  <span class="score" id="selectedCount">0 selected</span>
  <button id="aiCutout" class="secondary" aria-expanded="false" aria-controls="aiPicker" title="Compare an optional AI cutout">Refine edges</button>
 </div>
 <div class="build-actions">
  <label class="button device-pick">${glyph('upload')}Choose photos<input type="file" id="devicePhotos" accept="image/*" multiple></label>
  <button id="autoMatch">${glyph('auto')}Auto-match</button>
 </div>
 <p class="analysis-note">One piece per photo. AI checks colors and tags on your device. About 25 MB on first use.</p>
 <section id="aiPicker" hidden>
  <h3>Refine one piece</h3>
  <p class="muted">Compare the edges before you choose. Your photo stays on this device.</p>
  <label class="button device-pick">Choose a photo<input id="aiPhoto" type="file" accept="image/*"></label>
  <div id="aiPieces"></div>
 </section>
 <div id="autoResults" aria-live="polite"></div>
 <p id="deviceStatus" role="status"></p>
 <button id="saveDevice" hidden>Save to Closet</button>
 <div id="deviceList"></div>
 <div id="liveLayers" hidden></div>
 ${items.length?'<h3>Your closet <small class="index-count">'+items.length+'</small></h3>':''}
 `+'<div class="matchgrid">'+items.map(i=>'<label class="matchitem"><input type="checkbox" value="'+i.id+'"><img loading="lazy" data-closet-piece="'+esc(i.id)+'" alt="" src="'+i.photo+'"><strong>'+esc(i.name)+'</strong><span class="muted">'+esc(pieceType(i))+' · '+colorName(i.color)+'</span></label>').join('')+'</div><div class="actions match-actions"><button id="completeMatch" hidden>Auto-match</button><button id="tryMatch" disabled>Check match</button><button class="secondary" id="clearMatch">Clear</button></div><div id="checkResult" role="status"></div></section>';
let boxes=[...document.querySelectorAll('.matchitem input')];
const selected=()=>items.filter(i=>boxes.some(b=>b.checked&&b.value===i.id));
const includedUploads=()=>Array.from(body.devicePieces.values()).filter(i=>!body.excluded.has(i.id));
const picked=()=>[...selected(),...includedUploads()];
const clearDevice=mountDevicePieces(body,update,()=>{
  checkPage();
});
const grid=body.querySelector('.matchgrid'),dock=body.querySelector('.match-actions');
let generation=0;
if(boxes.length){
 grid.insertAdjacentHTML('beforebegin','<div class="pick-filter"><input id="pickSearch" type="search" aria-label="Search closet pieces" placeholder="Search"><select id="pickCat" aria-label="Filter closet pieces"><option value="">All categories</option>'+typeOptions('',true)+'</select></div><p id="noPieces" class="muted" hidden>No pieces found. Try another search or category.</p>');
 const filter=()=>{
  const term=$('#pickSearch').value.trim().toLowerCase(),cat=$('#pickCat').value;
  let count=0;
  boxes.forEach((box,n)=>{
   const item=items.find(i=>i.id===box.value),type=pieceType(item);
   const match=(!cat||cat===type||cat==='group-'+typeCatalog.get(type).group)&&[item.name,type,colorName(item.color),item.category].join(' ').toLowerCase().includes(term);
   box.closest('label').hidden=!match;
   if(match)count++;
  });
  $('#noPieces').hidden=count>0;
 };
 $('#pickSearch').oninput=filter;$('#pickCat').onchange=filter;
}
$('#completeMatch').onclick=()=>$('#autoMatch').click();
function update(){
 if(body.closePicker)body.closePicker();
 generation++;
 body.querySelector('#autoResults').replaceChildren();
 const pieces=picked(),count=pieces.length;
 $('#selectedCount').textContent=count+' selected';
 $('#tryMatch').disabled=count<2||!!body.preparing;
 $('#completeMatch').hidden=!count;
 $('#tryMatch').hidden=count===1;
$('#tryMatch').textContent=count?'Check match ('+count+')':'Check match';
dock.classList.toggle('active',count>0);
dock.hidden=!count&&!body.devicePieces.size;
body.querySelector('.panel').classList.toggle('has-selection',count>0);

$('#checkResult').innerHTML='';
const live=body.querySelector('#liveLayers');
body.querySelector('.panel').classList.toggle('has-device',body.devicePieces.size>0);
if(!body.preparing){

 live.innerHTML=pieces.length?mannequinMarkup(pieces):'';
 live.hidden=!pieces.length;

}
boxes.forEach(b=>b.closest('label').classList.toggle('chosen',b.checked))}
$('#autoMatch').onclick=async()=>{
const button=$('#autoMatch'),result=$('#autoResults'),complete=$('#completeMatch');
if(body.preparing||button.disabled)return;
const picks=picked(),ticket=++generation;
const collection=[...items.filter(i=>!body.devicePieces.has(i.id)),...includedUploads()];
function message(text){
 result.textContent=text;
 result.scrollIntoView({block:'nearest'});
}
body.closePicker();
body.querySelector('#checkResult').replaceChildren();
if(collection.length<2){
 message(!collection.length?'Choose two photos or add clothes to your closet to get suggestions.':'Add a different kind of piece to make a pair, like a top with jeans.');
 return;
}
button.disabled=complete.disabled=true;
button.textContent='Matching…';
message('Looking for outfits…');
try{
 const {suggestions,alternatives}=await matchSelection(collection,picks);
 if(ticket!==generation||!body.isConnected)return;
 if(!suggestions.length){
  const same=collection.every(i=>pieceSlot(i)===pieceSlot(collection[0]));
  message(same?'These pieces all fill the same role. Check the categories or add a different kind of piece.':'Try a top and bottom or a one-piece with shoes. Check the categories on your photos.');
  return;
 }
 const recommend=createRecommendations();
 const exact=suggestions.length===1&&picks.length===suggestions[0].list.length&&!alternatives;
 const temporary=suggestions.some(r=>r.list.some(i=>i.temporary));
 const hint=alternatives?'We used similar pieces as alternatives, one per look.':exact?'Here’s how your selected pieces work together.':'';
 const intro=temporary?[hint,'Review the suggestions and save the look you like.'].filter(Boolean).join(' '):hint||recommendationIntro();
 const feedback=r=>'<div class="actions pick-actions"'+(r.list.some(i=>i.temporary)?' hidden':'')+'><button data-wear>Wear today</button><button class="secondary" data-dislike>Dislike</button></div>';
 result.innerHTML='<section class="autoResults"><h2>'+(exact?'Your match':'Suggested matches')+'</h2>'+'<p class="muted">' +intro+'</p>'+suggestions.map((r,n)=>'<article class="autoLook">'+compactLook(r,feedback(r),null,recommend)+'<button class="secondary" data-auto="'+n+'">Use this match</button></article>').join('')+'</section>';
 dock.classList.remove('active');
 result.scrollIntoView({block:'start',behavior:motionReduced()?'auto':'smooth'});
 result.querySelectorAll('.autoLook').forEach((el,n)=>{
  const r=suggestions[n];
  wireShare(el,r);
  const wearButton=el.querySelector('[data-wear]'),dislikeButton=el.querySelector('[data-dislike]');
  const refresh=()=>{if(result.isConnected&&result.querySelector('.autoLook')&&!body.preparing)button.click()};
  if(wearButton)wearButton.onclick=()=>wearLook(r,refresh);
  if(dislikeButton)dislikeButton.onclick=()=>dislikeLook(r,refresh);
 });
 wireLookButtons(result);
 result.querySelectorAll('[data-auto]').forEach(b=>b.onclick=()=>{
 const r=suggestions[Number(b.dataset.auto)],ids=new Set(r.list.map(i=>i.id));
 for(const row of body.querySelectorAll('.device-row')){
  const included=ids.has(row.dataset.piece);
  row.querySelector('.include-piece').checked=included;
  if(included)body.excluded.delete(row.dataset.piece);else body.excluded.add(row.dataset.piece);
 }
if(r.list.some(i=>!body.devicePieces.has(i.id)&&!boxes.some(b=>b.value===i.id))){
 for(const item of r.list){
  if(body.devicePieces.has(item.id)||boxes.some(b=>b.value===item.id))continue;
  const label=document.createElement('label');label.className='matchitem';
  label.innerHTML='<input type="checkbox"><img alt=""><strong></strong><span class="muted"></span>';
  const input=label.querySelector('input');input.value=item.id;input.onchange=update;
  label.querySelector('img').src=item.photo;label.querySelector('strong').textContent=item.name;
  label.querySelector('span').textContent=pieceType(item)+' · '+colorName(item.color);
  grid.append(label);boxes.push(input);
 }
}
boxes.forEach(box=>box.checked=ids.has(box.value));update();$('#tryMatch').click();
 });
}catch(error){
 console.warn('Auto-match',error);
 if(ticket===generation&&body.isConnected)message('Could not finish matching. Check the categories and tap Auto-match again.');
}finally{
 button.disabled=!!body.preparing;complete.disabled=!!body.preparing;button.innerHTML=glyph('auto')+'Auto-match';
}
};
boxes.forEach(b=>b.onchange=update);$('#clearMatch').onclick=()=>{boxes.forEach(b=>b.checked=false);clearDevice(true);if(body.isConnected)update()};
$('#tryMatch').onclick=()=>{const list=picked();if(list.length>=2&&!body.preparing){
 generation++;body.querySelector('#autoResults').replaceChildren();
 try{
 const result=body.querySelector('#checkResult');
 const shoes=list.filter(i=>i.category==='shoes').length;
 if(shoes>1){
  result.textContent='Choose one pair of shoes for this outfit. You can try the other pair next.';
  result.scrollIntoView({block:'center'});return;
 }
 body.querySelector('#liveLayers').replaceChildren();
 body.querySelector('.panel').append(result);
 showCheckResult(list,false)}catch(error){
 console.error(error);const result=body.querySelector('#checkResult');
 if(!result.querySelector('.matchresult'))result.innerHTML=mannequinMarkup(list)+'<p>Your pieces are still here. Tap Check match to retry.</p>';
 result.scrollIntoView({block:'start'});
 }
}}
update();
}
else if(checkMode==='copy'){mountCopyLook(body)}
else{mountPhotoCheck(body)}
if(!items.length)body.insertAdjacentHTML('beforeend','<div class="actions emptyActions"><p>Build your closet</p><button class="secondary" onclick="startAdd()">Add an item</button><button class="secondary" onclick="loadSamples()">Try sample clothes</button></div>')
}
// Sample the original canvas, never an overlay or a selection marker.
function spotColor(canvas,x,y){
  if(!canvas.width||!canvas.height)return null;
  x=Math.max(0,Math.min(canvas.width-1,Math.floor(x)));
  y=Math.max(0,Math.min(canvas.height-1,Math.floor(y)));
  return fabricSpot(canvas.getContext('2d').getImageData(x-4,y-4,9,9).data);
}

const marks={
 pieces:'M8 3c1 4 7 4 8 0l6 3-2 5-3-1v11H7V10l-3 1-2-5Z',
 upload:'M12 16V3m-5 5 5-5 5 5M4 14v6h16v-6',
 auto:'M10 3Q9 11 2 12q7 1 8 9 1-8 8-9-7-1-8-9ZM19 2v6m-3-3h6',
 photo:'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
 copy:'M8 8h12v13H8z M4 16H3V3h12v1',
 shop:'M4 7h16l1 14H3z M8 10V7a4 4 0 0 1 8 0v3',
 
 choice:'M6 3h12v18l-6-4-6 4z M9 9l2 2 4-4',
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
 const count=photo?0:r.list.filter(i=>i.temporary).length;
 const save=photo?'<button data-card-save>Save card</button>':outfitIndex===null?lookButton(r.list):
  '<button data-outfit-save="'+outfitIndex+'" onclick="toggleSaved('+outfitIndex+')">'+(savedKeys.includes(r.key)?'Saved':'Save look')+'</button>';
 const hint=count?'<p class="keep-note">Saving this look adds '+count+' new '+(count===1?'piece':'pieces')+' to Closet.</p>':'';
 return hint+'<div class="result-actions">'+save+'<button type="button" class="secondary" data-share>'+glyph('share')+'Share</button></div>';
}
function keepCard(r){
 return r.list.some(i=>i.temporary)?'<button class="secondary" data-card-save>Save card</button>':'';
}
function compactLook(r,extra='',n=null,recommend=createRecommendations()){
 const why=r.pickReason?'<p class="pick-note">'+glyph('choice')+'<span>'+esc(r.pickReason)+'</span></p>':'';
 return mannequinMarkup(r.list)+why+matchSummary(r,closetSwap(r.list,r,recommend))+actionsFor(r,false,n)+'<details class="more-details"><summary>More details</summary>'+extra+keepCard(r)+scoreDetails(r)+'</details>';
}
function closetSwap(list,result,recommend=createRecommendations()){
 const used=new Set(list.map(i=>i.id));
 let best=null;
 for(const i of items){
  if(used.has(i.id))continue;
  const slot=pieceSlot(i);
  const at=list.findIndex(old=>pieceSlot(old)===slot);
  if(at<0)continue;
  const before=list[at];
  const next=list.slice();next[at]=i;
  const candidate=recommend(score(next));
  if(dislikes[candidate.key]>0||candidate.points<=result.points||best&&candidate.rank<=best.rank)continue;
  const patternFix=before.patternKnown!==false&&i.patternKnown!==false&&before.pattern!=='solid'&&i.pattern==='solid'&&
    list.some(p=>p!==before&&p.patternKnown!==false&&p.pattern!=='solid');
  const levels=next.filter(p=>p.formalityKnown!==false).map(p=>p.formality);
  const styleFix=i.formalityKnown!==false&&before.formalityKnown!==false&&i.formality!==before.formality&&
    levels.length>1&&new Set(levels).size===1;
  const why=patternFix?' to reduce competing patterns':styleFix?' for a consistent '+i.formality+' look':'';
  const describe=p=>colorName(p.color)+' '+(p.name||pieceType(p));
  best={...candidate,text:'Swap the '+describe(before)+' for your '+describe(i)+why+'. '+candidate.points+'/100 (+'+(candidate.points-result.points)+').'};
 }
 return best?.text;
}
function showCheckResult(list,photo,photoReport=null){
 const r=score(list,{photo,weights:photoReport?.weights});
 const ideas=personalIdeas(suggestColorChanges(list,{photo,weights:photoReport?.weights,preferred:'any'}),list,photo,photoReport?.weights);
 const styleIssue=!photo&&r.details.some(d=>d.label==='Style and formality'&&d.text===r.first);
 const swap=!photo&&closetSwap(list,r);
 const tip=swap|| (styleIssue?r.change:ideas[0]?.text.match(/^.*?[.!?](?=\s|$)/)?.[0]||ideas[0]?.text);
 const explanation=swap||styleIssue?'':tip?ideas[0].text.slice(tip.length).trim():'';
 const otherIdeas=swap||styleIssue?ideas:ideas.slice(1);
 const suggestions=otherIdeas.length?'<h3>Other ideas</h3><ul class="color-ideas">'+otherIdeas.map(i=>'<li><i class="swatch" style="background:'+i.color+'"></i><div>'+esc(i.text)+(i.gain>0&&!photo&&!i.owned?'<small>Estimated +'+i.gain+' points</small>':'')+'</div></li>').join('')+'</ul>':'';
 const source=photo?window.shareSource:null;
 const picture=photo?(source?'<img class="result-photo" alt="Your cropped outfit">':''):mannequinMarkup(list);
 const include=source?'<label class="include-photo"><input type="checkbox" id="sharePhoto"> Include my photo on the card</label><details class="more-details card-preview"><summary>Preview share card</summary><img alt="Preview of the card you can share"></details>':'';
 $('#checkResult').innerHTML='<section class="matchresult">'+picture+matchSummary(r,tip)+actionsFor(r,photo)+include+
  '<details class="more-details"><summary>More details</summary>'+keepCard(r)+(explanation?'<p>'+esc(explanation)+'</p>':'')+renderOutfitInsights(photoReport)+scoreDetails(r)+suggestions+'<p class="muted">'+
  (photo?'Lighting can change the colors in a photo.':list.some(i=>i.formalityKnown===false||i.patternKnown===false)?'Unset details are skipped. Check pattern and style in Closet → Edit.':'This check uses color, pattern and formality.')+'</p></details></section>';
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
   if(row){
    const field=row.querySelector('input[type=color]');
    field.value=item.color;row.querySelector('span').textContent=colorName(item.color);
    GarmentAnalysis.display(row.querySelector('.garment-read'),item,value=>{field.value=value;field.dispatchEvent(new Event('change'))});
   }
   const box=Array.from(document.querySelectorAll('.matchitem input')).find(el=>el.value===item.id);
   if(box)box.closest('label').querySelector('.muted').textContent=pieceType(item)+' · '+colorName(item.color);
   $('#autoResults').replaceChildren();
   showCheckResult(list,false);
   $('#checkResult .more-details').open=true;$('#checkResult .piece-colors').open=true;
  };
 });
 resultPanel.querySelector('.more-details summary').after(edits);
}
const host=$('#checkResult');
wireLookButtons(host);
// Reserve board space before the lazy cutouts arrive. Start the count once
// the score is visible, including on long lists of uploaded garments.
const far=Math.abs(host.getBoundingClientRect().top)>innerHeight*.65;
host.scrollIntoView({behavior:motionReduced()||far?'instant':'smooth',block:'start'});
animateCheckScore(host);
}
function distance(a,b){let d=Math.abs(a-b)%360;return Math.min(d,360-d)}
function score(list,{photo=false,weights=null}={}){
let key=list.map(i=>i.id).sort().join('|');
// Score identical evidence once. Preferences and feedback affect order only.
const evidence=photo?list:list.slice().sort((a,b)=>String(a.id).localeCompare(String(b.id)));
const result=evaluateLook(evidence,{photo,weights});
const bonus=!photo&&preferredForm!=='any'&&list.every(i=>i.formalityKnown!==false&&i.formality===preferredForm)?4:0;
const rank=result.points+bonus-(photo?0:Math.min(40,(dislikes[key]||0)*12));
return {list,key,...result,rank}
}
// Keep only a small beam of the best candidates at each category.
const SEARCH_BEAM=32;
function compareLooks(a,b){return b.rank-a.rank||(a.key<b.key?-1:a.key>b.key?1:0)}
function itemSignature(i){
 return [i.category,pieceType(i),i.color.toLowerCase(),GarmentFields.textureOf(i),GarmentFields.styleOf(i),i.name].join(':');
}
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
function* searchLooks(collection,{completeOnly=false,accessories=true,limit=SEARCH_BEAM,pinned=[],includePinned=false}={}){
 const recommend=createRecommendations();
 const locked=new Map(),buckets=new Map(),result=[];
 for(const item of pinned){
  const slot=pieceSlot(item);
  if(locked.has(slot))return [];
  locked.set(slot,item);
 }
 for(const item of collection){
  const slot=pieceSlot(item);
  if(!buckets.has(slot))buckets.set(slot,[]);
  buckets.get(slot).push(item);
 }
 const get=slot=>locked.has(slot)?[locked.get(slot)]:(buckets.get(slot)||[]);
 const extra=[...buckets.keys()].filter(s=>accessories&&get(s)[0]?.category==='accessory');
 const layers=['mid-layer','outerwear',...extra].filter(s=>get(s).length);
 const bases=[['top','bottom','shoes'],['one-piece','shoes']].filter(base=>
  [...locked.keys()].every(slot=>base.includes(slot)||layers.includes(slot)));
 const full=bases.filter(base=>base.every(slot=>get(slot).length));
 if(completeOnly&&!full.length)return [];
 for(const base of full.length?full:bases){
  const required=[...locked.keys(),...base.filter(s=>!locked.has(s)&&get(s).length)];
  const optional=layers.filter(s=>!locked.has(s));
  if(!full.length)required.push(...optional.splice(0));
  if(required.length+optional.length<2)continue;
  const stages=[...required,...optional].map(get);
  const matches=yield* buildCandidates(stages,required.length,limit,recommend);
  for(const match of matches){
   if(match.list.length>=2&&(includePinned||match.list.length>pinned.length))retainLook(result,match,limit);
  }
 }
 return result;
}
function* buildCandidates(stages,required,limit,recommend){
let beam=[],work=0;
for(let i of stages[0]){retainLook(beam,recommend(score([i])),limit);if(++work%128===0)yield}
yield;
for(let n=1;n<stages.length;n++){
// Retain the best optional variation of each base combination.
const optional=n>=required,next=[];
for(const r of beam){
 let best=r;
 for(const i of stages[n]){
  const candidate=recommend(score([...r.list,i]));
  if(!optional)retainLook(next,candidate,limit);
  else if(candidate.rank>best.rank)best=candidate;
  if(++work%128===0)yield;
 }
 if(optional)retainLook(next,best,limit,true);
}
beam=next;yield
}
return beam
}
function runSearch(collection,options){let it=searchLooks(collection,options),step;do{step=it.next()}while(!step.done);return step.value}
// Keep single choices fixed. Compare multiple choices for the same slot
// within the existing bounded search. Dresses and separates need distinct bases.
async function matchSelection(collection,picks){
 const bySlot=new Map();
 for(const item of picks){
  const slot=pieceSlot(item);
  if(!bySlot.has(slot))bySlot.set(slot,new Set());
  bySlot.get(slot).add(item.id);
 }
 const options=collection.filter(i=>!bySlot.has(pieceSlot(i))||bySlot.get(pieceSlot(i)).has(i.id));
 const pinned=picks.filter(i=>bySlot.get(pieceSlot(i)).size===1);
 const mixed=bySlot.has('one-piece')&&(bySlot.has('top')||bySlot.has('bottom'));
 const alternatives=mixed||pinned.length<picks.length;
 if(!mixed)return {suggestions:await autoSuggestions(options,pinned,true),alternatives};
 const dress=i=>!['top','bottom'].includes(pieceSlot(i)),separates=i=>!isPreviewDress(i);
 const a=await autoSuggestions(options.filter(dress),pinned.filter(dress),true);
 const b=await autoSuggestions(options.filter(separates),pinned.filter(separates),true);
 return {suggestions:[...a,...b].sort(compareLooks).slice(0,3),alternatives};
}
async function autoSuggestions(collection,pinned=[],includePinned=false){
if(collection.length<2)return [];
let it=searchLooks(collection,{pinned,includePinned}),step;
do{step=it.next();if(!step.done)await new Promise(resolve=>setTimeout(resolve,0))}while(!step.done);
let candidates=step.value,chosen=[],used=new Set();
while(chosen.length<3){
let best=null,bestValue=-Infinity;
for(let r of candidates){
let core=coreSignature(r);if(used.has(core))continue;
let overlap=chosen.reduce((sum,c)=>sum+r.list.filter(i=>c.list.some(x=>itemSignature(x)===itemSignature(i))).length,0);
let value=r.rank-overlap*3;if(value>bestValue){best=r;bestValue=value}
}
if(!best)break;used.add(coreSignature(best));chosen.push(best)
}
return chosen
}
function savedLooks(){
let byId=new Map(items.map(i=>[i.id,i])),seen=new Set();
return savedKeys.map(key=>{
let ids=key.split('|');if(new Set(ids).size!==ids.length)return null;
let list=ids.map(id=>byId.get(id));if(list.some(i=>!i)||(list.length===1&&!isPreviewDress(list[0])))return null;
list.sort((a,b)=>cats.indexOf(a.category)-cats.indexOf(b.category)||a.id.localeCompare(b.id));
let r=score(list);if(seen.has(r.key))return null;seen.add(r.key);return r
}).filter(Boolean)
}
function lookButton(list){
let key=list.map(i=>i.id).sort().join('|');
return '<button data-save-key="'+esc(key)+'">'+(savedKeys.includes(key)?'Saved':'Save look')+'</button>'
}
async function changeSaved(key){
 const before=savedKeys;
 savedKeys=before.includes(key)?before.filter(k=>k!==key):[...before,key];
 try{await save()}catch{savedKeys=before;return false}
 note(savedKeys.includes(key)?'Look saved':'Look removed');
 return true;
}
function wireLookButtons(root){
 root.querySelectorAll('[data-save-key]').forEach(b=>b.onclick=async()=>{
  finishScoreAnimations();
  const key=b.dataset.saveKey;
  b.disabled=true;
  const body=b.closest('#checkBody');
  const needsPieces=key.split('|').some(id=>body?.devicePieces?.get(id)?.temporary);
  const ok=needsPieces?await body.savePieces(key):await changeSaved(key);
  b.disabled=false;
  if(!ok)return;
  if(savedKeys.includes(key))playSaveFeedback(b);
  document.querySelectorAll('[data-save-key]').forEach(x=>{if(x.dataset.saveKey===key)x.textContent=savedKeys.includes(key)?'Saved':'Save look'});
 });
}
// Other views use the same bounded complete-look search.
function combinations(collection){return runSearch(collection,{completeOnly:true,accessories:false})}
let ranked=[];
function outfits(){
const recommend=createRecommendations();
let saved=savedLooks();
ranked=outfitTab==='saved'?saved:runSearch(items,{completeOnly:true,accessories:true}).slice(0,10);
main.innerHTML='<h1>Outfits</h1>'+'<div class="tabs"><button class="'+(outfitTab==='all'?'':'secondary')+'" onclick="setOutfitTab(\'all\')">Top picks</button><button class="'+(outfitTab==='saved'?'':'secondary')+'" onclick="setOutfitTab(\'saved\')">Saved ('+saved.length+')</button></div><p class="muted">'+(outfitTab==='saved'?'Your bookmarked combinations.':recommendationIntro())+'</p>'+
(ranked.length?ranked.map((r,n)=>'<section class="panel outfit">'+compactLook(r,'<div class="actions"><button class="secondary" onclick="openSwap('+n+')">Swap a piece</button><button onclick="wear('+n+')">Wear today</button><button class="secondary" onclick="dislike('+n+')">Dislike</button></div>',n,recommend)+'</section>').join(''):'<section class="panel">'+(outfitTab==='saved'?'No saved looks yet. Tap Save look on a match to keep it here.':'Pair shoes with a one-piece or a top and bottom to see outfits.')+'</section>')+(outfitTab==='all'&&ranked.length?missingTip():'');
main.querySelectorAll('.outfit').forEach((el,n)=>wireShare(el,ranked[n]));}

function setOutfitTab(tab){outfitTab=tab;outfits()}
async function toggleSaved(n){
 const key=ranked[n].key;
 if(!await changeSaved(key))return;
 if(!main.querySelector('.outfit'))return;
 outfits();
 const index=ranked.findIndex(r=>r.key===key);
 const b=main.querySelector('[data-outfit-save="'+index+'"]');
 if(b&&savedKeys.includes(key))playSaveFeedback(b);
}
function missingTip(){
let counts=Object.fromEntries(cats.map(c=>[c,items.filter(i=>i.category===c).length]));
const dresses=items.filter(isPreviewDress).length;
const mid=items.filter(i=>pieceSlot(i)==='mid-layer').length;
function count(c){let v={...counts};if(c)v[c]++;return ((v.top-dresses)*v.bottom+dresses)*v.shoes*(1+mid)*(1+v.outerwear-mid)}
let base=count();
let best=['top','bottom','shoes','outerwear'].map(category=>({category,gain:count(category)-base})).sort((a,b)=>b.gain-a.gain)[0];
return '<section class="hero"><div class="eyebrow">What’s missing</div><h2>Consider a neutral '+best.category+'</h2><p>It could add '+best.gain+' combinations using your current wardrobe. This estimate counts combinations, regardless of score.</p></section>'
}
function refreshOutfits(){if(main.querySelector('.outfit'))outfits()}
function dislike(n){return dislikeLook(ranked[n],refreshOutfits)}
function wear(n){return wearLook(ranked[n],refreshOutfits)}
async function dislikeLook(r,refresh){
 const {key}=r,previous=dislikes[key]||0;
 function restore(){if(previous)dislikes[key]=previous;else delete dislikes[key]}
 dislikes[key]=previous+1;
 try{await save()}catch{restore();return}
 refresh();
 note('Shown less often',async()=>{
  restore();
  await save();refresh();
 });
}
async function wearLook(r,refresh){
 const now=new Date();
 if(wearHistory.some(h=>h.key===r.key&&new Date(h.date).toDateString()===now.toDateString())){
  note('Already recorded for today');return;
 }
 const record={key:r.key,date:now.toISOString(),names:r.list.map(i=>i.name)};
 const before=wearHistory;
 wearHistory=[record,...before].slice(0,100);
 try{await save()}catch{wearHistory=before;return}
 refresh();
 note('Added to wear history',async()=>{
  wearHistory=before;
  await save();refresh();
 });
}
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
function settings(){main.innerHTML='<h1>Settings</h1>'+appearanceSettings()+'<section class="panel preferences"><label><input id="contrast"  type="checkbox" '+(high?'checked':'')+'> High contrast display</label><p class="muted">Color names are always shown alongside swatches.</p><label><input id="reduceMotion" type="checkbox" '+(reduceMotion?'checked':'')+'> Reduce motion</label><p class="muted">Your device’s reduced-motion setting is always respected.</p><h2>Style preferences</h2><label class="personalize-choice"><input type="checkbox" id="personalize" '+(personalize?'checked':'')+'> Personalize suggestions</label><p class="muted">Learn from saves, wears and dislikes on this device. Turning this off keeps your history. Preferred formality and direct dislikes still count.</p><label for="preferred">Preferred formality</label><select id="preferred">'+opts(['any',...forms],preferredForm)+'</select><h2>Wear history</h2>'+historyMarkup()+'<h2>Backup</h2><div class="actions"><button id="export">Export JSON</button><label class="button secondary">Import JSON<input id="import" type="file" accept=".json,application/json" hidden></label></div><p class="muted">Import replaces the current wardrobe after confirmation.</p><button class="secondary" onclick="loadSamples()">Add sample clothes</button></section>';main.querySelectorAll('[data-appearance]').forEach(b=>b.onclick=()=>selectAppearance(b.dataset.appearance));
$('#personalize').onchange=async e=>{
 const box=e.target,previous=personalize;
 personalize=box.checked;box.disabled=true;
 try{await save('personalize');note(personalize?'Personalized suggestions on':'Personalized suggestions off')}
 catch{personalize=previous;box.checked=previous}
 finally{box.disabled=false}
};
$('#reduceMotion').onchange=async e=>{reduceMotion=e.target.checked;document.body.classList.toggle('reduce-motion',reduceMotion);if(reduceMotion)finishScoreAnimations();await save('reduceMotion')};$('#preferred').onchange=async e=>{preferredForm=e.target.value;await save('preferredForm');note('Preference saved')};$('#contrast').onchange=async e=>{high=e.target.checked;await save('high');document.body.classList.toggle('contrast',high)};
ClosetRelease.backups();
}
window.addEventListener('hashchange',render);
window.addEventListener('DOMContentLoaded',async()=>{try{db=await openDB();let state=await read();restoreState(state);render();ClosetRelease.start()}catch{main.textContent='Browser storage is unavailable. Enable site storage to use Closet Pair.'}});

// Device photos belong only to the current Check screen, outside IndexedDB.
// Shape clues only. A category remains editable, including after saving.
function suggestType(canvas){
 const w=canvas.width,h=canvas.height;
 const data=canvas.getContext('2d').getImageData(0,0,w,h).data;
 function patch(x,y){
  const px=Math.floor(x*w),py=Math.floor(y*h);
  let sum=0,n=0;
  for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
   const k=4*((py+j)*w+px+i);
   if(data[k+3]>128){sum+=data[k+1];n++}
  }
  return n>=10?sum/n:null;
 }
 let opening=0,legs=0;
 for(let step=0;step<10;step++){
  const y=.33+step*.041,c=patch(.5,y),l=patch(.36,y),r=patch(.64,y);
  if(c!==null&&l!==null&&r!==null&&Math.abs(c-l)>42&&Math.abs(c-r)>42&&(c-l)*(c-r)>0)opening++;
  const lower=.57+step*.04;
  if(patch(.5,lower)===null&&patch(.23,lower)!==null&&patch(.77,lower)!==null)legs++;
 }
 if(legs>=6&&h>w*1.15)return 'Bottom';
 if(w>h*1.9)return 'Shoes';
 if(opening>=6&&h>w*.75)return 'Jacket';
 if(h>w*1.85)return 'Bottom';
 return 'Top';
}
function mountDevicePieces(body,update,refresh){
 const panel=body.querySelector('.panel'),button=body.querySelector('#autoMatch');
 const temp=body.devicePieces=new Map();
 body.excluded=new Set();
 const input=panel.querySelector('#devicePhotos'),status=panel.querySelector('#deviceStatus'),list=panel.querySelector('#deviceList');
 const commit=panel.querySelector('#saveDevice');
 const aiOpen=panel.querySelector('#aiCutout'),aiFile=panel.querySelector('#aiPhoto'),complete=panel.querySelector('#completeMatch');
 const picker=panel.querySelector('#aiPicker'),choices=panel.querySelector('#aiPieces');
 body.closePicker=()=>{if(picker.hidden)return;picker.hidden=true;aiOpen.setAttribute('aria-expanded','false');choices.replaceChildren()};
 aiOpen.onclick=()=>{
  if(!picker.hidden){body.closePicker();return}
  aiOpen.setAttribute('aria-expanded','true');picker.hidden=false;
  const photos=[...temp.values(),...items.filter(i=>!temp.has(i.id))];
  for(const item of photos){
   const tile=document.createElement('button'),img=new Image();
   tile.className='secondary';img.alt='';img.loading='lazy';img.src=refinedPhoto(item)||item.photo;
   tile.setAttribute('aria-label','Refine '+colorName(item.color)+' '+(item.name||pieceType(item)));
   tile.append(img,document.createTextNode(item.name||pieceType(item)));
   tile.onclick=()=>{
    body.closePicker();
    const row=[...list.children].find(r=>r.dataset.piece===item.id);
    if(row){row.querySelector('.refine-button').click();return}
    reviewCutout(item,aiOpen,async choice=>{
     const previous=item.aiCutout;
     if(choice)item.aiCutout=choice;else delete item.aiCutout;
     try{await save()}catch(error){if(previous)item.aiCutout=previous;else delete item.aiCutout;throw error}
     const thumb=[...panel.querySelectorAll('[data-closet-piece]')].find(el=>el.dataset.closetPiece===item.id);
     if(thumb)thumb.src=choice||await pieceCutout(item)||item.photo;
     refreshResult();
     note(choice?'AI cutout saved.':'Standard cutout restored.');
    });
   };
   choices.append(tile);
  }
 };
 if(!items.length){
  panel.insertAdjacentHTML('afterbegin','<div class="collection-art" aria-hidden="true"><canvas width="990" height="540"></canvas></div>');
  CollectionArt.cover(panel.querySelector('.collection-art canvas'));
 }
 function emptyState(){
  panel.classList.toggle('no-pieces',!items.length&&!temp.size);
  panel.querySelector('h2').textContent=items.length||temp.size?'Build a look':'Start with photos';
 }
 emptyState();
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
 // Store the new photos and the matching key in the same IndexedDB write.
 // Other temporary photos stay outside the closet until explicitly saved.
 commit.onclick=()=>body.savePieces();
 body.savePieces=async key=>{
  const selected=key?new Set(key.split('|')):null;
  const batch=pending().filter(i=>!selected||selected.has(i.id));
  if(!batch.length||body.preparing)return false;
  if(selected&&[...selected].some(id=>!temp.has(id)&&!items.some(i=>i.id===id))){
   note('The pieces have changed. Check this look again.');return false;
  }
  const previousKeys=savedKeys;
  const previousItems=items;
  const locked=Array.from(panel.querySelectorAll('input,button,select')).filter(el=>!el.disabled);
  body.closePicker();
  locked.forEach(c=>c.disabled=true);
  body.preparing=true;
  items=items.concat(batch.map(({temporary,...item})=>item));
  if(key&&!savedKeys.includes(key))savedKeys=[...savedKeys,key];
  let success=false;
  try{
   await save();
   success=true;
  }catch{
   items=previousItems;savedKeys=previousKeys;
   status.textContent='Could not save. Your photos are still here. Please retry.';
   note('Could not save. Check device storage and retry.');
  }finally{
   locked.forEach(c=>c.disabled=false);body.preparing=false;
  }
  if(!success)return false;
  for(const i of batch){
   delete i.temporary;
   const n=items.findIndex(item=>item.id===i.id);
   if(n>=0)items[n]=i;
  }
  if(!body.isConnected)return true;
  notice();syncSave();body.querySelector('.emptyActions')?.remove();
  if(!key){refreshResult();return true}
  for(const button of body.querySelectorAll('[data-save-key]')){
   const card=button.closest('.matchresult,.autoLook');
   const left=button.dataset.saveKey.split('|').filter(id=>temp.get(id)?.temporary).length;
   const note=card?.querySelector('.keep-note');
   if(!left){
    note?.remove();
    const actions=card?.querySelector('.pick-actions');
    if(actions)actions.hidden=false;
   }else if(note)note.textContent='Saving this look adds '+left+' new '+(left===1?'piece':'pieces')+' to Closet.';
  }
  note('Look saved in Outfits → Saved');
  return true;
 };
 const notice=()=>{
  const saved=[...temp.values()].filter(i=>!i.temporary).length;
  const remaining=temp.size-saved;
  status.textContent=remaining?remaining+' unsaved · Check the suggestions.':saved?saved+' saved to Closet.':'';
 };
 
 input.onchange=aiFile.onchange=async event=>{
  const source=event.currentTarget,refine=source===aiFile;
  const files=Array.from(source.files||[]);if(!files.length||body.preparing)return;
  body.closePicker();
  input.disabled=aiOpen.disabled=aiFile.disabled=complete.disabled=true;commit.disabled=true;body.preparing=true;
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
    const c=document.createElement('canvas');
    PhotoZoom.draw(c,im,{x:0,y:0,w:1,h:1},850);
    const photo=file.type==='image/png'?c.toDataURL('image/png'):c.toDataURL('image/jpeg',.91);
    if(!photo.startsWith('data:image/'))throw Error('Image could not be read');
    const cut=await makeCutout(photo).catch(()=>null);
    if(!body.isConnected)break;
    let color='#777777';
    let guess='Top';
    try{
     const garment=cut?await garmentCanvas(cut):c;
     if(cut)guess=suggestType(garment);
     color=detect(garment)||color;
    }catch{}
     const analysis=await GarmentAnalysis.measure(c,body,status,'Photo '+(added.length+errors+1)+' of '+files.length+' · ');
    if(!body.isConnected)break;
    im.src='';c.width=c.height=1;
    const name=guess;
    const i={id:uid(),category:typeCatalog.get(name).category,garmentType:name,name,color,photo,pattern:'solid',formality:'casual',patternKnown:false,formalityKnown:false,temporary:true};
    GarmentAnalysis.apply(i,analysis);
    GarmentFields.guess(i,analysis.tags);i.name=i.garmentType;
    color=i.color;
    temp.set(i.id,i);added.push(i);
    const row=document.createElement('div');row.className='device-row';row.dataset.piece=i.id;
    row.innerHTML='<img alt="Selected garment"><div><label>Category<select>'+typeOptions(i.garmentType)+'</select></label><label class="device-color">Color<br><input type="color" value="'+color+'"> <span>'+esc(colorName(color))+'</span></label><button class="secondary remove-piece">Remove</button></div>';
    row.querySelector('img').src=cut||photo;
    row.querySelector('button').insertAdjacentHTML('beforebegin','<label class="include-label"><input class="include-piece" type="checkbox" checked> Include in match</label>');
    row.querySelector('.include-piece').onchange=e=>{
     if(e.target.checked)body.excluded.delete(i.id);else body.excluded.add(i.id);
     update();
    };
    const panelRead=document.createElement('div');
    panelRead.className='garment-read';row.append(panelRead);
    const paintColors=()=>GarmentAnalysis.display(panelRead,i,value=>{
     const input=row.querySelector('input[type=color]');
     input.value=value;input.dispatchEvent(new Event('change'));
    });
    paintColors();
    const changed=async()=>{
     paintColors();
     row.querySelector('span').textContent=colorName(i.color);
     body.querySelector('#autoResults').replaceChildren();
     refreshResult();
     if(!i.temporary)try{await save()}catch{status.textContent='Could not save the latest edit. Check available device storage.'}
    };
    GarmentFields.device(row,i,analysis.tags,changed,analysis.method);
    row.querySelector('select').onchange=e=>{i.name=i.garmentType=e.target.value;i.category=typeCatalog.get(i.name).category;changed()};
    const colorInput=row.querySelector('input[type=color]'),thumb=row.querySelector('img');
    colorInput.onchange=e=>{i.color=e.target.value;changed()};
    thumb.alt='Tap the fabric to set the matching color';
    thumb.onclick=e=>{
     if(body.preparing||colorInput.disabled)return;
     const color=pickPhotoColor(thumb,e.clientX,e.clientY);
     if(!color){note('Tap inside the garment, away from the edges.');return}
     colorInput.value=color;
     colorInput.dispatchEvent(new Event('change'));
     note('Selected '+colorName(color));
    };
    const remove=row.querySelector('.remove-piece');
    remove.textContent='Remove from check';remove.onclick=()=>{temp.delete(i.id);body.excluded.delete(i.id);cutoutCache.delete(photo);row.remove();syncSave();update();notice();if(!i.temporary)note('Removed from this match. Still saved in Closet.')};
    if(!cut)row.insertAdjacentHTML('beforeend','<small>Using the original photo. Check the color.</small>');
    addRefinement(row,i,async choice=>{
     const previous=i.aiCutout;
     if(choice)i.aiCutout=choice;else delete i.aiCutout;
     if(!i.temporary){
      try{await save()}catch(error){if(previous)i.aiCutout=previous;else delete i.aiCutout;throw error}
     }
     row.querySelector('img').src=choice||cut||photo;
     row.querySelector(':scope > small')?.toggleAttribute('hidden',!!choice);
     refreshResult();
    });
    row.append(remove);
    list.append(row);update();
   }catch(e){console.warn('Could not open garment',e);errors++}finally{URL.revokeObjectURL(url)}
  }
  if(!body.isConnected)return;
  notice();
  if(errors)status.textContent+=' '+errors+' could not open. Try JPEG or PNG.';

  }finally{
    source.value='';input.disabled=aiOpen.disabled=aiFile.disabled=complete.disabled=false;commit.disabled=false;syncSave();body.preparing=false;
    panel.querySelector('#clearMatch').disabled=false;button.disabled=false;
    if(body.isConnected){
     update();if(items.length)body.querySelector('.emptyActions')?.remove();
     if(refine&&added.length)list.lastElementChild.querySelector('.refine-button').click();
    }
  }
 };
 return (redraw)=>{for(const i of temp.values())cutoutCache.delete(i.photo);temp.clear();syncSave();list.replaceChildren();status.textContent='';if(redraw)refresh()};
}
