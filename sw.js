const PREFIX='closet-pair-'+self.registration.scope+'-';
const CACHE=PREFIX+'v53';
const VISION=PREFIX+'vision-0.10.21-multiclass-1';
const FILES=['./','./index.html','./style.css?v=53','./look-analysis.js?v=51','./app.js?v=53','./cut-worker.js?v=51','./mannequin.js?v=52','./refine.js?v=53','./refine-worker.js?v=52','./copy-look.js?v=51','./studio.js?v=37','./features.js?v=46','./motion.js?v=37','./onboarding.js?v=53','./share.js?v=51','./shop.js?v=48','./color-utils.js?v=37','./photo-crop.js?v=37','./photo-palette.js?v=37.1','./outfit-insights.js?v=49','./photo-detection.js?v=48','./vision-worker.js?v=37','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
const REFINE=PREFIX+'refine-1';
const REFINE_URL=new URL('./vendor/refine-1/',self.registration.scope).href;
const VISION_URL=new URL('./vendor/',self.registration.scope).href;
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE&&k!==VISION&&k!==REFINE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;
  if(e.request.url.startsWith(VISION_URL)){
    e.respondWith((async()=>{
      const cache=await caches.open(e.request.url.startsWith(REFINE_URL)?REFINE:VISION), hit=await cache.match(e.request);
      if(hit)return hit;
      const response=await fetch(e.request);
      if(response.ok)try{await cache.put(e.request,response.clone())}catch(_){}
      return response;
    })());
    return;
  }
  e.respondWith(fetch(e.request).then(async r=>{if(r.ok){let c=await caches.open(CACHE);await c.put(e.request,r.clone())}return r}).catch(async()=>{let c=await caches.open(CACHE);return await c.match(e.request)||(e.request.mode==='navigate'?await c.match('./index.html'):Response.error())}));
});
