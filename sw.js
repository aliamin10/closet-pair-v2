const PREFIX='closet-pair-'+self.registration.scope+'-';
const CACHE=PREFIX+'v60';
const VISION=PREFIX+'vision-0.10.21-multiclass-1';
const FILES=['./','./index.html','./style.css?v=60','./look-analysis.js?v=56','./garment-fields.js?v=59','./garment-labels.js?v=55','./garment-category.js?v=59','./garment-tags.js?v=59','./garment-analysis.js?v=59','./garment-worker.js?v=59','./recommendations.js?v=57','./collection.js?v=58','./release.js?v=60','./app.js?v=60','./cut-worker.js?v=51','./mannequin.js?v=52','./refine.js?v=58','./refine-worker.js?v=54','./copy-look.js?v=51','./studio.js?v=37','./features.js?v=56','./motion.js?v=37','./onboarding.js?v=60','./share.js?v=51','./shop.js?v=48','./color-utils.js?v=37','./photo-crop.js?v=37','./photo-palette.js?v=37.1','./outfit-insights.js?v=49','./photo-detection.js?v=48','./vision-worker.js?v=37','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
const REFINE=PREFIX+'refine-1';
const REFINE_URL=new URL('./vendor/refine-1/',self.registration.scope).href;
const TAGS=PREFIX+'garment-1';
const TAGS_URL=new URL('./vendor/garment-1/image.onnx',self.registration.scope).href;
const ROOT_TAGS_URL=new URL('./garment-1/image.onnx',self.registration.scope).href;
const VISION_URL=new URL('./vendor/',self.registration.scope).href;
// Install only a complete, matching shell. A missing script, error page
// or partially deployed index must not evict the last working release.
async function installShell(){
 const cache=await caches.open(CACHE);
 const requests=FILES.map(f=>new Request(f,{cache:'reload'}));
 await cache.addAll(requests);
 for(const request of requests){
  const response=await cache.match(request);
  if(!response?.ok)throw Error('Missing app file');
  const type=response.headers.get('content-type')||'';
  if(request.url===self.registration.scope||request.url.endsWith('/index.html')){
   const html=await response.text();
   if(!html.includes('name="application-version" content="'+CACHE.slice(PREFIX.length)+'"'))throw Error('Version mismatch');
  }else if(type.includes('text/html'))throw Error('Incomplete app file');
 }
 await self.skipWaiting();
}
self.addEventListener('install',e=>e.waitUntil(installShell()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE&&k!==VISION&&k!==REFINE&&k!==TAGS).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Only immutable shell URLs are cache-first. Keep the model caches across
// shell changes and accept either of the two deployed image graph paths.
const staticFiles=new Set(FILES.filter(f=>f.includes('?v=')).map(f=>new URL(f,self.registration.scope).href));
const refineSizes={'ort.wasm.min.js':48327,'ort-wasm-simd-threaded.mjs':20856,
 'ort-wasm-simd-threaded.wasm':11210254,'u2netp.onnx':4574861};
async function intact(response,size){
 if(!response?.ok||response.headers.get('content-type')?.includes('text/html'))return false;
 if(!size)return true;
 // Content-Length can describe the compressed transfer on a static host.
 const length=response.headers.get('content-length');
 if(length&&!response.headers.get('content-encoding'))return Number(length)===size;
 return (await response.clone().arrayBuffer()).byteLength===size;
}
async function cachedAsset(request,bucket,key,size){
 let cache;
 try{
  cache=await caches.open(bucket);
  const hit=await cache.match(key);
  if(await intact(hit,size))return hit;
  if(hit)await cache.delete(key);
 }catch{}
 const response=await fetch(request);
 if(cache&&await intact(response,size)){
  try{await cache.put(key,response.clone())}catch{}
 }
 return response;
}
self.addEventListener('fetch',e=>{
 const req=e.request,url=req.url;
 if(req.method!=='GET'||!url.startsWith(self.registration.scope))return;
 if(url===TAGS_URL||url===ROOT_TAGS_URL){
  e.respondWith(cachedAsset(req,TAGS,TAGS_URL,8957138));return;
 }
 if(url.startsWith(REFINE_URL)){
  e.respondWith(cachedAsset(req,REFINE,url,refineSizes[url.slice(REFINE_URL.length)]));return;
 }
 if(url.startsWith(VISION_URL)){
  e.respondWith(cachedAsset(req,VISION,url));return;
 }
 if(staticFiles.has(url)){
  e.respondWith(cachedAsset(req,CACHE,url));return;
 }
 // Navigation and installed assets must belong to the same release.
 // The browser checks sw.js independently of this cached page.
 const path=new URL(url).pathname;
 const base=new URL(self.registration.scope).pathname;
 if(req.mode==='navigate'&&(path===base||path===base+'index.html')){
  e.respondWith((async()=>{
   try{
    const cache=await caches.open(CACHE);
    const shell=await cache.match('./index.html');
    if(shell)return shell;
   }catch{}
   return fetch(req);
  })());
  return;
 }
 e.respondWith((async()=>{
  try{
   const response=await fetch(req);
   if(response.ok){
    try{const cache=await caches.open(CACHE);await cache.put(req,response.clone())}catch{}
   }
   return response;
  }catch{
   const cache=await caches.open(CACHE);
   return await cache.match(req)||(req.mode==='navigate'?await cache.match('./index.html'):Response.error());
  }
 })());
});

// Check file names in our own scope, without fetching or opening any photos.
async function offlineState(){
 const keys=await caches.keys();
 const index=async bucket=>new Set(keys.includes(bucket)?
  (await (await caches.open(bucket)).keys()).map(request=>request.url):[]);
 const [shell,refine,tags,vision]=await Promise.all([CACHE,REFINE,TAGS,VISION].map(index));
 const app=FILES.every(f=>shell.has(new URL(f,self.registration.scope).href));
 const items=app&&tags.has(TAGS_URL)&&Object.keys(refineSizes).every(file=>refine.has(REFINE_URL+file));
 const base=VISION_URL+'mediapipe-0.10.21/';
 const wasm=['vision_wasm_internal','vision_wasm_nosimd_internal'].some(name=>
  ['js','wasm'].every(ext=>vision.has(base+'wasm/'+name+'.'+ext)));
 const outfit=app&&wasm&&vision.has(base+'vision_bundle.mjs')&&vision.has(VISION_URL+'selfie_multiclass_256x256.tflite');
 return {app,items,outfit,version:CACHE.slice(PREFIX.length)};
}
self.addEventListener('message',event=>{
 if(event.data?.type!=='closet-status'||!event.ports[0])return;
 event.waitUntil(offlineState().then(state=>event.ports[0].postMessage(state)).catch(()=>event.ports[0].postMessage(null)));
});
