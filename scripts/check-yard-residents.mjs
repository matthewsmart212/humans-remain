// Exercise the authored yard crew through game startup, collision and saved expeditions.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';

const temp=mkdtempSync(join(tmpdir(),'yard-residents-'));
try {
 const modules=['yard-residents','robot-yard-rail-operations','depot-space','survival-engine','studio-play','authored-world',
  'imported-art','run-save','scene-travel','world-scenes','world-layout'];
 const gameFile=join(temp,'game.cjs');
 await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n'),
  resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:gameFile});
 const game=createRequire(import.meta.url)(gameFile);
 const snapshot=JSON.parse(readFileSync('native/assets/world-snapshot.json','utf8'));
 game.installImportedArt(snapshot.records);
 const world=game.createCampPlaySession(game.prepareAuthoredWorld(snapshot.layout),game.yardPoint(700,570),'survival');
 const crew=game.yardResidentsForWorld(world);
 assert.equal(crew.length,6);
 assert.equal(new Set(crew.map(r=>r.id)).size,crew.length);
 const oldHostiles=world.enemies.length;
 const tender=crew.find(r=>r.id==='gantry-tender');
 const tenderAt={atControlsInWork:0,atControlsWaiting:0,inspectingAfterDeparture:0,unexpectedWork:0};
 const fitterDuties=new Set();
 const results=new Map(crew.map(r=>[r.id,{legs:new Set(),headings:new Set(),working:false,wrapped:false}]));
 // The playing session's normal entry point starts footsteps on the first tick.
 game.stepCampPlaySession(world,{x:0,y:0},false,false);
 assert(crew.some(r=>r.activity==='patrol'&&r.moving&&r.walkDistance>0));
 for(let i=0;i<60*90;i++){
  world.tick++;game.stepYardResidents(world);
  for(const r of crew){
   const seen=results.get(r.id);
   seen.legs.add(r.next);seen.headings.add(r.direction);
   if(r.next===0)seen.wrapped=true;
   if(r.activity==='work'&&r.activityTime>1&&!r.moving)seen.working=true;
   if(i%8===0)assert(!game.worldBlocked(world,r.x,r.y,r.kind==='skitter'?15:22),r.id+' feet remain on open ground');
  }
  const train=game.yardRailOperationAt(world.tick*game.STEP);
  if(tender.duty==='release'){
    if(tender.activity==='work'&&!tender.moving){
      tenderAt.atControlsInWork++;
      if(train.phase!=='load'||train.phaseTime<.65||train.phaseTime>=10.8)tenderAt.unexpectedWork++;
    }else if(tender.activity==='inspect')tenderAt.atControlsWaiting++;
  }
  if(tender.duty==='verify'&&tender.activity==='inspect'&&train.phase==='depart')tenderAt.inspectingAfterDeparture++;
  const fitter=crew.find(r=>r.id==='bay-fitter');
  if(!fitter.moving&&fitter.duty)fitterDuties.add(fitter.duty);
 }
 assert(tenderAt.atControlsInWork>=250,'Tender works under the control-pedestal heading during the transfer');
 assert(tenderAt.atControlsWaiting>=60,'Tender waits without operating the controls before or after a transfer');
 assert(tenderAt.inspectingAfterDeparture>=100,'Tender walks to the cradle-side inspection point after sending the wagon out');
 assert.equal(tenderAt.unexpectedWork,0,'The gantry tender does not repeat unrelated work while a wagon is away');
 assert(fitterDuties.has('hammer')&&fitterDuties.has('diagnose'),'The same fitter switches from repair to inspection');
 for(const r of crew){
  const seen=results.get(r.id);
  assert(seen.wrapped&&seen.legs.size>=5&&seen.headings.size>=3&&r.walkDistance>900,r.id+' completes its route');
  if(!r.id.endsWith('patrol'))assert(seen.working,r.id+' stops to work at its station');
 }
 assert.equal(world.enemies.length,oldHostiles,'Resident activity does not spawn combat encounters');
 const resident=crew.find(r=>r.id==='gate-patrol');
 // Choose a clear side of the moving body, independently of new stock
 // pallets. Validate that collision comes from the robot, not from a crate.
 const side=[[0,1],[1,0],[-1,0],[0,-1]].find(([dx,dy])=>[15,40,80,155].every(n=>
  !game.worldBlocked(world,resident.x+dx*n,resident.y+dy*n,19)));
 assert(side,'Patrol has a clear approach');
 const [dx,dy]=side;
 Object.assign(world.player,{x:resident.x+dx*80,y:resident.y+dy*80});
 const gap=()=>Math.hypot(world.player.x-resident.x,world.player.y-resident.y);
 game.moveBody(world,world.player,-dx*75,-dy*75,19);
 assert(gap()<80&&gap()>39,'The survivor stops at the patrolling walker');
 game.moveBody(world,world.player,dx*70,dy*70,19);
 assert(gap()>80,'The survivor can step away');
 const resources={pin(){},ready:()=>true,prepare:async()=>{}};
 const save=game.encodeRun(new game.SceneTravel(world,resources));
 const campData=s=>s.worlds.find(([id])=>id===game.CAMP_SCENE_ID)[1];
 const resumed=campData(game.decodeRun(save));
 assert.deepEqual(resumed.yardResidents,crew,'Position, next destination and duty clock survive continue');
 const old=JSON.parse(save);delete campData(old).yardResidents;
 const migrated=campData(game.decodeRun(JSON.stringify(old)));
 assert.deepEqual(migrated.yardResidents.map(r=>r.id),crew.map(r=>r.id),'An older expedition receives the complete yard crew');
 assert.deepEqual(game.yardResidentsForWorld({...world,scene:{id:'interior'}}),[]);
 const hall=game.createWorld(game.emptyLayout());
 hall.scene=game.SCENES.get('robot-yard-restoration-hall');
 assert(hall.scene);Object.assign(hall.player,hall.scene.spawns.door);
 assert.equal(game.yardResidentsForWorld(hall)[0].id,'hall-machinist','Worker present on the first interior frame');
 game.restoreYardResidents(hall);
 const machinist=hall.yardResidents[0],stations=new Set();
 for(let i=0;i<60*62;i++){
  hall.tick++;game.stepYardResidents(hall);
  if(machinist.activity==='work'&&machinist.remaining>1)stations.add(machinist.next);
  assert(!game.worldBlocked(hall,machinist.x,machinist.y,22),'Machinist stays on the clear shop floor');
 }
 assert.equal(stations.size,3,'Machinist works at both blue bench stations and the side console');
 console.log('Six outdoor shifts and three indoor service stops passed, including player clearance, combat independence and save resumption.');
}finally{rmSync(temp,{recursive:true,force:true})}
