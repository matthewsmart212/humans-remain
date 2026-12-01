import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'depot-encounter-'));
try{
 const modules=['depot-layout','depot-encounter','depot-raid-state','studio-play','studio-combat','enemy-types','survival-engine','run-save','scene-travel','imported-art','patch-quest','patch-journal','patch-map','gameplay-artwork','world-scenes','wildlife-population'];
 const bundle=path.join(temp,'encounter.cjs');
 await build({stdin:{contents:modules.map(name=>"export * from './src/"+name+"';").concat("export * from './native/run-save-store';").join('\n'),resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:bundle,logLevel:'error'});
 const m=createRequire(import.meta.url)(bundle),snapshot=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json','utf8'));
 m.installImportedArt(snapshot.records);
 const w=m.createCampPlaySession(snapshot.layout,undefined,'survival');
 const tick=(n=1)=>{for(let i=0;i<n;i++){w.tick++;m.stepCombatEnemies(w)}};
 const place=p=>Object.assign(w.player,{x:p.x,y:p.y});
 const save=()=>m.encodeRun(new m.SceneTravel(w,{pin(){},ready(){return false},prepare:async()=>{}}));
 const restore=()=>m.decodeRun(save()).worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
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
 const before=JSON.parse(save()),grazingCamp=before.worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
 for(const [id,x,y] of [['north-herd:0',4895,-3000],['boar-1:0',2500,-3000]]){
  const grazing=grazingCamp.ecology.slots.find(s=>s.id===id),animal=grazingCamp.animals.find(a=>a.id===grazing.entityId);
  grazing.home={x,y};Object.assign(animal,{x,y,hp:12});
 }
 const corrected=m.decodeRun(JSON.stringify(before)).worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
 for(const [id,x,y] of [['north-herd:0',1345,-2400],['boar-1:0',950,-3520]]){
  const grazing=corrected.ecology.slots.find(s=>s.id===id),animal=corrected.animals.find(a=>a.id===grazing.entityId);
  assert.deepEqual(grazing.home,{x,y});assert.equal(animal.hp,12);
  assert(m.distance(grazing.home,animal)<700,'Saved grazing animals move to viable woodland');
 }
 const slot=id=>w.enemies.find(e=>e.depot===id);
 const arrow=(e,world=w)=>{
  world.bowArrows=[{id:world.serial++,x:e.x,y:e.y,born:m.timeOf(world),angle:0,travelled:0}];m.stepBow(world);
 };
 const target=w.patchQuest;
 const quiet=w.player.hp;
 tick(24);
 assert.equal(w.depotRaid,undefined,'Distant camp never instantiates the raid');
 assert(!m.activateDepotBay(w));
 const patrol=m.DEPOT_PATROLS['outer-west'];
 place({x:patrol[0].x+570,y:patrol[0].y});tick(24);
 const guard=slot('outer-west');
 assert(guard&&guard.hp===80);
 const initial={x:guard.x,y:guard.y};tick(100);
 assert(m.distance(guard,initial)>15,'The outer patrol walks a real route before detection');
 assert.equal(w.player.hp,quiet);
 const visible=Array.from({length:8},(_,i)=>({x:guard.x+Math.cos(i*Math.PI/4)*115,y:guard.y+Math.sin(i*Math.PI/4)*115})).find(p=>!m.worldBlocked(w,p.x,p.y,19)&&m.lineClear(guard,p,w));
 assert(visible);place(visible);tick(1);
 assert(guard.depotAlert,'A visible survivor draws patrol aggro');
 arrow(guard);const hp=guard.hp;assert(hp>0&&hp<guard.maxHp);
 const live=restore().enemies.find(e=>e.depot==='outer-west');
 assert.equal(live.hp,hp,'An active guard survives a mid-fight save');
 place(w.progression.camp);tick(24);assert(!slot('outer-west'),'Patrol does not pursue a retreat to camp');
 assert.equal(restore().depotRaid.health['outer-west'],hp,'Damage is retained out of range');
 place({x:patrol[0].x+180,y:patrol[0].y});tick(24);
 assert.equal(slot('outer-west').hp,hp);
 for(let i=0;i<8&&slot('outer-west');i++)arrow(slot('outer-west'));
 assert.deepEqual(w.depotRaid.defeated,['outer-west']);
 assert(w.repairCheckpoint);
 const afterKill=w.kills;
 place(w.progression.camp);tick(24);place(initial);tick(24);
 assert(!slot('outer-west'));assert.equal(w.kills,afterKill);
 // Approach each of the three other assigned posts and check real collision/spawn positions.
 for(const id of ['outer-east','yard-west','yard-east']){
  const p=m.DEPOT_PATROLS[id][0];place({x:p.x+80,y:p.y});tick(24);
  assert(slot(id),'Guard spawns at '+id);assert(!m.worldBlocked(w,slot(id).x,slot(id).y,18));
 }
 const door=m.DEPOT_POINTS.workshopDoor,home=m.DEPOT_POINTS.yardkeeper;
 const approach={x:door.x,y:door.y+135};
 place(approach);tick(24);
 const resident=slot('yardkeeper');
 assert(resident&&m.distance(resident,home)<1,'Yardkeeper waits inside on the first approach, before any quest or scan');
 assert(!resident.depotAlert&&!target.scannerLoaned&&!w.depotRaid.bayActive);
 place({x:home.x,y:m.DEPOT_WORKSHOP.y-35});
 w.bowArrows=[{...w.player,id:w.serial++,born:m.timeOf(w),angle:Math.PI/2,travelled:0}];
 for(let i=0;i<36;i++){w.tick++;m.stepBow(w);m.stepCombatEnemies(w)}
 assert.equal(resident.hp,resident.maxHp,'Workshop walls stop shots from the yard');
 assert(!resident.depotAlert,'The keeper does not pursue through the workshop wall');
 place(approach);
 const cold=m.createCampPlaySession(snapshot.layout,approach,'survival');
 assert.equal(cold.enemies.filter(e=>e.depot==='yardkeeper').length,1,'Cold local start has its keeper before tick one');
 cold.enemies=[];
 for(let i=0;i<m.COMBAT_ENEMY_LIMIT;i++)assert(m.spawnCombatEnemyAt(cold,'scrap-walker',cold.progression.camp));
 assert(!m.spawnCombatEnemyAt(cold,'scrap-walker',cold.progression.camp));
 m.prepareDepotResident(cold,m.spawnCombatEnemyAt);m.prepareDepotResident(cold,m.spawnCombatEnemyAt);
 assert.equal(cold.enemies.filter(e=>e.depot==='yardkeeper').length,1,'A full roaming roster still admits exactly one resident');
 const firstArrival=JSON.parse(save()),oldCamp=firstArrival.worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
 oldCamp.enemies=oldCamp.enemies.filter(e=>e.depot!=='yardkeeper');oldCamp.tick++;
 const resumed=m.decodeRun(JSON.stringify(firstArrival)).worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
 const early=resumed.enemies.find(e=>e.depot==='yardkeeper');assert(early,'Old unpowered workshop save has a keeper on its first frame');
 Object.assign(resumed.player,m.DEPOT_POINTS.scanner);
 arrow(early,resumed);assert(early.hp>0&&early.hp<early.maxHp);
 const midFight=JSON.parse(m.encodeRun(new m.SceneTravel(resumed,{pin(){},ready(){return false},prepare:async()=>{}})));
 const savedResident=midFight.worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1].enemies.find(e=>e.depot==='yardkeeper');
 // Simulate an older floor registration that leaves the resident in the new wall.
 savedResident.y=m.DEPOT_WORKSHOP.y-150;
 const relocated=m.decodeRun(JSON.stringify(midFight)).worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
 const keepers=relocated.enemies.filter(e=>e.depot==='yardkeeper');
 assert.equal(keepers.length,1);assert.equal(keepers[0].id,early.id);assert.equal(keepers[0].hp,early.hp);
 assert(m.inDepotWorkshop(keepers[0])&&!m.worldBlocked(relocated,keepers[0].x,keepers[0].y,32),'An older active guardian retains its wounds on clear ground in the new room');
 for(let i=0;i<24&&!m.yardkeeperDefeated(resumed);i++)arrow(early,resumed);
 assert(m.yardkeeperDefeated(resumed)&&!resumed.depotRaid.bayActive,'The keeper can be defeated before the scanner and switch');
 const savedEarly=m.encodeRun(new m.SceneTravel(resumed,{pin(){},ready(){return false},prepare:async()=>{}}));
 const victorious=m.decodeRun(savedEarly).worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
 assert(!victorious.enemies.some(e=>e.depot==='yardkeeper'));
 Object.assign(victorious.patchQuest,{discovered:true,diagnosed:true,scannerLoaned:true});
 assert.equal(m.patchJournal(victorious).stage,'depot','An early win still points the survivor to the scanner');
 victorious.patchQuest.depotCabinetScanned=true;
 assert.equal(m.patchJournal(victorious).stage,'bay');
 assert.equal(m.patchMapLead(victorious).label,'Repair bay switch');
 Object.assign(victorious.player,m.DEPOT_POINTS.cabinetApproach);assert(!m.claimPatchServo(victorious));
 Object.assign(victorious.player,m.DEPOT_POINTS.scanner);assert(m.activateDepotBay(victorious));
 Object.assign(victorious.player,m.DEPOT_POINTS.cabinetApproach);assert(m.claimPatchServo(victorious),'An early victory, scan and power together release the drive');
 oldCamp.patchQuest.servoClaimed=true;oldCamp.patchQuest.discovered=true;oldCamp.patchQuest.diagnosed=true;
 const oldWin=m.decodeRun(JSON.stringify(firstArrival)).worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
 for(let i=0;i<50;i++){oldWin.tick++;m.stepCombatEnemies(oldWin)}
 assert(!oldWin.enemies.some(e=>e.depot==='yardkeeper'),'A legacy W-6 recovery never respawns a boss');
 place(m.DEPOT_POINTS.scanner);tick(1);
 assert(resident.depotAlert,'The real keeper engages on entering an unpowered bay');
 Object.assign(target,{discovered:true,diagnosed:true,scannerLoaned:true});
 assert(!m.activateDepotBay(w),'Scanner must identify the cabinet before bringing up the bay');
 target.depotCabinetScanned=true;
 assert(m.activateDepotBay(w));assert(!m.activateDepotBay(w));tick(24);
 const boss=slot('yardkeeper');assert.equal(boss.id,resident.id,'The switch preserves the existing resident');
 assert(boss?.hp===320&&w.enemies.filter(e=>e.depot==='yardkeeper').length===1);
 assert(!m.yardkeeperDefeated(w));assert(!m.claimPatchServo(w));
 // Wait at striking distance, then walk across the locked press arc.
 const below={x:boss.x,y:boss.y+85};place(below);boss.attackAt=0;tick();
 assert.equal(boss.brute.phase,'melee-windup');const angle=boss.brute.angle;
 tick(20);assert.equal(w.player.hp,100);place({x:boss.x,y:boss.y-85});
 tick(43);assert.equal(boss.brute.angle,angle);assert.equal(w.player.hp,100,'First press cannot track a sidestep');
 let budget=300;
 while(boss.brute.phase!=='melee-windup'&&budget-->0)tick();
 assert(budget>0);tick(62);
 assert.equal(w.player.hp,100-m.YARDKEEPER_PRESS.damage,'Standing inside the stripe takes one press');
 const damagedHp=w.player.hp;tick(12);assert.equal(w.player.hp,damagedHp);
 budget=300;
 while(boss.brute.phase!=='melee-windup'&&budget-->0)tick();
 assert(budget>0);tick(52);
 assert(m.dodgePlayer(w,{x:1,y:0}));
 tick(10);assert.equal(w.player.hp,damagedHp,'Dodge invulnerability avoids the actual press contact');
 assert(w.combatStats.evades>0);
 w.dodge=undefined;
 place(m.DEPOT_POINTS.mainGate);tick(24);
 assert.equal(w.depotRaid.bayActive,true,'Retreat does not reset the bay');
 place(m.DEPOT_POINTS.scanner);tick(24);
 const keeper=slot('yardkeeper');assert(keeper);
 let shots=24;while(slot('yardkeeper')&&shots-->0)arrow(keeper);
 assert(m.yardkeeperDefeated(w));assert.equal(restore().depotRaid.defeated.filter(id=>id==='yardkeeper').length,1);
 place(m.DEPOT_POINTS.cabinetApproach);
 assert(m.claimPatchServo(w));assert(!m.claimPatchServo(w),'Guaranteed cabinet only grants one W-6');
 const continued=restore();assert(continued.patchQuest.servoClaimed);assert(m.yardkeeperDefeated(continued));
 const memory=new Map(),store=new m.NativeRunSaveStore({async getItem(key){return memory.get(key)??null},async setItem(key,value){memory.set(key,value)}});
 const nativeTravel=new m.SceneTravel(w,{pin(){},ready(){return false},prepare:async()=>{}});
 await store.save(store.prepare(nativeTravel));
 const native=(await store.load()).worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
 assert.deepEqual(native.depotRaid,w.depotRaid,'Native compact save retains every defeated patrol');
 assert(native.patchQuest.servoClaimed);
 assert(m.validDepotRaid({bayActive:false,defeated:['yardkeeper']}));
 assert(!m.validDepotRaid({bayActive:true,defeated:['yard-west','yard-west']}));
 console.log('Depot encounter passed: resident on first approach and resume, blocked wall shot, defeat before or after power, four guards, patrol/aggro, retreat, press/dodge, guaranteed W-6, save round trips.');
}finally{fs.rmSync(temp,{recursive:true,force:true})}
