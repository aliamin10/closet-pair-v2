'use strict';
// Preview closes its worker after use. Batch analysis reuses one session.
let session;
async function inferMask(data){
 let input,result;
 try{
  if(!session){
  const base=new URL('./vendor/refine-1/',self.location.href);
  importScripts(new URL('ort.wasm.min.js',base).href);
  const ort=self.ort;
  ort.env.wasm.wasmPaths=base.href;
  ort.env.wasm.numThreads=1;
  ort.env.wasm.proxy=false;
  session=await ort.InferenceSession.create(new URL('u2netp.onnx',base).href,{executionProviders:['wasm']});
  }
  const ort=self.ort;
  self.postMessage({stage:'running'});
  const size=320,n=size*size,values=new Float32Array(3*n);
  let max=1;
  for(let i=0;i<n*4;i+=4)max=Math.max(max,data[i],data[i+1],data[i+2]);
  for(let p=0;p<n;p++){
   values[p]=(data[p*4]/max-.485)/.229;
   values[p+n]=(data[p*4+1]/max-.456)/.224;
   values[p+2*n]=(data[p*4+2]/max-.406)/.225;
  }
  input=new ort.Tensor('float32',values,[1,3,size,size]);
  result=await session.run({[session.inputNames[0]]:input},[session.outputNames[0]]);
  const pred=result[session.outputNames[0]].data;
  let lo=Infinity,hi=-Infinity;
  for(const v of pred){lo=Math.min(lo,v);hi=Math.max(hi,v)}
  if(!Number.isFinite(hi-lo)||hi-lo<.08||pred.length!==n)throw Error('Empty mask');
  const mask=new Uint8ClampedArray(n);
  for(let j=0;j<n;j++)mask[j]=(pred[j]-lo)*255/(hi-lo);
  return mask;
 }finally{
  if(result)for(const v of Object.values(result))v.dispose();
  input?.dispose();
 }
}
self.onmessage=async({data})=>{
 try{
  const mask=await inferMask(data);
  self.postMessage({mask},[mask.buffer]);
 }catch(e){self.postMessage({failed:true,reason:String(e.message).slice(0,120)})}
};
