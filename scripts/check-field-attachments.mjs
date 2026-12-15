// Check the projected grips and light sources through the real Skia actor pass.
// --native selects the Expo dependency tree, still using CanvasKit on this host.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {build} from 'esbuild';

const native=process.argv.includes('--native');
const skia=resolve(native?'native':'.','node_modules/@shopify/react-native-skia');
const require=createRequire(join(skia,'package.json')),temp=mkdtempSync(join(tmpdir(),'field-attachments-'));
const modules=['world-layout','survival-engine','survivor-roles','worker-renderer','field-pose','field-art','field-gear','spears',
 'patch-art','patch-scanner','patch-scanner-renderer','torch','fishing','fishing-renderer','skia-adapter','bow-art','bow-combat','quick-items'];
const cuts=JSON.parse(readFileSync('src/field-upper.json','utf8'));
const images={};
let adapter,surface,font,ctx;
try{
 const outfile=join(temp,'game.cjs');
 const contents=modules.map(name=>"export * from './src/"+name+"';").join('\n')+
  "\nexport {JsiSkApi} from "+JSON.stringify(join(skia,'lib/module/skia/web/JsiSkia.js'))+';';
 await build({stdin:{contents,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile});
 const g=require(outfile);
 const kit=await require('canvaskit-wasm')({locateFile:f=>join(dirname(require.resolve('canvaskit-wasm')),f)});
 const api=g.JsiSkApi(kit);
 adapter=g.createSkiaAdapter(api);font=api.Font(undefined,14);surface=api.Surface.Make(288,240);
 const canvas=surface.getCanvas();
 ctx=new adapter.SkiaContext(canvas,288,240,font);
 for(const [key,url] of Object.entries({...g.FIELD_MOTION_IMAGES,...g.FIELD_GEAR_IMAGES,patchScenery:g.PATCH_SCENERY_IMAGE})){
  const data=api.Data.fromBytes(readFileSync('public'+url));
  try{images[key]=api.Image.MakeImageFromEncoded(data);assert(images[key],url)}finally{data.dispose()}
 }
 // The long shaft has two independently drawn sections. As the second
 // hand closes, their seam moves. Keep all source pixels in range and both
 // destinations registered to exactly the original full-size pivot.
 for(const item of ['woodenSpear','metalSpear'])for(const brace of [0,.47,1]){
  const sample=(image,part)=>{
   let crop;
   const capture={save(){},restore(){},translate(){},rotate(){},drawImage:(_, ...args)=>{crop=args}};
   g.drawSpear(capture,image,{item,hand:[0,0],angle:0},part,brace);
   return crop;
  };
  const image=images[item],tip=sample(image,'tip'),tail=sample(image,'tail');
  assert.equal(tip[1],0);assert.equal(tip[2],image.width());
  assert.equal(tip[3],tail[1]);assert.equal(tail[1]+tail[3],image.height());
  for(const part of ['whole','tip','tail']){
   const full=sample({width:1024},part),small=sample(image,part);
   assert.deepEqual(small.slice(4),full.slice(4),item+' preserves the grip');
   assert.deepEqual(small.slice(0,4),full.slice(0,4).map(v=>v*image.width()/1024));
  }
 }
 const w=g.createWorld(g.emptyLayout()),p=w.player;
 w.progression={};w.patchQuest={scannerLoaned:true,diagnosed:true,scannerOn:true};w.tools.torch=w.torchOn=true;
 Object.assign(p,{x:141.25,y:208.5,walkBlend:1});
 // Read the transform as each atlas crop is painted, including mirror and bob.
 const project=(x,y)=>kit.Matrix.mapPoints(canvas.getTotalMatrix().get(),[x,y]);
 const draw=ctx.drawImage.bind(ctx),props=[],palms=[],arrows=[];
 ctx.drawImage=(image,...args)=>{
  const grip=cuts[w.survivorRole+'/grip'];
  if(image===images.fieldUpper&&grip.slice(0,4).every((n,i)=>args[i]===n)){
   palms.push(project(0,0));
  }else if(image===images.torch){
   const [x,y,width,height]=args;
   props.push({hand:project(0,0),lens:project(x+width,y+height/2),palms:palms.length});
  }else if(image===images.patchScenery){
   const [,,sw,sh,x,y,width,height]=args;
   const pixel=(u,v)=>project(x+width*u/sw,y+height*v/sh);
   props.push({hand:pixel(96,71),lens:pixel(23,96),palms:palms.length});
  }else if(image===images.bowArrow){
   const [x,y,width,height]=args;
   arrows.push({centre:project(x+width/2,y+height/2),corner:project(x,y),width,height});
  }
  draw(image,...args);
 };
 const close=([x,y],[u,v],label)=>assert(Math.hypot(x-u,y-v)<.001,label+' '+[x,y]+' vs '+[u,v]);
 let count=0,casts=0,releases=0;
 w.gear.bag.fishingRod=1;
 for(const {id} of g.SURVIVOR_ROLES)for(const [direction,angle] of Object.entries(g.DIRECTION_ANGLES)){
  w.survivorRole=id;
  for(const gait of ['idle','walk','run'])for(const distance of gait==='idle'?[0]:[0,28,56,84]){
   Object.assign(p,{direction,moving:gait!=='idle',sprinting:gait==='run',runBlend:+(gait==='run'),walkDistance:distance});
   w.tick=93+distance;
   for(const item of ['torch','scanner']){
    p.equipped=item;props.length=palms.length=0;
    const pose=g.fieldPose(w),label=[id,direction,gait,distance,item].join(' ');
    g.drawWorker(ctx,images,w);
    assert.equal(props.length,1,label+' drawn once');assert.equal(palms.length,1,label+' grip');
    assert.equal(props[0].palms,0,label+' fingers cover handle');
    close(props[0].hand,palms[0],label+' prop to palm');
    const lens=item==='torch'?g.torchBeam(w,images):g.heldPatchScanner(w,g.samplePatchScan(w),images).lens;
    close(props[0].lens,[lens.x,lens.y],label+' beam to bulb');
    if(item==='torch')close([lens.dx,lens.dy],[Math.cos(angle),Math.sin(angle)],label+' facing');
    close(palms[0],[p.x+pose.hand[0]*(pose.mirror?-1:1),p.y+pose.hand[1]],label+' shared grip');
    count++;
   }
   p.equipped='fishingRod';
   const pose=g.fieldPose(w);
   const rig=g.fishingRodRig(w,{phase:'equipped',direction},pose.hand,pose.view,pose.mirror);
   assert(rig.tip.x*pose.hand[0]>0,'Carry the rod on the same side as the hand');
   assert.equal(rig.behind,pose.behind);
  }
  // Read both fists from the actor pass while aiming, releasing, fighting
  // and lifting. The support hand must stay on the rotating reel handle.
  Object.assign(p,{moving:false,sprinting:false,runBlend:0});
  const target={x:p.x+100*Math.cos(angle),y:p.y+100*Math.sin(angle)};
  for(const [phase,age] of [['aiming',.6],['casting',.12],['reeling',.3],['landing',.7]]){
   const label=[id,direction,phase].join(' ');
   w.fishingSession={phase,direction,started:w.tick/60-age,target,charge:.5,tension:.5,holding:phase==='reeling',
    fish:{...target,angle,size:1,variant:0},castValid:true};
   const pose=g.fieldPose(w),s=g.fishingRenderState(w);
   const rig=g.fishingRodRig(w,s,pose.hand,pose.view,pose.mirror);
   const world=([x,y])=>[p.x+(pose.mirror?-x:x),p.y+y];
   const reel=world(g.fishingReelHand(w,s,rig));
   palms.length=0;g.drawWorker(ctx,images,w);
   assert.equal(palms.length,2,label+' uses two hands');
   close(palms[0],reel,label+' support hand to reel');
   close(palms[1],world(rig.hand),label+' grip to rod');
   if(phase==='aiming'&&direction==='up'){
    // The chosen point overlaps opaque hair or a hood in this short cast.
    // Check the centre of the reticle for the gold-to-red validity change.
    const green=()=>{
     surface.flush();const shot=surface.makeImageSnapshot();
     try{return shot.readPixels()[(Math.floor(target.y)*288+Math.floor(target.x))*4+1]}
     finally{shot.dispose()}
    };
    const valid=green();w.fishingSession.castValid=false;g.drawWorker(ctx,images,w);
    assert(valid-green()>30,label+' validity visible above the head');
   }
   casts++;
  }
  w.fishingSession=undefined;
  // Follow a single painted sprite from the hands into the separate world
  // layer. Include off-axis shots: only the artwork is quantised to 8 views.
  for(const tilt of [0,.19]){
   const shot=g.createWorld(g.emptyLayout()),label=[id,direction,tilt].join(' ');
   shot.survivorRole=id;shot.enemies=[];shot.animals=[];shot.breakables=[];
   Object.assign(shot.player,{x:1600,y:1600,equipped:'bow',direction});
   assert(g.shootBow(shot));
   shot.bowShot.angle+=tilt;
   const step=()=>{shot.tick++;g.stepBow(shot)};
   for(let i=0;i<Math.ceil(g.BOW_SHOT.release/g.STEP)-1;i++)step();
   function frame(){
    arrows.length=0;
    ctx.save();ctx.translate(144-1600,148-1600);
    g.drawWorker(ctx,images,shot);
    for(const part of g.bowArrowDrawables(ctx,images,shot))part.draw();
    ctx.restore();
    assert.equal(arrows.length,1,label+' exactly one arrow');
    return arrows[0];
   }
   const held=frame(),dx=Math.cos(angle+tilt),dy=Math.sin(angle+tilt);
   let last=held;
   for(let tick=1;tick<=12;tick++){
    step();
    const arrow=shot.bowArrows[0],state={...arrow},flight=frame();
    assert.deepEqual(arrow,state,label+' draw changes no state');
    assert.equal(flight.width,held.width);assert.equal(flight.height,held.height);
    const x=flight.centre[0]-last.centre[0],y=flight.centre[1]-last.centre[1];
    assert(x*dx+y*dy>0,label+' no backwards frame');
    if(tick===1){
     // A texture corner tests orientation as well as the centre position.
     // The breathing offset can change by at most .03px in one tick.
     assert(Math.hypot(flight.corner[0]-held.corner[0]-dx*arrow.travelled,
      flight.corner[1]-held.corner[1]-dy*arrow.travelled)<.04,label+' release jump');
    }
    if(tick===12)close(flight.centre,[144+arrow.x-1600,148+arrow.y-1600-48],label+' joins world track');
    last=flight;
   }
   releases++;
  }
 }
 // Pulling lifts the visible tool. A captive no longer holds a visible torch.
 Object.assign(p,{direction:'left',equipped:'torch',moving:false,sprinting:false,runBlend:0});
 const raised=g.torchBeam(w,images);
 w.bruteGrab={enemyId:7,lift:14};
 w.enemies=[{id:7,kind:'iron-brute',hp:10,brute:{phase:'pull'}}];
 const pulled=g.torchBeam(w,images);
 close([pulled.x,pulled.y],[raised.x,raised.y-14],'Torch follows lift');
 w.enemies[0].brute.phase='hold';assert.equal(g.torchBeam(w,images),undefined);
 w.bruteGrab=undefined;w.enemies=[];assert.deepEqual(g.torchBeam(w,images),raised);
 // No jump on an early release. Check the actual line start and float end
 // in the actor's coordinate system, including mirrored westward casts.
 for(const direction of Object.keys(g.DIRECTION_ANGLES)){
  Object.assign(p,{direction,equipped:'fishingRod'});
  const state={direction,phase:'aiming',age:.06,started:w.tick/60-.06,charge:.05,phaseProgress:0,tension:.55,holding:true};
  w.fishingSession=state;
  const {view,mirror}=g.fieldPose(w);
  const rod=()=>{
   state.started=w.tick/60-state.age;
   return g.fishingRodRig(w,state,g.fieldPose(w).hand,view,mirror);
  };
  const before={...rod().tip};
  Object.assign(state,{phase:'casting',age:0});
  const after=rod().tip;
  close([before.x,before.y],[after.x,after.y],'Partial cast continuity');
  Object.assign(state,{phase:'reeling',lineVisible:true,bobber:{x:p.x+(mirror?-110:110),y:p.y+57}});
  const rig=rod(),points=[];
  const record=(x,y)=>points.push([x,y]);
  g.drawFishingLine({save(){},restore(){},beginPath(){},moveTo:record,lineTo:record,stroke(){}},w,state,rig);
  close(points[0],[rig.tip.x,rig.tip.y],'Line starts at tip');
  close(points.at(-1),[110,55],'Line ends at float');
  const crank=()=>[...g.fishingReelHand(w,state,rig)];
  const a=crank();w.tick+=7;assert.notDeepEqual(crank(),a);
  state.holding=false;const b=crank();w.tick+=7;assert.deepEqual(crank(),b);
  w.weather={reducedMotion:true};state.holding=true;w.tick+=7;assert.deepEqual(crank(),b);
  w.weather.reducedMotion=false;
 }
 // At the back of a sprint stride the wrist starts behind the hip. Sample
 // the actual texture over Hunter's eye during a lift from that position.
 let lifts=0;
 for(const id of ['repairHammer','woodenAxe','axe','woodenPickaxe','metalPickaxe','woodenSword','metalSword']){
  const image=images[id==='axe'?'campAxe':id],pixels=image.readPixels();
  const head=cuts['hunter/right/head'];
  let eye;
  ctx.drawImage=(sheet,...args)=>{
   if(sheet===images.fieldUpper&&head.slice(0,4).every((v,i)=>v===args[i]))eye=project(21,-71);
   if(sheet===image){
    assert(eye,'Expected a painted profile');
    const inverse=kit.Matrix.invert(canvas.getTotalMatrix().get());
    const [x,y]=kit.Matrix.mapPoints(inverse,eye),[u,v,width,height]=args;
    const i=Math.floor((x-u)*image.width()/width),j=Math.floor((y-v)*image.height()/height);
    if(i>=0&&i<image.width()&&j>=0&&j<image.height()){
     assert(pixels[4*(j*image.width()+i)+3]<128,id+' covers the eye during a sprint equip');
    }
    lifts++;
   }
   draw(sheet,...args);
  };
  for(const direction of ['right','left']){
   const run=g.createWorld(g.emptyLayout());
   run.survivorRole='hunter';run.gear.bag[id]=1;run.tick=75;
   Object.assign(run.player,{x:144,y:148,direction,walkBlend:1,runBlend:1,moving:true,sprinting:true});
   assert(g.selectQuickItem(run,id));
   for(let i=0;i<=6;i++,run.tick++)for(const phase of [91,104,0]){
    eye=undefined;
    run.player.walkDistance=(phase+i*3.75)%112;
    g.drawWorker(ctx,images,run);
   }
  }
 }
 assert.equal(lifts,294,'One carried item per profile sample');
 console.log('PASS',native?'Expo CanvasKit':'Web CanvasKit',count,'painted grips and beam origins,',casts,'two-handed casts,',releases,'bow releases,',lifts,'sprint lifts, all roles and 8 views, carry depth, partial casts, line endpoints and crank motion');
}finally{
 ctx?.dispose();surface?.dispose();font?.dispose();adapter?.disposeLighting();
 for(const image of Object.values(images))image?.dispose();
 rmSync(temp,{recursive:true,force:true});
}
