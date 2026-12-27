'use strict';
// Keep the five historical categories, three pattern groups and three
// formality levels intact so older backups and scoring still work.
const GarmentFields=(()=>{
 const unknown='Not set';
 const textures=['solid','striped','checked','printed','patterned'];
 const styles=['casual','smart casual','formal','streetwear','sporty'];
 const textureOf=item=>item.patternKnown===false?unknown:
  item.pattern==='patterned'&&['checked','printed'].includes(item.printType)?item.printType:item.pattern;
 const styleOf=item=>item.formalityKnown===false?unknown:
  item.formality==='casual'&&['streetwear','sporty'].includes(item.styleTag)?item.styleTag:item.formality;
 function store(item,pattern,style){
  item.patternKnown=textures.includes(pattern);
  item.pattern=['checked','printed'].includes(pattern)?'patterned':item.patternKnown?pattern:'solid';
  if(['checked','printed'].includes(pattern))item.printType=pattern;else delete item.printType;
  item.formalityKnown=styles.includes(style);
  item.formality=forms.includes(style)?style:'casual';
  if(['streetwear','sporty'].includes(style))item.styleTag=style;else delete item.styleTag;
 }
 function guess(item,tags){
  if(!tags)return;
  if(typeCatalog.has(tags.type)){item.garmentType=tags.type;item.category=typeCatalog.get(tags.type).category}
  store(item,tags.pattern,tags.style);
 }
 function build(pattern,style,item){
  pattern.innerHTML=opts([unknown,...textures],textureOf(item));
  style.innerHTML=opts([unknown,...styles],styleOf(item));
 }
 function device(row,item,tags,changed,method){
  const wrap=document.createElement('div');
  wrap.className='garment-tags';
  wrap.innerHTML='<label>Pattern<select></select></label><label>Style<select></select></label><small></small>';
  const [pattern,style]=wrap.querySelectorAll('select');
  build(pattern,style,item);
  pattern.onchange=style.onchange=()=>{store(item,pattern.value,style.value);changed()};
  const choices=document.createElement('div');
  reviewChoices(choices,row.querySelector('select'),tags);
  if(choices.childElementCount){
   wrap.querySelector('small').remove();
   row.querySelector('.garment-read').before(choices);
  }else wrap.querySelector('small').textContent=hint(tags,method);
  row.querySelector('.garment-read').before(wrap);
 }
 // Suggestions are transient. Only the category chosen by the user is saved.
 function reviewChoices(container,select,tags){
  select.clearReview?.();
  container.replaceChildren();
  if(!tags?.uncertain||!tags.type)return;
  const options=[...new Set([tags.type,...(tags.alternatives||[])])].filter(t=>typeCatalog.has(t));
  if(options.length<2)return;
  container.className='category-review';
  const title=document.createElement('small');
  title.textContent='Check the category';
  container.append(title);
  const refresh=()=>{
   for(const button of container.querySelectorAll('button')){
    button.setAttribute('aria-pressed',String(select.value===button.textContent));
   }
  };
  for(const name of options){
   const button=document.createElement('button');
   button.type='button';button.className='secondary';button.textContent=name;
   button.onclick=()=>{
    if(select.value===name||select.disabled)return;
    select.value=name;select.dispatchEvent(new Event('change',{bubbles:true}));
   };
   container.append(button);
  }
  select.addEventListener('change',refresh);
  select.clearReview=()=>{select.removeEventListener('change',refresh);delete select.clearReview};
  refresh();
 }
 function hint(tags,method){
  if(!tags){
   if(method==='uncertain')return 'Check the color and category by hand. Try a closer crop in Edit.';
   return 'Choose the tags manually. Connect once and use Recheck photo in Edit to retry AI.';
  }
  if(!tags.type||tags.uncertain)return 'Check the category before saving. The photo was a close call.';
  return 'AI suggestions · Tap any field to correct it.';
 }
 return {reviewChoices,device,build,store,styleOf,textureOf,guess,hint};
})();
