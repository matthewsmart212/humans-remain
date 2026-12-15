import {collectStarterTools, establishBuilding, reachCampLevel, supply, visitHQ} from './fixtures/camp-progression.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {build} from 'esbuild';import {createRequire} from 'node:module';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'first-expedition-'));
try{
 await build({stdin:{contents:`export * from './src/camp-levels';export * from './src/camp-restoration';export * from './src/loot-chest';export * from './src/studio-play';export * from './src/studio-combat';export * from './src/survival-engine';export * from './src/survival-cycle';export * from './src/run-progression';export * from './src/headquarters-plans';export * from './src/camp-siege';export * from './src/run-save';export * from './src/scene-travel';export * from './src/world-scenes';export * from './src/world-layout';export * from './src/imported-art';export * from './src/authored-world';export * from './src/camp-furnace';export * from './src/camp-smithy';export * from './src/expedition-inventory';export * from './src/player-gear';export * from './src/rock-mining';export * from './src/tree-chopping';export * from './src/field-kit';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:path.join(tmp,'model.cjs'),logLevel:'error'});
 const m=createRequire(import.meta.url)(path.join(tmp,'model.cjs')),snapshot=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json'));m.installImportedArt(snapshot.records);
 const layout=m.prepareAuthoredWorld(snapshot.layout),before=JSON.stringify(layout),make=()=>m.createCampPlaySession(layout,undefined,'survival');
 const resources={pin(){},prepare:async()=>{},ready:()=>true},at=(w,p)=>{w.stationPanel=undefined;w.player.hurtUntil=0;w.attackUntil=0;Object.assign(w.player,p)},tick=w=>{w.tick++;m.stepSurvivalCycle(w,m.STEP);m.stepCampSiege(w);m.stepCombatEnemies(w)},checks=[];
 let w=make();const controller=new m.FieldKitController();
 assert(Object.values(w.gear.bag).every(n=>n===0));collectStarterTools(m,w);
 assert.equal(w.gear.bag.woodenAxe,1);assert.equal(w.gear.bag.woodenPickaxe,1);assert.equal(w.gear.bag.woodenSpear,0);assert.equal(Object.values(w.gear.bag).reduce((a,b)=>a+b),3);assert.equal(Object.values(m.gear(w).chest).reduce((a,b)=>a+b),0);assert.equal(m.itemCount(w,'beans'),0);assert.equal(m.itemCount(w,'berries'),0);assert(m.INVENTORY_KINDS.every(id=>m.storedCount(w,id)===0));assert.equal(JSON.stringify(layout),before);
 assert(!m.createCampPlaySession(layout).progression,'Sandbox stays separate');checks.push('Fresh survival kit, empty camp stores, isolated sandbox and authored draft');
 // One real mined node and one real felled tree survive serialization with their drops.
 w.stationPanel=undefined;w.player.equipped='woodenPickaxe';let mined;
 for(const rock of layout.items.filter(p=>m.MINEABLE_ROCKS.has(p.assetId)&&!m.MINEABLE_ROCKS.get(p.assetId).metalOnly)){
  for(let i=0;i<24;i++){const a=i*Math.PI/12,p={x:rock.x+Math.cos(a)*165,y:rock.y+Math.sin(a)*165};if(m.worldBlocked(w,p.x,p.y,19))continue;at(w,p);const target=m.nearbyMineableRock(w);if(target?.placement.id!==rock.id)continue;const angle=Math.atan2(target.point.y-p.y,target.point.x-p.x);for(let hit=0;hit<12&&w.rockMining?.[rock.id]?.hp!==0;hit++){m.mineRock(w,angle);w.tick+=60}if(w.rockMining?.[rock.id]?.hp===0){mined=rock;break}}
  if(mined)break;
 }
 assert(mined&&w.minedRockColliders.size,'Starting wooden pickaxe yields stone');assert(w.loot.some(l=>l.sourceRockId===mined.id));at(w,layout.spawn);
 const bench=m.headquartersBench(w),furnace=m.furnaces(w.layout)[0],smithy=m.smithies(w.layout)[0];assert(bench&&furnace&&smithy);
 for(const target of [m.headquartersDock(bench),m.furnaceDock(furnace),m.smithyDock(smithy),w.progression.camp]){const route=m.pathTo(w.player,target,w,10000,23);assert(route.length&&m.distance(route.at(-1),target)<145,'Reachable authored objective: '+JSON.stringify(target))}
 visitHQ(m,w);
 assert.equal(controller.sample(w).stationPanel,'headquarters');
 assert(!w.waypoint);
 establishBuilding(m,w,'headquarters');
 assert(!m.learnBlueprint(w,'metalworking'));
 assert(!m.recipeUnlocked(w,'woodenPickaxe'));
 reachCampLevel(m,w,3);
 establishBuilding(m,w,'workshop');
 at(w,m.smithyDock(smithy));
 assert(m.openSmithy(w,smithy.id));
 supply(m,w,{pallets:3});
 assert(m.craftSmithyGear(w,'woodenPickaxe'));
 assert(!m.craftSmithyGear(w,'metalPickaxe'));
 const furnaceSite=m.campRepairSite(w,'furnace');
 at(w,{x:furnaceSite.x,y:furnaceSite.y});
 w.player.equipped='repairHammer';
 supply(m,w,m.CAMP_REPAIRS.furnace.cost);
 m.setItemCount(w,'scrap',3);
 assert(!m.restoreFurnace(w));
 assert.equal(m.itemCount(w,'pallets'),4,'Failed repair is atomic');
 m.setItemCount(w,'scrap',4);
 assert(m.restoreFurnace(w));
 assert(!m.restoreFurnace(w));
 assert.equal(m.itemCount(w,'pallets'),0);
 assert.equal(m.itemCount(w,'stone'),0);
 assert.equal(m.itemCount(w,'scrap'),0);
 assert.equal(w.waypoint,undefined);
 assert(m.openFurnace(w,furnace.id));
 checks.push('Starter tools unlock gathering; working water, food, storage and garden precede the workshop and furnace');
 m.setStoredCount(w,'pallets',3);m.setStoredCount(w,'scrap',6);assert(m.addFurnaceLog(w));assert(m.queueSmelt(w,'scrap'));w.tick+=300;m.stepFurnaces(w);const smeltRecordedTick=w.tick,remaining=m.furnaceState(w,furnace.id).queue[0].remaining;assert.equal(remaining,11);
 let felled;w.player.equipped='woodenAxe';
 for(const tree of layout.items.filter(p=>m.TREE_ART.has(p.assetId))){for(let i=0;i<12;i++){const a=i*Math.PI/6,p={x:tree.x+Math.cos(a)*90,y:tree.y+Math.sin(a)*90};if(m.worldBlocked(w,p.x,p.y,19))continue;at(w,p);if(m.chopTree(w,Math.atan2(tree.y-p.y,tree.x-p.x),125,Math.PI*.4,1000,(a,b)=>m.lineClear(a,b,w))&&w.treeChops?.[tree.id]?.hp===0){felled=tree;break}}if(felled)break}
 assert(felled);assert(w.loot.some(l=>l.sourceTreeId===felled.id));
 // Reset clock to the recorded batch time: no wall-clock/offline catch-up.
 w.tick=smeltRecordedTick;const travel=new m.SceneTravel(w,resources),save=m.encodeRun(travel),decoded=m.decodeRun(save);assert(save.length<4_000_000);let restored=new m.SceneTravel(make(),resources);await restored.restore(decoded);w=restored.current;
 assert(w.progression.furnaceRestored);assert(w.minedRockColliders instanceof Set&&w.minedRockColliders.size);assert.equal(w.rockMining[mined.id].hp,0);assert.equal(w.treeChops[felled.id].hp,0);assert.equal(w.loot.filter(l=>l.sourceRockId===mined.id).length,travel.current.loot.filter(l=>l.sourceRockId===mined.id).length);assert.equal(m.furnaceState(w,furnace.id).queue[0].remaining,remaining);
 w.tick+=660;at(w,m.furnaceDock(furnace));m.openFurnace(w,furnace.id);assert.equal(m.collectIngots(w),1);assert.equal(m.collectIngots(w),0);at(w,m.smithyDock(smithy));m.openSmithy(w,smithy.id);assert(m.craftSmithyGear(w,'scrapKnife'));assert(w.progression.metalCrafted);assert.equal(w.progression.ingotsSmelted,1);m.setStoredCount(w,'ironIngot',2);m.setStoredCount(w,'pallets',2);assert(m.craftSmithyGear(w,'metalPickaxe'));assert(w.progression.craftedMetalPickaxe);checks.push('Atomic furnace restoration, real mining/chopping, mid-smelt save, no duplicate drops/ingots, earned metal weapon');
 at(w,m.headquartersDock(bench));assert(m.openHeadquarters(w));w.progression.hqHp=150;w.progression.defence=30;m.setStoredCount(w,'pallets',2);m.setStoredCount(w,'stone',1);assert(m.repairCamp(w));assert.equal(w.progression.hqHp,220);assert.equal(w.progression.defence,95);w.phase='night';m.setStoredCount(w,'pallets',99);m.setStoredCount(w,'stone',99);assert(!m.repairCamp(w),'Cannot repair during attack');w.phase='day';m.setStoredCount(w,'ironIngot',2);m.openHeadquarters(w);assert(m.blueprintLearned(w,'reinforced-camp'));assert(m.repairCamp(w,true));assert.equal(w.progression.defenceMax,220);assert(!m.repairCamp(w,true));checks.push('Daytime repair and one-time paid reinforcement');
 // Real time-of-day transitions, exact wave counts, and resume during a wave.
 w=make();w.animals=[];w.survivalEnabled=false;w.player.hurtUntil=1e9;w.progression.metalCrafted=true;
 const long=make();long.phase='night';long.phaseLeft=m.STEP;long.round=m.FIRST_CAMP_RAID_NIGHT;
 m.stepSurvivalCycle(long,m.STEP);
 assert.equal(long.round,3);assert.equal(long.phaseLeft,m.EXPEDITION_DAY_SECONDS);
 assert.equal(m.cycleStatus(long).time,'10:00');assert.equal(m.cycleStatus(long).progress,1);
 long.phaseLeft-=100;
 const resumed=m.decodeRun(m.encodeRun(new m.SceneTravel(long,resources))).worlds[0][1];
 assert.deepEqual(m.cycleStatus(resumed),m.cycleStatus(long));
 delete resumed.cycle.longDay;resumed.phaseLeft=90;
 assert.equal(m.cycleStatus(resumed).progress,.5,'Legacy clocks keep their fraction until the next dawn');
 const waveTotals=[];let reloaded=false;for(let frame=0;frame<60*(2*m.RUN_DAY_SECONDS+m.EXPEDITION_DAY_SECONDS+3*m.RUN_NIGHT_SECONDS+1)&&w.survived<3;frame++){
  tick(w);const s=w.progression.siege;if(w.phase==='night'){w.progression.hqHp=w.progression.hqMax;w.progression.defence=w.progression.defenceMax;
   if(s.spawned===2&&!reloaded){const old=w.enemies.length,tr=new m.SceneTravel(w,resources),st=m.decodeRun(m.encodeRun(tr));w=st.worlds[0][1];assert.equal(w.enemies.length,old);assert.equal(w.progression.siege.spawned,2);reloaded=true}
   waveTotals[s.night-1]=Math.max(waveTotals[s.night-1]??0,s.spawned);
   // Controlled successful defence: neutralize spawned robots, retaining real wave scheduling.
   for(const e of w.enemies){e.hp=0;e.deadAt=m.timeOf(w)}
  }
 }
 assert.deepEqual(waveTotals,[0,4,5]);assert(reloaded);assert.equal(w.survived,3);assert(w.progression.completed);assert(w.enemies.every(e=>!e.siegeNight));checks.push('Three real day/night cycles, a quiet first night and 4/5 enemies on nights two and three, mid-raid reload without restart, dawn cleanup and completion');
 // Only the scheduled camp force stands down. Simulate a manually placed hostile on the first night.
 const field=make();field.phase='night';field.player.hurtUntil=0;
 const intruder=m.spawnCombatEnemyAt(field,'scrap-walker',{x:field.player.x+30,y:field.player.y});intruder.attackAt=0;
 for(let i=0;i<180&&field.player.hp===100;i++)tick(field);
 assert(field.player.hp<100);assert.equal(field.progression.siege.spawned,0);assert.equal(intruder.siegeNight,undefined);
 // Ignore the camp: visible Walkers must actually walk into range and destroy it.
 w=make();w.animals=[];w.survivalEnabled=false;Object.assign(w.player,{x:w.progression.camp.x+2600,y:w.progression.camp.y+2600});w.round=2;w.phase='night';w.phaseLeft=60;
 for(let i=0;i<3600&&w.phase!=='over';i++)tick(w);assert.equal(w.phase,'over');assert.equal(w.progression.hqHp,0);assert.match(w.cause,/Headquarters/);checks.push('Collision-aware raid arrival, defence damage and camp defeat');
 // Enter the real bunker, save there, restore, and continue the outdoor siege.
 w=make();collectStarterTools(m,w);w.animals=[];w.survivalEnabled=false;reachCampLevel(m,w,4);establishBuilding(m,w,'bunker');const portal=m.scenePortals(w).find(p=>p.destination.sceneId==='bunker');assert(portal,'Restored bunker portal');const center=portal.area.reduce((p,[x,y])=>({x:p.x+x/portal.area.length,y:p.y+y/portal.area.length}),{x:0,y:0});at(w,center);w.stepOnMotions={[portal.animationPlacementId]:{position:99,active:true}};
 const t=new m.SceneTravel(w,resources);for(let i=0;i<40;i++)t.tick(m.STEP);assert.equal(t.current.scene?.id,'bunker');t.current.loot.push({id:t.current.serial++,x:640,y:670,kind:'scrap',amount:2});const saved=m.encodeRun(t);assert(saved);const t2=new m.SceneTravel(make(),resources);await t2.restore(m.decodeRun(saved));assert.equal(t2.current.scene.id,'bunker');assert.equal(t2.current.loot.length,1);assert.equal(t2.capture().route.length,1);
 const health=world=>JSON.stringify([world.progression.hqHp,world.progression.defence,world.progression.buildingHp]);
 const healthBefore=health(t2.current);
 // Resume a save made indoors by a previous release with its first raid already at HQ.
 const oldRaid=JSON.parse(saved);
 for(const [id,scene] of oldRaid.worlds){
  scene.phase='night';scene.phaseLeft=30;scene.progression.siege={night:1,spawned:2,nextAt:scene.tick/60+2,ended:0};
  if(id===m.CAMP_SCENE_ID){
   const table=m.headquartersDock(m.headquartersBench(scene));
   const queued=m.spawnCombatEnemyAt(scene,'scrap-walker',table);
   Object.assign(queued,{siegeNight:1,siegeBuilding:'headquarters',siegeTarget:true});
   m.spawnCombatEnemyAt(scene,'scrap-walker',{x:table.x+2000,y:table.y+2000});
  }
 }
 const continued=m.decodeRun(JSON.stringify(oldRaid));
 assert(continued.worlds.every(([,scene])=>scene.progression.siege.spawned===0));
 const outside=continued.worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
 assert.equal(outside.enemies.length,1);assert.equal(outside.enemies[0].siegeNight,undefined,'Manual encounters survive migration');
 await t2.restore(continued);
 const interiorTick=()=>{m.stepCampPlaySession(t2.current,{x:0,y:0},false,false);t2.tick(m.STEP)};
 for(let i=0;i<=30*60;i++)interiorTick();
 assert.equal(t2.current.round,2);assert.equal(t2.current.phase,'day');assert.equal(health(t2.current),healthBefore);
 assert.equal(t2.current.progression.siege.ended,1);
 // At the following nightfall the normal wave can actually reach a repaired facility.
 t2.current.phaseLeft=m.STEP;interiorTick();assert.equal(t2.current.phase,'night');assert.equal(t2.current.progression.siege.spawned,0);
 for(let i=0;i<3600&&t2.current.phase!=='over';i++)interiorTick();
 assert.notEqual(health(t2.current),healthBefore,'Night two can damage the real outdoor camp while the player is inside');
 const home=t2.returnToCamp();assert(!home.scene);assert.equal(m.campAccessLevel(home),4);checks.push('First-night indoor save retires only the previous raid, preserves camp health and off-site encounters, and resumes normal background raids on night two');
 for(const bad of ['broken','{}',JSON.stringify({...JSON.parse(save),version:99}),JSON.stringify({...JSON.parse(save),currentId:'missing'})])assert.throws(()=>m.decodeRun(bad));
 const writes=[];let release;const writer=new m.RunSaveWriter(async(_key,value)=>{if(value==='old')await new Promise(r=>release=r);writes.push(value)});writer.save('old');writer.save('new');await Promise.resolve();await Promise.resolve();release();await writer.flush();assert.deepEqual(writes,['old','new']);const denied=new m.RunSaveWriter(async()=>{throw Error('quota')});await denied.save(save);assert(denied.error);checks.push('Corrupt/unsupported saves rejected, ordered native writes and storage-failure reporting');
 const report={passed:true,checks,saveBytes:save.length,browserTested:false,physicalIPhoneTested:false};fs.mkdirSync('docs/qa/first-expedition-v1',{recursive:true});fs.writeFileSync('docs/qa/first-expedition-v1/checks.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
