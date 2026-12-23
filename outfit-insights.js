// Describe measurable properties of the selected clothing. Style advice uses
// the user's optional context and remains separate from the color score.
function analyzeOutfitPhoto(pixels,mask,colors,context={}) {
  const report={palette:[],notes:[],context:[]};
  const light=c=>{const [r,g,b]=rgb(c);return (.2126*r+.7152*g+.0722*b)/255};
  if(mask&&pixels&&colors.length){
    const {width:w,height:h,data}=pixels,labs=colors.map(c=>colorLab(...rgb(c)));
    const counts=colors.map(()=>0),zones=[colors.map(()=>0),colors.map(()=>0)];
    let total=0,y0=h,y1=0,edge=0,checks=0;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(mask[y*w+x]){y0=Math.min(y0,y);y1=Math.max(y1,y)}
    for(let y=0;y<h;y+=4)for(let x=0;x<w;x+=4){
      const p=y*w+x,i=p*4;if(!mask[p]||data[i+3]<128)continue;
      const lab=colorLab(data[i],data[i+1],data[i+2]);
      let best=0,dist=Infinity;
      labs.forEach((l,n)=>{const d=Math.hypot(...l.map((v,k)=>v-lab[k]));if(d<dist){dist=d;best=n}});
      counts[best]++;total++;zones[y<(y0+y1)/2?0:1][best]++;
      if(x+4<w&&mask[p+4]&&mask[p+2]){
        const j=(p+4)*4,delta=Math.abs((data[i]+data[i+1]+data[i+2])-(data[j]+data[j+1]+data[j+2]))/3;
        checks++;if(delta>20)edge++;
      }
    }
    if(total){
      report.palette=colors.map((color,n)=>({color,percent:Math.round(counts[n]/total*100)})).filter(c=>c.percent>0);
      const dominant=z=>z.reduce((best,n,i)=>n>z[best]?i:best,0);
      if(zones[0].some(Boolean)&&zones[1].some(Boolean)){
        const a=dominant(zones[0]),b=dominant(zones[1]);
        report.notes.push(['Color placement',a===b?'The same main tone appears in both halves of the selected clothing.':'The upper area is mainly '+colorName(colors[a])+', while the lower area is mainly '+colorName(colors[b])+'.']);
      }
      if(checks>=30){
        const texture=edge/checks;
        report.notes.push(['Surface detail',texture>.22?'The selected fabric area has many small color or brightness changes. A quieter solid may balance it.':texture<.07?'The selected area looks fairly even in color. A textured layer could add interest.':'There is some variation across the selected area. Lighting and prints can both cause it.']);
      }
    }
  }
  if(!report.palette.length){
    report.palette=colors.map(color=>({color,percent:null}));
    report.notes.push(['Selection','Manual spots show sampled colors only. Area and texture estimates need an automatic clothing mask.']);
  }
  if(colors.length>1){
    const spread=Math.max(...colors.map(light))-Math.min(...colors.map(light));
    report.notes.push(['Contrast',spread>.28?'The selected colors have a clear light-to-dark difference.':spread<.12?'The selected colors have similar brightness. A lighter or darker accent could add definition.':'The selected colors have moderate light-to-dark contrast.']);
    const chrom=colors.filter(c=>family(c)!=='neutral');
    let clash=false;
    for(let a=0;a<chrom.length;a++)for(let b=a+1;b<chrom.length;b++){
      const gap=distance(hsv(chrom[a])[0],hsv(chrom[b])[0]);
      if(gap>55&&gap<120&&Math.min(hsv(chrom[a])[1],hsv(chrom[b])[1])>.3)clash=true;
    }
    report.notes.push(['Harmony',clash?'Some hues may compete. Repeating a main tone or simplifying one color could help.':'The sampled hues have no strong conflict under the app’s color rules.']);
  }
  const colorful=colors.filter(c=>family(c)!=='neutral').length;
  report.notes.push(['Style cues',colorful<=1?'The limited range of strong hues can support a restrained, minimalist direction.':'Several color tones create a more expressive direction. Repeating one tone can connect the look.']);
  if(context.style){
    const tips={minimalist:colorful>1?'Keep one main tone and simplify a competing accent.':'Keep accessories simple to preserve the restrained palette.',classic:'Repeat a main tone in a clean layer or accessory for a coordinated look.',streetwear:'A contrasting accent can add energy. Keep its color connected to the main palette.',relaxed:'Choose comfortable layers and repeat one color to connect the look.'};
    report.context.push(['Style direction',tips[context.style]]);
  }
  if(context.occasion){
    const tips={everyday:'Prioritize comfort and a practical layer.',work:'A clean, structured layer can make the look feel more polished.',dinner:'A small contrasting accessory can add definition.',formal:'Check the event dress code and consider more structured pieces.'};
    report.context.push(['Occasion',tips[context.occasion]]);
  }
  return report;
}
function renderOutfitInsights(report) {
  if(!report)return '';
  const rows=[...report.notes,...report.context].filter(r=>r[1]);
  return '<section class="photo-insights"><h3>Detailed photo analysis</h3><div class="insight-palette">'+
    report.palette.map(p=>'<span><i class="swatch" style="background:'+p.color+'"></i>'+esc(colorName(p.color))+(p.percent===null?'':' · '+p.percent+'%')+'</span>').join('')+
    '</div><dl>'+rows.map(([label,text])=>'<div><dt>'+esc(label)+'</dt><dd>'+esc(text)+'</dd></div>').join('')+
    '</dl><p class="muted">Estimates use the selected clothing area. Lighting and overlap can affect them. Fit, fabric and style cannot be confirmed from this model.</p></section>';
}
