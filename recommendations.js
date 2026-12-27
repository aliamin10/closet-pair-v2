'use strict';

// Make a short-lived profile for one search. Photos, inferred preferences
// and precomputed pair scores are never copied into storage.
function createRecommendations(){
 const byId=new Map(items.map(item=>[item.id,item]));
 const facts=new Map(),pairs=new Map(),habit=new Map(),avoid=new Set();
 const descriptions=new Map(),pairCache=new Map();
 const pairKey=(a,b)=>a<b?a+'|'+b:b+'|'+a;
 const coreIds=list=>list.filter(i=>i.category!=='outerwear'&&i.category!=='accessory').map(i=>i.id).sort();
 const group=key=>{
  if(typeof key!=='string'||!key)return [];
  const ids=key.split('|');
  if(new Set(ids).size!==ids.length||ids.some(id=>!byId.has(id)))return [];
  return ids.map(id=>byId.get(id));
 };
 function describe(item){
  if(descriptions.has(item))return descriptions.get(item);
  const slot=pieceSlot(item),type=pieceType(item),tone=colorName(item.color);
  const style=item.formalityKnown===false?'':GarmentFields.styleOf(item);
  const texture=item.patternKnown===false?'':GarmentFields.textureOf(item);
  const attributes=[['tone',tone],['type',type],['style',style],['pattern',texture]]
   .filter(([,v])=>v).map(([name,v])=>[slot+'|'+name+'|'+v,name,v]);
  const palette=GarmentAnalysis.colors(item);
  // If someone picked a custom color, set the old detected palette aside.
  const accents=palette.some(c=>c.color===item.color)?palette.filter(c=>c.percent>=5&&c.color!==item.color):[];
  const data={item,type,style,tone,attributes,accents,lab:colorLab(...rgb(item.color)),hue:hsv(item.color)[0]};
  descriptions.set(item,data);
  return data;
 }
 function count(map,key,source){
  const entry=map.get(key)||{saved:0,worn:0};
  entry[source]++;
  map.set(key,entry);
 }
 function learn(key,source){
  const look=group(key);
  if(!look.length||dislikes[key]>0)return;
  for(let j=0;j<look.length;j++){
   const item=look[j];
   count(facts,item.id,source);
   for(const [attr] of describe(item).attributes)count(habit,attr,source);
   for(let k=0;k<j;k++)count(pairs,pairKey(item.id,look[k].id),source);
  }
 }
 if(personalize){
  for(const key of new Set(savedKeys))learn(key,'saved');
  const dates=new Set();
  for(const h of wearHistory){
   const date=new Date(h.date);
   if(!Number.isFinite(date.getTime()))continue;
   const day=h.key+'@'+date.toDateString();
   if(dates.has(day))continue;
   dates.add(day);learn(h.key,'worn');
  }
  for(const key of Object.keys(dislikes)){
   if(!(dislikes[key]>0))continue;
   const core=coreIds(group(key));
   if(core.length>=2)avoid.add(core.join('|'));
  }
 }
 // Frequency saturates. Repeated wear is stronger evidence than a bookmark.
 const strength=entry=>entry?Math.min(3,Math.log2(1+entry.saved+2*entry.worn)):0;
 function affinity(d){
  if(d.affinity!==undefined)return d.affinity;
  const history=facts.get(d.item.id);
  d.wears=history?.worn||0;
  d.saved=history?.saved||0;
  let similar=0;
  for(const [attr,name,v] of d.attributes){
   const past=habit.get(attr);
   if(!past)continue;
   if(name==='pattern'&&v==='solid')continue;
   const weight=({tone:.55,type:.38,style:.35,pattern:.2})[name]*strength(past);
   if(weight>similar){similar=weight;d.related={name,v,past}}
  }
  d.affinity=strength(history)+similar;
  return d.affinity;
 }
 // Use a substantial secondary color as a tie-breaker. The user's selected
 // color still determines the match score, including on older single-color items.
 function accent(a,b){
  let repeat=0,clash=0,echo='';
  for(const part of a.accents){
   const rgb2=rgb(part.color),lab=colorLab(...rgb2);
   const gap=Math.hypot(lab[0]-b.lab[0],lab[1]-b.lab[1],lab[2]-b.lab[2]);
   const importance=Math.min(1,part.percent/20);
   if(gap<15&&importance>repeat){repeat=importance;echo=colorName(part.color)}
   if(family(part.color)!=='neutral'&&family(b.item.color)!=='neutral'){
    const diff=distance(hsv(part.color)[0],b.hue);
    clash=Math.max(clash,importance*colorTension(part.color,b.item.color,diff));
   }
  }
  return {repeat,clash,echo};
 }
 function comparePair(a,b){
  const key=pairKey(a.item.id,b.item.id);
  if(pairCache.has(key))return pairCache.get(key);
  const history=pairs.get(key);
  const left=accent(a,b),right=accent(b,a);
  const match=left.repeat>=right.repeat?left:right;
  const special=s=>s==='sporty'||s==='streetwear';
  let style=0;
  if(a.style&&b.style&&(special(a.style)||special(b.style))){
   if(a.style===b.style)style=1.5;
   else if(a.style==='formal'||b.style==='formal')style=-2;
   else if(a.style==='smart casual'||b.style==='smart casual')style=-.75;
  }
  const result={value:strength(history),history,style,echo:match.echo,
   repeat:match.repeat,clash:Math.max(left.clash,right.clash)};
  pairCache.set(key,result);
  return result;
 }
 function learnedReason(favorite,duo){
  if(duo){
   const a=duo.a.tone+' '+duo.a.type.toLowerCase(),b=duo.b.tone+' '+duo.b.type.toLowerCase();
   return duo.history.worn?'You’ve worn the '+a+' and '+b+' together.':'You saved the '+a+' and '+b+' together.';
  }
  if(!favorite)return '';
  const label=favorite.tone+' '+favorite.type.toLowerCase();
  if(favorite.wears)return 'You’ve worn the '+label+(favorite.wears===1?' before.':' '+favorite.wears+' times.');
  if(favorite.saved)return 'The '+label+' appears in a saved look.';
  if(!favorite.related)return '';
  const {name,v,past}=favorite.related;
  const source=past.worn?'worn':'saved';
  if(name==='tone')return 'You’ve '+source+' another look with '+v+' in it.';
  if(name==='type')return 'You’ve '+source+' a look with this type of piece.';
  return 'You’ve '+source+' a look with a similar '+name+'.';
 }
 function rank(r){
  const list=r.list.map(describe);
  let favorite=null,duo=null,history=0,repeat=0,echo='',accentPair='',clash=0,style=0;
  for(let j=0;j<list.length;j++){
   const a=list[j];
   const value=affinity(a);
   history+=value;
   if(value>0&&(!favorite||value>favorite.affinity))favorite=a;
   for(let k=0;k<j;k++){
    const b=list[k],p=comparePair(a,b);
    if(p.value&&(!duo||p.value>duo.value))duo={...p,a,b};
    if(p.repeat>repeat){repeat=p.repeat;echo=p.echo;accentPair=a.type.toLowerCase()+' and '+b.type.toLowerCase()}
    clash=Math.max(clash,p.clash);style+=p.style;
   }
  }
  const disliked=dislikes[r.key]>0;
  const similar=avoid.size&&avoid.has(coreIds(r.list).join('|'));
  // Keep a favorite garment from rescuing a poor combination. Disliking
  // a look never blacklists a piece, even if it appears in many looks.
  const relevance=Math.min(1,Math.max(0,(r.points-52)/18));
  const personal=disliked||similar?0:Math.min(8,history/Math.sqrt(list.length)+(duo?.value||0)*1.4)*relevance;
  const details=Math.max(-4,Math.min(3,2*repeat-3*clash+style));
  r.rank+=personal+details-(similar&&!disliked?9:0);
  if(disliked)r.pickReason='You disliked this combination, so it ranks lower.';
  else if(similar)r.pickReason='This shares the main pieces of a look you disliked.';
  else if(personal>0)r.pickReason=learnedReason(favorite,duo);
  else if(repeat>0&&details>0)r.pickReason='The '+accentPair+' share a '+echo+' tone.';
  else if(style>0&&details>0)r.pickReason='The '+list.find(a=>['sporty','streetwear'].includes(a.style)).style+' pieces work together.';
  else if(preferredForm!=='any'&&r.list.every(i=>i.formalityKnown!==false&&i.formality===preferredForm))
   r.pickReason='Matches your '+preferredForm+' preference.';
  r.personalized=personal>0;
  return r;
 }
 return rank;
}

function recommendationIntro(){
 if(!personalize)return 'Ranked by match, preferred formality and your dislikes.';
 return savedKeys.length||wearHistory.length?
  'Your saves and wears help order these picks. Match scores stay the same.':
  'Save a look or tap Wear today to tailor future picks.';
}
