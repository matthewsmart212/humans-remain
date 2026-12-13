// Exercise the authored alarm response through combat and saved expeditions.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';

const temp=mkdtempSync(join(tmpdir(),'yard-response-'));
try {
 const modules=['enemy-types','yard-residents','yard-response','yard-scan','terrace-watch','gameplay-artwork','play-test-tools','robot-yard-fixtures','studio-combat','depot-space','survival-engine','studio-play','authored-world',
  'imported-art','run-save','scene-travel','world-scenes','world-layout'];
 const gameFile=join(temp,'game.cjs');
 await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n'),
  resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:gameFile});
 const game=createRequire(import.meta.url)(gameFile);
 const snapshot=JSON.parse(readFileSync('native/assets/world-snapshot.json','utf8'));
 game.installImportedArt(snapshot.records);
 const layout=game.prepareAuthoredWorld(snapshot.layout);
 const world=game.createCampPlaySession(layout,game.yardPoint(287,766),'survival');
 const crew=game.yardResidentsForWorld(world);
 const guards=crew.filter(r=>r.kind==='iron-brute'),workers=crew.filter(r=>r.kind!=='iron-brute');
 const step=(w,alert=true)=>{w.tick++;game.stepYardResponse(w,alert);game.stepCombatEnemies(w);game.stepYardResidents(w)};
 const resources={pin(){},ready:()=>true,prepare:async()=>{}};
 const reload=w=>game.decodeRun(game.encodeRun(new game.SceneTravel(w,resources))).worlds.find(([id])=>id===game.CAMP_SCENE_ID)[1];
 const byJob=(w,id)=>w.enemies.find(e=>e.yardPatrol===id);
 assert.equal(workers.length,3);
 const full=game.createCampPlaySession(layout,game.yardPoint(287,766),'survival');
 for(let n=0;n<game.COMBAT_ENEMY_LIMIT;n++)game.spawnCombatEnemyAt(full,'scrap-walker',game.yardPoint(720+n,1000));
 assert.equal(full.enemies.length,game.COMBAT_ENEMY_LIMIT);
 game.stepYardResponse(full,true);
 assert.equal(full.enemies.filter(e=>e.yardPatrol).length,3,'A full siege does not silence existing yard robots');
 game.stepYardResponse(full,false);
 assert.equal(full.enemies.length,game.COMBAT_ENEMY_LIMIT);
 game.stepYardResponse(world,true);
 assert.deepEqual(game.yardResidentsForWorld(world),guards,'Only the sentries keep their posts');
 for(const r of workers){
  const e=byJob(world,r.id);
  assert.equal(game.distance(r,e),0,'Mobilise at the actual work station');
  assert.equal(e.kind,r.kind);
 }
 const ids=world.enemies.map(e=>e.id);
 for(let i=0;i<120;i++)step(world);
 assert.deepEqual(world.enemies.map(e=>e.id),ids,'A sustained alarm cannot clone the crew');
 assert(world.player.hp<100,'The patrol reaches the west terrace and attacks within two seconds');
 assert(game.distance(byJob(world,'freight-inspector'),world.player)<game.distance(workers[2],world.player)-100);
 const resumed=reload(world);
 game.stepYardResponse(resumed,true);
 assert.deepEqual(resumed.enemies.map(e=>e.id),ids,'Continue keeps the same combat actors');
 assert.deepEqual(game.yardResidentsForWorld(resumed),guards);
 const patrol=byJob(resumed,'signal-patrol');
 resumed.tools.bat=true;
 patrol.hp=1;
 assert(game.attack(resumed));
 assert.equal(resumed.kills,1);
 for(let i=0;i<300;i++)step(resumed);
 assert.equal(resumed.enemies.length,2,'No replacement after a combat kill');
 const fitter=byJob(resumed,'salvage-fitter');
 assert(game.distance(fitter,resumed.player)<140,'Fitter descends the west stairs');
 fitter.hp-=30;
 game.stepYardResponse(resumed,false);
 assert.equal(resumed.enemies.length,0);
 const returned=game.yardResidentsForWorld(resumed);
 assert.equal(returned.length,4);
 assert.equal(game.distance(returned.find(r=>r.id==='salvage-fitter'),fitter),0,'Disengage without teleporting');
 const quiet=reload(resumed);
 for(let i=0;i<60*35;i++)step(quiet,false);
 const fitterHome=game.yardResidentsForWorld(quiet).find(r=>r.id==='salvage-fitter');
 assert(game.distance(fitterHome,workers[1])<300,'Fitter returns to its shift');
 game.stepYardResponse(quiet,true);
 assert.equal(quiet.enemies.length,2,'The fallen patrol stays down on reload');
 assert.equal(byJob(quiet,'salvage-fitter').hp,fitter.hp,'Breaking sight does not heal the crew');
 game.stepYardResponse(quiet,false);
 quiet.round++;
 assert.equal(game.yardResidentsForWorld(quiet).length,5,'The next day restores the full shift');

 // Exercise the scanner and real play loop independently of the forced-alarm
 // combat checks above. Keep the survivor still during the timed alarm checks.
 const live=game.createCampPlaySession(layout,game.yardPoint(630,840),'survival');
 game.setPlayTestTool(live,'invincible',true);
 const tick=()=>game.stepCampPlaySession(live,{x:0,y:0},false,false);
 const place=(u,v)=>{
  const p=game.yardPoint(u,v);
  assert(!game.worldBlocked(live,p.x,p.y,19),'Clear ground at '+u+', '+v);
  Object.assign(live.player,p);
 };
 const origin=game.yardPoint(game.watchPosts[0].u,game.watchPosts[0].v);
 const bearing=()=>Math.atan2(live.player.y-origin.y,live.player.x-origin.x);
 const range=()=>game.distance(live.player,origin)/game.yardUnit;
 const close=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' should equal '+b);
 const revolution=Math.round(game.sweepSeconds/game.STEP);
 // Check every rendered bearing, not just the four axial views. The full
 // width of the cyan sector must clear the stair sides and factory walls.
 for(const [index,post] of game.watchPosts.entries()){
  let shortest=Infinity;
  for(let i=0;i<revolution;i++){
   const w={...live,tick:i},beam=game.watchBeam(w,index);
   shortest=Math.min(shortest,beam.distance);
   for(let j=-10;j<=10;j++)assert(beam.distance<=game.scanDistance(beam.angle+j/10*game.scanHalfAngle,index)+1e-6);
  }
  assert(shortest>75,'No cramped sweep against a wall');
  close(game.scanHeading({...live,tick:revolution},index),post.phase+post.direction*2*Math.PI);
 }
 const samples=[[424,796],[324,861],[224,796],[324,734]];
 for(const [i,[u,v]] of samples.entries()){
  place(u,v);
  const sample={...live,tick:Math.round(revolution*i/4)};
  close(game.scanHeading(sample),i*Math.PI/2);
  assert(!game.stepYardScan({...sample,tick:sample.tick+revolution/2}),'No spot facing away');
  assert(game.stepYardScan(sample),'Spot the survivor in quadrant '+i);
  const beam=game.watchBeam(sample);
  assert(beam.locked);
  close(beam.x,u);close(beam.y,v);
 }
 place(630,840);
 assert(range()>game.scanReach);
 for(let i=0;i<revolution;i++)tick();
 close(game.scanHeading(live),2*Math.PI);
 assert(!live.yardScan&&!live.enemies.length,'Full sweep cannot reach beyond its range');
 // Salvage frontage hidden behind the retaining wall.
 place(278,530);
 assert(range()<game.scanReach&&range()>game.scanDistance(bearing()));
 for(let i=0;i<revolution;i++)tick();
 assert(!live.yardScan&&!live.enemies.length,'No lock through masonry');
 place(424,796);
 assert(game.gameplayImageSources(live)['walker3-down'],'The nearest combat sprites warm before the alarm');
 tick();
 assert(live.yardScan.locked&&live.enemies.length===3,'Scan activates the crew on the same tick');
 assert(game.patchGameplayImages(live)['skitter-down'],'Native requests combat Skitter art on alarm');
 const firstLock=live.yardScan.since;
 const firstIds=live.enemies.map(e=>e.id);
 place(324,734);
 tick();
 close(live.yardScan.angle,bearing());
 close(live.yardScan.distance,range());
 const lastPoint={...live.yardScan},lastBeam=game.watchBeam(live);
 place(278,530);
 for(let i=0;i<60;i++)tick();
 assert.deepEqual(live.yardScan,lastPoint,'Hold the last point while hidden');
 close(game.watchBeam(live).x,lastBeam.x);close(game.watchBeam(live).y,lastBeam.y);
 const restored=reload(live);
 assert.deepEqual(restored.yardScan,lastPoint,'Continue preserves the remaining search time');
 game.stepCampPlaySession(restored,{x:0,y:0},false,false);
 assert.deepEqual(restored.enemies.map(e=>e.id),firstIds);
 place(287,766);
 tick();
 assert.equal(live.yardScan.since,firstLock);
 assert.equal(live.yardScan.lastSeen,live.tick);
 assert.deepEqual(live.enemies.map(e=>e.id),firstIds,'Reacquiring extends one pursuit');
 const lastBearing=bearing();
 close(live.yardScan.angle,lastBearing);
 place(630,840);
 assert.equal(game.alarmMemory,8);
 for(let i=1;i<8/game.STEP;i++)tick();
 assert(live.yardScan.locked&&live.enemies.length===3,'Alarm holds through its final tick');
 tick();
 assert(!live.yardScan.locked&&!live.enemies.length,'Alarm releases at exactly eight seconds');
 close(game.scanHeading(live),lastBearing);
 tick();
 close(game.scanHeading(live),lastBearing+2*Math.PI/revolution);
 place(287,766);
 tick();
 assert(live.yardScan.locked&&live.yardScan.since>firstLock&&live.enemies.length===3,'Second sighting starts a new alarm');
 // Move from one sightline to the next during the eight-second pursuit.
 const responding=live.enemies.map(e=>e.id);
 place(687,448);
 for(let i=0;i<revolution&&!live.middleScan?.locked;i++)tick();
 assert(live.middleScan?.locked&&live.yardScan.locked,'The second tower takes contact while the first remembers');
 assert.deepEqual(live.enemies.map(e=>e.id),responding,'One alarm calls one crew');
 const continued=reload(live);
 assert.deepEqual(continued.middleScan,live.middleScan);
 const signal=game.watchBeam(continued,1);
 close(signal.x,687);close(signal.y,448);
 for(let i=0;i<8/game.STEP;i++)tick();
 assert(!live.yardScan.locked&&live.middleScan.locked,'The west tower resumes while the second stays on target');
 assert.deepEqual(live.enemies.map(e=>e.id),responding);
 const door=game.scenePortals(live).find(portal=>portal.destination.sceneId==='robot-yard-dispatch-office');
 const travel=new game.SceneTravel(live,resources);
 const centre=door.area.reduce((p,[x,y])=>({x:p.x+x/door.area.length,y:p.y+y/door.area.length}),{x:0,y:0});
 Object.assign(live.player,centre);
 for(let i=0;i<90;i++)travel.tick(game.STEP);
 assert.equal(travel.current.scene?.id,door.destination.sceneId);
 assert(!live.yardScan&&!live.middleScan&&!live.enemies.length,'Entering a room ends the outdoor pursuit');
 assert.equal(game.yardResidentsForWorld(live).length,5);
 assert(!game.stepYardScan(travel.current)&&!travel.current.yardScan,'No scanner indoors');
 travel.dispose();
 console.log('360° sweep, cover, alarm timing, pursuit, combat, travel and save resumption passed.');
}finally{rmSync(temp,{recursive:true,force:true})}
