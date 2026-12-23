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
function family(hex){let [h,s,v]=hsv(hex);if(s<.12||v<.16||isWarmNeutral(h,s,v)||s<.18&&!(h>=20&&h<=70))return 'neutral';return h<18||h>=345?'red':h<48?'orange':h<70?'yellow':h<165?'green':h<200?'teal':h<255?'blue':h<290?'purple':'pink'}
function colorName(hex){let [h,s,v]=hsv(hex),f=family(hex);
if(isWarmNeutral(h,s,v)){if(v>=.9)return 'cream';if(h>=48)return 'khaki';return v>=.79?'beige':'tan'}
if(f==='neutral')return v<.22?'charcoal black':v>.88?'off white':v>.6?'light gray':'gray';
if(f==='blue'&&v<.55)return 'navy blue';if(f==='green'&&h<95)return 'olive green';if(f==='orange'&&v<.62)return 'brown';return (v<.5?'dark ':s<.4?'muted ':'')+f}
function samplePhoto(cat,hex,pattern){let c=document.createElement('canvas');c.width=c.height=320;let x=c.getContext('2d');x.fillStyle='#e9e2d6';x.fillRect(0,0,320,320);x.fillStyle=hex;x.strokeStyle='#38303b55';x.lineWidth=3;x.beginPath();
let paths={top:[[105,58],[65,73],[30,125],[73,150],[92,125],[92,265],[228,265],[228,125],[247,150],[290,125],[255,73],[215,58],[185,78],[135,78]],bottom:[[101,37],[219,37],[237,279],[174,279],[160,144],[146,279],[83,279]],shoes:[[42,172],[91,151],[130,176],[201,192],[263,205],[278,238],[37,238]],outerwear:[[105,48],[55,77],[30,250],[76,260],[98,140],[94,275],[226,275],[222,140],[244,260],[290,250],[265,77],[215,48],[160,80]],accessory:[[95,90],[225,90],[245,240],[75,240]]};paths[cat].forEach(([a,b],i)=>i?x.lineTo(a,b):x.moveTo(a,b));x.closePath();x.fill();x.stroke();x.save();x.clip();if(pattern!=='solid'){x.strokeStyle='#ffffff65';x.lineWidth=pattern==='striped'?9:4;for(let i=-320;i<640;i+=24){x.beginPath();x.moveTo(i,0);x.lineTo(i+(pattern==='striped'?0:320),320);x.stroke()}}x.restore();return c.toDataURL('image/jpeg',.85)}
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
function startAdd(id){editing=id||null;draft=id?{...items.find(i=>i.id===id)}:{name:'',category:'top',pattern:'solid',formality:'casual',color:'#536b8a',photo:''};go('add')}
let source=null, cropScale=1;
function addPage(){if(!draft){editing=null;draft={name:'',category:'top',pattern:'solid',formality:'casual',color:'#536b8a',photo:''}}main.innerHTML=heading('Wardrobe studio',editing?'Edit item':'Add an item')+'<section class="panel"><label>Take or choose a photo</label><input id="file" type="file" accept="image/*"><p class="muted">On phones, choose the camera or photo library.</p><canvas id="crop" width="400" height="400" hidden></canvas><div id="cropControls" hidden><label>Crop zoom</label><input id="zoom" type="range" min="1" max="3" step=".05" value="1"><label>Horizontal position</label><input id="posX" type="range" min="0" max="100" value="50"><label>Vertical position</label><input id="posY" type="range" min="0" max="100" value="50"><label><input id="cleanBg" type="checkbox"> Remove simple background</label><p class="muted">Best with a plain background. Check the result before saving.</p><button id="applyCrop">Apply crop & detect color</button></div><img id="preview" alt="Cropped clothing photo; tap to pick a color" style="width:100%;max-width:250px;border-radius:12px" '+(draft.photo?'src="'+draft.photo+'"':'hidden')+'><p class="muted" id="pickHint" '+(draft.photo?'':'hidden')+'>Tap the cropped photo to pick a color.</p><label>Item name</label><input id="itemName" maxlength="60" value="'+esc(draft.name)+'"><label>Category</label><select id="category">'+opts(cats,draft.category)+'</select><label>Pattern</label><select id="pattern">'+opts(patterns,draft.pattern)+'</select><label>Formality</label><select id="formality">'+opts(forms,draft.formality)+'</select><label>Dominant color</label><input id="color" type="color" value="'+draft.color+'"> <span id="colorLabel">'+colorName(draft.color)+'</span><p class="muted">Adjust the color if the background affected detection.</p><button id="saveItem">Save item</button></section>';
source=null;$('#file').onchange=async e=>{let f=e.target.files[0];if(!f)return;let url=URL.createObjectURL(f),im=new Image();im.onload=()=>{URL.revokeObjectURL(url);if(location.hash!=='#add')return;source=im;$('#crop').hidden=false;$('#cropControls').hidden=false;$('#zoom').value=1;$('#posX').value=$('#posY').value=50;drawCrop()};im.onerror=()=>{URL.revokeObjectURL(url);note('Could not open image')};im.src=url};
['zoom','posX','posY'].forEach(id=>$('#'+id).oninput=drawCrop);
$('#applyCrop').onclick=()=>{drawCrop();let c=$('#crop');if($('#cleanBg').checked){removeBackground(c);draft.photo=c.toDataURL('image/png')}else{draft.photo=c.toDataURL('image/jpeg',.85)}
let detected=detect(c);if(detected){draft.color=detected;$('#color').value=detected;$('#colorLabel').textContent=colorName(detected)}else{draft.color=$('#color').value;note('No visible pixels found in the crop. Current color kept.')}
$('#preview').src=draft.photo;$('#preview').hidden=false;$('#pickHint').hidden=false;c.hidden=true;$('#cropControls').hidden=true;source=null};
$('#preview').onclick=e=>{let picked=pickPhotoColor(e.currentTarget,e.clientX,e.clientY);if(!picked){note('That spot is transparent. Tap the garment.');return}draft.color=picked;$('#color').value=picked;$('#colorLabel').textContent=colorName(picked);note('Color selected')};
$('#color').oninput=e=>$('#colorLabel').textContent=colorName(e.target.value);
$('#saveItem').onclick=async()=>{if(source){note('Apply the crop first');return}if(!draft.photo){note('Choose and crop a photo first');return}let item={...draft,id:draft.id||uid(),name:$('#itemName').value.trim()||$('#category').value,category:$('#category').value,pattern:$('#pattern').value,formality:$('#formality').value,color:$('#color').value};items=items.filter(i=>i.id!==item.id);items.push(item);await save();draft=null;editing=null;go('wardrobe');note('Item saved')}}
function drawCrop(){if(!source)return;let size=Math.min(source.width,source.height)/Number($('#zoom').value),x=(source.width-size)*$('#posX').value/100,y=(source.height-size)*$('#posY').value/100;$('#crop').getContext('2d').drawImage(source,x,y,size,size,0,0,400,400)}
// Remove pixels connected to the edges that resemble the corner background.
function removeBackground(canvas){
let ctx=canvas.getContext('2d'),w=canvas.width,h=canvas.height,im=ctx.getImageData(0,0,w,h),d=im.data;
let corners=[0,w-1,(h-1)*w,h*w-1],colors=corners.map(n=>[d[n*4],d[n*4+1],d[n*4+2]]);
let seen=new Uint8Array(w*h),queue=new Int32Array(w*h),head=0,tail=0;
function visit(n){if(n<0||n>=w*h||seen[n])return;seen[n]=1;let k=n*4;if(colors.some(c=>(d[k]-c[0])**2+(d[k+1]-c[1])**2+(d[k+2]-c[2])**2<35**2)){queue[tail++]=n;d[k+3]=0}}
for(let x=0;x<w;x++){visit(x);visit((h-1)*w+x)}for(let y=0;y<h;y++){visit(y*w);visit(y*w+w-1)}
while(head<tail){let n=queue[head++],x=n%w;if(x>0)visit(n-1);if(x<w-1)visit(n+1);visit(n-w);visit(n+w)}
ctx.putImageData(im,0,0)
}
// Sample only visible pixels in the central crop.
function detect(c){let d=c.getContext('2d').getImageData(0,0,c.width,c.height).data,bins={};
let left=Math.floor(c.width*.2),right=Math.ceil(c.width*.8),top=Math.floor(c.height*.2),bottom=Math.ceil(c.height*.8);
for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){let i=(y*c.width+x)*4;if(d[i+3]<128)continue;let [r,g,b]=[d[i],d[i+1],d[i+2]],k=[r,g,b].map(v=>Math.floor(v/32)).join(',');bins[k]??=[0,0,0,0];let a=bins[k];a[0]++;a[1]+=r;a[2]+=g;a[3]+=b}
let a=Object.values(bins).sort((a,b)=>b[0]-a[0])[0];return a?'#'+a.slice(1).map(v=>Math.round(v/a[0]).toString(16).padStart(2,'0')).join(''):null}
function pickPhotoColor(img,clientX,clientY){
let rect=img.getBoundingClientRect();if(!img.complete||!img.naturalWidth||!rect.width||!rect.height)return null;
let x=Math.max(0,Math.min(img.naturalWidth-1,Math.floor((clientX-rect.left)*img.naturalWidth/rect.width))),y=Math.max(0,Math.min(img.naturalHeight-1,Math.floor((clientY-rect.top)*img.naturalHeight/rect.height)));
let c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;let ctx=c.getContext('2d');ctx.drawImage(img,0,0);let d=ctx.getImageData(x,y,1,1).data;return d[3]<128?null:'#'+[d[0],d[1],d[2]].map(v=>v.toString(16).padStart(2,'0')).join('')
}
function wardrobe(){
main.innerHTML='<div class="sectionhead">'+heading('Your collection','Closet')+'<button onclick="startAdd()">＋ Add</button></div><label for="search">Search your closet</label><input id="search" type="search" placeholder="Name, color or style" value="'+esc(searchTerm)+'"><div class="filters"><select id="catF" aria-label="Filter by category"><option value="">All categories</option>'+opts(cats,catFilter)+'</select><select id="colF" aria-label="Filter by color"><option value="">All colors</option>'+opts(['neutral','red','orange','yellow','green','teal','blue','purple','pink'],colorFilter)+'</select></div><div id="cards" class="grid"></div>';
$('#search').oninput=e=>{searchTerm=e.target.value;cards()};$('#catF').value=catFilter;$('#colF').value=colorFilter;$('#catF').onchange=e=>{catFilter=e.target.value;cards()};$('#colF').onchange=e=>{colorFilter=e.target.value;cards()};cards()}
function cards(){let list=items.filter(i=>(!searchTerm||[i.name,i.category,i.pattern,i.formality,colorName(i.color)].join(' ').toLowerCase().includes(searchTerm.trim().toLowerCase()))&&(!catFilter||i.category===catFilter)&&(!colorFilter||family(i.color)===colorFilter));$('#cards').innerHTML=list.map(i=>'<article class="card"><img alt="'+esc(i.name)+'" src="'+i.photo+'"><div class="info"><strong>'+esc(i.name)+'</strong><div class="muted"><span class="swatch" style="background:'+i.color+'"></span>'+colorName(i.color)+' · '+i.category+'</div><div class="muted">'+i.pattern+' · '+i.formality+'</div><div class="actions"><button class="secondary" onclick="startAdd(\''+i.id+'\')">Edit</button><button class="danger" onclick="removeItem(\''+i.id+'\')">Delete</button></div></div></article>').join('')||'<p>No matching items.</p>'}
async function removeItem(id){if(!confirm('Delete this item?'))return;items=items.filter(i=>i.id!==id);await save();render()}
function setCheckMode(mode){checkMode=mode;checkPage()}
function checkPage(){
main.innerHTML=heading('Outfit check','Do these match?')+'<p>Choose pieces from your closet or check one outfit photo.</p><div class="checkchoices" aria-label="Check method"><button class="'+(checkMode==='items'?'':'secondary')+'" aria-pressed="'+(checkMode==='items')+'" onclick="setCheckMode(\'items\')">Pick closet items</button><button class="'+(checkMode==='photo'?'':'secondary')+'" aria-pressed="'+(checkMode==='photo')+'" onclick="setCheckMode(\'photo\')">Take or choose a photo</button></div><div id="checkBody"></div>';
let body=$('#checkBody');
if(checkMode==='items'){
if(!items.length){body.innerHTML='<section class="panel"><h2>Your closet is empty</h2><p>Add clothing or try sample clothes to check a combination.</p></section>'}
else{
body.innerHTML='<section class="panel"><div class="sectionhead"><h2>Choose pieces</h2><span class="score" id="selectedCount">0 selected</span></div><p class="muted">Pick two or more pieces, or let Closet Pair suggest a look.</p><button id="autoMatch">Auto-match my closet</button><div id="autoResults" aria-live="polite"></div><div class="matchgrid">'+items.map(i=>'<label class="matchitem"><input type="checkbox" value="'+i.id+'"><img alt="" src="'+i.photo+'"><strong>'+esc(i.name)+'</strong><span class="muted">'+esc(i.category)+' · '+colorName(i.color)+'</span></label>').join('')+'</div><div class="actions"><button id="tryMatch" disabled>Check match</button><button class="secondary" id="clearMatch">Clear</button></div><div id="checkResult" role="status"></div></section>';
let boxes=[...document.querySelectorAll('.matchitem input')];
function update(){let count=boxes.filter(b=>b.checked).length;$('#selectedCount').textContent=count+' selected';$('#tryMatch').disabled=count<2;$('#checkResult').innerHTML='';boxes.forEach(b=>b.closest('label').classList.toggle('chosen',b.checked))}
$('#autoMatch').onclick=async()=>{
let button=$('#autoMatch'),result=$('#autoResults');
button.disabled=true;button.textContent='Finding matches…';result.innerHTML='<p>Finding matches…</p>';
let suggestions;
try{suggestions=await autoSuggestions(items)}finally{button.disabled=false;button.textContent='Auto-match my closet'}
if(!result.isConnected)return;
if(!suggestions.length){result.innerHTML='<p>Add at least two items to get a suggestion.</p>';return}
let partial=!['top','bottom','shoes'].every(c=>items.some(i=>i.category===c));
result.innerHTML='<section class="autoResults"><h2>Suggested matches</h2><p class="muted">'+(partial?'Partial pairings from your closet. Add a top, bottom and shoes for a complete look.':'Ranked from your saved pieces. Tap a look to see its reasons and suggested change.')+'</p>'+suggestions.map((r,n)=>'<article class="autoLook"><div class="sectionhead"><strong>Match '+(n+1)+'</strong><span class="score">'+r.points+'/100</span></div><div class="autoPieces">'+r.list.map(i=>'<div><img alt="" src="'+i.photo+'"><span>'+esc(i.name)+'</span><small>'+esc(colorName(i.color))+'</small></div>').join('')+'</div><div class="actions"><button class="secondary" data-auto="'+n+'">Use this match</button>'+lookButton(r.list)+'</div></article>').join('')+'</section>';
wireLookButtons(result);
result.querySelectorAll('[data-auto]').forEach(b=>b.onclick=()=>{
let r=suggestions[Number(b.dataset.auto)],ids=new Set(r.list.map(i=>i.id));
boxes.forEach(box=>box.checked=ids.has(box.value));update();showCheckResult(r.list,false);

});
};
boxes.forEach(b=>b.onchange=update);$('#clearMatch').onclick=()=>{boxes.forEach(b=>b.checked=false);update()};
$('#tryMatch').onclick=()=>{let ids=new Set(boxes.filter(b=>b.checked).map(b=>b.value)),list=items.filter(i=>ids.has(i.id));if(list.length>=2)showCheckResult(list,false)}
}}
else{
body.innerHTML='<section class="panel"><h2>Outfit photo</h2><label for="outfitPhoto">Take or choose one photo</label><input id="outfitPhoto" type="file" accept="image/*"><p class="muted">Use a clear photo with a simple background. It stays on this device and is not saved.</p><canvas id="photoCanvas" width="320" height="400" hidden></canvas><button id="checkPhoto" disabled>Check photo</button><div id="checkResult" role="status"></div></section>';
let canvas=$('#photoCanvas'),ready=false,loadId=0;
$('#outfitPhoto').onchange=e=>{let f=e.target.files[0],id=++loadId;ready=false;$('#checkPhoto').disabled=true;$('#checkResult').innerHTML='';canvas.hidden=true;if(!f)return;let url=URL.createObjectURL(f),im=new Image();im.onload=()=>{URL.revokeObjectURL(url);if(id!==loadId||!canvas.isConnected)return;let scale=Math.min(1,480/Math.max(im.width,im.height));canvas.width=Math.max(1,Math.round(im.width*scale));canvas.height=Math.max(1,Math.round(im.height*scale));canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);canvas.hidden=false;ready=true;$('#checkPhoto').disabled=false};im.onerror=()=>{URL.revokeObjectURL(url);if(id===loadId)note('Could not open this photo')};im.src=url};
$('#checkPhoto').onclick=()=>{if(!ready)return;let colors=photoColors(canvas);if(!colors.length){$('#checkResult').innerHTML='<section class="matchresult"><h2>Photo unreadable</h2><p>Try a clearer, well-lit photo showing the outfit.</p></section>';return}showCheckResult(colors.map((color,n)=>({id:'photo-'+n,color})),true)}
}
if(!items.length)body.insertAdjacentHTML('beforeend','<div class="actions emptyActions"><button class="secondary" onclick="startAdd()">Add an item</button><button class="secondary" onclick="loadSamples()">Try sample clothes</button></div>')
}
function photoColors(canvas){
let w=canvas.width,h=canvas.height,d=canvas.getContext('2d').getImageData(0,0,w,h).data,bins={},count=0,sum=[0,0,0],sq=[0,0,0];
// Leave the wall out of the colors: drop edge-connected pixels that match the corners.
let copy=document.createElement('canvas');copy.width=w;copy.height=h;copy.getContext('2d').drawImage(canvas,0,0);removeBackground(copy);
let cut=copy.getContext('2d').getImageData(0,0,w,h).data,total=0,kept=0;
for(let y=Math.floor(h*.12);y<h*.9;y+=3)for(let x=Math.floor(w*.23);x<w*.77;x+=3){let k=(y*w+x)*4;if(d[k+3]<128)continue;let vals=[d[k],d[k+1],d[k+2]],key=vals.map(v=>Math.floor(v/32)).join(',');count++;vals.forEach((v,i)=>{sum[i]+=v;sq[i]+=v*v});total++;if(cut[k+3]<128)continue;kept++;let bin=bins[key]??=[0,0,0,0];bin[0]++;vals.forEach((v,i)=>bin[i+1]+=v)}
if(count<20||sq.reduce((n,v,i)=>n+v/count-(sum[i]/count)**2,0)<45)return [];
if(kept<total*.08){bins={};for(let y=Math.floor(h*.12);y<h*.9;y+=3)for(let x=Math.floor(w*.23);x<w*.77;x+=3){let k=(y*w+x)*4;if(d[k+3]<128)continue;let vals=[d[k],d[k+1],d[k+2]],bin=bins[vals.map(v=>Math.floor(v/32)).join(',')]??=[0,0,0,0];bin[0]++;vals.forEach((v,i)=>bin[i+1]+=v)}}
let colors=[];for(let bin of Object.values(bins).sort((a,b)=>b[0]-a[0])){let c='#'+bin.slice(1).map(v=>Math.round(v/bin[0]).toString(16).padStart(2,'0')).join('');if(colors.every(p=>rgb(p).reduce((n,v,i)=>n+(v-rgb(c)[i])**2,0)>55**2))colors.push(c);if(colors.length===4)break}return colors
}
function showCheckResult(list,photo){
let r=score(list,{photo}),neutral=list.some(i=>family(i.color)==='neutral'),chrom=list.filter(i=>family(i.color)!=='neutral'),bright=chrom.filter(i=>{let [,s,v]=hsv(i.color);return s>.65&&v>.7}).length;
let near=false,opposite=false,clash=false;
for(let a=0;a<chrom.length;a++)for(let b=a+1;b<chrom.length;b++){let d=distance(hsv(chrom[a].color)[0],hsv(chrom[b].color)[0]);if(d<=35)near=true;else if(d>=150)opposite=true;else if(d>55&&d<120)clash=true}
let first=neutral?'Neutral tones help anchor the palette.':near?'Nearby hues create a cohesive palette.':opposite?'Opposite hues create contrast.':chrom.length===1?'One main hue keeps the palette focused.':'The hues create a varied palette.';
let second=bright>2?'Several bright colors may compete.':clash?'Some hues may compete.':photo?'The sampled colors have limited competing hues.':list.filter(i=>i.pattern!=='solid').length>1?'Multiple patterns may compete.':new Set(list.map(i=>i.formality)).size===1?'The pieces share a formality level.':'The pieces vary in formality.';
let change=bright>2||clash?'Try a neutral layer or accessory to balance the colors.':!photo&&new Set(list.map(i=>i.formality)).size>1?'Try a piece with a similar formality level.':'Try repeating one color in a small accessory.';
$('#checkResult').innerHTML='<section class="matchresult"><div class="checkPieces" aria-label="Selected pieces">'+(photo?'':list.slice(0,6).map((i,n)=>'<div class="checkPiece" style="--piece-start:'+((n-(Math.min(list.length,6)-1)/2)*18)+'px;--piece-delay:'+Math.min(n,5)*35+'ms"><img alt="'+esc(i.name)+'" src="'+i.photo+'"></div>').join('')+(list.length>6?'<span class="pieceMore">+'+(list.length-6)+'</span>':''))+'</div><div class="scoreSummary"><div class="checkRing" data-check-score="'+r.points+'"><svg viewBox="0 0 120 120" aria-hidden="true"><circle class="ringTrack" cx="60" cy="60" r="51"/><circle class="ringProgress" cx="60" cy="60" r="51" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg><div aria-hidden="true"><strong class="ringNumber">'+r.points+'</strong><small>/100</small></div></div><div><div class="eyebrow">Match score</div><h2 class="srOnly">'+r.points+' out of 100</h2></div></div>'+(photo?'<div class="photopalette">'+list.map(i=>'<span><i class="swatch" style="background:'+i.color+'"></i>'+esc(colorName(i.color))+'</span>').join('')+'</div>':'')+'<ul><li>'+esc(first)+'</li><li>'+esc(second)+'</li></ul><p><strong>Suggested change</strong><br>'+esc(change)+'</p><p class="muted">'+(photo?'Colors are sampled from the center. Lighting and background can affect the result.':'This estimate uses color, pattern and formality. Personal taste and fit also matter.')+'</p>'+(photo?'':'<div class="actions">'+lookButton(list)+'</div>')+'</section>';
wireLookButtons($('#checkResult'));animateCheckScore($('#checkResult'));
$('#checkResult').scrollIntoView({behavior:motionReduced()?'auto':'smooth',block:'start'})
}
function distance(a,b){let d=Math.abs(a-b)%360;return Math.min(d,360-d)}
function score(list,{photo=false}={}){let points=60,reasons=[],chrom=list.filter(i=>family(i.color)!=='neutral'),neutrals=list.length-chrom.length;if(neutrals){points+=Math.min(12,neutrals*4);reasons.push('Neutrals anchor the palette')}
for(let a=0;a<chrom.length;a++)for(let b=a+1;b<chrom.length;b++){let d=distance(hsv(chrom[a].color)[0],hsv(chrom[b].color)[0]);if(d<=35){points+=7;reasons.push('Nearby hues feel cohesive')}else if(d>=150){points+=5;reasons.push('Opposite hues add balance')}else if(d>55&&d<120)points-=5}
let bright=chrom.filter(i=>{let [,s,v]=hsv(i.color);return s>.65&&v>.7}).length;if(bright>2)points-=(bright-2)*9;
if(!photo){let patterned=list.filter(i=>i.pattern!=='solid').length;if(patterned>1)points-=(patterned-1)*9;
let levels=list.map(i=>forms.indexOf(i.formality));let spread=Math.max(...levels)-Math.min(...levels);points-=spread*7;if(!spread){points+=7;reasons.push('Formality matches')}
if(preferredForm!=='any'&&levels.every(v=>v===forms.indexOf(preferredForm))){points+=5;reasons.push('Matches your preferred formality')}}
let key=list.map(i=>i.id).sort().join('|');if(!photo)points-=Math.min(40,(dislikes[key]||0)*12);return {list,key,points:Math.max(0,Math.min(100,points)),why:[...new Set(reasons)].slice(0,2).join('. ')+'.'}}
// Keep only a small beam of the best candidates at each category.
const SEARCH_BEAM=32;
function compareLooks(a,b){return b.points-a.points||(a.key<b.key?-1:a.key>b.key?1:0)}
function itemSignature(i){return [i.category,i.color.toLowerCase(),i.pattern,i.formality,i.name].join(':')}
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
let groups=cats.map(c=>collection.filter(i=>i.category===c));
let complete=groups.slice(0,3).every(g=>g.length);
if(completeOnly&&!complete)return [];
let stages=complete?groups.slice(0,accessories?5:4).filter(g=>g.length):groups.filter(g=>g.length).slice(0,3);
if(!stages.length)return [];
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
let optional=complete&&n>=3,next=optional?[...beam]:[];
for(let r of beam)for(let i of stages[n]){
retainLook(next,score([...r.list,i]),limit,optional);if(++work%128===0)yield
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
let key=list.map(i=>i.id).sort().join('|');
return '<button class="secondary" data-save-key="'+esc(key)+'">'+(savedKeys.includes(key)?'Saved':'Save look')+'</button>'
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
const inspiration=[
{title:' Denim blue + beige',colors:['blue','neutral'],url:'https://unsplash.com/photos/woman-wearing-blue-denim-jacket-and-beige-pants-RQqqmNp4bDc',credit:'Allison Heine · Unsplash'},
{title:'Cream knit + blue denim',colors:['neutral','blue'],url:'https://unsplash.com/photos/woman-wearing-beige-sweater-and-blue-denim-jeans-C1CBoWdsvrI',credit:'Annie Spratt · Unsplash'},
{title:'Navy + warm brown',colors:['navy','brown'],url:'https://www.whowhatwear.com/fashion/trends/navy-and-cognac-brown-colour-trend-2026',credit:'Who What Wear · Style feature'},
{title:'Navy + soft neutrals',colors:['navy','neutral'],url:'https://www.whowhatwear.com/colors-that-go-with-navy-blue',credit:'Who What Wear · Style feature'}
];
function inspirationFor(list){
let palette=new Set(list.flatMap(i=>{let name=colorName(i.color);return [family(i.color),...(name.includes('navy')?['navy']:[]),...(name==='brown'?['brown']:[])]}));
return inspiration.map(x=>({...x,match:x.colors.filter(c=>palette.has(c)).length})).filter(x=>x.match===x.colors.length).sort((a,b)=>b.match-a.match)[0];
}
function inspirationLink(list){let x=inspirationFor(list);return x?'<div class="inspiration"><div class="eyebrow">Real-world inspiration</div><a href="'+x.url+'" target="_blank" rel="noopener noreferrer">'+esc(x.title.trim())+' ↗</a><div class="muted">'+esc(x.credit)+' · Similar palette</div></div>':''}
function outfits(){
let saved=savedLooks();
ranked=outfitTab==='saved'?saved:runSearch(items,{completeOnly:true,accessories:false}).slice(0,10);
main.innerHTML=heading('Color matching','Outfits')+'<div class="tabs"><button class="'+(outfitTab==='all'?'':'secondary')+'" onclick="setOutfitTab(\'all\')">Top picks</button><button class="'+(outfitTab==='saved'?'':'secondary')+'" onclick="setOutfitTab(\'saved\')">Saved ('+saved.length+')</button></div><p class="muted">'+(outfitTab==='saved'?'Your bookmarked combinations.':'Ranked by color harmony and formality.')+'</p>'+
(ranked.length?ranked.map((r,n)=>'<section class="panel outfit"><span class="score">'+r.points+'/100</span><h2>Look '+(n+1)+'</h2><div class="tiles">'+r.list.map(i=>'<div class="tile"><img alt="'+esc(i.name)+'" src="'+i.photo+'"><div class="muted">'+i.category+'</div></div>').join('')+'</div><p>'+esc(r.why==='.'?'Balanced starting combination.':r.why)+'</p>'+inspirationLink(r.list)+'<div class="actions"><button class="secondary" onclick="openSwap('+n+')">Swap a piece</button><button onclick="wear('+n+')">Wear today</button><button class="secondary" data-outfit-save="'+n+'" onclick="toggleSaved('+n+')">'+(savedKeys.includes(r.key)?'★ Saved':'☆ Save look')+'</button><button class="secondary" onclick="dislike('+n+')">Dislike</button></div></section>').join(''):'<section class="panel">'+(outfitTab==='saved'?'Save a look from Check or Top picks to find it here.':'Add at least one top, bottom, and pair of shoes to see outfits.')+'</section>')+(outfitTab==='all'?missingTip():'')}

function setOutfitTab(tab){outfitTab=tab;outfits()}
async function toggleSaved(n){let key=ranked[n].key;savedKeys=savedKeys.includes(key)?savedKeys.filter(k=>k!==key):[...savedKeys,key];await save();outfits();if(savedKeys.includes(key)){let b=main.querySelector('[data-outfit-save="'+n+'"]');if(b)playSaveFeedback(b)}note(savedKeys.includes(key)?'Look saved':'Look removed')}
function missingTip(){
let counts=Object.fromEntries(cats.map(c=>[c,items.filter(i=>i.category===c).length]));
function count(c){let v={...counts};v[c]++;return v.top*v.bottom*v.shoes*(1+v.outerwear)}
let base=counts.top*counts.bottom*counts.shoes*(1+counts.outerwear);
let best=['top','bottom','shoes','outerwear'].map(category=>({category,gain:count(category)-base})).sort((a,b)=>b.gain-a.gain)[0];
return '<section class="hero"><div class="eyebrow">What’s missing</div><h2>Consider a neutral '+best.category+'</h2><p>It could add '+best.gain+' combinations using your current wardrobe. This estimate counts combinations, regardless of score.</p></section>'
}
async function dislike(n){let r=ranked[n];dislikes[r.key]=(dislikes[r.key]||0)+1;await save();outfits();note('Feedback saved')}
async function wear(n){let r=ranked[n];wearHistory.unshift({key:r.key,date:new Date().toISOString(),names:r.list.map(i=>i.name)});wearHistory=wearHistory.slice(0,100);await save();note('Added to wear history')}
function historyMarkup(){return wearHistory.length?wearHistory.map(h=>'<section class="panel historyrow"><div class="eyebrow">'+esc(new Date(h.date).toLocaleDateString())+'</div><p>'+esc(h.names.join(' · '))+'</p></section>').join(''):'<p class="muted">Tap Wear today on an outfit to start your journal.</p>'}
function settings(){main.innerHTML=heading('Preferences','Settings')+'<section class="panel"><label><input id="contrast" type="checkbox" '+(high?'checked':'')+'> High contrast display</label><p class="muted">Color names are always shown alongside swatches.</p><label><input id="reduceMotion" type="checkbox" '+(reduceMotion?'checked':'')+'> Reduce motion</label><p class="muted">Your device’s reduced-motion setting is always respected.</p><h2>Style preferences</h2><label for="preferred">Preferred formality</label><select id="preferred">'+opts(['any',...forms],preferredForm)+'</select><h2>Wear history</h2>'+historyMarkup()+'<h2>Backup</h2><div class="actions"><button id="export">Export JSON</button><label class="button secondary">Import JSON<input id="import" type="file" accept=".json,application/json" hidden></label></div><p class="muted">Import replaces the current wardrobe after confirmation.</p><button class="secondary" onclick="loadSamples()">Add sample clothes</button></section>';$('#reduceMotion').onchange=async e=>{reduceMotion=e.target.checked;document.body.classList.toggle('reduce-motion',reduceMotion);if(reduceMotion)finishScoreAnimations();await save()};$('#preferred').onchange=async e=>{preferredForm=e.target.value;await save();note('Preference saved')};$('#contrast').onchange=async e=>{high=e.target.checked;await save();document.body.classList.toggle('contrast',high)};$('#export').onclick=()=>{let u=URL.createObjectURL(new Blob([JSON.stringify({version:1,items,dislikes,high,savedKeys,wearHistory,preferredForm,studioPrefs,plans,reduceMotion},null,2)],{type:'application/json'}));let a=document.createElement('a');a.href=u;a.download='closet-pair-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};$('#import').onchange=async e=>{try{let data=JSON.parse(await e.target.files[0].text());if(data.version!==1||!Array.isArray(data.items)||!data.items.every(i=>typeof i.id==='string'&&/^[a-zA-Z0-9-]+$/.test(i.id)&&typeof i.name==='string'&&cats.includes(i.category)&&patterns.includes(i.pattern)&&forms.includes(i.formality)&&/^#[0-9a-f]{6}$/i.test(i.color)&&typeof i.photo==='string'&&/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(i.photo)))throw Error();if(!confirm('Replace your current wardrobe with this backup?'))return;items=data.items;dislikes=Object.fromEntries(Object.entries(data.dislikes||{}).filter(([k,v])=>typeof v==='number'&&v>0));high=!!data.high;reduceMotion=!!data.reduceMotion;preferredForm=forms.includes(data.preferredForm)?data.preferredForm:'any';wearHistory=Array.isArray(data.wearHistory)?data.wearHistory.filter(h=>h&&typeof h.date==='string'&&Array.isArray(h.names)&&h.names.every(n=>typeof n==='string')).slice(0,100):[];savedKeys=Array.isArray(data.savedKeys)?data.savedKeys.filter(k=>typeof k==='string'):[];await save();if(data.studioPrefs&&styleOptions.includes(data.studioPrefs.style)&&goals.includes(data.studioPrefs.goal)){studioPrefs={style:data.studioPrefs.style,goal:data.studioPrefs.goal,ratings:data.studioPrefs.ratings||{}};await studioSave()}plans=Array.isArray(data.plans)?data.plans.filter(p=>p&&typeof p.key==='string'&&typeof p.occasion==='string'&&typeof p.form==='string'&&typeof p.date==='string'):[];await featureSave();render();note('Backup restored')}catch{note('Invalid backup file')}}}
window.addEventListener('hashchange',render);
window.addEventListener('DOMContentLoaded',async()=>{try{db=await openDB();let state=await read();if(state){items=state.items||[];dislikes=state.dislikes||{};high=!!state.high;reduceMotion=!!state.reduceMotion;preferredForm=forms.includes(state.preferredForm)?state.preferredForm:'any';wearHistory=Array.isArray(state.wearHistory)?state.wearHistory:[];savedKeys=Array.isArray(state.savedKeys)?state.savedKeys:[]}render();if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>note('Offline setup unavailable'))}catch{main.textContent='Browser storage is unavailable. Enable site storage to use Closet Pair.'}});
