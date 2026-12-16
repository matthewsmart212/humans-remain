import {loadingDeadline} from './artwork-loading';

// One worker per renderer, created only for streamed WebGL images. A blocked
// worker, unsupported bitmap transfer or stalled codec must never block Play.
export function createArtworkBitmapWorker(launch=()=>new Worker(new URL('./web-artwork-worker.ts',import.meta.url),{type:'module'})){
 let worker:Worker|undefined,disabled=false,sequence=0;
 const pending=new Map<number,(image?:ImageBitmap)=>void>();
 function stop(){
  disabled=true;
  worker?.terminate();worker=undefined;
  for(const finish of pending.values())finish();
  pending.clear();
 }
 function receive({data:{id,bitmap}}:MessageEvent<{id:number;bitmap?:ImageBitmap}>){
  const finish=pending.get(id);
  if(!finish){bitmap?.close();return}
  if(!bitmap){stop();return}
  pending.delete(id);finish(bitmap);
 }
 return {
  decode(blob:Blob):Promise<ImageBitmap|undefined>|undefined{
   if(disabled)return;
   try{
    if(!worker){
     worker=launch();
     worker.onmessage=receive;
     worker.onerror=worker.onmessageerror=stop;
    }
    const id=++sequence;
    const result=new Promise<ImageBitmap|undefined>(resolve=>{
     const timeout=setTimeout(stop,4000);
     pending.set(id,image=>{clearTimeout(timeout);resolve(image)});
    });
    worker.postMessage({id,blob});
    return result;
   }catch{stop();return}
  },
  dispose:stop,
 };
}

/** Keep source bytes available for the platform decoder if the browser can't
 * make a texture. Both bitmap paths supply premultiplied pixels to CanvasKit. */
export async function decodeWebArtwork<T>(
 bytes:Uint8Array<ArrayBuffer>,signal:AbortSignal,
 encoded:(bytes:Uint8Array<ArrayBuffer>)=>T,
 texture?:((bitmap:ImageBitmap)=>T),
 worker?:ReturnType<typeof createArtworkBitmapWorker>,
):Promise<{image:T;bitmap?:ImageBitmap;mode:'worker-bitmap'|'browser-bitmap'|'skia-encoded';fallback?:string}>{
 if(signal.aborted)throw signal.reason??new DOMException('Loading cancelled','AbortError');
 let fallback=texture?'bitmap-api-unavailable':'texture-source-unavailable';
 if(texture&&typeof globalThis.createImageBitmap==='function'){
  let bitmap:ImageBitmap|undefined;
  try{
   const blob=new Blob([bytes]);
   const job=worker?.decode(blob);
   let mode:'worker-bitmap'|'browser-bitmap'='browser-bitmap';
   const browser=()=>globalThis.createImageBitmap(blob,{premultiplyAlpha:'premultiply'});
   const pending=job?job.then(result=>{
    if(result){mode='worker-bitmap';return result}
    if(signal.aborted)throw signal.reason;
    return browser();
   }):browser();
   try{bitmap=await loadingDeadline(pending,45000,signal,'Artwork decoding took too long.')}
   catch(error){void pending.then(late=>late.close(),()=>{});throw error}
   if(signal.aborted)throw signal.reason??new DOMException('Loading cancelled','AbortError');
   return {image:texture(bitmap),bitmap,mode};
  }catch(error){
   bitmap?.close();
   if(signal.aborted)throw signal.reason??error;
   fallback='bitmap-decode-or-texture-failed';
  }
 }
 return {image:encoded(bytes),mode:'skia-encoded',fallback};
}
