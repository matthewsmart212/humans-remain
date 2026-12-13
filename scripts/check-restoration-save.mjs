import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'restoration-save-'));
try{
 const modules=['studio-play','scene-travel','run-save','world-scenes','survival-engine','imported-art','authored-world','robot-yard-rooms','patch-quest','enemy-types'];
 const outfile=path.join(temp,'model.cjs');
 const contents=modules.map(name=>"export * from './src/"+name+"';").concat("export * from './native/run-save-store';").join('\n');
 await build({stdin:{contents,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile,logLevel:'error'});
 const m=createRequire(import.meta.url)(outfile),snapshot=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json','utf8'));
 m.installImportedArt(snapshot.records);
 const id=m.RESTORATION_HALL_ID,xy=({x,y})=>({x,y});
 const hall=save=>save.worlds.find(([key])=>key===id)[1];
 const keeper=w=>w.enemies.find(e=>e.depot==='yardkeeper');
 for(const width of [1792,2544]){
  const camp=m.createCampPlaySession(m.prepareAuthoredWorld(snapshot.layout),undefined,'survival');
  Object.assign(m.ensurePatchQuest(camp),{discovered:true,diagnosed:true,scannerLoaned:true});
  const travel=new m.SceneTravel(camp,{pin(){},ready:()=>true,prepare:async()=>{}});
  const [a,,b]=m.scenePortals(camp).find(p=>p.destination.sceneId===id).area;
  function enter(){
   Object.assign(travel.current.player,{x:(a[0]+b[0])/2,y:(a[1]+b[1])/2});
   for(let i=0;i<100;i++)travel.tick(m.STEP);
   assert.equal(travel.current.scene?.id,id);
  }
  enter();
  // Recreate each legacy Hall from its 1536-pixel painting coordinates.
  const room=travel.current,old=(x,y)=>({x:x*width/1536,y:y*width/1536});
  room.layout.spawn=old(768,804);
  Object.assign(room.player,old(654,779),{hp:78});
  Object.assign(keeper(room),old(768,width===1792?633:650),{hp:155});
  room.waypoint={sceneId:id,...old(768,542)};
  room.loot.push({id:room.serial++, ...old(768,804),amount:3,kind:'wood'});
  const memory=new Map(),native=new m.NativeRunSaveStore({getItem:async k=>memory.get(k)??null,setItem:async(k,v)=>memory.set(k,v)});
  async function roundTrip(){
   await native.save(native.prepare(travel));
   assert.equal(native.error,'');
   return [m.decodeRun(m.encodeRun(travel)),await native.load()];
  }
  // A previously visited, inactive Hall must also migrate before re-entry.
  const legacy=JSON.parse(m.encodeRun(travel)),inside=await roundTrip();
  const home=xy(travel.returnToCamp().player),outside=await roundTrip();
  for(const decoded of [...inside,...outside]){
   const indoors=inside.includes(decoded);
   assert.equal(decoded.currentId,indoors?id:m.CAMP_SCENE_ID);
   assert.deepEqual(decoded.route,indoors?legacy.route:[]);
   const projected=hall(decoded),door=projected.scene.spawns.door;
   assert.deepEqual(projected.layout.spawn,xy(door));
   assert(projected.player.x<door.x&&projected.player.y<door.y);
   assert(!m.worldBlocked(projected,projected.player.x,projected.player.y,19));
   assert.deepEqual(xy(projected.waypoint),xy(m.hallBench));
   assert.deepEqual(xy(projected.loot.at(-1)),xy(door));
   assert.equal(projected.loot.at(-1).amount,3);
   await travel.restore(decoded);
   if(!indoors){
    assert.deepEqual(xy(travel.current.player),home);
    enter();
   }
   const w=travel.current,guard=keeper(w);
   assert.equal(w.player.hp,78);
   assert.equal(guard.id,keeper(room).id);
   assert.equal(guard.hp,155);
   assert(guard.y>m.hallBench.y&&guard.y<w.player.y);
   assert(!m.worldBlocked(w,guard.x,guard.y,m.combatEnemyBody(guard.kind)));
   assert.deepEqual(w.patchQuest.position,camp.patchQuest.position);
   const again=hall(m.decodeRun(m.encodeRun(travel)));
   assert.deepEqual(xy(again.player),xy(w.player));
   assert.deepEqual(xy(keeper(again)),xy(guard));
   assert.deepEqual(again.loot,w.loot);
  }
  await native.save(native.prepare(travel));
  const reopened=hall(await native.load());
  assert.deepEqual(xy(reopened.player),xy(travel.current.player));
  assert.deepEqual(xy(keeper(reopened)),xy(keeper(travel.current)));

  // The old left counter overlaps a stair rail. Keep a manual pin and a
  // dropped stack reachable, and preserve the machinist's shift.
  const previous=hall(legacy),rail=old(455,554);
  Object.assign(previous.player,rail);
  Object.assign(previous.loot.at(-1),rail);
  Object.assign(previous.waypoint,rail);
  previous.yardResidents=[{id:'hall-machinist',kind:'scrap-walker',...old(666,594),direction:'up',moving:false,walkDistance:10,next:1,activity:'work',activityTime:0,remaining:1,duty:'hammer'}];
  const fixed=hall(m.decodeRun(JSON.stringify(legacy)));
  assert(!m.worldBlocked(fixed,fixed.player.x,fixed.player.y,19));
  assert(fixed.player.x<m.hallBench.x);
  assert.deepEqual(xy(fixed.waypoint),xy(fixed.player));
  assert.deepEqual(xy(fixed.loot.at(-1)),xy(fixed.player));
  assert.equal(fixed.yardResidents[0].walkDistance,10);
  assert(fixed.yardResidents[0].y>m.hallBench.y);

  // A saved victory at the old threshold must neither respawn the guard
  // nor put the survivor inside the new exit trigger.
  Object.assign(previous.player,old(768,878));
  previous.enemies=previous.enemies.filter(e=>e.depot!=='yardkeeper');
  for(const [,world] of legacy.worlds)world.depotRaid={bayActive:true,defeated:['yardkeeper']};
  await travel.restore(m.decodeRun(JSON.stringify(legacy)));
  const cleared=travel.current;
  assert.equal(keeper(cleared),undefined);
  assert(cleared.depotRaid.defeated.includes('yardkeeper'));
  assert(cleared.player.y>cleared.scene.spawns.door.y);
  assert(cleared.player.y<Math.min(...cleared.scene.portals[0].area.map(([,y])=>y)));
  travel.dispose();
 }
 console.log('Restoration Hall saves passed for both previous layouts on web and native, indoors and outdoors.');
}finally{fs.rmSync(temp,{recursive:true,force:true})}
