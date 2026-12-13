// Run with node scripts/check-terrace-lighting.mjs. No artwork downloads required.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {build} from 'esbuild';

const require=createRequire(import.meta.url),temp=mkdtempSync(join(tmpdir(),'terrace-lighting-'));
try{
 const modules=['camp-lighting','night-lighting-skia','robot-yard-works-lighting','terrace-cycle','terrace-watch',
  'depot-space','world-layout','survival-engine','weather-model'];
 const outfile=join(temp,'game.cjs');
 const contents=modules.map(id=>"export * from './src/"+id+"';").join('\n')+
  "\nexport {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';";
 await build({stdin:{contents,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile});
 const game=require(outfile);
 const kit=await require('canvaskit-wasm')({locateFile:name=>join(dirname(require.resolve('canvaskit-wasm')),name)});
 const skia=game.JsiSkApi(kit),lighting=game.createNightLighting(skia);
 const width=64,height=48,surface=skia.Surface.Make(width,height),canvas=surface.getCanvas();
 const world=game.createWorld(game.emptyLayout());
 game.setWorldTimeOfDay(world,'night',true);
 game.setWorldWeather(world,game.CLEAR_WEATHER);
 const context={drawNightLighting:(...args)=>lighting.draw(canvas,...args)};
 const start=lighting.shaderBuilds;
 const camera=(u,v)=>({...game.yardPoint(u-128,v-96),width:256*game.yardUnit,height:192*game.yardUnit});

 // Sample a white card at a fixed location. Only the light falling on it can
 // change, so moving the engine sprite alone will not pass the pixel checks.
 function draw(view,scan){
  canvas.clear(skia.Color('#ffffff'));
  canvas.save();
  canvas.scale(width/view.width,height/view.height);
  canvas.translate(-view.x,-view.y);
  game.drawCampLighting(context,world,view,undefined,scan);
  canvas.restore();
  surface.flush();
 }
 function brightness(view,seconds){
  world.terraceSeconds=seconds;
  draw(view);
  const image=surface.makeImageSnapshot();
  try{
   const pixels=image.readPixels(),i=4*(width*height/2+width/2);
   return .2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2];
  }finally{image.dispose()}
 }
 try{
  const siding=camera(1260,795),dock=camera(1820,1076),belt=camera(1064,528);
  assert(brightness(siding,22)>brightness(siding,35)+40,'The shunter lights the siding and leaves it darker on departure');
  assert(brightness(dock,35)>brightness(dock,22)+40,'Light arrives with the engine outside the walls');
  const hot=brightness(belt,3);
  assert(hot>brightness(belt,10)+20,'Reflected heat fades after the ingot passes');
  world.weather.reducedMotion=true;
  assert(hot>brightness(belt,3)+20,'Reduced motion omits moving ingot glow');
  const reduced=game.watchBeam(world);
  world.tick+=173;
  assert.notEqual(game.watchBeam(world).angle,reduced.angle,'The game-critical sweep stays visible in reduced motion');
  assert.equal(game.watchBeam(world).pulse,reduced.pulse,'Reduced motion removes scanner flashes');
  world.weather.reducedMotion=false;

  // Keep the train at the distant unloading dock while the beam travels.
  // Both the projected arc and the night mask use this exact target.
  world.tick=0;
  const near=game.watchBeam(world),apron=camera(near.x,near.y);
  const bright=brightness(apron,35);
  world.tick=Math.round(6.75/game.STEP);
  const far=game.watchBeam(world);
  assert(near.x-far.x>200&&far.y<near.y-95,'Scanner covers the eastern apron and the north side of the tower');
  assert(bright>brightness(apron,35)+40,'The lit patch moves off the ground below the tower');
  const lamp=game.yardLights(world,camera(far.x,far.y)).watch;
  assert.deepEqual({x:lamp.x,y:lamp.y},game.yardPoint(far.x,far.y));

  const both=game.yardLights(world,{...game.yardPoint(0,0),width:5000,height:5000});
  const middle=game.watchBeam(world,1);
  assert.deepEqual({x:both.middleWatch.x,y:both.middleWatch.y},game.yardPoint(middle.x,middle.y));
  assert(both.watch&&both.middleWatch,'Two independent lights at wide zoom');
  // Check registration every simulation step. Rasterise a sample every
  // quarter second while the moving beam and scanner share the shader.
  world.tools.torch=true;world.player.equipped='torch';
  for(let i=0;i<game.terracePeriod/game.STEP;i++){
   world.tick=i;world.terraceSeconds=i*game.STEP;
   const {engine}=game.terraceCycle(world),view=camera(engine.x,engine.y);
   const {x,y}=game.yardPoint(engine.x,engine.y);
   const lamp=game.yardLights(world,view).engine;
   assert(lamp&&Math.hypot(lamp.x-x,lamp.y-y)<lamp.radius/2,'Light tracks both turns and the reverse trip');
   if(i%15)continue;
   Object.assign(world.player,{x,y});world.torchOn=i%60<30;
   const scan=i%90<30?{origin:{x,y},angle:0,halfAngle:.8,radius:300,opacity:.9}:undefined;
   draw(view,scan);
  }
  assert.equal(lighting.shaderBuilds,start+1,'Freight, camera and scanner motion reuse one yard light field');
  const camp={x:0,y:0,width:512,height:384};
  assert.equal(game.yardLights(world,camp),undefined);
  draw(camp);
  assert.equal(lighting.shaderBuilds,start+2,'Leaving the yard restores the ordinary camp light field');
  console.log('Terrace lighting passed. Tower sweep, train and ingot pixels, reduced motion, full rail circuit, cache reuse and camp return.');
 }finally{lighting.dispose();surface.dispose()}
}finally{rmSync(temp,{recursive:true,force:true})}
