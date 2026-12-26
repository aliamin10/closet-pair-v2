'use strict';
// The photo stays in this tab. Only static weights and scripts are loaded.
const GarmentAnalysis=(()=>{
 let worker,queue=Promise.resolve(),idle,blockedUntil=0;
 const unavailable=()=>({palette:[],method:'uncertain'});
 function release(){clearTimeout(idle);worker?.terminate();worker=null}
 function measure(canvas,owner){
  const job=()=>new Promise(resolve=>{
   if(!owner.isConnected||Date.now()<blockedUntil)return resolve(unavailable());
   clearTimeout(idle);idle=null;
   let timer,watch,done=false;
   function finish(result,stop=false){
    if(done)return;
    done=true;clearTimeout(timer);clearInterval(watch);
    if(stop)release();else idle=setTimeout(release,15000);
    resolve(result);
   }
   try{
    const thumb=document.createElement('canvas');
    thumb.width=thumb.height=320;
    const ctx=thumb.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(canvas,0,0,320,320);
    const pixels=ctx.getImageData(0,0,320,320).data;
    worker ||= new Worker('./garment-worker.js?v=56.1');
    worker.onerror=e=>{e.preventDefault();finish(unavailable(),true)};
    worker.onmessage=({data})=>{if(data.analysis)finish(data.analysis)};
    // Avoid a long wait per photo if the device cannot start the worker.
    timer=setTimeout(()=>{blockedUntil=Date.now()+30000;finish(unavailable(),true)},18000);
    watch=setInterval(()=>{if(!owner.isConnected)finish(unavailable(),true)},250);
    worker.postMessage({pixels,width:canvas.width,height:canvas.height},[pixels.buffer]);
   }catch{finish(unavailable(),true)}
  });
  const task=queue.then(job,job);queue=task.catch(unavailable);return task;
 }
 function colors(item){
  return Array.isArray(item.garmentPalette)?item.garmentPalette.filter(entry=>
    typeof entry?.color==='string'&&/^#[a-f0-9]{6}$/i.test(entry.color)&&Number.isInteger(entry.percent)&&entry.percent>0&&entry.percent<=100
  ).slice(0,4):[];
 }
 function apply(item,result){
  item.garmentPalette=result.palette;
  item.colorMethod=result.method;
  if(result.palette.length)item.color=result.palette[0].color;
 }
 function display(panel,item,onPick){
  const palette=colors(item);
  panel.replaceChildren();
  if(!palette.length&&!item.colorMethod)return;
  const header=document.createElement('p');
  header.className='read-heading';
  header.textContent=!palette.length?'No clear outline. Check the color below.':item.colorMethod==='ai'?'Detected colors':'Standard colors · AI unavailable';
  panel.append(header);
  if(!palette.length)return;
  const bar=document.createElement('div');bar.className='palette-bar';bar.setAttribute('aria-hidden','true');
  panel.append(bar);
  for(const {color,percent} of palette){
   const part=document.createElement('span');
   part.style.backgroundColor=color;part.style.width=percent+'%';bar.append(part);
   const button=document.createElement('button');
   button.type='button';button.className='swatch-choice secondary';
   button.setAttribute('aria-pressed',String(item.color===color));
   const dot=document.createElement('i'),value=document.createElement('strong');
   dot.style.backgroundColor=color;value.textContent=percent+'%';
   const name=colorName(color);
   const same=palette.filter(c=>colorName(c.color)===name).sort((a,b)=>hsv(a.color)[2]-hsv(b.color)[2]);
   const shade=same.length===1?'':same[0].color===color?'Darker ':same.at(-1).color===color?'Lighter ':'Mid-tone ';
   button.append(dot,document.createTextNode(shade+name),value);
   button.onclick=()=>onPick(color);panel.append(button);
  }
  const label=document.createElement('small');
  label.textContent='Approximate shares. Tap a color to use it for matching.';
  panel.append(label);
 }
 function mountEditor(item,review){
  const owner=$('#refineItem'),view=$('#garmentRead'),status=$('#garmentStatus'),recheck=$('#readAgain');
  const color=$('#color'),save=$('#saveItem');
  let token=0;
  function render(){
   recheck.hidden=!item.photo;
   display(view,item,value=>{color.value=value;color.dispatchEvent(new Event('input'))});
  }
  function lock(value){
   for(const field of [save,recheck,$('#applyCrop'),$('#file'),$('#category'),$('#formality'),$('#pattern'),color,...owner.querySelectorAll('button'),...view.querySelectorAll('button')])field.disabled=value;
   $('#preview').style.pointerEvents=value?'none':'';
  }
  async function run(canvas){
   const ticket=++token;
   lock(true);status.textContent='Reading colors, garment and style on this device…';
   try{
    const result=await measure(canvas||await garmentCanvas(item.originalPhoto||item.photo),owner);
    if(!owner.isConnected||ticket!==token)return;
    apply(item,result);
    color.value=item.color;$('#colorLabel').textContent=colorName(item.color);
    if(result.tags){
     GarmentFields.guess(item,result.tags);
     if(result.tags.type)$('#category').value=item.garmentType;
     GarmentFields.build($('#pattern'),$('#formality'),item);
    }else if(!editing){
     $('#pattern').value=$('#formality').value='Not set';
    }
    status.textContent=GarmentFields.hint(result.tags);
    render();review();
   }catch{status.textContent='Could not read this photo. You can still choose the color.'}
   finally{if(owner.isConnected&&ticket===token)lock(false)}
  }
  recheck.onclick=()=>run(null);
  render();
  return {render,run};
 }
 return {measure,apply,display,mountEditor,colors,releaseIdle:()=>{if(idle)release()}};
})();
