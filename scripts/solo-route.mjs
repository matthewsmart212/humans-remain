// Shared controls for continuous solo route checks. The simulation owns every
// step, collision, cooldown and transfer. Only asset loading is synchronous.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {build} from 'esbuild';

export async function startSoloRoute({requireResume=false,extraModules=[]}={}){
 const {values:{world,snapshots,resume}}=parseArgs({options:{
  world:{type:'string',default:'native/assets/world-snapshot.json'},
  snapshots:{type:'string'},resume:{type:'string'},
 }});
 if(requireResume)assert(resume,'Provide --resume with a post-Patch camp save');
 const modules=[
  'authored-world','imported-art','studio-play','survival-engine','run-save',
  'scene-travel','world-scenes','field-kit','quick-items','loot-chest',
  'patch-quest','patch-chat','patch-scanner','patch-map','patch-journal','patch-placement',
  'depot-space','depot-hatches','robot-yard-rooms','depot-raid-state',...extraModules,
 ];
 const built=await build({
  stdin:{contents:modules.map(k=>"export * from './src/"+k+"';").join('\n'),resolveDir:process.cwd()},
  write:false,bundle:true,platform:'node',format:'esm',
 });
 const m=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
 let seed=50;
 Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
 const source=readFileSync(world),snapshot=JSON.parse(source);
 m.installImportedArt(snapshot.records);
 const layout=m.prepareAuthoredWorld(snapshot.layout),prepared=JSON.stringify(layout);
 const digest=data=>createHash('sha256').update(data).digest('hex');
 console.log(world,digest(source),layout.items.length,'prepared placements');
 const saved=resume?m.decodeRun(readFileSync(resume,'utf8')):undefined;
 if(resume)assert.equal(saved?.currentId,m.CAMP_SCENE_ID,'Resume from the outdoor camp');
 const camp=saved?saved.worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1]:m.createCampPlaySession(layout,undefined,'survival');
 const travel=new m.SceneTravel(camp,{pin(){},ready:()=>true,prepare:async()=>{}});
 if(saved){
  await travel.restore(saved);
  assert.equal(digest(JSON.stringify(camp.layout)),digest(prepared),'Save and requested world must match');
  console.log('Resuming',resume);
 }
 assert(!camp.creativeMode&&!camp.playTestTools);
 const ctrl=new m.FieldKitController();
 const q=camp.patchQuest,start=camp.tick;
 const checkLayout=()=>assert.equal(digest(JSON.stringify(layout)),digest(prepared),'Authored layout mutated');
 const idle={x:0,y:0};
 const show=(w=travel.current)=>[w.tick,m.sceneId(w),Math.round(w.player.x),Math.round(w.player.y),Math.round(w.player.hp)+'HP',w.player.equipped].join(' ');
 let seq=0;
 function checkpoint(label,lead){
  const w=travel.current;
  const text=m.encodeRun(travel);
  assert(text,'Cannot save '+label);
  const roundTrip=m.decodeRun(text);
  assert.equal(roundTrip.currentId,m.sceneId(w));
  const restored=roundTrip.worlds.find(([id])=>id===roundTrip.currentId)[1];
  assert.equal(restored.tick,w.tick);
  assert.equal(restored.player.hp,w.player.hp);
  assert.equal(restored.progression.hqHp,w.progression.hqHp);
  for(const key of ['scannerLoaned','scannerOn','depotCabinetScanned','servoClaimed','servoInstalled','recruited','suppliesDelivered','relayLogRead','relayRewardClaimed'])
   assert.equal(restored.patchQuest?.[key],q[key],label+': '+key);
  if(lead){
   assert.equal(m.patchMapLead(w)?.label,lead);
   assert.equal(m.patchMapLead(restored)?.label,lead,'Lead after loading '+label);
  }
  if(snapshots){
   mkdirSync(snapshots,{recursive:true});
   writeFileSync(resolve(snapshots,String(++seq).padStart(2,'0')+'-'+label+'.json'),text);
  }
  const hud=ctrl.sample(w);
  console.log('+'+((w.tick-start)*m.STEP).toFixed(1)+'s',label,show(),hud.action.label,lead??'',hud.hunger,'food',hud.thirst,'water');
  return restored;
 }
 function tick(input=idle,sprint=false){
  const w=travel.current;
  if(!travel.busy){
   m.stepCampPlaySession(w,input,sprint,ctrl.holdingAttack);
   // Sample between taps, including the combat grace period at the hatch.
   if(w.tick%6===0)ctrl.sample(w);
  }
  travel.tick(m.STEP);
  assert(!travel.error,travel.error);
  if(w.phase==='over'||w.player.hp<=0)throw Error(w.cause+' at '+show(w));
 }
 function wait(ticks){for(let i=0;i<ticks;i++)tick()}
 function walk(to,range=4,max=3000){
  const w=travel.current;
  for(let n=0;n<max;n++){
   if(w!==travel.current)return;
   const x=to.x-w.player.x,y=to.y-w.player.y,d=Math.hypot(x,y);
   if(d<range)return;
   tick({x:x/d,y:y/d});
  }
  throw Error('Blocked to '+JSON.stringify(to)+' at '+show(w));
 }
 // Plan outdoor waypoints around real collisions, then walk every step.
 function path(to,range=6){
  const w=travel.current;
  const route=m.pathTo(w.player,to,w,Infinity,31);
  assert(route.length||m.distance(to,w.player)<100,'No route to '+JSON.stringify(to));
  for(const t of [...route,to])walk(t,range,110);
 }
 function press(key){
  const w=travel.current;
  const shown=ctrl.sample(w).action;
  assert.equal(shown.key,key,'Expected '+key+', saw '+shown.key+' at '+show(w));
  assert(ctrl.press(w,shown),key+' unavailable at '+show(w));
 }
 function tap(key){press(key);ctrl.release()}
 return {m,camp,ctrl,q,travel,saved,idle,checkpoint,tick,wait,walk,path,press,tap,checkLayout};
}
