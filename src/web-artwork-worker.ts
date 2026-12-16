// Keep mobile WebKit's bitmap codecs off the animation callback thread.
// Serialise the three network slots here to avoid decoding several full
// sprite sheets simultaneously. Only the finished bitmap crosses back.
const scope=self as unknown as {
 onmessage:(event:MessageEvent<{id:number;blob:Blob}>)=>void;
 postMessage:(value:{id:number;bitmap?:ImageBitmap},transfer?:Transferable[])=>void;
};
let tail=Promise.resolve();
scope.onmessage=({data:{id,blob}})=>{
 tail=tail.then(async()=>{
  let bitmap:ImageBitmap|undefined;
  try{
   bitmap=await createImageBitmap(blob,{premultiplyAlpha:'premultiply'});
   scope.postMessage({id,bitmap},[bitmap]);
  }catch{
   bitmap?.close();
   scope.postMessage({id});
  }
 });
};
export {};
