// Explainable outfit scoring. Only use details the user provided or colors sampled.
function evaluateLook(list,{photo=false,preferred='any',penalty=0}={}) {
  const colors=list.map(i=>i.color), chrom=colors.filter(c=>family(c)!=='neutral');
  const neutral=colors.length-chrom.length;
  const pairs=[];
  for(let a=0;a<chrom.length;a++)for(let b=a+1;b<chrom.length;b++){
    const [ha,sa]=hsv(chrom[a]),[hb,sb]=hsv(chrom[b]),gap=distance(ha,hb);
    const strength=Math.min(1,Math.min(sa,sb)/.45);
    const value=gap<=35?1:gap>=150?.85:gap>55&&gap<120?-.7:.15;
    pairs.push({gap,value:value*strength});
  }
  const avg=pairs.length?pairs.reduce((n,p)=>n+p.value,0)/pairs.length:0;
  const bright=chrom.filter(c=>{const [,s,v]=hsv(c);return s>.65&&v>.7}).length;
  const light=colors.map(c=>{const [r,g,b]=rgb(c);return (.2126*r+.7152*g+.0722*b)/255});
  const contrast=light.length>1?Math.max(...light)-Math.min(...light):0;
  let points=72+Math.min(7,neutral*3)+13*avg+(contrast>.28?3:0)-Math.min(18,Math.max(0,bright-2)*8);
  const positives=[], concerns=[], details=[];
  if(neutral)positives.push('Neutral tones provide a quiet base for the palette.');
  if(pairs.some(p=>p.gap<=35))positives.push('Nearby hues create a connected palette.');
  if(pairs.some(p=>p.gap>=150))positives.push('Opposite hues add deliberate contrast.');
  if(contrast>.28)positives.push('Light and dark tones give the outfit definition.');
  if(!positives.length)positives.push('The palette stays focused on a small range of tones.');
  if(bright>2)concerns.push('Several bright colors may compete for attention.');
  if(pairs.some(p=>p.value<-.45))concerns.push('Some separated hues may compete.');
  details.push({label:'Color harmony',text:concerns[0]||positives[0]});
  details.push({label:'Light and dark',text:contrast>.28?'There is clear light-to-dark contrast.':colors.length>1?'The tones have similar brightness. Texture can add definition.':'One tone was sampled, so contrast cannot be assessed.'});
  let styleConcern='';
  if(!photo){
    const levels=list.map(i=>forms.indexOf(i.formality)).filter(n=>n>=0);
    const spread=levels.length?Math.max(...levels)-Math.min(...levels):0;
    const patterned=list.filter(i=>i.pattern&&i.pattern!=='solid').length;
    points-=spread*8+Math.max(0,patterned-1)*8;
    if(levels.length&&spread===0){points+=5;positives.push('The pieces share a formality level.')}
    if(preferred!=='any'&&levels.length&&levels.every(n=>n===forms.indexOf(preferred)))points+=4;
    if(spread>0){
      const counts=new Map();for(const level of levels)counts.set(level,(counts.get(level)||0)+1);
      const target=[...counts].sort((a,b)=>b[1]-a[1]||b[0]-a[0])[0][0];
      const outlier=list.find(i=>forms.indexOf(i.formality)>=0&&forms.indexOf(i.formality)!==target);
      styleConcern=outlier?.category?'The '+outlier.category+' has a different formality from the main direction.':'The pieces have different formality levels.';
    }
    if(patterned>1)styleConcern=styleConcern||'Multiple patterns may compete.';
    details.push({label:'Style and formality',text:styleConcern||'The tagged patterns and formality are consistent.'});
  }else details.push({label:'Style and formality',text:'Photo colors alone cannot establish fit, fabric or formality.'});
  points-=Math.min(40,Math.max(0,penalty));
  const first=positives[0],second=concerns[0]||styleConcern||details[1].text;
  const change=concerns.length?'Try a neutral piece or repeat one of the main colors.':
    styleConcern?(styleConcern.includes('formality')?'Try matching the most formal and most casual pieces more closely.':'Try keeping one patterned piece and using solids around it.'):
    contrast<.12&&colors.length>1?'Try a lighter or darker layer for definition.':'Try repeating one color in a small accessory.';
  return {points:Math.max(0,Math.min(100,Math.round(points))),first,second,change,details,
    why:[first,concerns[0]||styleConcern].filter(Boolean).join(' ')};
}

// Preview practical color changes with the same scoring rules used for the look.
// These are hypothetical pieces, so their availability and fit are not assumed.
function suggestColorChanges(list,{photo=false,preferred='any',penalty=0}={}) {
  if(!list.length)return [];
  const shades=[
    ['off-white','#f2eee3'],['cream','#f4e8cc'],['light gray','#c8c9c7'],
    ['charcoal','#343434'],['navy blue','#243a5e'],['dark green','#254735'],
    ['olive green','#606b42'],['muted blue','#7090aa'],['burgundy','#702b3d'],
    ['tan','#c3a783'],['rust','#aa5837'],['black','#242424']
  ];
  const types={top:'sweater',bottom:'trousers',shoes:'shoes',outerwear:'jacket',accessory:'accessory'};
  const piece=(name,category)=>{
    const kind=types[category];
    if(category==='bottom'||category==='shoes')return 'a pair of '+name+' '+kind;
    return (/^[aeiou]/i.test(name)?'an ':'a ')+name+' '+kind;
  };
  const base=evaluateLook(list,{photo,preferred,penalty}).points, options=[];
  const present=new Set(list.map(i=>i.category));
  const targets=photo?[{category:'top',index:-1}]:[
    ...['top','bottom','shoes'].filter(c=>!present.has(c)).map(category=>({category,index:-1})),
    ...list.map((item,index)=>({category:item.category,index})).filter((t,n,all)=>types[t.category]&&all.findIndex(v=>v.category===t.category)===n)
  ];
  for(const {category,index} of targets){
    const old=index>=0?list[index]:null;
    for(const [name,color] of shades){
      if(old&&old.color.toLowerCase()===color)continue;
      const item={color,category,pattern:'solid',formality:old?.formality||list[0].formality||'casual'};
      const next=index<0?[...list,item]:list.map((v,n)=>n===index?item:v);
      const points=evaluateLook(next,{photo,preferred,penalty}).points;
      const gain=points-base;
      const rest=list.filter((_,n)=>n!==index);
      const anchor=rest.find(i=>i.category==='outerwear')||rest.find(i=>family(i.color)!=='neutral')||rest[0]||old;
      // Avoid suggesting a nearly identical shade as a new contrast piece.
      if(rest.length&&anchor&&Math.hypot(...rgb(color).map((v,n)=>v-rgb(anchor.color)[n]))<55)continue;
      const anchorColor=anchor?colorName(anchor.color):'your palette';
      const kind=types[category], action=index<0?'add':'swap';
      const garment=(anchor?.name||'').match(/jacket|coat|sweater|shirt|jeans|trousers|pants|shoes|sneakers|boots|dress|skirt/i)?.[0].toLowerCase()
        ||({outerwear:'outer layer',top:'top',bottom:'bottom',shoes:'shoes',accessory:'accessory'}[anchor?.category]||'');
      const anchorPhrase=garment?'your '+anchorColor+' '+garment:anchorColor;
      let text;
      if(photo)text='Try '+piece(name,category)+' with the '+anchorColor+' tones in your photo.';
      else if(action==='add')text='Try '+piece(name,category)+' with '+anchorPhrase+'.';
      else if(rest.length)text='Swap your current '+category+' for '+piece(name,category)+' to pair with '+anchorPhrase+'.';
      else text='Try '+piece(name,category)+' for a different color direction.';
      const light=c=>{const [r,g,b]=rgb(c);return (.2126*r+.7152*g+.0722*b)/255};
      const contrast=anchor?Math.abs(light(color)-light(anchor.color)):0;
      const rank=gain+(family(color)==='neutral'&&contrast>.4?8:0)+(action==='add'&&category==='top'?4:0);
      const priority=action==='add'&&category==='top'&&present.has('outerwear')&&!present.has('top')&&gain>0?1:0;
      options.push({name,color,category,action,gain,points,text,rank,priority});
    }
  }
  options.sort((a,b)=>b.priority-a.priority||b.rank-a.rank);
  const selected=[];
  for(const o of options){
    if(o.gain<0)continue;
    if(selected.some(s=>s.color===o.color||s.category===o.category&&s.action===o.action))continue;
    selected.push(o);if(selected.length===2)break;
  }
  return selected;
}
