import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';

const tmp=mkdtempSync(join(tmpdir(),'yard-works-residents-'));
try{
 const modules=['brute-model','yard-residents','robot-yard-works-residents','robot-yard-works-cycle','robot-yard-rooms','depot-space',
  'survival-engine','studio-play','authored-world','imported-art','scene-travel','world-scenes','robot-yard-rail-operations'];
 const gameFile=join(tmp,'game.cjs');
 await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n'),
  resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:gameFile});
 const g=createRequire(import.meta.url)(gameFile);
 const snapshot=JSON.parse(readFileSync('native/assets/world-snapshot.json','utf8'));
 g.installImportedArt(snapshot.records);
 const layout=g.prepareAuthoredWorld(snapshot.layout);
 const w=g.createCampPlaySession(layout,g.yardPoint(930,405),'survival');
 const names=['works-mine-foreman','works-ore-screen-operator','works-quality-inspector','works-packing-attendant'];
 const local=t=>t-g.yardWorksPhaseOffsetSeconds;
 const poses=(t,reduced)=>g.yardWorksResidentsAt(local(t),reduced);
 const role=(t,id)=>poses(t).find(r=>r.id===id);
 const span=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const origin=g.yardPoint(0,0);
 const survey=p=>[(p.x-origin.x)/g.yardUnit,(p.y-origin.y)/g.yardUnit];

 assert.deepEqual(poses(0).map(r=>r.id),names);
 const foreman=role(12.5,names[0]);
 assert.equal(foreman.duty,'diagnose','Foreman checks ore during the dock stop');
 assert.equal(g.yardWorksAt(local(12.5)).mine.phase,'unload');
 assert.equal(role(13.2,names[1]).activity,'work','Intake operator waits for the actual delivery');
 assert(g.yardWorksAt(local(13.2)).stations['ore-intake'].active);
 const plate=role(68,names[2]),housing=role(6,names[2]);
 assert.equal(plate.duty,'diagnose');
 assert.equal(housing.duty,'verify');
 assert(!plate.moving&&!housing.moving&&span(plate,housing)>20);
 assert.equal(role(67.5,names[2]).activityTime,.5);
 assert.equal(role(.5,names[2]).activityTime,3.5,'The plate scan follows the same work clock across rollover');
 assert(g.yardWorksAt(local(68)).stations.inspection.active&&g.yardWorksAt(local(6)).stations.inspection.active);
 const shipment=g.yardWorksAt(local(16)).products[0],sorter=role(16,names[3]);
 assert(shipment.station==='dispatch'&&shipment.progress>.56&&shipment.progress<.74);
 assert.equal(sorter.duty,'verify','Sorter watches the rollers during the actual shipment');
 assert(!sorter.moving&&role(20,names[3]).moving&&span(role(23,names[3]),g.yardPoint(1045,587))<1e-6,
  'Sorter reaches the packing check at the end of the service apron');
 assert.deepEqual(poses(13,true),poses(42,true),'Reduced motion stays on one coherent stage frame');
 assert(poses(13,true).every(r=>!r.moving&&r.activity!=='work'),'Reduced-motion workers do not walk or work');
 for(const t of [0,5,14,39,68])assert.deepEqual(poses(t),poses(t+g.yardWorksCadenceSeconds),'Exact cycle reuse without an update-order dependency');
 const ids=new Set(g.robotYardEntrances.map(e=>e.destination.sceneId));
 assert(ids.has('robot-yard-dispatch-office'));
 assert.equal(g.robotYardEntrances.find(e=>e.destination.sceneId==='robot-yard-dispatch-office').approachLabel,'Factory Control');
 assert.equal(g.robotYardRooms.find(e=>e.id==='robot-yard-restoration-hall').name,'Restoration Hall');

 // Preview poses use the former assembly line survey. Check collisions and
 // passage clearance against the actual residents used by the playable yard.
 const gates=[g.yardPoint(716,1013),g.yardPoint(1346,912),g.yardPoint(930,405),g.yardPoint(901,414),g.yardPoint(753,220),g.yardPoint(1172,240)];
 let previous=poses(-1/60);
 for(let f=0;f<g.yardWorksCadenceSeconds*60;f++){
  const t=f/60,residents=poses(t);
  w.tick++;g.stepYardResidents(w);
  const live=g.yardResidentsForWorld(w);
  assert.equal(live.filter(r=>r.kind==='iron-brute').length,2);
  for(const r of live){
   const body=r.kind==='iron-brute'?g.BRUTE.body:r.kind==='skitter'?15:22;
   assert(!g.worldBlocked(w,r.x,r.y,body),r.id+' blocked at '+t+'s '+survey(r).join(','));
   for(const gate of gates)assert(span(r,gate)>body+19,r.id+' crosses reserved landing/walk lane '+survey(r).join(','));
  }
  for(let i=0;i<residents.length;i++){
   const r=residents[i];
   assert(span(r,previous[i])<4,r.id+' teleports at '+t);
   if(r.moving&&previous[i].moving)assert(r.walkDistance>=previous[i].walkDistance-1e-6,r.id+' resets its gait mid-leg');
   if(r.id===names[3]){
    const [u,v]=survey(r);
    assert(u>=1017.99&&u<=1045.01&&v>=565.99&&v<=600.01,'Packing attendant stays inside the lower service apron');
   }
  }
  previous=residents;
 }
 assert.deepEqual(g.yardWorksRoomResidentsAt('robot-yard-restoration-hall',12),[],'Do not duplicate the hall machinist');
 const resources={pin(){},ready:()=>true,prepare:async()=>{}};
 function walkThrough(travel,portal,id){
  const points=portal.area,target={x:points.reduce((s,[x])=>s+x,0)/points.length,
   y:points.reduce((s,[,y])=>s+y,0)/points.length};
  for(let n=0;n<180;n++){
   const world=travel.current,dx=target.x-world.player.x,dy=target.y-world.player.y,d=Math.hypot(dx,dy);
   if(!travel.busy&&g.sceneId(world)!==id&&d>3)g.movePlayer(world,{x:dx/d,y:dy/d});
   travel.tick(g.STEP);
   if(!travel.busy&&g.sceneId(travel.current)===id)return;
  }
  assert.fail('Cannot enter or exit '+portal.id);
 }
 assert.deepEqual(g.yardWorksRoomResidentsAt('robot-yard-engine-house',12),[],'The retired station has no crew');
 {
  const id='robot-yard-dispatch-office';
  const door=g.robotYardEntrances.find(e=>e.destination.sceneId===id);
  const camp=g.createCampPlaySession(layout,door.returnSpawn,'survival');
  Object.assign(camp.player,door.returnSpawn);
  camp.tick=16*60; // observe a running machine, never a restart on room entry
  const travel=new g.SceneTravel(camp,resources);
  walkThrough(travel,door,id);
  const room=travel.current,exit=g.scenePortals(room)[0];
  assert.equal(room.tick,camp.tick,'Outdoor shift clock travels through the threshold');
  const spawn=room.scene.spawns.door,exitCenter={x:spawn.x,y:925*room.scene.width/1536};
  const shift=(at,reduced)=>g.yardWorksRoomResidentsAt(id,at,reduced)[0];
  assert.equal(shift(14).activity,'work');
  assert.equal(shift(22.6,true).activity,'inspect');
  assert.equal(shift(22.6,true).moving,false);
  assert.deepEqual(shift(22.6,true),shift(40,true),'Signal cabin motions freeze under Reduce Motion');
  let prior=shift(-1/60);
  for(let f=0;f<g.yardRailCycleSeconds*60;f++){
   const t=f/60,r=shift(t);
   assert(!g.worldBlocked(room,r.x,r.y,22),r.id+' blocked on room floor at '+t);
   assert(span(r,prior)<4,r.id+' jumps at '+t);
   assert(span(r,spawn)>80&&span(r,exitCenter)>80,r.id+' moves into door/spawn lane');
   prior=r;
  }
  walkThrough(travel,exit,g.CAMP_SCENE_ID);
  assert(span(travel.current.player,door.returnSpawn)<1,id+' returns to its own door');
  travel.dispose();
 }
 console.log('Yard works crew: synchronized chores, stable crossings, room entry/exit, fixture clearance, and reduced motion passed.');
}finally{rmSync(tmp,{recursive:true,force:true})}
