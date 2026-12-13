// Exercise the authored yard crew through game startup, collision and saved expeditions.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';

const temp=mkdtempSync(join(tmpdir(),'yard-residents-'));
try {
 const modules=['yard-residents','yard-resident-art','brute-model','depot-space','survival-engine','studio-play','authored-world',
  'imported-art','run-save','scene-travel','world-scenes','world-layout'];
 const gameFile=join(temp,'game.cjs');
 await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n'),
  resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:gameFile});
 const game=createRequire(import.meta.url)(gameFile);
 const snapshot=JSON.parse(readFileSync('native/assets/world-snapshot.json','utf8'));
 game.installImportedArt(snapshot.records);
 const world=game.createCampPlaySession(game.prepareAuthoredWorld(snapshot.layout),game.yardPoint(700,570),'survival');
 const crew=game.yardResidentsForWorld(world);
 const guards=crew.filter(r=>r.kind==='iron-brute'),workers=crew.filter(r=>r.kind!=='iron-brute');
 assert.equal(guards.length,2);
 assert.equal(workers.length,3);
 assert.equal(new Set(crew.map(r=>r.id)).size,crew.length);
 const oldHostiles=world.enemies.length;
 const gateView={...game.yardPoint(500,940),width:450*game.yardUnit,height:140*game.yardUnit};
 assert.deepEqual(game.visibleResidentImages(crew,gateView),{yardResidentBrute:'/survival/iron-brute-v1/down.webp'});
 const posts=structuredClone(guards);
 const results=new Map(workers.map(r=>[r.id,{legs:new Set(),headings:new Set(),duties:new Set(),working:false,wrapped:false}]));
 // The playing session's normal entry point starts footsteps on the first tick.
 game.stepCampPlaySession(world,{x:0,y:0},false,false);
 assert(crew.some(r=>r.activity==='patrol'&&r.moving&&r.walkDistance>0));
 for(let i=0;i<60*90;i++){
  world.tick++;game.stepYardResidents(world);
  for(const r of workers){
   const seen=results.get(r.id);
   seen.legs.add(r.next);seen.headings.add(r.direction);
   if(r.next===0)seen.wrapped=true;
   if(r.activity==='work'&&r.activityTime>1&&!r.moving)seen.working=true;
   if(!r.moving&&r.duty)seen.duties.add(r.duty);
   if(i%8===0)assert(!game.worldBlocked(world,r.x,r.y,r.kind==='skitter'?15:22),r.id+' feet remain on open ground');
  }
 }
 assert.deepEqual(results.get('salvage-fitter').duties,new Set(['diagnose','verify']));
 assert.deepEqual(results.get('freight-inspector').duties,new Set(['verify','controls','lookout']));
 for(const r of workers){
  const seen=results.get(r.id);
  assert(seen.wrapped&&seen.legs.size===4&&seen.headings.size>=3&&r.walkDistance>900,r.id+' completes its route');
  if(!r.id.endsWith('patrol'))assert(seen.working,r.id+' stops to work at its station');
 }
 assert.equal(world.enemies.length,oldHostiles,'Resident activity does not spawn combat encounters');
 assert.deepEqual(guards,posts,'Both Brutes hold their posts for the whole shift');
 const road=game.yardPoint(716,1040);
 assert(guards[0].x<road.x&&guards[1].x>road.x,'The Brutes flank opposite sides of the entrance');
 for(const guard of guards){
  assert.equal(guard.direction,'down');
  assert.equal(guard.duty,'lookout');
  assert(!game.worldBlocked(world,guard.x,guard.y,game.BRUTE.body));
  Object.assign(world.player,{x:guard.x,y:guard.y+90});
  game.moveBody(world,world.player,0,-90,19);
  const gap=world.player.y-guard.y;
  assert(gap>=19+game.BRUTE.body&&gap<27+game.BRUTE.body,'Brute boots block the approaching survivor');
  game.moveBody(world,world.player,0,70,19);
  assert(world.player.y>guard.y+90,'The survivor can step away from a guard');
 }
 Object.assign(world.player,game.yardPoint(716,1100));
 game.moveBody(world,world.player,0,-200*game.yardUnit,19);
 assert(world.player.y>game.yardPoint(716,1007).y,'A large move cannot skip the locked door');
 Object.assign(world.player,game.yardPoint(716,870));
 for(let frame=0;frame<120;frame++)game.stepCampPlaySession(world,{x:0,y:1},true,false);
 assert(world.player.y>road.y,'The inside approach lets the survivor run out between the Brutes');
 assert.deepEqual(guards,posts,'Neither sentry slides along with the gate');
 const resident=crew.find(r=>r.id==='signal-patrol');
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
 const beforeGuards=JSON.parse(save);
 campData(beforeGuards).yardResidents=workers;
 Object.assign(campData(beforeGuards).player,{x:guards[0].x,y:guards[0].y});
 const upgraded=campData(game.decodeRun(JSON.stringify(beforeGuards)));
 assert.deepEqual(upgraded.yardResidents,crew,'Old crews gain both guards without resetting the active routes');
 game.moveBody(upgraded,upgraded.player,0,80,19);
 assert(upgraded.player.y>guards[0].y+70,'Players saved on a new post can walk away');
 game.beginNight(upgraded);
 game.stepYardResidents(upgraded);
 assert.deepEqual(upgraded.yardResidents.filter(r=>r.kind==='iron-brute'),posts,'Guards stay on duty at night');
 const old=JSON.parse(save);delete campData(old).yardResidents;
 const migrated=campData(game.decodeRun(JSON.stringify(old)));
 assert.deepEqual(migrated.yardResidents.map(r=>r.id),crew.map(r=>r.id),'An older expedition receives the complete yard crew');
 assert.deepEqual(game.yardResidentsForWorld({...world,scene:{id:'interior'}}),[]);
 const hall=game.createWorld(game.emptyLayout());
 hall.scene=game.SCENES.get('robot-yard-restoration-hall');
 assert(hall.scene);Object.assign(hall.player,hall.scene.spawns.door);
 assert.equal(game.yardResidentsForWorld(hall)[0].id,'hall-machinist','Worker present on the first interior frame');
 game.restoreYardResidents(hall);
 const machinist=hall.yardResidents[0],stops=[];
 // Follow a full circuit across the larger workshop and back to the bench.
 for(let i=0;i<60*95&&stops.length<5;i++){
  hall.tick++;game.stepYardResidents(hall);
  if(machinist.activity==='work'&&machinist.remaining>1&&machinist.next!==stops.at(-1)?.next){
   assert(!machinist.moving);
   stops.push({next:machinist.next,duty:machinist.duty});
  }
  assert(!game.worldBlocked(hall,machinist.x,machinist.y,22),'Machinist stays on the clear shop floor');
 }
 assert.deepEqual(stops.map(s=>s.duty),['hammer','diagnose','hammer','controls','hammer']);
 assert.equal(new Set(stops.map(s=>s.next)).size,4,'Machinist works at four distinct stations');
 assert.equal(stops.at(-1).next,stops[0].next,'Machinist returns to the first bench');
 console.log('Three outdoor shifts, two gate sentries and four indoor service stops passed, including clearance and save resumption.');
}finally{rmSync(temp,{recursive:true,force:true})}
