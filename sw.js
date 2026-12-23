const PREFIX='closet-pair-'+self.registration.scope+'-';
const CACHE=PREFIX+'v26';
const VISION=PREFIX+'vision-0.10.21-multiclass-1';
const FILES=['./','./index.html','./style.css?v=26','./look-analysis.js?v=26','./app.js?v=26','./studio.js?v=26','./features.js?v=26','./motion.js?v=26','./onboarding.js?v=26','./color-utils.js?v=26','./photo-detection.js?v=26','./vision-worker.js?v=26','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
const VISION_URL=new URL('./vendor/',self.registration.scope).href;
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE&&k!==VISION).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;
  if(e.request.url.startsWith(VISION_URL)){
    e.respondWith((async()=>{
      const cache=await caches.open(VISION), hit=await cache.match(e.request);
      if(hit)return hit;
      const response=await fetch(e.request);
      if(response.ok)try{await cache.put(e.request,response.clone())}catch(_){}
      return response;
    })());
    return;
  }
  e.respondWith(fetch(e.request).then(async r=>{if(r.ok){let c=await caches.open(CACHE);await c.put(e.request,r.clone())}return r}).catch(async()=>{let c=await caches.open(CACHE);return await c.match(e.request)||(e.request.mode==='navigate'?await c.match('./index.html'):Response.error())}));
});
