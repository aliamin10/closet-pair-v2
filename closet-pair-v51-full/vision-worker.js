// Classic worker keeps MediaPipe's synchronous inference off the UI thread.
let segmenter;
// Cache even if the first page has not yet been claimed by the service worker.
async function persistVision(files) {
  try {
    const scope=new URL('./',self.location.href).href;
    const cache=await caches.open('closet-pair-'+scope+'-vision-0.10.21-multiclass-1');
    const urls=[new URL('./vendor/mediapipe-0.10.21/vision_bundle.mjs',scope).href,
      new URL('./vendor/selfie_multiclass_256x256.tflite',scope).href,
      files.wasmLoaderPath,files.wasmBinaryPath].filter(Boolean);
    await Promise.all(urls.map(async url=>{if(!await cache.match(url))await cache.add(url)}));
    return true;
  } catch (_) { return false; }
}
self.onmessage = async ({data}) => {
  try {
    if (data.type === 'init') {
      const {ImageSegmenter, FilesetResolver} = await import('./vendor/mediapipe-0.10.21/vision_bundle.mjs');
      const files = await FilesetResolver.forVisionTasks(new URL('./vendor/mediapipe-0.10.21/wasm', self.location.href).href);
      segmenter = await ImageSegmenter.createFromOptions(files, {
        baseOptions: {modelAssetPath: new URL('./vendor/selfie_multiclass_256x256.tflite', self.location.href).href, delegate: 'CPU'},
        runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false
      });
      const offlineCached=await persistVision(files);
      self.postMessage({type: 'ready', offlineCached});
    } else if (data.type === 'segment') {
      const start = performance.now();
      try {
        const result = segmenter.segment(data.bitmap);
        try {
          const mask = result.categoryMask;
          if (!mask) throw new Error('No category mask');
          const labels = mask.getAsUint8Array().slice();
          self.postMessage({type: 'mask', id: data.id, width: mask.width, height: mask.height, labels, ms: performance.now() - start}, [labels.buffer]);
        } finally { result.close(); }
      } finally { data.bitmap.close(); }
    }
  } catch (error) {
    self.postMessage({type: 'error', message: String(error)});
  }
};
