'use strict';
let swapDraft=null, swapSlot=0, plans=[], plannerResults=[];
function featureRead(){return new Promise((resolve,reject)=>{let r=db.transaction('state').objectStore('state').get('plans');r.onsuccess=()=>resolve(r.result||[]);r.onerror=()=>reject(r.error)})}
function featureSave(){return new Promise((resolve,reject)=>{let t=db.transaction('state','readwrite');t.objectStore('state').put(plans,'plans');t.oncomplete=resolve;t.onerror=()=>reject(t.error)})}
function openSwap(n){if(!ranked[n])return;swapDraft=ranked[n].list.map(i=>i.id);swapSlot=0;go('swap')}
function currentSwap(){return (swapDraft||[]).map(id=>items.find(i=>i.id===id)).filter(Boolean)}
function swapPage(){
let list=currentSwap();
if(!list.length){main.innerHTML=heading('Outfit tools','Swap a piece')+'<section class="panel">Open an outfit and tap Swap a piece.</section><p><a href="#outfits">Browse outfits →</a></p>';return}
let base=score(list);
main.innerHTML=heading('Outfit tools','Swap a piece')+'<p>Choose a garment, then compare alternatives from your wardrobe.</p><section class="panel"><div class="swapslots">'+list.map((i,n)=>'<button class="'+(n===swapSlot?'':'secondary')+'" data-slot="'+n+'">'+esc(pieceType(i))+'</button>').join('')+'</div><div class="minioutfit">'+list.map(i=>'<img alt="'+esc(i.name)+'" src="'+i.photo+'">').join('')+'</div><p class="muted">Current score '+base.points+'/100</p><h2>Alternatives</h2><div id="swapOptions"></div><div class="actions"><button id="keepSwap">Save this look</button><button class="secondary" onclick="go(\'outfits\')">Back to outfits</button></div></section>';
document.querySelectorAll('[data-slot]').forEach(b=>b.onclick=()=>{swapSlot=Number(b.dataset.slot);swapPage()});
const recommend=createRecommendations();
let candidates=items.filter(i=>pieceSlot(i)===pieceSlot(list[swapSlot])&&!list.some(x=>x.id===i.id)).map(i=>{let next=[...list];next[swapSlot]=i;const r=recommend(score(next));return {item:i,score:r.points,rank:r.rank}}).sort((a,b)=>b.rank-a.rank||b.score-a.score);
$('#swapOptions').innerHTML=candidates.length?candidates.map((c,n)=>'<article class="optionrow"><img alt="" src="'+c.item.photo+'"><div><strong>'+esc(c.item.name)+'</strong><div class="muted">'+c.score+'/100 · '+colorName(c.item.color)+'</div></div><button class="secondary" data-option="'+n+'">Try</button></article>').join(''):'<p class="muted">No other '+esc(list[swapSlot].category)+' items in your wardrobe.</p>';
document.querySelectorAll('[data-option]').forEach(b=>b.onclick=()=>{swapDraft[swapSlot]=candidates[Number(b.dataset.option)].item.id;swapPage();note('Preview updated')});
$('#keepSwap').onclick=async()=>{let key=score(currentSwap()).key;if(!savedKeys.includes(key))savedKeys.push(key);await save();playSaveFeedback($('#keepSwap'));note('Look saved')};
}
const planForms={'Everyday':'casual','Work':'smart casual','Dinner':'smart casual','Wedding':'formal','Travel':'casual','Party':'smart casual'};
function planRank(list,occasion,form){
let target=forms.indexOf(form),distanceCost=list.reduce((n,i)=>n+Math.abs(forms.indexOf(i.formality)-target),0);
return score(list).points-distanceCost*5;
}
function plannerPage(){
main.innerHTML=heading('Outfit tools','Occasion planner')+'<p>Choose an event and dress level to find looks in your wardrobe.</p><section class="panel"><form id="planForm"><label for="planOcc">Occasion</label><select id="planOcc">'+opts(Object.keys(planForms),'Everyday')+'</select><label for="planFormality">Dress level</label><select id="planFormality">'+opts(forms,'casual')+'</select><label for="planDate">Date (optional)</label><input id="planDate" type="date"><p><button type="submit">Find looks</button></p></form><div id="planResults"></div></section><section class="panel homefoot"><h2>Planned looks</h2><div id="planList"></div></section>';
$('#planOcc').onchange=()=>$('#planFormality').value=planForms[$('#planOcc').value];
$('#planForm').onsubmit=e=>{e.preventDefault();let occ=$('#planOcc').value,form=$('#planFormality').value;plannerResults=combinations(items).sort((a,b)=>planRank(b.list,occ,form)-planRank(a.list,occ,form)).slice(0,5);
$('#planResults').innerHTML=plannerResults.length?'<h2>Suggested looks</h2>'+plannerResults.map((r,n)=>'<article class="planrow"><div class="minioutfit">'+r.list.map(i=>'<img alt="'+esc(i.name)+'" src="'+i.photo+'">').join('')+'</div><p class="muted">Color score '+r.points+'/100 · '+esc(form)+'</p><button data-plan="'+n+'">Plan this look</button></article>').join(''):'<p>Add a top, bottom and shoes to generate looks.</p>';
document.querySelectorAll('[data-plan]').forEach(b=>b.onclick=async()=>{let r=plannerResults[Number(b.dataset.plan)];plans.unshift({key:r.key,occasion:$('#planOcc').value,date:$('#planDate').value,form:$('#planFormality').value});await featureSave();showPlans();note('Look planned')})};
showPlans();
}
function showPlans(){
let el=$('#planList');if(!el)return;
el.innerHTML=plans.length?plans.map((p,n)=>{let list=p.key.split('|').map(id=>items.find(i=>i.id===id)).filter(Boolean);return '<article class="planrow"><strong>'+esc(p.occasion)+'</strong><div class="muted">'+esc(p.date||'No date')+' · '+esc(p.form)+'</div><div class="minioutfit">'+list.map(i=>'<img alt="'+esc(i.name)+'" src="'+i.photo+'">').join('')+'</div><div class="actions"><button class="secondary" data-plan-save="'+n+'">Save look</button><button class="secondary" data-plan-remove="'+n+'">Remove plan</button></div></article>'}).join(''):'<p class="muted">No planned looks yet.</p>';
document.querySelectorAll('[data-plan-save]').forEach(b=>b.onclick=async()=>{let k=plans[Number(b.dataset.planSave)].key;if(!savedKeys.includes(k))savedKeys.push(k);await save();note('Look saved')});
document.querySelectorAll('[data-plan-remove]').forEach(b=>b.onclick=async()=>{plans.splice(Number(b.dataset.planRemove),1);await featureSave();showPlans()});
}
function itemInsights(collection,history){
return collection.map(i=>{let worn=history.filter(h=>typeof h.key==='string'&&h.key.split('|').includes(i.id));return {item:i,count:worn.length,last:worn.map(h=>h.date).sort().at(-1)||''}}).sort((a,b)=>b.count-a.count||a.item.name.localeCompare(b.item.name));
}
function insightsPage(){
let stats=itemInsights(items,wearHistory),unused=stats.filter(x=>x.count===0),total=wearHistory.length;
main.innerHTML=heading('Your wardrobe','Wardrobe insights')+'<p>Based on the outfits you have marked Wear today.</p><div class="reportScores"><div><strong>'+total+'</strong><span>Recorded wears</span></div><div><strong>'+unused.length+'</strong><span>Pieces with no recorded wear</span></div></div><section class="panel homefoot"><h2>Wear by piece</h2>'+(stats.length?stats.map(x=>'<article class="optionrow"><img alt="" src="'+x.item.photo+'"><div><strong>'+esc(x.item.name)+'</strong><div class="muted">'+x.count+' wears · '+(x.last?'Last '+esc(new Date(x.last).toLocaleDateString()):'No recorded wear')+'</div></div></article>').join(''):'<p>Add clothing to start tracking.</p>')+'</section><section class="hero homefoot"><h2>Give a piece a turn</h2><p>'+ (unused.length?'Find outfits featuring pieces with no recorded wear.':'Record a few wears to see more useful patterns.')+'</p><button id="underused">Suggest a look</button><div id="underusedResult"></div></section>';
$('#underused').onclick=()=>{let ids=new Set(unused.map(x=>x.item.id));let r=combinations(items).sort((a,b)=>b.list.filter(i=>ids.has(i.id)).length-a.list.filter(i=>ids.has(i.id)).length||b.points-a.points)[0];$('#underusedResult').innerHTML=r?'<div class="minioutfit">'+r.list.map(i=>'<img alt="'+esc(i.name)+'" src="'+i.photo+'">').join('')+'</div><p>'+r.points+'/100 · '+r.list.filter(i=>ids.has(i.id)).length+' unrecorded pieces</p><button id="saveUnderused">Save look</button>':'<p>Add a top, bottom and shoes first.</p>';if(r)$('#saveUnderused').onclick=async()=>{if(!savedKeys.includes(r.key))savedKeys.push(r.key);await save();note('Look saved')}};
}
(async()=>{while(!db){await new Promise(r=>setTimeout(r,200));if(document.querySelector('main')?.textContent.includes('storage is unavailable'))return}try{plans=await featureRead()}catch{}})();
