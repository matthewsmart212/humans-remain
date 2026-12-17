// Compare the cached fields against the previous procedural shader, including
// native Picture playback. No graphics driver or timing assumptions in assertions.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
const require=createRequire(import.meta.url),temp=fs.mkdtempSync(path.join(os.tmpdir(),'shader-fields-'));
try{
 await build({stdin:{contents:"export * from './src/terrain-colour-field';export * from './src/river-flow-field';export * from './src/river-layout';export * from './src/world-ground';export * from './src/wind-pass-ground';export {EAST_TERRAIN_SCALE} from './src/east-approach';export {WORLD_GROUND_COLOUR_SHADER as beforeGround} from './scripts/fixtures/procedural-ground-colour';export {WORLD_GROUND_COLOUR_SHADER as afterGround,WIND_GROUND_COLOUR_SHADER,WIND_APPROACH_GROUND_COLOUR_SHADER} from './src/world-ground-colour';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:path.join(temp,'model.cjs')});
 const m=require(path.join(temp,'model.cjs')),kit=await require('canvaskit-wasm')({locateFile:f=>path.join(path.dirname(require.resolve('canvaskit-wasm')),f)});
 const resources=[],keep=r=>{assert(r);resources.push(r);return r};
 const image=(bytes,w,h)=>keep(kit.MakeImage({width:w,height:h,colorType:kit.ColorType.RGBA_8888,alphaType:kit.AlphaType.Premul,colorSpace:kit.ColorSpace.SRGB},bytes,w*4));
 const sampler=(im,matrix)=>keep(im.makeShaderOptions(kit.TileMode.Clamp,kit.TileMode.Clamp,kit.FilterMode.Linear,kit.MipmapMode.None,matrix));
 const warm=sampler(image(new Uint8Array([115,76,38,255]),1,1)),clear=sampler(image(new Uint8Array([186,117,62,255]),1,1)),bounds=m.WORLD_GROUND_BOUNDS,size=m.TERRAIN_COLOUR_FIELD_SIZE;
 const pixels=m.terrainColourPixels();assert.equal(pixels,m.terrainColourPixels(),'Field generation is reused');
 const fieldImage=image(pixels,size,size);
 const field=sampler(fieldImage,[bounds.width/size,0,bounds.x-600,0,bounds.height/size,bounds.y-600,0,0,1]);
 const before=keep(kit.RuntimeEffect.Make(m.beforeGround)),after=keep(kit.RuntimeEffect.Make(m.afterGround));
 const shaders=[keep(before.makeShaderWithChildren([1],[warm,clear])),keep(after.makeShaderWithChildren([],[warm,clear,field]))];
 const surface=keep(kit.MakeSurface(256,256)),reports=[];
 const render=(shader,b,record=false)=>{
  const recorder=record?new kit.PictureRecorder():undefined,canvas=recorder?recorder.beginRecording(kit.XYWHRect(0,0,256,256)):surface.getCanvas();
  canvas.save();canvas.scale(256/b.width,256/b.height);canvas.translate(600-b.x,600-b.y);
  const paint=new kit.Paint();paint.setShader(shader);canvas.drawRect(kit.XYWHRect(b.x-600,b.y-600,b.width,b.height),paint);canvas.restore();paint.delete();
  if(recorder){const picture=recorder.finishRecordingAsPicture();surface.getCanvas().drawPicture(picture);picture.delete();recorder.delete()}
  surface.flush();const im=surface.makeImageSnapshot(),raw=im.readPixels(0,0,{width:256,height:256,colorType:kit.ColorType.RGBA_8888,alphaType:kit.AlphaType.Unpremul,colorSpace:kit.ColorSpace.SRGB});im.delete();return Buffer.from(raw);
 };
 for(const [name,b] of [['original west',{x:-7200,y:-6200,width:12800,height:20000}],['camp',{x:1200,y:1200,width:2400,height:2400}],['west',{x:-6200,y:3000,width:2400,height:2400}],['woodland',{x:-6200,y:-3500,width:2400,height:2400}],['south',{x:1000,y:10000,width:2400,height:2400}]]){
  const a=render(shaders[0],b),baked=render(shaders[1],b),differences=[...a].map((n,i)=>Math.abs(n-baked[i])).sort((a,b)=>a-b),mean=differences.reduce((a,b)=>a+b,0)/differences.length,p99=differences[Math.floor(differences.length*.99)];
  reports.push({name,meanChannelDelta:mean,p99ChannelDelta:p99});
  assert(mean<1,`${name}: colour error stays below one channel level on average (${mean})`);assert(p99<4,`${name}: no visible colour bands (${p99})`);
  assert.deepEqual(render(shaders[1],b,true),baked,'Picture playback preserves field sampling');
 }
 // The northeast is intentionally different from the original warm field.
 const yard={x:11200,y:-7400,width:2800,height:1400};
 const grey=render(shaders[1],yard);
 assert.deepEqual(render(shaders[1],yard,true),grey,'Replaying the yard scene preserves its ash gradient');
 const mean=c=>grey.filter((_,i)=>i%4===c).reduce((a,b)=>a+b,0)/(grey.length/4);
 assert(mean(2)>mean(0),'Ground at the yard changes from warm soil to cool slate');
 assert.equal(m.terrainColourAt(2400,2400)[3],0);
 assert.equal(m.terrainColourAt(12800,-6200)[3],1);
 const levels=[-2370,-3500,-4480,-5100,-6200].map((y,i)=>m.terrainColourAt([9550,10360,12200,12780,12800][i],y)[3]);
 assert(levels.every((v,i)=>i===0||v>=levels[i-1])&&levels[2]>0&&levels[2]<1,'Colour changes progressively along the route');
 // Northern coverage is registered in world units. Probe the same field
 // and scale as the renderer, with fixed soil colours to isolate shading.
 const scale=m.EAST_TERRAIN_SCALE;
 const worldField=sampler(fieldImage,[scale*bounds.width/size,0,scale*(bounds.x-600),0,scale*bounds.height/size,scale*(bounds.y-600),0,0,1]);
 const soil=rgb=>sampler(image(new Uint8Array([...rgb,255]),1,1));
 const materials=[soil([89,67,37]),soil([96,69,48]),worldField];
 const north=keep(kit.RuntimeEffect.Make(m.WIND_GROUND_COLOUR_SHADER));
 const lower=keep(kit.RuntimeEffect.Make(m.WIND_APPROACH_GROUND_COLOUR_SHADER));
 const approach=keep(lower.makeShaderWithChildren([],materials));
 const mountain=keep(north.makeShaderWithChildren([],materials)),warmSide=keep(after.makeShaderWithChildren([],materials));
 const windowAt=(x,y,width,height)=>({x:x+600-width/2,y:y+600-height/2,width,height});
 const seam=windowAt(-2480,-6315,1700,180);
 assert.deepEqual(render(approach,seam),render(warmSide,seam),'Pass and woodland agree in their entire overlap');
 const shoulder=windowAt(-2010,-7484,3640,182);
 assert.deepEqual(render(mountain,shoulder),render(approach,shoulder),'Both climate shaders agree across the rocky shoulder');
 const climb=[-7600,-9150,-10540,-11820,-12900].map(y=>{
  const b=windowAt(-2550,y,2050,690),scene=render(mountain,b);
  assert.deepEqual(render(mountain,b,true),scene,'Replaying the climb preserves ground registration');
  const coverage=scene.filter((v,i)=>i%4===2&&v>134).length/(scene.length/4);
  // Flat input textures isolate the shape of the drifts. Allow exposed
  // gravel, but reject widespread hard cutouts along the snow line.
  let abrupt=0;
  for(let row=1;row<256;row++)for(let col=1;col<256;col++){
   const i=4*(row*256+col)+2;
   if(Math.max(Math.abs(scene[i]-scene[i-4]),Math.abs(scene[i]-scene[i-256*4]))>35)abrupt++;
  }
  const sharpFraction=abrupt/(255*255);
  assert(sharpFraction<.01,'Snow edges soften through ice and gravel at '+y);
  return {y,coverage,sharpFraction};
 });
 assert(climb[0].coverage===0&&climb.at(-1).coverage>.56&&climb.every(({coverage},i)=>!i||coverage>climb[i-1].coverage),
  'Broken banks grow from pump to summit: '+JSON.stringify(climb));
 for(const trail of [m.windPassTrail,m.returnTrail]){
  const high=trail.filter(([,y])=>y< -10400);
  assert(high.filter(([x,y])=>m.windSnowCover(x,y)<.25).length>high.length*.7,'Trail and return remain mostly exposed');
 }
 assert(m.windSnowCover(-2615,-10845)>.7&&m.windSnowCover(-2800,-12220)>.7,'Bootprints can cross both saddles');
 assert.equal(m.windSnowCover(13200,-9560),0,'The yard has no snow');
 let flowBytes=0;
 for(const [index,batch]of m.RIVER_BATCHES.entries()){
  const points=m.RIVER_SIDE_FEATURES.find(f=>f.batch===index)?.points,field=m.riverFlowPixels(batch,points);
  assert.equal(field,m.riverFlowPixels(batch,points),'Adjacent chunks reuse a single route field');assert(field.width<=512&&field.height<=512);
  flowBytes+=field.main.byteLength+(field.side?.byteLength||0);
 }
 assert(flowBytes<=18*1024*1024,'All river fields have a fixed mobile memory budget');
 for(const r of resources.reverse())r.delete();
 console.log(JSON.stringify({passed:true,ground:reports,climb,groundFieldBytes:pixels.byteLength,riverFieldBytes:flowBytes,physicalDeviceTested:false},null,2));
}finally{fs.rmSync(temp,{recursive:true,force:true})}
