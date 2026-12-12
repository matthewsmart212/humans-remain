// Exercise the siding using the same authored world, access ticks and path grid as play.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';

const temp=mkdtempSync(join(tmpdir(),'terrace-freight-'));
try{
 const modules=['terrace-cycle','depot-space','depot-access','depot-gates','depot-layout','yard-shell-collision',
  'robot-yard-fixtures','robot-yard-track','survival-engine','studio-play','authored-world','imported-art',
  'outdoor-terrain','yard-residents','scene-travel','run-save','world-scenes','depot-hatches'];
 const outfile=join(temp,'game.cjs');
 await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n'),resolveDir:process.cwd()},
  outfile,bundle:true,platform:'node',format:'cjs',logLevel:'error'});
 const g=createRequire(import.meta.url)(outfile);
 const snapshot=JSON.parse(readFileSync('native/assets/world-snapshot.json','utf8'));
 g.installImportedArt(snapshot.records);
 const point=g.yardPoint,apron=point(1120,864);
 const w=g.createCampPlaySession(g.prepareAuthoredWorld(snapshot.layout),apron,'survival');
 w.outdoorReady=new Set(g.OUTDOOR_TILES.map(tile=>tile.key));
 const ready=world=>g.depotAccessReady(world,'depot-rail');
 const resources={pin(){},ready:()=>true,prepare:async()=>{}};
 const travel=new g.SceneTravel(w,resources);
 const north=point(1106,760),south=point(1106,845),berth=point(1106,809);
 function route(occupied){
  assert.equal(g.worldBlocked(w,berth.x,berth.y,19),occupied,'Only a berthed wagon blocks the loading spot');
  assert.equal(g.depotCrossed(north.x,north.y,south.x,south.y,19,w),occupied,'Swept collision follows the wagon');
  const path=g.pathTo(north,south,w,1600,19);
  assert(path.length,'Can walk around or across the siding');
  let previous=north;
  for(const p of [...path,south]){
   assert(!g.depotCrossed(previous.x,previous.y,p.x,p.y,19,w),'Every grid edge clears the current train');
   assert(!g.worldBlocked(w,p.x,p.y,19));
   previous=p;
  }
  return path.length;
 }

 // A bystander steps onto a clear part of the track ahead of the leading car.
 // Fork the clock and door state so this delay cannot affect the reference lap.
 function obstruct(at,peer=false){
  const future=g.terraceCycleAt(at),car=future.returning?future.wagon:future.engine;
  const target=point(car.x,car.y-6);
  const test={...w,gateMotions:structuredClone(w.gateMotions),player:{...w.player,...(peer?apron:target)}};
  const peers=peer?[{...target,sceneId:'camp'}]:[];
  assert(!g.worldBlocked(test,target.x,target.y,19),'Approach starts on clear ground');
  const tick=()=>g.stepDepotAccess(test,g.STEP,peers);
  const start=test.terraceSeconds;
  for(let i=0;i<240;i++){
   const t=test.terraceSeconds;
   tick();
   if(test.terraceSeconds===t)break;
  }
  const stopped=g.terraceCycle(test);
  assert(stopped.t>start&&stopped.t<at,'Train approaches then stops before the bystander');
  assert(!g.trainBlocked(test,target.x,target.y,19),'Train leaves room for the bystander');
  for(let i=0;i<60;i++)tick();
  assert.deepEqual(g.terraceCycle(test),stopped,'Cargo and train wait together');
  if(peer)peers[0].sceneId=g.SHAFT_ID;
  else Object.assign(test.player,apron);
  tick();
  assert.notEqual(g.terraceCycle(test).distance,stopped.distance,'Train resumes when the track clears');
 }

 const alongside={...w,terraceSeconds:24,player:{...w.player,...berth,y:berth.y+14*g.yardUnit+19.5}};
 for(let i=0;i<60;i++)g.stepDepotAccess(alongside,g.STEP);
 assert.equal(alongside.terraceSeconds,25,'Standing beside the deck leaves the line clear');
 const detour=route(true);
 const transfers=[],passages=[];
 let previous=g.terraceCycle(w),gateOpen=false;
 assert.equal(previous.bars,0);
 const stops=new Map([[24,26],[25.5,27.9],[28,30],[30,32.7],[40,41.9],[42,43.4],[43,45.6],[45.5,47.95]]);
 for(let frame=1;frame<=g.terracePeriod/g.STEP;frame++){
  // Include the live session entry point, then isolate freight from unrelated survival systems.
  if(frame===1)g.stepCampPlaySession(w,{x:0,y:0},false,false);
  else{g.stepDepotAccess(w,g.STEP);w.tick++;g.stepYardResidents(w)}
  const a=g.terraceCycle(w),time=frame*g.STEP;
  assert(Math.abs(a.t-time%g.terracePeriod)<1e-7,'Unobstructed cycle stalled at '+time);
  if(a.bars!==previous.bars){
   transfers.push([time,a.bars]);
   assert.equal(a.distance,previous.distance,'Transfer only while stopped');
  }
  if(a.distance!==previous.distance){
   const homebound=a.returning||a.t===0;
   assert.equal(a.bars,homebound?0:3);
   assert.equal(a.distance<previous.distance,homebound);
  }
  const open=ready(w);
  if(open&&!gateOpen)passages.push(a.returning?'in':'out');
  if(a.needsClearance)assert(open,'Grille must clear both cars');
  assert(!g.depotMainGateOpen(w),'Rail service cannot open the main gate');
  gateOpen=open;
  if(a.distance!==previous.distance||frame===1){
   for(const car of [a.wagon,a.engine]){
    const b=car.body;
    assert(!g.yardShellCrossed(b.x,b.y,b.ex,b.ey,b.r),'Body clears masonry');
    assert(!g.robotYardCrossed(b.x,b.y,b.ex,b.ey,b.r),'Body clears fixed machinery');
    assert(!g.depotGatesCrossed(w,b.x,b.y,b.ex,b.ey,b.r),'No contact with a closed gate');
    assert(g.worldBlocked(w,(b.x+b.ex)/2,(b.y+b.ey)/2,19),'Moving car blocks feet');
    // Check the corners of the depicted vehicles as well as their rounded physics bodies.
    const length=car===a.wagon?78:46;
    for(const offset of [-length,0,length])for(const side of [-16,16]){
     const p=point(car.x+car.tx*offset-car.ty*side,car.y+g.yardRailPerspective*(car.ty*offset+car.tx*side));
     assert(g.OUTDOOR_FOOTPRINT.contains(p.x,p.y)&&!g.depotTerrainBlocked(p.x,p.y,1),'Car stays on clear terrain');
    }
   }
  }
  if(stops.has(time))obstruct(stops.get(time));
  if(time===28)obstruct(30,true);
  if(time===35)assert(route(false)<detour,'Navigation takes the shortcut across the vacated siding');
  if(time===27||time===44){
   assert(a.needsClearance&&open);
   const saved=g.decodeRun(g.encodeRun(travel));
   const restored=saved.worlds.find(([id])=>id===g.CAMP_SCENE_ID)[1];
   assert.equal(restored.terraceSeconds,w.terraceSeconds);
   assert.deepEqual(g.terraceCycle(restored),a);
   assert(ready(restored),'Continue cannot lower the grille onto a crossing train');
   g.stepDepotAccess(restored,g.STEP);
   assert.notEqual(g.terraceCycle(restored).distance,a.distance);
  }
  previous=a;
 }
 assert.deepEqual(transfers,[[6,1],[14,2],[22,3],[34,2],[36,1],[38,0]]);
 assert.deepEqual(passages,['out','in']);
 assert.equal(g.depotAccessAmount(w,'depot-rail'),0);
 assert.equal(route(true),detour,'Navigation detours again on return');
 travel.dispose();
 console.log('Freight cycle passed: three loads and deliveries, two gate crossings, clearances, routing, player and co-op stops, and mid-crossing saves.');
}finally{rmSync(temp,{recursive:true,force:true})}
