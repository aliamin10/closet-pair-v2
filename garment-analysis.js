'use strict';
// The photo stays in this tab. Only static weights and scripts are loaded.
const GarmentAnalysis=(()=>{
 let worker,queue=Promise.resolve(),idle;
 const unavailable=()=>({palette:[],method:'uncertain'});
 function release(){clearTimeout(idle);idle=null;worker?.terminate();worker=null}
 const stages={
  loading:'Starting on-device AI…',
  running:'Finding the garment…',
  colors:'Reading fabric colors…',
  model:'Loading clothing recognition…',
  tags:'Checking category, pattern and style…'
 };
 // Separate first-use model downloads from inference. Never disable the next
 // photo on timeout. A partial result is useful even if tagging fails.
 function measure(canvas,owner,status,prefix=''){
  const job=()=>new Promise(resolve=>{
   if(!owner.isConnected)return resolve(unavailable());
   clearTimeout(idle);idle=null;
   let timer,watch,skipTimer,skip,done=false,partial=null;
   function finish(result,stop=false){
    if(done)return;
    done=true;clearTimeout(timer);clearTimeout(skipTimer);clearInterval(watch);
    skip?.remove();status?.classList.remove('reading-garment');
    if(stop)release();else idle=setTimeout(release,30000);
    resolve(result);
   }
   const fallback=()=>finish(partial||unavailable(),true);
   function progress(stage){
    if(done||!stages[stage])return;
    clearTimeout(timer);
    const loading=stage==='loading'||stage==='model';
    timer=setTimeout(fallback,loading?60000:20000);
    if(!status)return;
    status.classList.add('reading-garment');
    status.textContent=prefix+stages[stage];
   }
   try{
    progress('loading');
    if(status)skipTimer=setTimeout(()=>{
     if(done||!owner.isConnected)return;
     skip=document.createElement('button');
     skip.type='button';skip.className='secondary skip-reading';
     skip.textContent='Continue without waiting';skip.onclick=fallback;
     status.after(skip);
    },4000);
    const thumb=document.createElement('canvas');
    thumb.width=thumb.height=320;
    const ctx=thumb.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(canvas,0,0,320,320);
    const pixels=ctx.getImageData(0,0,320,320).data;
    worker ||= new Worker('./garment-worker.js?v=65');
    worker.onerror=e=>{e.preventDefault();fallback()};
    worker.onmessageerror=fallback;
    worker.onmessage=({data})=>{
     if(data.partial)partial=data.partial;
     if(data.stage)progress(data.stage);
     if(data.analysis)finish(data.analysis,data.analysis.method==='offline');
    };
    watch=setInterval(()=>{if(!owner.isConnected)fallback()},250);
    worker.postMessage({pixels,width:canvas.width,height:canvas.height},[pixels.buffer]);
   }catch{fallback()}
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
  const uncertain=palette.length&&palette[0].percent<55;
  header.textContent=!palette.length?'Color unclear. Tap the fabric to set it.':
    uncertain?'Several colors. Choose the main one.':item.colorMethod==='ai'?'AI · Fabric colors':'Standard colors';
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
  label.textContent=palette.some(p=>p.color===item.color)?
    'Estimated shares. Tap a swatch or the fabric in the photo to choose the matching color.':
    'Using your color · '+colorName(item.color)+'. Tap a swatch to switch back.';
  if(['black','navy blue'].includes(colorName(item.color))&&item.color===palette[0].color)
   label.textContent='Black and navy can look alike in mixed light. Tap an evenly lit spot to check the color. Percentages show fabric area.';
  panel.append(label);
 }
 function mountEditor(item,review){
  const owner=$('#refineItem'),view=$('#garmentRead'),status=$('#garmentStatus'),recheck=$('#readAgain');
  const color=$('#color'),save=$('#saveItem');
  const category=$('#category');
  let token=0,chosenType=null,chosenColor=null;
  color.addEventListener('input',()=>{chosenColor=color.value});
  // Keep manual corrections while rechecking this photo in the editor.
  category.addEventListener('change',()=>{chosenType=category.value});
  function render(){
   recheck.hidden=!item.photo;
   display(view,item,value=>{color.value=value;color.dispatchEvent(new Event('input'))});
  }
  function lock(value){
   for(const field of [save,recheck,$('#applyCrop'),$('#file'),$('#category'),$('#formality'),$('#pattern'),color,...owner.querySelectorAll('button'),...document.querySelectorAll('#categoryReview button'),...view.querySelectorAll('button')])field.disabled=value;
   $('#preview').style.pointerEvents=value?'none':'';
  }
  async function run(canvas){
   const ticket=++token;
   lock(true);status.textContent='Reading colors, garment and style on this device…';
   try{
    const result=await measure(canvas||await garmentCanvas(item.originalPhoto||item.photo),owner,status);
    if(!owner.isConnected||ticket!==token)return;
    if(canvas){chosenType=null;chosenColor=null}
    if(canvas||!editing||result.palette.length)apply(item,result);
    if(chosenColor)item.color=chosenColor;
    color.value=item.color;$('#colorLabel').textContent=colorName(item.color);
    const choices=document.createElement('div');
    $('#categoryReview')?.remove();
    choices.id='categoryReview';category.after(choices);
    if(result.tags){
     GarmentFields.guess(item,chosenType?{...result.tags,type:chosenType}:result.tags);
     if(result.tags.type)category.value=item.garmentType;
     GarmentFields.build($('#pattern'),$('#formality'),item);
     GarmentFields.reviewChoices(choices,category,result.tags);
    }else if(!editing){
     $('#pattern').value=$('#formality').value='Not set';
    }
    status.textContent=choices.childElementCount?'Review the category choices below.':GarmentFields.hint(result.tags,result.method);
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
