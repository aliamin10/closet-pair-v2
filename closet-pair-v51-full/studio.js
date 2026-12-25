'use strict';
let studioPalette=[], studioPrefs={style:'no preference',goal:'balanced silhouette',ratings:{}};
const styleOptions=['no preference','classic','minimalist','streetwear','smart casual','formal','relaxed'];
const occasions=['everyday','work','dinner','party','formal event','active day'];
const goals=['balanced silhouette','elongate the look','define the waist','relaxed comfort','layering ideas'];
const styleGuide={
 classic:{form:1,pattern:'solid',tip:'Try a simple structured layer and repeat a color in your shoes.'},
 minimalist:{form:1,pattern:'solid',tip:'Keep the palette small and use clean lines with one focal piece.'},
 streetwear:{form:0,pattern:'patterned',tip:'Balance an oversized layer with a cleaner or tapered lower half.'},
 'smart casual':{form:1,pattern:'solid',tip:'Pair a relaxed piece with a tailored layer or polished shoes.'},
 formal:{form:2,pattern:'solid',tip:'Choose coordinated tailoring and keep accessories understated.'},
 relaxed:{form:0,pattern:'solid',tip:'Use comfortable layers and a consistent casual finish.'}
};
const occasionForm={'everyday':0,'work':1,'dinner':1,'party':0,'formal event':2,'active day':0};
function studioRead(){return new Promise((resolve,reject)=>{let r=db.transaction('state').objectStore('state').get('studio');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function studioSave(){return new Promise((resolve,reject)=>{let t=db.transaction('state','readwrite');t.objectStore('state').put(studioPrefs,'studio');t.oncomplete=resolve;t.onerror=()=>reject(t.error)})}
function paletteStatus(){return studioPalette.length?'Photo colors are in use. <button type="button" class="secondary" id="clearPhotoColors">Remove photo colors</button>':'Using selected pieces’ colors. You can also add an outfit photo.'}
function bindPaletteClear(){let button=$('#clearPhotoColors');if(button)button.onclick=()=>{studioPalette=[];$('#paletteStatus').innerHTML=paletteStatus()}}
function studioPage(){
main.innerHTML=heading('Personal styling','Style analysis studio')+'<p>Combine photo colors with your own clothing details for a more useful style check.</p><section class="panel"><p><a href="#photo-check">Choose an outfit photo →</a></p><p class="muted" id="paletteStatus">'+paletteStatus()+'</p><form id="studioForm"><label for="styleGoal">Style direction</label><select id="styleGoal">'+opts(styleOptions,studioPrefs.style)+'</select><label for="occasion">Occasion</label><select id="occasion">'+opts(occasions,'everyday')+'</select><label for="fitGoal">Fit or proportion goal</label><select id="fitGoal">'+opts(goals,studioPrefs.goal)+'</select><label for="fitFocus">Proportion focus (optional)</label><select id="fitFocus">'+opts(['none','broader shoulders','fuller hips','longer torso','shorter torso'],'none')+'</select><p class="muted">Choose the effect you want. No body measurements are needed.</p><h2>Describe your pieces</h2><p class="muted">Pick wardrobe pieces or describe them below. Add up to four layers.</p><div id="studioPieces"></div><button type="button" class="secondary" id="addPiece">Add another piece</button><p><button type="submit">Analyze outfit</button></p></form><div id="studioResult" role="status"></div></section>';
bindPaletteClear();
let count=0;
function addPiece(){if(count>=4)return;let n=count++;let el=document.createElement('div');el.className='studioPiece';el.innerHTML='<h3>Piece '+(n+1)+'</h3><label>Wardrobe item (optional)</label><select class="wardPick"><option value="">Describe manually</option>'+items.map(i=>'<option value="'+i.id+'">'+esc(i.name)+'</option>').join('')+'</select><label>Garment</label><select class="pieceCat">'+opts(cats,n===0?'top':n===1?'bottom':n===2?'shoes':'outerwear')+'</select><label>Formality</label><select class="pieceForm">'+opts(forms,'casual')+'</select><label>Pattern</label><select class="piecePattern">'+opts(patterns,'solid')+'</select><label>Style</label><select class="pieceStyle">'+opts(styleOptions,'no preference')+'</select>';$('#studioPieces').append(el);
el.querySelector('.wardPick').onchange=e=>{let i=items.find(x=>x.id===e.target.value);if(i){el.querySelector('.pieceCat').value=i.category;el.querySelector('.pieceForm').value=i.formality;el.querySelector('.piecePattern').value=i.pattern}};$('#addPiece').disabled=count>=4}
addPiece();addPiece();$('#addPiece').onclick=addPiece;
$('#studioForm').onsubmit=async e=>{e.preventDefault();let pieces=[...document.querySelectorAll('.studioPiece')].map(el=>{let i=items.find(x=>x.id===el.querySelector('.wardPick').value);return {category:el.querySelector('.pieceCat').value,formality:el.querySelector('.pieceForm').value,pattern:el.querySelector('.piecePattern').value,style:el.querySelector('.pieceStyle').value,color:i?.color}});let style=$('#styleGoal').value,occasion=$('#occasion').value,goal=$('#fitGoal').value;
studioPrefs.style=style;studioPrefs.goal=goal;await studioSave();let result=studioAnalyze(pieces,studioPalette,style,occasion,goal,$('#fitFocus').value);
$('#studioResult').innerHTML='<section class="matchresult"><div class="eyebrow">Style report</div><h2>Outfit analysis</h2><div class="reportScores">'+[['Overall',Math.round((result.color+result.style+result.occasion)/3)],['Color',result.color],['Style',result.style],['Occasion',result.occasion]].map(([name,score])=>'<div><strong>'+score+'</strong><span>'+name+'/100</span></div>').join('')+'</div><h3>What works</h3><p>'+esc(result.works)+'</p><h3>Suggestions</h3><ul>'+result.tips.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul><p class="muted">Style and occasion scores use the details you selected. Fit suggestions follow your chosen goal.</p><div class="actions"><button id="likeReport">Helpful</button><button class="secondary" id="dislikeReport">Not helpful</button></div></section>';
let rate=async v=>{let key=style+' · '+occasion;studioPrefs.ratings[key]=Math.max(-5,Math.min(5,(studioPrefs.ratings[key]||0)+v));await studioSave();note('Feedback saved')};$('#likeReport').onclick=()=>rate(1);$('#dislikeReport').onclick=()=>rate(-1);$('#studioResult').scrollIntoView({behavior:'smooth',block:'nearest'})};
}
function studioAnalyze(pieces,photoColors,style,occasion,goal,focus='none'){
let colors=photoColors.length?photoColors:pieces.map(p=>p.color).filter(Boolean),chrom=colors.filter(c=>family(c)!=='neutral'),tips=[],color=70;
let bright=chrom.filter(c=>{let [,s,v]=hsv(c);return s>.65&&v>.7}).length;
let warm=chrom.filter(c=>{let [h]=hsv(c);return h<75||h>330}).length,cool=chrom.length-warm;
for(let a=0;a<chrom.length;a++)for(let b=a+1;b<chrom.length;b++){let d=distance(hsv(chrom[a])[0],hsv(chrom[b])[0]);color+=d<=35?4:d>=150?3:d>55&&d<120?-5:0}
if(colors.some(c=>family(c)==='neutral'))color+=8;
let lightness=colors.map(c=>{let [r,g,b]=rgb(c).map(v=>v/255);return .2126*r+.7152*g+.0722*b});
let contrast=lightness.length?Math.max(...lightness)-Math.min(...lightness):0;
if(colors.length>1&&contrast>.45){color+=3;tips.push('The light and dark tones create clear contrast. Repeat one shade in an accessory.')}
else if(colors.length>1&&contrast<.12){tips.push('The tones are close in brightness. Try a texture change or a lighter layer for definition.')}
if(bright>2){color-=8*(bright-2);tips.push('Ground the brightest pieces with a neutral shoe or jacket.')}
if(warm&&cool)tips.push('Warm and cool hues can balance each other. Repeat one tone in an accessory to connect them.');
if(color<65)tips.push('Simplify one competing hue or repeat the main color in a small accessory.');
if(!colors.length){color=50;tips.push('Add a photo or select wardrobe items to include their colors.')}
let known=pieces.filter(p=>p.style!=='no preference'),aligned=known.filter(p=>p.style===style).length;
let styleScore=style==='no preference'||!known.length?60:Math.round(45+45*aligned/known.length);
let patterns=pieces.filter(p=>p.pattern!=='solid').length;if(patterns>1){styleScore-=8;tips.push('Let one patterned piece lead and keep the other layers simple.')}
let target=occasionForm[occasion],occ=100-Math.round(pieces.reduce((n,p)=>n+Math.abs(forms.indexOf(p.formality)-target)*13,0)/pieces.length);
if(occ<85)tips.push('For '+occasion+', adjust the most formal or casual piece toward the occasion.');
let fitTips={'balanced silhouette':'Balance a voluminous top with a straighter lower half, or reverse the proportions.','elongate the look':'Try a continuous color line or a shorter outer layer.','define the waist':'Try a front tuck or a gently structured layer if comfortable.','relaxed comfort':'Choose layers that allow easy movement and avoid restrictive combinations.','layering ideas':'Keep the inner layer lighter and leave room for the outer layer.'};tips.push(fitTips[goal]);
let focusTips={'broader shoulders':'For a balanced look, try a lower piece with some volume or a clean shoulder line.','fuller hips':'For balance, try a slightly structured top or a layer that ends at a comfortable point.','longer torso':'A higher rise or a shorter top can change the apparent torso length.','shorter torso':'A longer open layer or a lower rise can create a longer vertical line.'};
if(focusTips[focus])tips.push(focusTips[focus]);
if(styleGuide[style])tips.push(styleGuide[style].tip);
let rating=studioPrefs.ratings[style+' · '+occasion]||0;if(rating>1)tips.push('You have liked this style for this occasion before. Try keeping its key pieces.');
let works=colors.length?'The palette contains '+colors.map(colorName).join(', ')+'. '+(patterns<=1?'The selected patterns leave room for a clear focal point.':'The selected pieces include multiple patterns.'):'Your selected garment details provide the style context.';
return {color:Math.max(0,Math.min(100,Math.round(color))),style:Math.max(0,Math.min(100,styleScore)),occasion:Math.max(0,Math.min(100,occ)),tips,works};
}
(async()=>{while(!db){await new Promise(r=>setTimeout(r,200));if(document.querySelector('main')?.textContent.includes('storage is unavailable'))return}try{let p=await studioRead();if(p)studioPrefs={...studioPrefs,...p}}catch{}})();
