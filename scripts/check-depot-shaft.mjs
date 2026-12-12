import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'depot-shaft-'));
try{
 const modules=['studio-play','scene-travel','run-save','world-scenes','survival-engine','imported-art','depot-layout','depot-hatches','field-kit','play-interaction','authored-world','outdoor-terrain','depot-space','yard-shell-collision','depot-hatch-interaction'];
 const outfile=path.join(temp,'model.cjs');
 await build({stdin:{contents:modules.map(name=>"export * from './src/"+name+"';").join('\n'),resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile,logLevel:'error'});
 const m=createRequire(import.meta.url)(outfile),snapshot=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json','utf8'));
 m.installImportedArt(snapshot.records);
 const home=m.createCampPlaySession(m.prepareAuthoredWorld(snapshot.layout),undefined,'survival');
 const resources={pin(){},ready:()=>true,prepare:async()=>{}},travel=new m.SceneTravel(home,resources);
 const shaft=m.SHAFT_ID;
 const [west,yard]=m.depotHatches;
 const entrances=m.scenePortals(home).filter(p=>p.destination.sceneId===shaft);
 assert.equal(entrances.length,2);
 for(const src of Object.values(m.sceneImages(m.SCENES.get(shaft))))assert(fs.existsSync('public'+src));
 home.outdoorReady=new Set(m.OUTDOOR_TILES.map(t=>t.key));
 // The CLIMB interaction and return footing must stay on the same side
 // of the wall, with no lingering triggers at the former lids.
 for(const [hatch,old] of [[west,m.yardPoint(288,1040)],[yard,m.yardPoint(356,750)]]){
  const portal=entrances.find(p=>p.accessMotionId===hatch.id);
  assert(portal);
  for(const p of [hatch.surface,portal.returnSpawn]){
   assert.equal(m.yardShellContains(p.x,p.y),hatch===yard);
   assert(!m.worldBlocked(home,p.x,p.y,19),'Clear access and landing');
   const nearby={...home,player:{...home.player,x:p.x,y:p.y}};
   assert.deepEqual(m.depotHatchInteractions(nearby).map(a=>a.key),[hatch.id]);
  }
  assert.deepEqual(m.depotHatchInteractions({...home,player:{...home.player,...old}}),[],'No invisible interaction at the previous lid');
 }
 const kit=new m.FieldKitController();
 const step=(x=0,y=0)=>{
  if(!travel.busy)m.stepCampPlaySession(travel.current,{x,y},false,false);
  travel.tick(m.STEP);
  assert(!travel.error,travel.error);
 };
 const wait=frames=>{for(let i=0;i<frames;i++)step()};
 const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 function climb(hatch,expectedId){
  const world=travel.current;
  // A resumed run grants brief hurt protection before contextual actions resume.
  let action=kit.sample(world).action;
  for(let i=0;action.key!==hatch.id&&i<200;i++){step();action=kit.sample(world).action}
  assert.equal(action.key,hatch.id,'Hatch action available on approach');
  assert.equal(action.label,'CLIMB');
  assert(kit.press(world,action));kit.release();
  assert(kit.sample(world).action.disabled,'Cannot repeat the climb mid-animation');
  wait(18);
  assert.equal(travel.current,world,'Player remains in place while the lid lifts');
  assert(world.gateMotions[hatch.id].amount>0&&world.gateMotions[hatch.id].amount<1);
  for(let i=0;i<100&&(travel.current===world||travel.busy);i++)step();
  assert(!travel.busy);
  const next=travel.current;
  assert.equal(m.sceneId(next),expectedId);
  assert(!m.worldBlocked(next,next.player.x,next.player.y));
  assert.equal(next.gateMotions[hatch.id].target,0,'The lid closes behind the survivor');
  if(next.scene)assert(dist(next.player,next.scene.spawns[hatch.spawn])<1);
  else assert(dist(next.player,hatch.surface)<95);
  wait(60);
  assert.equal(next.gateMotions[hatch.id].amount,0);
  assert.equal(travel.current,next,'No bounce after landing');
 }
 function walkTo(hatch){
  const p=travel.current.player,goal=hatch.below;
  for(let i=0;i<1800&&dist(p,goal)>20;i++){
   const d=dist(p,goal);
   step((goal.x-p.x)/d,(goal.y-p.y)/d);
   assert(!m.worldBlocked(travel.current,p.x,p.y),'Player stays on the walkway');
  }
  assert(dist(p,goal)<21,'Destination can be reached on foot');
 }

 const prior=JSON.parse(m.encodeRun(travel)),camp=prior.worlds[0][1];
 Object.assign(home.player,west.surface);
 assert(!m.worldBlocked(home,home.player.x,home.player.y));
 wait(65);
 assert.equal(travel.current,home,'Walking over a closed lid never transfers the survivor');
 const open=m.playInteraction(home);
 assert.equal(open?.key,west.id);assert(open.perform());
 wait(10);
 Object.assign(home.player,{x:west.surface.x+105});
 wait(60);
 assert.equal(travel.current,home);
 assert.equal(home.gateMotions[west.id].amount,0,'Leaving cancels a climb');
 assert(!open.perform(),'A stale action cannot start a remote climb');
 Object.assign(home.player,{x:west.surface.x+65});
 climb(west,shaft);
 walkTo(yard);
 const saved=m.decodeRun(m.encodeRun(travel));
 assert.equal(saved.currentId,shaft,'A current shaft save resumes underground');
 const at={...travel.current.player};
 await travel.restore(saved);
 assert(dist(at,travel.current.player)<1);
 climb(yard,m.CAMP_SCENE_ID);
 climb(yard,shaft);
 walkTo(west);
 climb(west,m.CAMP_SCENE_ID);
 assert.equal(travel.capture().route.length,0,'Both directions use a single return route');
 travel.dispose();
 console.log('Verified closed and cancelled hatches, passage in both directions, mid-shaft save and yard landing.');

 // Older saves from the original short passage have different floor coordinates.
 const closedKeys=['depot-main','depot-hatch-outside','depot-hatch-inside'];
 for(const key of closedKeys)(camp.gateMotions??={})[key]={amount:.5,target:1};
 camp.gateMotions['unrelated-gate']={amount:.5,target:1};
 Object.assign(camp.patchQuest,{noteRead:true,discovered:true,diagnosed:true,scannerLoaned:true,depotCabinetScanned:true});
 const interior=structuredClone(camp);
 Object.assign(interior.player,{x:1294,y:844,hp:56,stamina:68,equipped:'scanner'});
 interior.bag.scrap=17;
 const landing={...m.DEPOT_POINTS.mainGate,direction:'down'};
 prior.worlds.push([shaft,interior]);prior.currentId=shaft;prior.route=[{sceneId:m.CAMP_SCENE_ID,spawn:landing}];
 const restored=m.decodeRun(JSON.stringify(prior));
 assert.equal(restored.currentId,m.CAMP_SCENE_ID);
 assert.deepEqual(restored.worlds.map(([id])=>id),[m.CAMP_SCENE_ID]);
 assert.deepEqual(restored.route,[]);
 const outdoors=restored.worlds[0][1];
 assert.equal(outdoors.player.hp,56);assert.equal(outdoors.player.stamina,68);assert.equal(outdoors.player.equipped,'scanner');
 assert.equal(outdoors.bag.scrap,17);assert(outdoors.patchQuest.depotCabinetScanned);
 for(const key of closedKeys)assert(!outdoors.gateMotions[key]);
 assert.deepEqual(outdoors.gateMotions['unrelated-gate'],{amount:.5,target:1});
 assert(!m.worldBlocked(outdoors,outdoors.player.x,outdoors.player.y,19));
 assert(Math.hypot(landing.x-outdoors.player.x,landing.y-outdoors.player.y)<=480);
 const second=m.decodeRun(m.encodeRun(new m.SceneTravel(outdoors,resources))).worlds[0][1];
 assert.deepEqual(second.player,outdoors.player);assert.deepEqual(second.patchQuest,outdoors.patchQuest);
 prior.currentId=m.CAMP_SCENE_ID;prior.route=[];
 const dormant=m.decodeRun(JSON.stringify(prior));
 assert.deepEqual(dormant.worlds.map(([id])=>id),[m.CAMP_SCENE_ID]);
 assert.equal(dormant.worlds[0][1].player.hp,camp.player.hp,'A dormant shaft cannot overwrite the outdoor survivor');
 console.log('Verified legacy shaft save recovery, preserved active equipment/health/inventory, continued Patch evidence, safe outdoor arrival and repeat save/resume.');
}finally{fs.rmSync(temp,{recursive:true,force:true})}
