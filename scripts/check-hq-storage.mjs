import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {build} from 'esbuild';import {pathToFileURL} from 'node:url';import {createRequire} from 'node:module';
const sharp=createRequire(import.meta.url)('sharp'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'hq-storage-'));
try{
 await build({stdin:{contents:"export * from './src/world-assets';export * from './src/world-layout';export * from './src/survival-engine';export * from './src/chest-animation';export * from './src/placed-world-renderer';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',outfile:path.join(temp,'check.mjs')});
 const m=await import(pathToFileURL(path.join(temp,'check.mjs'))),a=m.ASSET_BY_ID.get('art_hq_storage_chest');assert.equal(a.openFrames.length,3);assert(!a.frames,'Opening must not autoplay');
 const l=m.emptyLayout();l.items=[{...m.newPlacement(a.id,1400,1400),rotation:33,flipX:true,locked:true},m.newPlacement(a.id,1900,1400)];
 const before=JSON.stringify(l),w=m.createWorld(l),first=l.items[0],other=l.items[1];const bounds=m.placementBounds(first),collision=m.placementBodies(first);
 const urls=m.requiredImages([a.id]);for(const f of a.openFrames){assert(Object.values(urls).includes(f));const meta=await sharp('public'+f).metadata();assert.deepEqual([meta.width,meta.height],[960,960]);assert(meta.hasAlpha)}
 assert.equal(m.chestFrame(w,first.id,3),0);m.toggleChest(w,first.id);w.tick=12;assert.equal(m.chestFrame(w,first.id,3),1);w.tick=24;assert.equal(m.chestFrame(w,first.id,3),2);w.tick=999;assert.equal(m.chestFrame(w,first.id,3),2,'holds open');assert.equal(m.chestFrame(w,other.id,3),0,'instances independent');
 m.toggleChest(w,first.id);w.tick+=12;const midpoint=m.chestAmount(w,first.id);m.toggleChest(w,first.id);assert.equal(m.chestAmount(w,first.id),midpoint,'reversal does not jump');w.tick+=12;assert.equal(m.chestFrame(w,first.id,3),2);m.toggleChest(w,first.id);w.tick+=24;assert.equal(m.chestFrame(w,first.id,3),0);
 assert.equal(JSON.stringify(l),before,'interaction never moves, resizes, unlocks or writes a placement');assert.deepEqual(m.placementBounds(first),bounds);assert.deepEqual(m.placementBodies(first),collision);
 // Exercise actual placed-object renderer, including normal frame fallback.
 const images=Object.fromEntries(Object.entries(urls).map(([key,url])=>[key,{url}]));const draws=[];const ctx=new Proxy({}, {get:(_,key)=>key==='drawImage'?(im,...args)=>draws.push({url:im.url,args}):()=>{}});
 m.toggleChest(w,first.id);w.tick+=24;for(const d of m.placedDrawables(ctx,images,w,true))d.draw();assert(draws.some(d=>d.url===a.openFrames[2]));assert(draws.some(d=>d.url===a.openFrames[0]));
 // Check the WebPs the renderer uses. Alpha must match exactly in the fixed
 // regions. Lossy RGB channels can vary slightly between encodes.
 const raws=await Promise.all(a.openFrames.map(url=>sharp('public'+url).raw().toBuffer()));
 function fixedRegion(label,left,top,right,bottom){
  for(const frame of raws.slice(1)){
   let sum=0,peak=0;
   for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
    const k=(y*960+x)*4;
    assert.equal(frame[k+3],raws[0][k+3],label+' silhouette stays fixed');
    for(let channel=0;channel<3;channel++){
     const delta=Math.abs(frame[k+channel]-raws[0][k+channel]);
     peak=Math.max(peak,delta);sum+=delta;
    }
   }
   assert(peak<=12&&sum/(3*(right-left)*(bottom-top))<1,label+' stays aligned across all frames');
  }
 }
 fixedRegion('Lower base',50,740,700,860);
 fixedRegion('Companion props',750,210,930,390);
 for(let i=1;i<raws.length;i++){
  let changed=0;
  for(let y=130;y<690;y++)for(let x=50;x<700;x++){
   const alpha=(y*960+x)*4+3;
   if(Math.abs(raws[i][alpha]-raws[i-1][alpha])>50)changed++;
  }
  assert(changed>10000,'The lid moves between successive frames');
 }
 console.log('PASS: 3 shipped WebP frames, opening lid, fixed base and prop silhouettes, non-looping open/close/reversal, independent chests, actual renderer states, unchanged transforms and collision.');
}finally{fs.rmSync(temp,{recursive:true,force:true})}
