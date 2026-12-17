// Host-side CanvasKit check of both the atmosphere and the real gait contacts.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const require=createRequire(import.meta.url),temp=fs.mkdtempSync(path.join(os.tmpdir(),'wind-snow-'));
try{
 const model=path.join(temp,'model.cjs');
 await build({stdin:{contents:`
  export * from './src/wind-spindrift';
  export {liquidRain} from './src/wind-weather';
  export {windSnowCover} from './src/terrain-colour-field';
  export {stepPuddles} from './src/puddle-motion';
  export {createSkiaAdapter} from './src/skia-adapter';
  export {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';`,
  resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:model});
 const m=require(model);
 const kit=await require('canvaskit-wasm')({locateFile:name=>path.join(path.dirname(require.resolve('canvaskit-wasm')),name)});
 globalThis.CanvasKit=kit;
 const api=m.JsiSkApi(kit),adapter=m.createSkiaAdapter(api),font=api.Font(undefined,14);
 const width=844,height=390,surface=api.Surface.Make(width,height),canvas=surface.getCanvas();
 const ctx=new adapter.SkiaContext(canvas,width,height,font);
 const player={x:-2770,y:-12624,walkDistance:12,moving:false,hp:100};
 const weather={reducedMotion:false,rain:0,fog:0,flash:0,heavy:0,rainTravel:780,time:2};
 const w={layout:{windPassVersion:2,items:[]},tick:1500,player,weather};
 const view={x:-3670,y:-13040,width:1800,height:height*1800/width,scale:width/1800};
 const frame=(night=0,tracks=false)=>{
  canvas.clear(api.Color('#000000'));
  ctx.save();ctx.scale(view.scale,view.scale);ctx.translate(-view.x,-view.y);
  if(tracks)m.drawWindSnowTracks(ctx,w);
  else m.drawWindSpindrift(ctx,w,view,1,night);
  assert.equal(ctx.globalAlpha,1);
  ctx.restore();surface.flush();
  const image=surface.makeImageSnapshot(),data=image.readPixels();image.dispose();
  return data;
 };
 const light=data=>{
  let value=0;for(let i=0;i<data.length;i+=4)value+=data[i];
  return value;
 };
 const day=frame();
 assert(light(day)>0);
 assert.deepEqual(frame(),day,'Pausing the simulation freezes the air');
 const night=light(frame(1));
 assert(night>0&&night<light(day),'Powder catches less light at night');
 w.tick+=10;
 assert(light(frame())!==light(day),'A moving flurry');
 weather.fog=1;assert(light(frame())<light(day));weather.fog=0;
 player.y=-9210;
 const lower=light(frame());assert(lower>0&&lower<light(day),'Fewer visible flakes at the tank');
 // No Skia state or path work outside the pass or in overview / reduced motion.
 const untouched=new Proxy({globalAlpha:1},{get(o,k){assert.equal(k,'globalAlpha');return o[k]}});
 function quiet(v=view){m.drawWindSpindrift(untouched,w,v,1,0)}
 player.y=-7650;quiet();
 player.y=-12750;player.x=14300;quiet();
 player.x=-2770;weather.reducedMotion=true;quiet();weather.reducedMotion=false;
 weather.rain=1;weather.heavy=1;
 const storm=frame();
 assert(light(storm)>light(day),'Heavy summit precipitation adds a closer curtain of snow');
 assert.deepEqual(frame(),storm,'Snow pauses with the game');
 const drops=()=>{
  canvas.clear(api.Color('#000000'));
  ctx.save();ctx.scale(view.scale,view.scale);ctx.translate(-view.x,-view.y);
  ctx.drawWeather(weather,{...view,pixelRatio:1,liquidRain:m.liquidRain(w)},0,[]);
  ctx.restore();surface.flush();
  const image=surface.makeImageSnapshot(),data=image.readPixels();image.dispose();
  return light(data);
 };
 assert.equal(drops(),0,'No rain streaks or rain rings on the summit');
 weather.flash=.1;assert(drops()>0,'Snow does not suppress lightning');weather.flash=0;
 weather.reducedMotion=true;quiet();weather.reducedMotion=false;
 player.y=-9480;
 assert.equal(m.liquidRain(w),.5);
 const mixed=drops();
 player.y=-7660;
 assert(mixed>0&&mixed<drops(),'Mixed sleet at the header tank gives way to rain below');
 player.y=-12750;player.x=14300;
 assert.equal(m.liquidRain(w),1,'Other regions see ordinary rain');
 player.x=-2770;w.scene={};assert.equal(m.liquidRain(w),1);delete w.scene;
 weather.rain=0;weather.heavy=0;
 w.scene={};quiet();delete w.scene;
 delete w.layout.windPassVersion;quiet();w.layout.windPassVersion=2;
 quiet({...view,width:4320,height:2160});
 // Feed the same upright stride and phase transition as a walking human.
 const contact=(x,y)=>{
  w.puddleMotion=undefined;
  Object.assign(player,{x,y:y+5,moving:false,walkDistance:12});
  m.stepPuddles(w,1/60);
  Object.assign(player,{y,moving:true,walkDistance:15});w.tick++;
  m.stepPuddles(w,1/60);
  assert.equal(w.puddleMotion.trail.length,1);
  player.moving=false;
  return w.puddleMotion.trail[0];
 };
 const dry=contact(-2770,-12624);
 assert.equal(m.windSnowCover(dry.x,dry.y),0);
 assert.equal(light(frame(0,true)),0,'Exposed apron stays bare');
 // The upper crossing blows over the route itself, not only the banks.
 view.y=-12620;
 const step=contact(-2800,-12220);
 assert(m.windSnowCover(step.x,step.y)>.5);
 const before=JSON.stringify(w);
 assert(light(frame(0,true))>0);
 assert.equal(JSON.stringify(w),before,'Cosmetic cache is not part of a save');
 for(let i=0;i<40;i++){m.stepPuddles(w,1/60);w.tick++}
 assert.equal(w.puddleMotion.trail.length,0);
 const imprint=frame(0,true);
 assert(light(imprint)>0,'The impression outlives the kicked snow');
 assert.deepEqual(imprint,frame(0,true),'Drawing the same step twice cannot stamp another print');
 weather.reducedMotion=true;assert.equal(light(frame(0,true)),0);weather.reducedMotion=false;
 w.tick+=210;assert.equal(light(frame(0,true)),0,'Wind fills the bootprint');
 weather.rain=1;
 assert(contact(-2750,-7600).wet,'Rain leaves wet footfalls near the pump');
 assert(!contact(-2800,-12220).wet,'A snowstorm preserves powder contacts');
 assert(light(frame(0,true))>0,'Bootprints and kicked powder remain visible in snowstorms');
 ctx.dispose();surface.dispose();font.dispose();adapter.disposeLighting();
 console.log('PASS  Wind Pass flurries, altitude, night, weather, reduced motion and real gait prints in CanvasKit');
}finally{fs.rmSync(temp,{recursive:true,force:true})}
