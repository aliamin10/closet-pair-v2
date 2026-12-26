const PREFIX='closet-pair-'+self.registration.scope+'-';
const CACHE=PREFIX+'v56.1';
const VISION=PREFIX+'vision-0.10.21-multiclass-1';
const FILES=['./','./index.html','./style.css?v=56','./look-analysis.js?v=56','./garment-fields.js?v=55','./garment-labels.js?v=55','./garment-tags.js?v=56.1','./garment-analysis.js?v=56.1','./garment-worker.js?v=56.1','./recommendations.js?v=56','./app.js?v=56','./cut-worker.js?v=51','./mannequin.js?v=52','./refine.js?v=56','./refine-worker.js?v=54','./copy-look.js?v=51','./studio.js?v=37','./features.js?v=56','./motion.js?v=37','./onboarding.js?v=56','./share.js?v=51','./shop.js?v=48','./color-utils.js?v=37','./photo-crop.js?v=37','./photo-palette.js?v=37.1','./outfit-insights.js?v=49','./photo-detection.js?v=48','./vision-worker.js?v=37','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
const REFINE=PREFIX+'refine-1';
const REFINE_URL=new URL('./vendor/refine-1/',self.registration.scope).href;
const TAGS=PREFIX+'garment-1';
const TAGS_URL=new URL('./vendor/garment-1/image.onnx',self.registration.scope).href;
const ROOT_TAGS_URL=new URL('./garment-1/image.onnx',self.registration.scope).href;
const VISION_URL=new URL('./vendor/',self.registration.scope).href;
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE&&k!==VISION&&k!==REFINE&&k!==TAGS).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;
  // Cache either path under the old canonical key. A v56 cache is reusable
  // after the upgrade, even offline. Never cache HTML error pages as models.
  if(e.request.url===TAGS_URL||e.request.url===ROOT_TAGS_URL){
    e.respondWith((async()=>{
      const cache=await caches.open(TAGS);
      const hit=await cache.match(TAGS_URL);
      if(hit&&hit.ok&&!hit.headers.get('content-type')?.includes('text/html')){
        const length=hit.headers.get('content-length');
        if(!length||Number(length)===8957138)return hit;
      }
      const response=await fetch(e.request);
      if(response.ok&&!response.headers.get('content-type')?.includes('text/html')){
        const length=response.headers.get('content-length');
        if(Number(length)===8957138||(!length&&(await response.clone().arrayBuffer()).byteLength===8957138)){
          try{await cache.put(TAGS_URL,response.clone())}catch{}
        }
      }
      return response;
    })());
    return;
  }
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
