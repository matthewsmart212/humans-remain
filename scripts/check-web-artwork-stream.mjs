// Exercise the WebGL decode scheduler without needing a GPU. The production
// CanvasKit software path and upload order are covered by check-terrain-streaming.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const temp=mkdtempSync(join(tmpdir(),'web-artwork-')),original=globalThis.createImageBitmap;
try{
 const outfile=join(temp,'check.cjs');
 await build({stdin:{contents:"export * from './src/web-artwork-decoder'; export * from './src/gameplay-artwork'",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile,logLevel:'error'});
 const {createArtworkBitmapWorker,decodeWebArtwork,GameplayArtwork}=createRequire(import.meta.url)(outfile);
 const loaded=[],released=[];
 const stream=new GameplayArtwork(async s=>loaded.push(...Object.keys(s)),keys=>released.push(...keys),
  new Set(['pinned']),10,{maxBytes:10,keepMs:100,bytes:k=>({tree:6,shrub:3,rock:7,giant:11})[k]});
 await stream.update({tree:'t',shrub:'s',pinned:'p',actor:'a'},0);
 await stream.update({rock:'r',giant:'g',shrub:'s'},5);
 await stream.update({},20);
 assert.deepEqual(released.sort(),['actor','giant','tree'],'Prefer recently used images that fit, with no retention for unbudgeted keys');
 await stream.update({rock:'r',shrub:'s'},30);
 assert.deepEqual(loaded,['tree','shrub','actor','rock','giant'],'Turning round reuses recent scenery');
 await stream.update({shrub:'s'},130);
 assert.equal(released.at(-1),'rock','Expire old images without evicting visible scenery');
 stream.clear();stream.dispose();
 assert.deepEqual(released.sort(),[...loaded].sort(),'Every image is released exactly once');

 const signal=new AbortController().signal,bytes=new Uint8Array([1,2,3]);
 let closes=0,browserCalls=0,encodedCalls=0,terminated=0;
 const bitmap=name=>({name,close:()=>closes++});
 globalThis.createImageBitmap=async(blob,options)=>{
  assert.equal(options.premultiplyAlpha,'premultiply');
  browserCalls++;return bitmap('browser');
 };
 const posted=[],thread={postMessage:job=>posted.push(job),terminate(){terminated++}};
 const worker=createArtworkBitmapWorker(()=>thread);
 const decode=(controller=signal,client=worker)=>decodeWebArtwork(bytes,controller,()=>{encodedCalls++;return 'encoded'},b=>b.name,client);
 const deliver=(index,name)=>thread.onmessage({data:{id:posted[index].id,bitmap:bitmap(name)}});
 const a=decode(),b=decode();
 assert.equal(posted[0].blob.size,3);
 deliver(1,'b');deliver(0,'a');
 assert.equal((await a).image,'a');assert.equal((await b).image,'b');
 assert.equal((await a).mode,'worker-bitmap');assert.equal(browserCalls,0);
 (await a).bitmap.close();(await b).bitmap.close();
 const controller=new AbortController(),late=decode(controller.signal);
 controller.abort();await assert.rejects(late,{name:'AbortError'});
 deliver(2,'late');await new Promise(r=>setImmediate(r));
 assert.equal(closes,3,'Close late results after cancellation');
 const x=decode(),y=decode();
 thread.onerror();
 for(const job of [x,y,decode()]){
  const result=await job;assert.equal(result.image,'browser');result.bitmap.close();
 }
 assert.equal(terminated,1);assert.equal(posted.length,5,'A broken worker is not restarted on every image');
 worker.dispose();
 const blocked=createArtworkBitmapWorker(()=>{throw Error('worker unavailable')});
 assert.equal((await decode(signal,blocked)).mode,'browser-bitmap');
 globalThis.createImageBitmap=async()=>{throw Error('unsupported codec')};
 assert.equal((await decode(signal,blocked)).image,'encoded');assert.equal(encodedCalls,1);
 const closing=createArtworkBitmapWorker(()=>thread),cancel=new AbortController();
 const pending=decode(cancel.signal,closing);
 cancel.abort();closing.dispose();await assert.rejects(pending,{name:'AbortError'});
 assert.equal(terminated,2);
 console.log('PASS: limited scenery reuse, expiry, disposal, worker transfers, cancellation, browser and encoded fallbacks.');
}finally{
 if(original)globalThis.createImageBitmap=original;else delete globalThis.createImageBitmap;
 rmSync(temp,{recursive:true,force:true});
}
