import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'depot-encounter-'));
try{
 const modules=['depot-layout','play-interaction','studio-play','studio-combat','enemy-types','survival-engine','run-save','scene-travel','imported-art','patch-quest','patch-journal','patch-map','gameplay-artwork','world-scenes','wildlife-population'];
 const bundle=path.join(temp,'encounter.cjs');
 await build({stdin:{contents:modules.map(name=>"export * from './src/"+name+"';").concat("export * from './native/run-save-store';").join('\n'),resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:bundle,logLevel:'error'});
 const m=createRequire(import.meta.url)(bundle),snapshot=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json','utf8'));
 m.installImportedArt(snapshot.records);
 const w=m.createCampPlaySession(snapshot.layout,undefined,'survival');
 const tick=(n=1)=>{for(let i=0;i<n;i++){w.tick++;m.stepCombatEnemies(w)}};
 const place=p=>Object.assign(w.player,{x:p.x,y:p.y});
 const save=()=>m.encodeRun(new m.SceneTravel(w,{pin(){},ready(){return false},prepare:async()=>{}}));
 // Check both fresh and continued expeditions, including the respawn timer
 // in an old run whose resident wolf has already been harvested.
 const retired='wolf-2:0';
 const wolfIds=world=>world.animals.filter(a=>a.predator?.kind==='wolf').map(a=>a.id);
 const otherWolves=wolfIds(w);
 assert(otherWolves.length>0&&!w.ecology.slots.some(s=>s.id===retired));
 for(const point of [...m.DEPOT_PATHS.main,...m.DEPOT_PATHS.scrap,...m.DEPOT_PATHS.service,m.DEPOT_POINTS.cabinet]){
  assert(w.animals.filter(a=>a.predator?.kind==='wolf').every(a=>m.distance(a,point)>1800),'No natural wolf lives near this depot route');
 }
 for(const alive of [true,false]){
  const legacy=JSON.parse(save());
  const camp=legacy.worlds.find(([scene])=>scene===m.CAMP_SCENE_ID)[1];
  const oldWolf=structuredClone(camp.animals.find(a=>a.predator?.kind==='wolf'));
  oldWolf.id=camp.serial++;
  oldWolf.wildlife={slot:retired,group:'wolf-2'};
  Object.assign(oldWolf,m.DEPOT_POINTS.mainGate);
  if(alive)camp.animals.push(oldWolf);
  camp.ecology.slots.push({id:retired,group:'wolf-2',species:'wolf',home:{x:9000,y:-3000},entityId:oldWolf.id,...(alive?{}:{missingAt:0})});
  const loaded=m.decodeRun(JSON.stringify(legacy)).worlds.find(([scene])=>scene===m.CAMP_SCENE_ID)[1];
  assert.deepEqual(wolfIds(loaded),otherWolves,'Only the retired resident is removed from the saved population');
  assert(!loaded.ecology.slots.some(s=>s.id===retired));
  loaded.tick+=(m.WILDLIFE_RETURN_SECONDS.wolf+1)*60;
  m.stepWildlife(loaded);
  assert(!loaded.animals.some(a=>a.wildlife?.slot===retired),'The depot wolf does not return after the respawn cooldown');
 }
 // Touring the former quest locations never activates old guards or actions.
 Object.assign(w.patchQuest,{discovered:true,diagnosed:true,scannerLoaned:true});
 for(const spot of [m.DEPOT_POINTS.workshopDoor,m.DEPOT_POINTS.chargingYard,m.DEPOT_POINTS.yardkeeper,m.DEPOT_POINTS.cabinetApproach,m.DEPOT_POINTS.receiverApproach]){
  place(spot);tick(12);
  assert(!w.enemies.some(enemy=>enemy.depot),'No depot patrol or boss can spawn');
  const action=m.playInteraction(w);
  assert(!action||!/^depot-|^patch:(bay|cabinet|receivers)/.test(action.key));
 }
 assert(!w.depotRaid);
 assert.match(m.patchMapLead(w).label,/cable-hauler/);
 // A previous save can contain both a streamed guard and an unrelated walker.
 const snapshotWithGuard=JSON.parse(save());
 const home=snapshotWithGuard.worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
 home.waypoint={...m.DEPOT_POINTS.mainGate,sceneId:m.CAMP_SCENE_ID};
 home.depotRaid={bayActive:true,defeated:[]};
 const resident={id:home.serial++,kind:'scrap-walker',hp:20,maxHp:100,x:w.player.x,y:w.player.y,path:[],motion:{},repathAt:0,attackAt:0};
 home.enemies.push({...resident,depot:'outer-west'},{...resident,id:home.serial++});
 const regularId=home.enemies.at(-1).id;
 const continued=m.decodeRun(JSON.stringify(snapshotWithGuard)).worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
 const lead=m.patchMapLead(continued);
 assert.deepEqual(continued.waypoint,{sceneId:m.CAMP_SCENE_ID,x:lead.x,y:lead.y});
 assert(!continued.enemies.some(e=>e.depot));
 assert(continued.enemies.some(e=>e.id===regularId&&e.hp===20));
 for(let n=0;n<60;n++){continued.tick++;m.stepCombatEnemies(continued)}
 assert(!continued.enemies.some(e=>e.depot));
 console.log('Verified encounter retirement, legacy guard removal, preserved unrelated enemies and wildlife, and no obsolete yard actions.');
}finally{fs.rmSync(temp,{recursive:true,force:true})}
