// Motion checks complement the simulation, registration and night passes in
// check-skitter.mjs and check-scrap-bomber.mjs. No browser / device required.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const require=createRequire(import.meta.url),tmp=fs.mkdtempSync(path.join(os.tmpdir(),'crawler-motion-'));

// Count detached pixels after 8-way connectivity. At this zoom a few edge pixels
// can round across the alpha threshold, but a second claw must never appear.
function silhouette(pixels,size){
 const alpha=new Uint8Array(size*size),stack=[];
 let total=0,largest=0,signature=0;
 for(let i=0;i<alpha.length;i++)if(pixels[i*4+3]>=128){
  alpha[i]=1;total++;signature=(signature+i*pixels[i*4])>>>0;
 }
 for(let i=0;i<alpha.length;i++)if(alpha[i]){
  let count=0;stack.push(i);
  while(stack.length){
   const k=stack.pop();if(!alpha[k])continue;
   alpha[k]=0;count++;
   stack.push(k-1,k+1,k-size,k+size,k-size-1,k-size+1,k+size-1,k+size+1);
  }
  largest=Math.max(largest,count);
 }
 return {total,detached:total-largest,signature};
}

try{
 await build({stdin:{contents:`
 export * from './src/survival-engine';
 export * from './src/skitter-sprites';
 export * from './src/bomber-sprites';
 export * from './src/crawler-gait';
 export * from './src/skia-adapter';
 export {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';`,resolveDir:process.cwd()},
 bundle:true,platform:'node',format:'cjs',outfile:path.join(tmp,'run.cjs'),logLevel:'error'});
 const m=require(path.join(tmp,'run.cjs'));
 const kit=await require('canvaskit-wasm')({locateFile:f=>path.join(path.dirname(require.resolve('canvaskit-wasm')),f)});
 const skia=m.JsiSkApi(kit),adapter=m.createSkiaAdapter(skia);
 const size=192,surface=skia.Surface.Make(size,size),canvas=surface.getCanvas(),font=skia.Font(undefined,14);
 const ctx=new adapter.SkiaContext(canvas,size,size,font);
 const sources={...m.BOMBER_IMAGE_SOURCES,...m.SKITTER_IMAGE_SOURCES};
 let checked=0;
 for(const kind of ['skitter','scrap-bomber']){
  const bomber=kind==='scrap-bomber',stride=bomber?m.BOMBER_STRIDE:m.SKITTER_STRIDE;
  assert.deepEqual(m.crawlPose(kind,12,0),m.crawlPose(kind,12,9),'Blocked gait must not advance on time');
  assert.deepEqual(m.crawlPose(kind,undefined,0,3,true),m.crawlPose(kind,undefined,9,3,true),'Reduced idle is still');
  assert.notDeepEqual(m.crawlPose(kind,undefined,0),m.crawlPose(kind,undefined,.38),'Idle servos');
  for(const dir of Object.keys(m.DIRECTION_ANGLES)){
   const view=bomber?m.bomberView(dir):m.skitterView(dir);
   const data=skia.Data.fromBytes(fs.readFileSync('public'+sources[view.key])),image=skia.Image.MakeImageFromEncoded(data);
   data.dispose();
   function sample(distance){
    const pose=m.crawlPose(kind,distance);
    canvas.clear(skia.Color('#00000000'));ctx.save();
    if(view.mirror){ctx.translate(size,0);ctx.scale(-1,1)}
    ctx.scale(size/384,size/384);
    if(bomber)m.drawBomberGait(ctx,image,dir,pose);
    else m.drawSkitterGait(ctx,image,0,0,384,dir,distance,pose);
    ctx.restore();surface.flush();
    const frame=surface.makeImageSnapshot(),pixels=frame.readPixels();frame.dispose();ctx.dispose();
    return silhouette(pixels,size);
   }
   const base=sample(),signatures=new Set();
   assert(base.total>5000,'Neutral shell visible');
   for(let i=0;i<40;i++){
    const pose=sample(stride*4*i/40),tag=kind+' '+dir+' '+i;
    assert(Math.abs(1-pose.total/base.total)<.09,'Silhouette size changes suddenly '+tag);
    assert(pose.detached<=5,'Detached plate '+tag+' ('+pose.detached+' pixels)');
    signatures.add(pose.signature);checked++;
   }
   assert.equal(signatures.size,40,'No frozen gait phases '+kind+' '+dir);
   assert.deepEqual(sample(0),sample(stride*4),'Seamless stride wrap');
   image.dispose();
  }
 }
 font.dispose();surface.dispose();adapter.disposeLighting();
 console.log('PASS: '+checked+' Skia gait samples across eight directions for both crawlers, connected silhouettes, stable size, exact stride wrap, idle, reduced motion and blocked movement.');
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
