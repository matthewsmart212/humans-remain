// Fixed-step presentation checks. Exercise the real game inventory, movement,
// weather and save path without ticking a render loop.
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
const modules=['survival-engine','studio-play','world-layout','field-pose','field-meal','field-work','camp-stations','player-gear','footfall',
 'food-items','food-provisions','expedition-inventory','quick-items','weather-model','field-kit','puddle-motion',
 'run-save','scene-travel','player-presentation','survivor-roles'];
const temp=mkdtempSync(join(tmpdir(),'field-gestures-'));
let g;
try{
 const outfile=join(temp,'model.cjs');
 await build({stdin:{contents:modules.map(name=>"export * from './src/"+name+"';").join('\n'),resolveDir:process.cwd()},
  bundle:true,platform:'node',format:'cjs',outfile});
 g=createRequire(import.meta.url)(outfile);
}finally{rmSync(temp,{recursive:true,force:true})}
const zero={x:0,y:0};
function game(role='hunter',items=[]){
 const w=g.createCampPlaySession({...g.emptyLayout(),spawn:{x:1530,y:1560},items},undefined,'survival');
 w.survivorRole=role;
 w.animals=[];w.enemies=[];w.breakables=[];w.hunger=40;
 return w;
}
function step(w,n=1,stick=zero,run=false){
 for(let i=0;i<n;i++)g.stepCampPlaySession(w,stick,run,false);
}
function restore(w){
 const travel=new g.SceneTravel(w,{ready:()=>true,prepare:async()=>{},pin(){}});
 try{return g.decodeRun(g.encodeRun(travel)).worlds[0][1]}finally{travel.dispose()}
}
function snack(w,count=1){
 g.setItemCount(w,'carrot',count);
 assert(g.selectQuickItem(w,'carrot'));
 step(w,16);
 const before=g.fieldPose(w);
 assert(g.consumeProvision(w,'carrot'));
 assert.deepEqual(before.hand,g.fieldPose(w).hand,'No displacement on consumption tick');
 assert.equal(g.itemCount(w,'carrot'),count-1);
}
for(const {id} of g.SURVIVOR_ROLES){
 const w=game(id);
 snack(w,2);
 step(w,15);
 const p=g.fieldPose(w);
 assert.equal(p.bite.lift,1);
 assert.equal(p.blink,true);
 assert(!g.consumeProvision(w,'carrot'));
 assert.equal(g.itemCount(w,'carrot'),1);
 assert.deepEqual(g.fieldBite(g.presentPlayer(w,g.samplePlayer(w),.5)),p.bite);
 assert(!g.fieldBite(restore(w)),'A resumed meal must not play twice');
 step(w,24);
 assert(!g.fieldBite(w));
 assert.equal(g.heldProvision(w),'carrot');
 step(w,200);
 assert(g.consumeProvision(w,'carrot'));
 assert.equal(w.player.equipped,null);
 step(w,8);
 assert(g.fieldBite(w));
 w.tools.torch=true;
 assert(g.selectQuickItem(w,'torch'));
 assert(g.selectQuickItem(w,'fists'));
 assert(!g.fieldBite(w),'Swapping again does not resurrect a consumed serving');
}
// Interrupt early, at the cheek and during the return. Check each tap
// before advancing the clock, even when multiple selections share a tick.
for(const direction of Object.keys(g.DIRECTION_ANGLES))for(const count of [1,2]){
 const angle=g.DIRECTION_ANGLES[direction],stick={x:Math.cos(angle),y:Math.sin(angle)};
 for(const age of [0,1,7,12,15,17,19,23,29,34,37,39]){
  const w=game();
  w.player.direction=direction;w.tools.torch=true;
  snack(w,count);
  step(w,age,stick,true);
  const {hand}=g.fieldPose(w);
  for(const selection of ['torch','fists','torch']){
   assert(g.selectQuickItem(w,selection));
   const next=g.fieldPose(w);
   assert(!next.bite);
   assert(Math.hypot(next.hand[0]-hand[0],next.hand[1]-hand[1])<.001,direction+' wrist at '+age);
  }
 }
}
for(const reason of ['reduced','damage','grab','down','over','attack','dodge','scene','role','rewind']){
 const w=game();
 snack(w);step(w,8);assert(g.fieldBite(w));
 if(reason==='reduced')w.weather=g.createWeather(undefined,true);
 if(reason==='damage')w.player.hurtUntil=g.timeOf(w)+.4;
 if(reason==='grab')w.bruteGrab={lift:12};
 if(reason==='down')w.player.downedUntil=6;
 if(reason==='over')w.phase='over';
 if(reason==='attack'){
  const {hand}=g.fieldPose(w);assert(g.requestAttack(w));
  assert(g.fieldPose(w).hand.every((n,i)=>Math.abs(n-hand[i])<.001),'Immediate action takes the last bite’s wrist position');
 }
 if(reason==='dodge')w.dodge={started:g.timeOf(w),angle:0};
 if(reason==='scene')w.scene={id:'interior'};
 if(reason==='role')w.survivorRole='medic';
 if(reason==='rewind')w.tick=0;
 assert(!g.fieldPose(w).bite,reason);
}
const measure=(role,d,run)=>{
 const w=game(role),angle=g.DIRECTION_ANGLES[d],stick={x:Math.cos(angle),y:Math.sin(angle)};
 const marks=[];
 for(let i=0;i<84;i++){
  step(w,1,stick,run);
  const trail=w.puddleMotion.trail??[];
  assert(trail.length<=3);
  const newest=trail.at(-1);
  if(newest?.age===0){
   assert(!newest.wet);
   assert(Math.hypot(newest.x-w.player.x,newest.y-w.player.y)<14);
   assert.notEqual(marks.at(-1)?.side,newest.side);
   marks.push({...newest,tick:i});
  }
 }
 assert(marks.length>=4,d+' travel');
 const point=w.puddleMotion.trail[0];
 if(point){
  const {x,y}=point;step(w,2,{x:-stick.x,y:-stick.y});
  assert.deepEqual([point.x,point.y],[x,y],'Ground stays planted through a pivot');
 }
 step(w,30);assert.equal(w.puddleMotion.trail?.length,0);
 return marks;
};
for(const d of Object.keys(g.DIRECTION_ANGLES)){
 const walk=measure('hunter',d,false),run=measure('hunter',d,true);
 assert(run.length>walk.length&&run.at(-1).power>walk.at(-1).power);
 for(const {id} of g.SURVIVOR_ROLES.filter(r=>r.id!=='hunter')){
  assert.deepEqual(measure(id,d,false),walk);
  assert.deepEqual(measure(id,d,true),run);
 }
}
const right={x:1,y:0};
for(const mode of ['wet','rain','reduced','teleport','blocked','indoor','reload']){
 const wet=mode==='wet'?[{...g.newPlacement('art_puddle_wide',1530,1560),scale:3}]:[];
 const w=game('medic',wet);
 if(mode==='rain')w.weather={...g.createWeather(),rain:1,options:{rain:true}};
 if(mode==='reduced')w.weather=g.createWeather(undefined,true);
 step(w,9,right,true);
 const marks=w.puddleMotion.trail??[];
 if(mode==='reduced'){assert(!marks.length);continue}
 assert(marks.length>0);
 assert.equal(marks[0].wet,mode==='wet'||mode==='rain');
 if(mode==='wet'){assert(w.puddleMotion.effects.length);continue}
 if(mode==='reload'){assert(!restore(w).puddleMotion?.trail?.length);continue}
 if(mode==='rain'){assert(!w.puddleMotion.effects.length);continue}
 if(mode==='teleport')w.player.x+=85;
 if(mode==='indoor')w.scene={id:'interior'};
 g.stepPuddles(w,1/60);
 if(mode==='blocked')for(let i=0;i<90;i++){
  w.player.moving=true;w.player.walkDistance=(w.player.walkDistance+7)%112;
  g.stepPuddles(w,1/60);
 }
 assert(!marks.length,mode);
}
console.log('PASS all roles, held and final portions, 10 interrupts, 64 gait traces, puddle, rain, pause-safe contacts, reload and blocked travel');

// The pickup goes to the free palm, including on reflected angles.
// These gestures are presentation only and must never gate the next command.
let palms=0;
for(const {id} of g.SURVIVOR_ROLES)for(const facing of Object.keys(g.DIRECTION_ANGLES))for(const loaded of [false,true]){
 const w=game(id);
 w.player.direction=facing;
 if(loaded){w.tools.torch=true;assert(g.selectQuickItem(w,'torch'))}
 step(w,20);
 assert.equal(g.pickup(w),false);
 assert(!g.fieldWork(w));
 w.loot=[{id:1,kind:'scrap',amount:1,x:w.player.x+12,y:w.player.y}];
 assert(g.pickup(w));
 step(w,14);
 const pose=g.fieldPose(w),[x,y]=loaded?pose.off:pose.hand;
 assert.equal(pose.work.action,'gather');
 assert.equal(pose.work.amount,1);
 assert.deepEqual(g.foragePalm(w),{x:w.player.x+(pose.mirror?-x:x),y:w.player.y+y-4});
 assert(!g.fieldWork({...w,gear:undefined}));
 assert(!g.fieldWork(restore(w)));
 step(w,12);
 assert(!g.foragePalm(w));
 w.thirst=60;
 w.progression.restoredBuildings=["headquarters","well"];
 w.progression.campLevel=1;w.progression.buildingHp={well:140};
 Object.assign(w.player,g.stationFront(w.camp,'well',w.layout,w.player));
 assert(g.doAction(w,'drink'));
 step(w,18);
 assert.equal(g.fieldPose(w).work.action,'drink');
 assert(g.fieldPose(w).blink);
 const paused=g.fieldPose(w);
 w.tools.torch=true;
 assert(g.selectQuickItem(w,loaded?'fists':'torch'));
 for(const wrist of ['hand','off'])assert.deepEqual(g.fieldPose(w)[wrist],paused[wrist]);
 assert(g.fieldWork(w).lowering);
 step(w,8);
 assert(!g.fieldWork(w));
 w.patchRepair={worked:1.12,duration:6,held:true};
 assert.equal(g.fieldPose(w).work.action,'install');
 assert(!g.fieldWork({...w,gear:undefined}));
 assert(!g.fieldWork({...w,weather:g.createWeather(undefined,true)}));
 w.patchRepair.held=false;
 assert(!g.fieldPose(w).work);
 palms++;
}
console.log('Verified camp pickup, drinking and repair across',palms,'hand and facing combinations');
for(const item of ['woodenSword','metalSpear','woodenAxe','metalPickaxe','woodenKnife','bow']){
 const w=game();
 g.gear(w).bag[item]=1;g.gear(w).bag.arrows=2;
 assert(g.selectQuickItem(w,item));
 step(w,14);g.startFieldWork(w,'drink');step(w);
 assert(g.requestAttack(w),item);
 for(let i=0;i<40;i++){assert(!g.fieldWork(w),item+' stale gesture');step(w)}
}
