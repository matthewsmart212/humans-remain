// The gallery must continue exercising real contact and damage in every view.
// Verify its clock, actor art, clipping stack, and the live Walker's idle,
// pursuit, contact, stagger and disabled tracks on production Skia.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
const tmp=mkdtempSync(join(tmpdir(),'field-guide-'));
const require=createRequire(import.meta.url);
try{
 const outfile=join(tmp,'motion.cjs');
 await build({stdin:{resolveDir:process.cwd(),contents:`
 export * from './scripts/creature-proof/clearing';
 export * from './src/walker-motion';
 export * from './src/walker-sprites';
 export * from './src/combat-model';
 export {predatorAnimalFrame} from './src/camp-predators';
 export {predatorFrame} from './src/predator-art';
 export {combatLights} from './src/camp-lighting';
 export {combatBarY} from './src/combat-cover';
 export {createSkiaAdapter} from './src/skia-adapter';
 export {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';`},
 platform:'node',format:'cjs',bundle:true,outfile});
 const g=require(outfile);
 const kit=await require('canvaskit-wasm')({locateFile:f=>join(dirname(require.resolve('canvaskit-wasm')),f)});
 const skia=g.JsiSkApi(kit),adapter=g.createSkiaAdapter(skia),width=288,height=170;
 const surface=skia.Surface.Make(width,height),canvas=surface.getCanvas(),font=skia.Font(undefined,14);
 const ctx=new adapter.SkiaContext(canvas,width,height,font);
 function images(sources){
  const cache=new Map();
  return Object.fromEntries(Object.entries(sources).map(([key,url])=>{
   if(!cache.has(url)){
    const data=skia.Data.fromBytes(readFileSync('public'+url)),image=skia.Image.MakeImageFromEncoded(data);
    data.dispose();assert(image,'Missing '+url);cache.set(url,image);
   }
   return [key,cache.get(url)];
  }));
 }
 function release(set){for(const image of new Set(Object.values(set))){adapter.releaseImage(image);image.dispose()}}
 const base=images(g.baseArt);
 let loops=0,contacts=0,draws=0;
 for(const subject of g.cast){
  const extra=images(g.artFor(subject.id)),art={...base,...extra};
  // Selecting a card paints the initial pose before the first simulation
  // tick. Workshop tools in particular must have a valid contact key at t=0.
  g.paint(ctx,art,g.scene(subject.id,subject.actions[0]),width,height);
  surface.flush();ctx.dispose();draws++;
  for(const action of subject.actions)for(let heading=0;heading<(subject.group==='Crew'&&subject.id!=='patch'?1:8);heading++){
   const s=g.scene(subject.id,action,heading);
   const name=[s.id,action,g.directions[heading]].join(' ');
   const n=s.duration||72;
   if(!s.duration&&heading===0){
    const long=g.scene(subject.id,action,heading),seek=g.scene(subject.id,action,heading);
    for(let i=0;i<967;i++)long.step();
    seek.advanceTo(967);
    for(const key of ['x','y','walkDistance']){
     assert(Math.abs((long.actor[key]??0)-(seek.actor[key]??0))<1e-6,name+' scrubbed '+key);
    }
    assert.equal(long.frame,seek.frame);
    assert.equal(long.travel,seek.travel);
   }
   let landed=false;
   for(let frame=1;frame<=n;frame++){
    s.step();
    const {x,y}=s.actor;
    assert(Number.isFinite(x+y),name);
    if(action==='Hit'&&frame===10&&s.actor.predator){
     assert.equal(g.predatorAnimalFrame(s.w,s.actor),g.predatorFrame(s.id,'hit',1/60),name+' must visibly recoil');
    }
    const hit=!landed&&s.w.player.hp<100;
    if(hit){landed=true;contacts++}
    if(!hit&&frame!==Math.floor(n*.52))continue;
    const saved=JSON.stringify([s.actor,s.w.effects,s.w.player]);
    g.paint(ctx,art,s,width,height,!!(heading%2));
    surface.flush();ctx.dispose();draws++;
    assert.equal(ctx.globalAlpha,1,name+' opacity');
    assert.equal(JSON.stringify([s.actor,s.w.effects,s.w.player]),saved,name+' drawing must be side-effect free');
   }
   assert.equal(s.encounter,landed,name+' demonstration missed contact');
   loops++;
  }
  // At the same instant, replay the shell with the outline disabled.
  // Only an opaque casing between the survivor and the camera can mask it.
  if(['scrap-walker','iron-brute','yardkeeper'].includes(subject.id)){
   const action=subject.id==='iron-brute'?'Slam':subject.actions[3];
   const render=(scene,mask)=>{
    const original=ctx.drawMaskedSpriteOutline;
    if(!mask)ctx.drawMaskedSpriteOutline=undefined;
    try{
     canvas.clear(skia.Color('#00000000'));
     g.paint(ctx,art,scene,width,height);
     surface.flush();ctx.dispose();
     const snapshot=surface.makeImageSnapshot();
     try{return Buffer.from(snapshot.readPixels())}finally{snapshot.dispose()}
    }finally{ctx.drawMaskedSpriteOutline=original}
   };
   for(const heading of [0,4]){
    const s=g.scene(subject.id,action,heading);
    for(let i=0;i<8;i++)s.step();
    const same=render(s,true).equals(render(s,false));
    assert.equal(same,heading===4,subject.id+' outline must respect depth');
   }
  }
  release(extra);
 }
 const test={player:{x:0,y:0}};
 for(const bar of [-111,-87,-65,-48]){
  assert.equal(g.combatBarY(test,0,bar,31),-136,'Bar must clear the face');
  assert.equal(g.combatBarY(test,108,bar,31),bar,'Unobstructed bar stays put');
 }
 release(base);font.dispose();surface.dispose();adapter.disposeLighting();
 // Verify that the lower-leg compensation leaves the visor untouched and
 // stays vertical at the mesh seams, including the transition from 31 to 0.
 let gaits=0;
 for(const direction of g.directions){
  const {key}=g.walkerWalkView(direction);
  for(let i=0;i<32;i++){
   const p=g.walkerWalkJoints(key,i),next=g.walkerWalkJoints(key,(i+1)%32);
   assert.deepEqual(p(128,115),{x:128,y:115});
   for(let j=0;j<=12;j++){
    const y=j*256/12,v=p(128,y),other=next(128,y);
    if(j)assert(v.y>p(128,y-256/12).y);
    assert(Math.hypot(v.x-other.x,v.y-other.y)<2.25,'Sole continuity '+direction+' '+i);
   }
   gaits++;
  }
  const s=g.scene('scrap-walker','Punch',g.directions.indexOf(direction));
  const e=s.actor;
  Object.assign(e.motion,{phase:'strike',since:1});
  assert.equal(g.walkerPose(e,1).frame,12);
  e.siegeTarget=true;
  assert.equal(g.walkerPose(e,1).frame,g.WALKER_ATTACK_CONTACT_FRAME);
 }
 const {w}=g.scene('scrap-bomber','Idle');
 const view={x:900,y:900,width:600,height:600};
 w.effects=[{type:'bomber-blast',x:1200,y:1200,born:0}];
 let strength=1;
 for(let i=0;i<36;i++){
  w.tick=i;
  const lights=g.combatLights(w,view);
  assert.equal(lights.length,i<32?1:0);
  if(lights.length){
   assert(lights[0].strength<strength&&lights[0].strength>0);
   strength=lights[0].strength;
  }
 }
 w.tick=0;w.weather.reducedMotion=true;assert.equal(g.combatLights(w,view).length,0);
 w.weather.reducedMotion=false;
 assert.equal(g.combatLights(w,{...view,x:1800}).length,0);
 w.enemies[0].bomber={armedAt:0,beep:0};
 w.effects.push({...w.effects[0],x:1260});
 const capped=g.combatLights(w,view);
 assert.equal(capped.length,2);assert.equal(capped[0].radius,110,'Never evict a fuse warning');
 console.log('PASS',loops,'loops,',contacts,'AI encounters,',draws,'Skia frames,',gaits,'Walker foot poses');
}finally{rmSync(tmp,{recursive:true,force:true})}
