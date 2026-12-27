'use strict';
// Settings and backups use the existing database and the app's own worker.
// No analytics, identifiers or photo content are sent to a server.
const ClosetRelease=(()=>{
 const version=document.querySelector('meta[name="application-version"]').content;
 let registration,startup,updateVersion='',reading=false;
 const strings=a=>Array.isArray(a)&&a.every(v=>typeof v==='string');
 const record=o=>o&&typeof o==='object'&&!Array.isArray(o);
 function check(condition,message){
  if(!condition)throw new Error(message||'Choose a valid Closet Pair backup.');
 }
 async function validatePhoto(data){
  check(typeof data==='string'&&/^data:image\/(?:jpeg|png|webp|gif);base64,[a-z0-9+/]+={0,2}$/i.test(data),
    'A photo is missing or invalid. Your closet is unchanged.');
  const image=new Image();
  image.src=data;
  try{await image.decode()}catch{throw Error('A backup photo could not open. Your closet is unchanged.')}
  finally{image.removeAttribute('src')}
 }
 // Validate before asking to replace anything. Never render imported markup
 // or open remote image URLs. Decode one image at a time to bound memory.
 async function prepare(data,status){
  check(record(data)&&data.version===1&&Array.isArray(data.items));
  const ids=new Set();
  for(const item of data.items){
   check(record(item)&&typeof item.id==='string'&&/^[a-zA-Z0-9-]+$/.test(item.id)&&
    typeof item.name==='string'&&cats.includes(item.category)&&patterns.includes(item.pattern)&&
    forms.includes(item.formality)&&typeof item.color==='string'&&/^#[0-9a-f]{6}$/i.test(item.color));
   check(!ids.has(item.id),'Duplicate pieces in backup. Your closet is unchanged.');
   ids.add(item.id);
   status.textContent='Checking piece '+ids.size+' of '+data.items.length+'…';
   await validatePhoto(item.photo);
   if(item.originalPhoto)await validatePhoto(item.originalPhoto);
   if(item.aiCutout)await validatePhoto(item.aiCutout);
   delete item.temporary;
  }
  const saved=data.savedKeys??[];
  check(strings(saved),'Saved looks could not be read. Your closet is unchanged.');
  for(const key of saved){
   const parts=key.split('|');
   check(new Set(parts).size===parts.length&&parts.every(id=>ids.has(id)),
    'A saved look refers to a missing or repeated piece. Your closet is unchanged.');
  }
  const history=data.wearHistory??[];
  check(Array.isArray(history)&&history.every(h=>record(h)&&typeof h.date==='string'&&strings(h.names)&&
   (h.key==null||typeof h.key==='string')));
  const importedPlans=data.plans??plans;
  check(Array.isArray(importedPlans)&&importedPlans.every(p=>record(p)&&
    ['key','occasion','date','form'].every(field=>typeof p[field]==='string')));
  const prefs=data.studioPrefs??studioPrefs;
  check(record(prefs)&&styleOptions.includes(prefs.style)&&goals.includes(prefs.goal));
  const dislikes=Object.fromEntries(Object.entries(data.dislikes||{}).filter(([,v])=>Number.isFinite(v)&&v>0));
  return {values:{items:data.items,savedKeys:[...new Set(saved)],wearHistory:history,dislikes,high:!!data.high,
    preferredForm:forms.includes(data.preferredForm)?data.preferredForm:'any',
    personalize:data.personalize!==false,reduceMotion:!!data.reduceMotion},
   extra:{plans:importedPlans,studioPrefs:{...prefs,ratings:record(prefs.ratings)?prefs.ratings:{}}}};
 }
 function backups(){
  const input=$('#import'),download=$('#export');
  const status=document.createElement('p');
  status.id='backupStatus';status.setAttribute('role','status');
  download.closest('.actions').after(status);
  input.closest('label').classList.add('device-pick');
  input.hidden=false;input.setAttribute('aria-label','Import JSON');
  download.onclick=()=>{
   if(reading)return;
   try{
    const data={version:1,items,dislikes,high,savedKeys,wearHistory,preferredForm,personalize,studioPrefs,plans,reduceMotion};
    const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;
    a.download='closet-pair-'+new Date().toISOString().slice(0,10)+'.json';
    a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
    status.textContent='Backup prepared. Keep this file private. It contains your photos.';
    setFlag('backed-up',ownItems().length);
   }catch{status.textContent='Could not prepare the file. Check available space and retry.'}
  };
  input.onchange=async()=>{
   const file=input.files?.[0];input.value='';
   if(!file||reading)return;
   reading=true;input.disabled=download.disabled=true;
   const rev=revision;
   status.textContent='Checking backup…';
   try{
    let data;
    try{data=JSON.parse(await file.text())}catch{throw Error('Could not read this JSON file. Your closet is unchanged.')}
    const {values,extra}=await prepare(data,status);
    if(!input.isConnected)return;
    check(revision===rev,'Your closet changed. Please select the file again.');
    const summary=(i,s,h)=>i+' pieces, '+s+' saved looks, '+h+' wears';
    const current=summary(items.length,savedKeys.length,wearHistory.length);
    const incoming=summary(values.items.length,values.savedKeys.length,values.wearHistory.length);
    if(!confirm('Replace this closet and its preferences?\n\nCurrent · '+current+'\nBackup · '+incoming+'\n\nThis replaces your data. Keep a separate backup first.')){
     status.textContent='Import canceled. Your closet is unchanged.';return;
    }
    // Do not replace live state until the wardrobe, plans and style preferences
    // have all committed in the same transaction.
    try{await save(null,extra,values)}
    catch{throw Error('Restore failed. Check available space. Your closet is unchanged.')}
    restoreState({...values,revision});plans=extra.plans;studioPrefs=extra.studioPrefs;
    render();note('Backup restored');
   }catch(err){
    status.textContent=err.message||'Could not restore the backup. Your closet is unchanged.';
   }finally{reading=false;input.disabled=download.disabled=false}
  };
 }
 function inspect(){
  const worker=navigator.serviceWorker?.controller;
  if(!worker)return Promise.resolve(null);
  return new Promise(resolve=>{
   const channel=new MessageChannel();
   const finish=data=>{clearTimeout(timer);channel.port1.close();resolve(data)};
   const timer=setTimeout(()=>finish(null),2200);
   channel.port1.onmessage=e=>finish(e.data);
   try{worker.postMessage({type:'closet-status'},[channel.port2])}catch{finish(null)}
  });
 }
 async function refresh(){
  const panel=$('#deviceReady'),state=await inspect();
  if(state?.version&&Number(state.version.substring(1))>Number(version.substring(1))){
   updateVersion=state.version;
   const badge=$('.app-release');
   badge.textContent=version+' · Update ready';
  }
  if(!panel?.isConnected)return;
  for(const key of ['app','items','outfit']){
   const element=panel.querySelector('[data-readiness='+key+']');
   element.textContent=!state?'Unknown':state[key]?'Ready':'Needs setup';
   element.classList.toggle('ready',!!state?.[key]);
  }
  const message=$('#deviceHelp');
  message.textContent=!state?'Open the app online and check again after setup.':
    !state.app?'Reconnect and reopen the app to finish setup.':
    [!state.items?'Analyze a piece in Choose photos while online.':'',
     !state.outfit?'Open Check a photo online and wait for the detector.':''].filter(Boolean).join(' ')||
    'The app and both photo tools are cached on this device.';
  if(updateVersion){
   $('#updateApp').textContent='Open '+updateVersion;
   $('#updateStatus').textContent='Your saved closet stays on this device.';
  }
 }
 function start(){
  if(!('serviceWorker' in navigator))return;
  navigator.serviceWorker.addEventListener('controllerchange',refresh);
  startup=navigator.serviceWorker.register('./sw.js').then(r=>{
   registration=r;
   navigator.serviceWorker.ready.then(refresh);
  }).catch(()=>note('Offline setup unavailable'));
 }
 function settings(){
  const target=main.querySelector('.appearance');
  target.insertAdjacentHTML('beforebegin',`<details class="panel readiness" id="deviceReady">
   <summary>App &amp; offline <span>${version}</span></summary>
   <p>Available without an internet connection</p>
   <dl>
    <div><dt>Closet and matching</dt><dd data-readiness="app">Checking…</dd></div>
    <div><dt>Item recognition</dt><dd data-readiness="items">Checking…</dd></div>
    <div><dt>Outfit photos</dt><dd data-readiness="outfit">Checking…</dd></div>
   </dl>
   <p id="deviceHelp" role="status">Checking files on this device…</p>
   <button id="updateApp" class="secondary">Check for updates</button>
   <p id="updateStatus" role="status"></p>
   <details class="credits"><summary>About the photo tools</summary>
   <p>TinyCLIP and ONNX Runtime suggest garment details. The category layer uses Alexey Grigorev’s Clothing Dataset Small (CC0). U²-NetP by Qin and colleagues estimates foreground edges. MediaPipe Selfie Multiclass detects clothing in outfit photos.</p>
   <p>Lighting and patterns can affect suggestions. Confirm colors and categories before saving.</p>
   <p>Model files are stored separately from your closet. Back up your closet before clearing browser storage or switching devices.</p>
   </details>
  </details>`);
  const panel=$('#deviceReady'),button=$('#updateApp'),status=$('#updateStatus');
  panel.ontoggle=()=>{if(panel.open)refresh()};
  if(updateVersion)panel.open=true;
  button.onclick=async()=>{
   if(reading){status.textContent='Finish the backup check first.';return}
   if(updateVersion){location.reload();return}
   if(!navigator.onLine){status.textContent='Reconnect to check for updates.';return}
   status.textContent='Checking for updates…';button.disabled=true;
   try{
    // A returning user can open Settings before registration finishes.
    // An older working registration may still control the page after a bad update.
    await startup;
    const current=registration||await navigator.serviceWorker?.getRegistration();
    if(!current){status.textContent='Offline setup is unavailable in this browser.';return}
    if(!current.installing)await current.update();
    const pending=current.installing||current.waiting;
    if(pending){
     status.textContent='Preparing the update…';
     const changed=()=>{
      if(pending.state==='activated'){status.textContent='Update ready.';refresh()}
      if(pending.state==='redundant')status.textContent='Update incomplete. Please retry later.';
     };
     pending.addEventListener('statechange',changed);changed();
    }else{
     await refresh();
     if(!updateVersion)status.textContent='No newer version found.';
    }
   }catch{status.textContent='Could not check for updates. Try again online.'}
   finally{button.disabled=false}
  };
  refresh();
 }
 return {start,settings,backups};
})();
