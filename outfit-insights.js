// Describe only the reviewed clothing pixels. Style context remains user supplied.
function analyzeOutfitPhoto(pixels,mask,colors,context={}) {
  const report={palette:[],weights:null,notes:[],context:[]};
  const light=c=>{const [r,g,b]=rgb(c);return (.2126*r+.7152*g+.0722*b)/255};
  let texture=null;
  if(mask&&pixels&&colors.length){
    const {width:w,height:h,data}=pixels;
    const all=context.allPalette?.map(e=>e.color)||colors;
    const labs=all.map((c,i)=>colorLab(...rgb(context.allPalette?.[i]?.original||c))),selected=all.map((c,i)=>context.allPalette?.[i]?.enabled!==false&&colors.includes(c));
    const counts=colors.map(()=>0),zones=Array.from({length:3},()=>colors.map(()=>0));
    let total=0,y0=h,y1=0,edge=0,checks=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(mask[y*w+x]){y0=Math.min(y0,y);y1=Math.max(y1,y)}
    for(let y=0;y<h;y+=4)for(let x=0;x<w;x+=4){
      const p=y*w+x,i=p*4;if(!mask[p]||data[i+3]<128)continue;
      const lab=colorLab(data[i],data[i+1],data[i+2]);let best=0,dist=Infinity;
      labs.forEach((l,n)=>{const d=photoLabDistance(l,lab);if(d<dist){dist=d;best=n}});
      if(!selected[best])continue;
      const index=colors.indexOf(all[best]);if(index<0)continue;
      counts[index]++;total++;
      const zone=Math.min(2,Math.floor(3*(y-y0)/Math.max(1,y1-y0+1)));zones[zone][index]++;
      if(x+4<w&&mask[p+4]&&mask[p+2]){
        const j=(p+4)*4,delta=Math.abs((data[i]+data[i+1]+data[i+2])-(data[j]+data[j+1]+data[j+2]))/3;
        checks++;if(delta>20)edge++;
      }
    }
    if(total){
      report.weights=counts.map(n=>n/total);
      report.palette=colors.map((color,n)=>({color,percent:Math.round(counts[n]/total*1000)/10})).filter(c=>c.percent>0);
      const dominant=z=>z.reduce((best,n,i)=>n>z[best]?i:best,0);
      const zonesText=zones.map(z=>z.map((v,i)=>report.weights[i]>=MIN_COLOR_SHARE?v:0)).map((z,i)=>z.some(Boolean)?['upper','middle','lower'][i]+' '+describePhotoColor(colors[dominant(z)]):null).filter(Boolean);
      if(zonesText.length>1)report.notes.push(['Color placement','Main tones by area are '+zonesText.join(', ')+'. This assumes an upright photo.']);
      if(checks>=30){
        texture=edge/checks;
        report.notes.push(['Surface detail',texture>.22?'Many small brightness changes are visible. Prints, folds or lighting may contribute.':texture<.07?'The selected area appears fairly even in color.':'The selected area has some variation in brightness. Folds and prints can look similar.']);
      }
    }
  }
  if(!report.palette.length){
    report.palette=colors.map(color=>({color,percent:null}));
    report.notes.push(['Selection','Manual spots show sampled colors only. Area and surface estimates need an automatic mask.']);
  }
  const main=mainPalette(colors,report.weights);
  colors=main.list;
  const mass=main.weights?.reduce((sum,w)=>sum+w,0);
  const weights=mass?main.weights.map(w=>w/mass):colors.map(()=>1/Math.max(1,colors.length));
  const ordered=colors.map((c,i)=>({c,w:weights[i]||0})).sort((a,b)=>b.w-a.w);
  if(ordered.length){
    const top=ordered[0],accent=ordered[1];
    report.notes.push(['Color balance',accent?
      describePhotoColor(top.c)+' is the main sampled tone. '+describePhotoColor(accent.c)+' is the next largest color group.':
      'One main color group dominates the selected area.']);
  }
  const lightness=colors.map((c,i)=>({v:light(c),w:weights[i]})).sort((a,b)=>a.v-b.v);
  const percentile=q=>{let n=0;for(const c of lightness){n+=c.w;if(n>=q)return c.v}return lightness.at(-1)?.v||0};
  const spread=lightness.length>1?percentile(.95)-percentile(.05):0;
  report.notes.push(['Contrast',colors.length<2?'One tone was sampled, so contrast cannot be assessed.':
    spread>.4?'There is strong light-to-dark contrast across the selected colors.':
    spread>.2?'The selected colors have moderate light-to-dark contrast.':
    'The tones have similar brightness. A lighter or darker accent could add definition.']);
  let near=0,opposite=0,clash=0;
  for(let a=0;a<colors.length;a++)for(let b=a+1;b<colors.length;b++){
    if(family(colors[a])==='neutral'||family(colors[b])==='neutral')continue;
    const [ha,sa]=hsv(colors[a]),[hb,sb]=hsv(colors[b]),gap=distance(ha,hb);
    if(Math.min(sa,sb)<.3)continue;
    if(gap<=35)near++;else if(gap>=150)opposite++;else if(colorTension(colors[a],colors[b],gap)>.55||(gap>55&&gap<120))clash++;
  }
  report.notes.push(['Harmony',clash?'Some distinct hues may compete. Consider simplifying one accent.':
    opposite?'Opposite hues create deliberate contrast.':near?'Nearby hues connect the palette.':
    'No strong hue conflict was found among the prominent sampled colors.']);
  let warm=0,cool=0;
  colors.forEach((c,i)=>{
    if(family(c)==='neutral')return;
    const [h]=hsv(c);if(h<75||h>330)warm+=weights[i];else cool+=weights[i];
  });
  if(warm+cool>.12)report.notes.push(['Temperature',warm>cool*1.5?'Warm hues lead the selected palette.':
    cool>warm*1.5?'Cool hues lead the selected palette.':'Warm and cool hues both appear in the selected palette.']);
  const accents=ordered.filter(c=>c.w<.18).slice(0,3);
  if(accents.length)report.notes.push(['Accent tones','Smaller color groups include '+accents.map(c=>describePhotoColor(c.c)).join(', ')+'.']);
  const colorful=colors.filter((c,i)=>family(c)!=='neutral').length;
  report.notes.push(['Style cues',colorful<=1?'A restrained hue range can support a minimalist direction.':
    'Several prominent hues can create an expressive direction. Repeating one tone may connect the look.']);
  if(context.style){
    const tips={minimalist:colorful>1?'Simplify one accent to make the main tone clearer.':'Keep accessories simple to preserve the restrained palette.',
      classic:'Repeat a main tone in a clean layer or accessory for a coordinated look.',
      streetwear:'A contrasting accent can add energy. Keep its color connected to the main palette.',
      relaxed:'Choose comfortable layers and repeat one color to connect the look.'};
    report.context.push(['Style direction',tips[context.style]]);
  }
  if(context.occasion){
    const tips={everyday:'Prioritize comfort and a practical layer.',work:'A clean, structured layer can make the look feel more polished.',
      dinner:'A small contrasting accessory can add definition.',formal:'Check the event dress code and consider more structured pieces.'};
    report.context.push(['Occasion',tips[context.occasion]]);
  }
  return report;
}
function renderOutfitInsights(report) {
  if(!report)return '';
  const rows=[...report.notes,...report.context].filter(r=>r[1]);
  const names=describePhotoPalette(report.palette.map((p,n)=>p.color));
  return '<section class="photo-insights"><h3>Detailed photo analysis</h3><div class="insight-palette">'+
    report.palette.map((p,n)=>'<span><i class="swatch" style="background:'+p.color+'"></i>'+esc(names[n])+(p.percent===null?'':' · '+p.percent+'%')+'</span>').join('')+
    '</div><dl>'+rows.map(([label,text])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(text)+'</dd></div>').join('')+
    '</dl><p class="muted">'+(report.weights?'Colors below 5% of the reviewed clothing area are shown but excluded from scoring and advice.':'Tapped colors have no area estimate.')+' Lighting can affect the result.</p></section>';
}
