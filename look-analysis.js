// Only automatic masks supply area measurements. Keep the full palette for
// inspection, but base the assessment and recommendations on visible groups.
const MIN_COLOR_SHARE=.05;
function mainPalette(list,weights){
 if(!weights||weights.length!==list.length)return {list,weights:null};
 const keep=list.map((_,i)=>i).filter(i=>weights[i]>=MIN_COLOR_SHARE);
 return {list:keep.map(i=>list[i]),weights:keep.map(i=>weights[i])};
}
// Strong color competition peaks around a quarter turn of the color wheel.
// Soft shades, close hues and complementary pairs retain their existing credit.
function colorTension(a,b,gap){
 const [,sa,va]=hsv(a),[,sb,vb]=hsv(b);
 const separation=Math.max(0,Math.min(1,(gap-40)/25,(150-gap)/25));
 const intensity=Math.max(0,Math.min(1,(Math.min(sa*va,sb*vb)-.28)/.44));
 return separation*intensity;
}
function vividGroups(colors){
 const hues=[];
 for(const c of colors){
  const [h,s,v]=hsv(c);
  if(family(c)!=='neutral'&&s>.65&&v>.70)hues.push(h);
 }
 const groups=[];
 for(const h of hues.sort((a,b)=>a-b))if(groups.every(g=>distance(g,h)>35))groups.push(h);
 return groups.length;
}
function mainConcern(tension,vivid){
 if(vivid>2)return 'Several vivid colors compete for attention.';
 if(tension>.55)return 'Two strong colors compete for attention.';
 return '';
}
// Explainable outfit scoring. Only use details the user provided or colors sampled.
function evaluateLook(list,{photo=false,preferred='any',penalty=0,weights=null}={}) {
  if(photo&&weights?.length===list.length&&weights.some(w=>w>0)){
    const main=mainPalette(list,weights);
    if(main.list.length)return evaluateWeightedPhotoLook(main.list,main.weights);
  }
  const colors=list.map(i=>i.color), chrom=colors.filter(c=>family(c)!=='neutral');
  const neutral=colors.length-chrom.length;
  const pairs=[];
  for(let a=0;a<chrom.length;a++)for(let b=a+1;b<chrom.length;b++){
    const [ha,sa]=hsv(chrom[a]),[hb,sb]=hsv(chrom[b]),gap=distance(ha,hb);
    const strength=Math.min(1,Math.min(sa,sb)/.45);
    const value=gap<=35?1:gap>=150?.85:gap>55&&gap<120?-.7:.15;
    pairs.push({gap,value:value*strength,tension:colorTension(chrom[a],chrom[b],gap)});
  }
  const avg=pairs.length?pairs.reduce((n,p)=>n+p.value,0)/pairs.length:0;
  const bright=vividGroups(chrom);
  const tension=pairs.reduce((max,p)=>Math.max(max,p.tension),0);
  const light=colors.map(c=>{const [r,g,b]=rgb(c);return (.2126*r+.7152*g+.0722*b)/255});
  const contrast=light.length>1?Math.max(...light)-Math.min(...light):0;
  let points=72+Math.min(7,neutral*3)+13*avg+(contrast>.28?3:0)-18*tension-Math.min(26,Math.max(0,bright-2)*14);
  const positives=[], concerns=[], details=[];
  if(neutral)positives.push('Neutral tones provide a quiet base for the palette.');
  if(pairs.some(p=>p.gap<=35))positives.push('Nearby hues create a connected palette.');
  if(pairs.some(p=>p.gap>=150))positives.push('Opposite hues add deliberate contrast.');
  if(contrast>.28)positives.push('Light and dark tones give the outfit definition.');
  if(!positives.length)positives.push('The palette stays focused on a small range of tones.');
  const warning=mainConcern(tension,bright);
  if(warning)concerns.push(warning);
  if(!warning&&pairs.some(p=>p.value<-.45))concerns.push('The main colors may compete.');
  details.push({label:'Color harmony',text:concerns[0]||positives[0]});
  details.push({label:'Light and dark',text:contrast>.28?'There is clear light-to-dark contrast.':colors.length>1?'The tones have similar brightness. Texture can add definition.':'One tone was sampled, so contrast cannot be assessed.'});
  let styleConcern='',styleChange='';
  if(!photo){
    const levels=list.filter(i=>i.formalityKnown!==false).map(i=>forms.indexOf(i.formality)).filter(n=>n>=0);
    const spread=levels.length?Math.max(...levels)-Math.min(...levels):0;
    const patterned=list.filter(i=>i.patternKnown!==false&&i.pattern&&i.pattern!=='solid').length;
    // Avoid counting a single loud print as three independent failures.
    const stylePenalty=(spread===2?26:spread*8)+Math.min(40,Math.max(0,patterned-1)*16);
    points-=Math.min(stylePenalty,Math.max(0,points)*.60);
    if(levels.length===list.length&&levels.length>1&&spread===0){points+=5;positives.push('The pieces share a formality level.')}
    if(preferred!=='any'&&levels.length&&levels.every(n=>n===forms.indexOf(preferred)))points+=4;
    if(spread>0){
      const counts=new Map();for(const level of levels)counts.set(level,(counts.get(level)||0)+1);
      const target=[...counts].sort((a,b)=>b[1]-a[1]||b[0]-a[0])[0][0];
      const outlier=list.find(i=>i.formalityKnown!==false&&forms.indexOf(i.formality)>=0&&forms.indexOf(i.formality)!==target);
      styleConcern='The pieces have different formality levels.';
      styleChange='Try a layer that bridges the dressiest and most casual pieces.';
      if(outlier?.category&&levels.length>2&&counts.get(target)===levels.length-1){
        const specific=outlier.garmentType&&typeof pieceType==='function';
        const kind=specific?pieceType(outlier).toLowerCase():outlier.category;
        const plural=['shoes','jeans','trousers','shorts','leggings','joggers','culottes','sneakers','boots','heels','flats','sandals','loafers','sunglasses','earrings','tights','gloves'].includes(kind);
        const shade=colorName(outlier.color);
        styleConcern='The '+(specific?shade+' ':'')+kind+(plural?' are':' is')+' more '+(forms.indexOf(outlier.formality)>target?'formal':'casual')+' than the rest.';
        const examples={
          top:['a T-shirt','a button-down shirt','a dress shirt'],
          bottom:['jeans','chinos','tailored trousers'],
          outerwear:['a casual jacket','a relaxed blazer','a tailored coat'],
          shoes:['sneakers','loafers','dress shoes'],
          accessory:['a canvas bag','a leather belt','a structured bag']
        };
        const onePiece=typeof isPreviewDress==='function'&&isPreviewDress(outlier);
        const replacement=onePiece?['a day dress','a shirt dress','an evening dress'][target]:examples[outlier.category]?.[target];
        if(replacement)styleChange='Try '+replacement+' in '+shade+' to match the rest of the look.';
      }
    }
    if(patterned>1&&!styleConcern){
      styleConcern='Multiple patterns may compete.';
      styleChange='Try keeping one patterned piece and using solids around it.';
    }
    details.push({label:'Style and formality',text:styleConcern||(list.some(i=>i.formalityKnown===false||i.patternKnown===false)?'Unconfirmed pattern and formality details were skipped.':'The tagged patterns and formality are consistent.')});
  }else details.push({label:'Style and formality',text:'Photo colors alone cannot establish fit, fabric or formality.'});
  points-=Math.min(40,Math.max(0,penalty));
  const first=concerns[0]||styleConcern||positives[0];
  const second=concerns[0]&&styleConcern?styleConcern:first===positives[0]?details[1].text:positives[0];
  const change=concerns.length?'Try a neutral piece or repeat one of the main colors.':
    styleChange?styleChange:
    contrast<.12&&colors.length>1?'Try a lighter or darker layer for definition.':'Try repeating one color in a small accessory.';
  return {points:Math.max(0,Math.min(100,Math.round(points))),first,second,change,details,
    why:first};
}

// Preview practical color changes with the same scoring rules used for the look.
// These are hypothetical pieces, so their availability and fit are not assumed.
function suggestColorChanges(list,{photo=false,preferred='any',penalty=0,weights=null}={}) {
  if(!list.length)return [];
  if(photo){
    const main=mainPalette(list,weights);
    return main.list.length?suggestPhotoColors(main.list,main.weights):[];
  }
  const shades=[
    ['off-white','#f2eee3'],['cream','#f4e8cc'],['light gray','#c8c9c7'],
    ['charcoal','#343434'],['navy blue','#243a5e'],['dark green','#254735'],
    ['olive green','#606b42'],['muted blue','#7090aa'],['burgundy','#702b3d'],
    ['tan','#c3a783'],['rust','#aa5837'],['black','#242424']
  ];
  const types={top:'sweater',bottom:'trousers',shoes:'shoes',outerwear:'jacket',accessory:'accessory'};
  const piece=(name,category)=>{
    const kind=category==='top'&&list.some(isPreviewDress)?'one-piece':types[category];
    if(category==='bottom'||category==='shoes')return 'a pair of '+name+' '+kind;
    return (/^[aeiou]/i.test(name)?'an ':'a ')+name+' '+kind;
  };
  const base=evaluateLook(list,{photo,preferred,penalty}).points, options=[];
  const present=new Set(list.map(i=>i.category));
  if(list.some(isPreviewDress))present.add('bottom');
  const targets=photo?[{category:'top',index:-1}]:[
    ...['top','bottom','shoes'].filter(c=>!present.has(c)).map(category=>({category,index:-1})),
    ...list.map((item,index)=>({category:item.category,index})).filter((t,n,all)=>types[t.category]&&all.findIndex(v=>v.category===t.category)===n)
  ];
  for(const {category,index} of targets){
    const old=index>=0?list[index]:null;
    for(const [name,color] of shades){
      if(old&&old.color.toLowerCase()===color)continue;
      const item={...(old||list[0]),color,category};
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
      const rank=gain+(contrast>.4?2:0)+(action==='add'&&category==='top'?4:0);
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

// Photo masks provide colors, not garment categories. Diagnose the palette first.
function suggestPhotoColors(list,weights=null) {
  const palette=[
    ['muted blue','#6787a5'],['navy blue','#263b60'],['sky blue','#83b4d5'],
    ['teal','#267a78'],['sage green','#8a9b7e'],['forest green','#28523a'],
    ['olive green','#727a45'],['burgundy','#742d43'],['dusty rose','#bf8191'],
    ['lavender','#a697c9'],['plum','#68436c'],['rust','#a95535'],
    ['camel','#b58c59'],['mustard','#b18b34'],['cream','#f0e2c4'],
    ['off-white','#f2eee3'],['charcoal','#343434']
  ];
  const colors=list.map(i=>i.color),base=evaluateLook(list,{photo:true,weights}).points;
  const light=c=>{const [r,g,b]=rgb(c);return (.2126*r+.7152*g+.0722*b)/255};
  const difference=(a,b)=>Math.hypot(...rgb(a).map((v,n)=>v-rgb(b)[n]));
  const shadeName=c=>{
    const close=palette.filter(([,hex])=>family(hex)===family(c)&&
      (family(c)==='neutral'||distance(hsv(c)[0],hsv(hex)[0])<30))
      .map(([name,hex])=>({name,d:difference(c,hex)})).sort((a,b)=>a.d-b.d)[0];
    return close&&close.d<45?close.name:colorName(c);
  };
  const bright=c=>{const [,s,v]=hsv(c);return family(c)!=='neutral'&&s>.65&&v>.7};
  const conflict=new Set();
  for(let a=0;a<colors.length;a++)for(let b=a+1;b<colors.length;b++){
    if(family(colors[a])==='neutral'||family(colors[b])==='neutral')continue;
    const [ha,sa]=hsv(colors[a]),[hb,sb]=hsv(colors[b]);
    const gap=distance(ha,hb);

    if(colorTension(colors[a],colors[b],gap)>.55||(gap>55&&gap<120&&Math.min(sa,sb)>.3)){conflict.add(a);conflict.add(b)}
  }
  const tooBright=vividGroups(colors)>2;
  if(tooBright)colors.forEach((c,i)=>{if(bright(c))conflict.add(i)});
  function harmony(a,b){
    if(family(a)==='neutral'||family(b)==='neutral')return .25;
    const gap=distance(hsv(a)[0],hsv(b)[0]);
    return gap<=35?1:gap>=150?.85:gap>55&&gap<120?-.7:.15;
  }
  const options=[];
  if(conflict.size){
    for(const i of conflict)for(const [name,color] of palette){
      if(difference(color,colors[i])<55)continue;
      const next=list.map((v,n)=>n===i?{...v,color}:v);
      const gain=evaluateLook(next,{photo:true,weights}).points-base;
      if(gain<=0)continue;
      const rest=colors.filter((_,n)=>n!==i);
      const fit=rest.reduce((sum,c)=>sum+harmony(c,color),0)/Math.max(1,rest.length);
      const reason=tooBright&&bright(colors[i])?'reduce the bright colors':'soften the color clash';
      options.push({color,gain,source:i,rank:gain*3+fit*4,
        text:'Try '+name+' in place of the '+shadeName(colors[i])+' to '+reason+'.'});
    }
  }
  options.sort((a,b)=>b.rank-a.rank);
  // A cohesive palette can use an optional accent. Avoid claiming a score gain.
  if(!options.length){
    const anchor=colors.find(c=>family(c)!=='neutral')||colors[0];
    for(const [name,color] of palette){
      if(colors.some(c=>difference(c,color)<55))continue;
      const fit=colors.reduce((sum,c)=>sum+harmony(c,color),0)/colors.length;
      const contrast=Math.abs(light(color)-light(anchor));
      options.push({color,gain:0,source:-1,rank:fit*5+Math.min(contrast,.5)*3,
        text:'Try '+name+' as a small accent with your '+shadeName(anchor)+' tones.'});
    }
    options.sort((a,b)=>b.rank-a.rank);
  }
  const selected=[];
  for(const o of options){
    if(selected.some(s=>difference(s.color,o.color)<70))continue;
    selected.push(o);if(selected.length===2)break;
  }
  return selected;
}

// A photo may contain a tiny accent and a large main color. Weight relationships
// by sampled clothing area rather than treating every swatch as equally prominent.
function evaluateWeightedPhotoLook(list,weights) {
  const colors=list.map(i=>i.color),sum=weights.reduce((a,b)=>a+b,0)||1,w=weights.map(v=>v/sum);
  const light=c=>{const [r,g,b]=rgb(c);return (.2126*r+.7152*g+.0722*b)/255};
  let harmony=0,conflict=0,neutral=0,bright=0,near=0,opposite=0,tension=0;
  const brightCount=vividGroups(colors);
  colors.forEach((c,i)=>{
    const [,s,v]=hsv(c);
    if(family(c)==='neutral')neutral+=w[i];
    if(family(c)!=='neutral'&&s>.65&&v>.7){bright+=w[i]}
  });
  for(let a=0;a<colors.length;a++)for(let b=a+1;b<colors.length;b++){
    if(family(colors[a])==='neutral'||family(colors[b])==='neutral')continue;
    const [ha,sa]=hsv(colors[a]),[hb,sb]=hsv(colors[b]),gap=distance(ha,hb);
    tension=Math.max(tension,colorTension(colors[a],colors[b],gap)*Math.min(1,Math.min(w[a],w[b])/.25));
    const mass=2*w[a]*w[b]*Math.min(1,Math.min(sa,sb)/.45);
    if(gap<=35){harmony+=mass;near+=mass}
    else if(gap>=150){harmony+=mass*.85;opposite+=mass}
    else if(gap>55&&gap<120){harmony-=mass*.7;conflict+=mass}
    else harmony+=mass*.15;
  }
  const sorted=colors.map((c,i)=>({v:light(c),w:w[i]})).sort((a,b)=>a.v-b.v);
  function percentile(q){let n=0;for(const c of sorted){n+=c.w;if(n>=q)return c.v}return sorted.at(-1)?.v||0}
  const contrast=percentile(.95)-percentile(.05);
  const points=Math.max(0,Math.min(100,Math.round(72+18*harmony+5*neutral+4*Math.min(1,contrast/.4)-Math.min(26,Math.max(0,brightCount-2)*14)-18*tension-14*conflict)));
  const warning=mainConcern(tension,brightCount);
  const first=warning||(near>.05?'Nearby hues connect the main colors.':opposite>.05?'Opposite hues create deliberate contrast.':
    neutral>.5?'Neutral tones anchor most of the palette.':'The main colors form a focused palette.');
  const second=warning?'A quieter shade can give the main color more room.':conflict>.06?'Some prominent hues may compete.':bright>.65?'Bright colors dominate the selected area.':
    contrast>.3?'The main tones have clear light-to-dark contrast.':'The main tones have a fairly similar brightness.';
  const change=warning||conflict>.06?'Simplify one competing hue or repeat a main color.':
    contrast<.12?'Try a lighter or darker accent for definition.':'Repeat a main tone in a small accessory.';
  const details=[
    {label:'Color harmony',text:conflict>.06?'Prominent hues may compete.':first},
    {label:'Light and dark',text:second},
    {label:'Color weight',text:'The score weights colors by their estimated share of the selected clothing.'},
    {label:'Style and formality',text:'Photo colors alone cannot establish fit, fabric or formality.'}
  ];
  return {points,first,second,change,details,why:first+' '+second};
}

// Compare suggested shades with saved pieces, checking the complete look
// before recommending an actual substitution.
function personalIdeas(ideas,list,photo,weights=null){
 if(photo)list=mainPalette(list,weights).list;
 if(!list.length)return [];
 const used=new Set(list.map(i=>i.id)),base=photo?0:score(list).points;
 return ideas.map(idea=>{
  const category=idea.category||(idea.source===-1?'accessory':'top');
  const lab=colorLab(...rgb(idea.color));
  const choices=items.filter(i=>!used.has(i.id)&&i.category===category&&(category!=='top'||photo||isPreviewDress(i)===list.some(isPreviewDress)))
    .map(i=>({i,d:photoLabDistance(lab,colorLab(...rgb(i.color)))}))
    .filter(c=>c.d<=15).sort((a,b)=>a.d-b.d);
  const hit=choices.find(({i})=>photo||score([...list.filter(p=>p.category!==category),i]).points>=base);
  const anchor=list.find((i,n)=>i.category!==category&&n!==idea.source)||list[0];
  const delta=Math.abs(lab[0]-colorLab(...rgb(anchor.color))[0]);
  const why=delta>34?'It adds light–dark contrast against '+describePhotoColor(anchor.color)+'.':
    family(idea.color)==='neutral'?'A neutral keeps the other colors in focus.':'Its brightness stays close to '+describePhotoColor(anchor.color)+'.';
  if(!hit)return {...idea,text:idea.text+' '+why+' No suitable '+describePhotoColor(idea.color)+' '+category+' in your closet.'};
  used.add(hit.i.id);
  return {...idea,owned:true,text:idea.text+' '+why+' From your closet, try '+hit.i.name+' ('+describePhotoColor(hit.i.color)+').'};
 }).sort((a,b)=>Number(!!b.owned)-Number(!!a.owned));
}
