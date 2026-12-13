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
 const camp=m.createCampPlaySession(m.prepareAuthoredWorld(snapshot.layout),undefined,'survival');
 Object.assign(m.ensurePatchQuest(camp),{discovered:true,diagnosed:true,scannerLoaned:true});
 const travel=new m.SceneTravel(camp,{pin(){},ready:()=>true,prepare:async()=>{}});
 const id=m.RESTORATION_HALL_ID,portal=m.scenePortals(camp).find(p=>p.destination.sceneId===id);
 const [a,,b]=portal.area;
 Object.assign(camp.player,{x:(a[0]+b[0])/2,y:(a[1]+b[1])/2});
 for(let i=0;i<40;i++)travel.tick(m.STEP);
 const room=travel.current;
 assert.equal(room.scene?.id,id);
 const scale=room.scene.width/1792;
 assert(scale>1);
 const xy=({x,y})=>({x,y});
 const hall=save=>save.worlds.find(([key])=>key===id)[1];
 const keeper=w=>w.enemies.find(e=>e.depot==='yardkeeper');
 // The old doorway and actor coordinates are in 1792-wide world units.
 room.layout.spawn={x:896,y:938};
 Object.assign(room.player,{x:780,y:911,hp:78});
 Object.assign(keeper(room),{x:896,y:738.5,hp:155});
 room.waypoint={sceneId:id,x:896,y:542*1792/1536};
 room.loot.push({id:room.serial++,x:900,y:904,amount:3,kind:'wood'});
 const old=m.encodeRun(travel),legacy=JSON.parse(old);
 const memory=new Map(),native=new m.NativeRunSaveStore({getItem:async k=>memory.get(k)??null,setItem:async(k,v)=>memory.set(k,v)});
 await native.save(native.prepare(travel));
 for(const decoded of [m.decodeRun(old),await native.load()]){
  assert.equal(decoded.currentId,id);
  assert.deepEqual(decoded.route,legacy.route);
  await travel.restore(decoded);
  const w=travel.current,guard=keeper(w);
  assert.deepEqual(w.layout.spawn,xy(w.scene.spawns.door));
  assert.deepEqual(xy(w.player),{x:780*scale,y:911*scale});
  assert.equal(w.player.hp,78);
  assert.deepEqual(xy(guard),{x:896*scale,y:738.5*scale});
  assert.equal(guard.id,keeper(room).id);
  assert.equal(guard.hp,155);
  assert(!m.worldBlocked(w,guard.x,guard.y,m.combatEnemyBody(guard.kind)));
  assert.deepEqual(xy(w.waypoint),xy(m.hallBench));
  assert.deepEqual(xy(w.loot.at(-1)),{x:900*scale,y:904*scale});
  assert.deepEqual(w.patchQuest.position,camp.patchQuest.position);
  const again=hall(m.decodeRun(m.encodeRun(travel)));
  assert.deepEqual(xy(again.player),xy(w.player));
  assert.deepEqual(xy(keeper(again)),xy(guard));
 }
 await native.save(native.prepare(travel));
 const reopened=hall(await native.load());
 assert.deepEqual(xy(reopened.player),xy(travel.current.player));
 assert.deepEqual(xy(keeper(reopened)),xy(keeper(travel.current)));
 // A blocked return must land on walkable floor and keep the resident's shift.
 const previous=hall(legacy);
 Object.assign(previous.player,{x:100,y:100});
 previous.yardResidents=[{id:'hall-machinist',kind:'scrap-walker',x:690,y:832,direction:'up',moving:false,walkDistance:10,next:1,activity:'work',activityTime:0,remaining:1,duty:'hammer'}];
 const fixed=hall(m.decodeRun(JSON.stringify(legacy)));
 assert(!m.worldBlocked(fixed,fixed.player.x,fixed.player.y,19));
 assert.deepEqual(xy(fixed.yardResidents[0]),{x:690*scale,y:832*scale});
 assert.equal(fixed.yardResidents[0].walkDistance,10);
 console.log('Restoration Hall legacy web and native saves passed.');
}finally{fs.rmSync(temp,{recursive:true,force:true})}
