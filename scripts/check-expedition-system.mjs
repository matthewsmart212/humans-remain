import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
const require=createRequire(import.meta.url),temp=fs.mkdtempSync(path.join(os.tmpdir(),'expedition-'));
try{
 await build({stdin:{contents:`export * from './src/survival-engine';export * from './src/expedition-inventory';export * from './src/camp-kitchen';export * from './src/camp-storage';export * from './src/camp-station-view';export * from './src/station-access';export * from './src/studio-play';export * from './src/field-kit';export * from './src/backpack';export * from './src/quick-items';export * from './src/food-items';export * from './src/wildlife-population';export * from './src/wildlife-pack';export * from './src/camp-predators';export * from './src/camp-chickens';export * from './src/world-layout';export * from './src/run-progression';export * from './src/chest-inventory';export * from './src/cooked-food-drop';export * from './src/imported-art';export * from './src/scene-travel';export {stationFront} from './src/camp-stations';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:path.join(temp,'game.cjs')});
 const m=require(path.join(temp,'game.cjs')),snapshot=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json'));m.installImportedArt(snapshot.records);
 const make=()=>{const w=m.createCampPlaySession(snapshot.layout);w.loot=[];w.enemies=[];return w};
 // Use an explicit single-axe loadout for the weight and movement comparisons.
 const empty=()=>{const w=m.createCampPlaySession({...m.emptyLayout(),spawn:{x:1500,y:1500}},undefined,'survival');w.loot=[];w.animals=[];w.gear.bag.axe=1;return w};
 const close=(a,b,message)=>assert(Math.abs(a-b)<1e-6,`${message}: ${a} / ${b}`);
 const advanceKitchen=(w,seconds)=>{w.tick+=Math.round(seconds*60);m.stepKitchen(w)};
 const atFire=w=>Object.assign(w.player,m.stationFront(w.camp,'hearth',w.layout));
 const pickUpMeals=(w,kinds)=>{
  assert.deepEqual(w.loot.map(l=>l.kind),kinds);
  assert.equal(m.collectFood(w),0,'No duplicate serving from the retired rack');
  advanceKitchen(w,m.COOKED_FOOD_HOP_SECONDS+m.STEP);
  for(const {x,y} of [...w.loot]){
   assert(!m.worldBlocked(w,x,y),'Finished food lands on walkable ground');
   Object.assign(w.player,{x,y});assert(m.pickup(w));
  }
  assert.equal(w.loot.length,0);
  atFire(w);
 };
 const original=JSON.stringify(snapshot.layout),authored=make();
 assert.equal(authored.animals.length,69);assert.equal(authored.ecology.slots.length,69);assert(!m.seedWildlife(authored));
 const counts={chicken:0,rabbit:0,deer:0,boar:0,wolf:0};for(const a of authored.animals){counts[a.predator?.kind||(a.deer?'deer':a.rabbit?'rabbit':'chicken')]++;assert(!m.worldBlocked(authored,a.x,a.y,28),'Spawn must be collision clear');if(a.predator)assert(Math.hypot(a.x-authored.player.x,a.y-authored.player.y)>650)}
 assert.deepEqual(counts,{chicken:20,rabbit:21,deer:12,boar:7,wolf:9});
 const range={x:Math.max(...authored.animals.map(a=>a.x))-Math.min(...authored.animals.map(a=>a.x)),y:Math.max(...authored.animals.map(a=>a.y))-Math.min(...authored.animals.map(a=>a.y))};assert(range.x>14000&&range.y>14000,'Habitats cover the wider map');
 for(let i=0;i<600;i++)m.stepCampPlaySession(authored,{x:0,y:0},false,false);assert.equal(authored.player.hp,100,'Camp spawn is safe');close(authored.camp.hearth.fuel,170,'Actual play loop burns firewood');assert.equal(JSON.stringify(snapshot.layout),original);
 const inventory=empty();close(m.packWeight(inventory),2,'Only the starting axe has weight');assert.equal(m.addInventory(inventory,'pallets',99),17);close(m.packWeight(inventory),23.25,'Logs limited by actual weight');
 inventory.loot.push({id:inventory.serial++,x:inventory.player.x,y:inventory.player.y,kind:'rawMeat',amount:3});assert(m.pickup(inventory));assert.equal(inventory.bag.rawMeat,1);assert.equal(inventory.loot[0].amount,2,'Partial pickup leaves remaining food');assert(!m.pickup(inventory));assert(m.packWeight(inventory)<=24);
 const before=m.packWeight(inventory);inventory.loot=[];assert(m.dropBackpackItem(inventory,'logs','all').ok);assert.equal(inventory.loot.length,1);assert.equal(inventory.loot[0].amount,17);assert(m.pickup(inventory));close(m.packWeight(inventory),before,'Drop/recollect preserves weight and quantity');assert(!m.dropBackpackItem(inventory,'axe','all').ok);
 const meals=empty();assert.equal(m.addInventory(meals,'cookedRabbit',20),20,'No arbitrary four-meal limit');assert.equal(meals.cookedRabbit,20);
 const heavy=empty(),light=empty();m.addInventory(heavy,'pallets',17);for(let i=0;i<60;i++){m.stepCampPlaySession(heavy,{x:1,y:0},true,false);m.stepCampPlaySession(light,{x:1,y:0},true,false)}assert(heavy.player.x<light.player.x-20);assert(heavy.player.stamina<light.player.stamina-1,'Heavy sprint costs more stamina');
 const cooking=make();atFire(cooking);Object.assign(cooking.bag,{rawMeat:2,rawRabbit:2,rawVenison:2,pallets:1});cooking.camp.hearth.fuel=5;
 assert(m.queueFood(cooking,'chicken'));assert(m.queueFood(cooking,'rabbit'));assert(m.queueFood(cooking,'venison'));assert(m.queueFood(cooking,'chicken'));assert(!m.queueFood(cooking,'rabbit'),'Queue bounded to four');
 advanceKitchen(cooking,9);assert.equal(cooking.camp.hearth.fuel,0);close(cooking.fire.queue[0].remaining,7,'Only available heat cooks food');assert.equal(cooking.fire.rack.length,0);
 advanceKitchen(cooking,300);close(cooking.fire.queue[0].remaining,7,'Cold cooking retains progress');const wood=cooking.bag.pallets;assert(m.feedFire(cooking));assert.equal(cooking.bag.pallets,wood-1);close(cooking.camp.hearth.fuel,0,'Log must land before it ignites');advanceKitchen(cooking,m.LOG_FLIGHT_SECONDS);close(cooking.camp.hearth.fuel,90,'One landed log lights cold fire');
 advanceKitchen(cooking,15);assert.equal(cooking.fire.rack.length,0);close(cooking.fire.queue[0].remaining,18,'FIFO recipe timing');pickUpMeals(cooking,['cookedMeat','cookedRabbit']);assert.equal(cooking.cooked,1);assert.equal(cooking.cookedRabbit,1);
 const raw=cooking.bag.rawVenison,job=cooking.fire.queue[0].id;assert(m.cancelCooking(cooking,job));assert.equal(cooking.bag.rawVenison,raw+1);assert(!m.cancelCooking(cooking,job),'Cancelled job cannot duplicate meat');
 // Portions on an older save's serving rack should appear once and no longer block cooking.
 cooking.fire.rack=Array(6).fill('rabbit');const remaining=cooking.fire.queue[0].remaining,fuel=cooking.camp.hearth.fuel;
 advanceKitchen(cooking,10);assert.equal(cooking.fire.rack.length,0);
 close(cooking.fire.queue[0].remaining,remaining-10,'Queued food still cooks');close(cooking.camp.hearth.fuel,fuel-10,'Fire consumes heat');
 pickUpMeals(cooking,Array(6).fill('cookedRabbit'));assert.equal(cooking.cookedRabbit,7);
 advanceKitchen(cooking,cooking.fire.queue[0].remaining);pickUpMeals(cooking,['cookedMeat']);assert.equal(cooking.cooked,2);
 // Collect and cancel must not overflow an inventory filled while cooking.
 const full=make();atFire(full);full.bag.rawMeat=1;assert(m.queueFood(full,'chicken'));full.fire.rack=['venison','rabbit'];m.addInventory(full,'fuel',1000);const contents=JSON.stringify(full.fire.queue);assert(!m.cancelCooking(full,full.fire.queue[0].id));assert.equal(JSON.stringify(full.fire.queue),contents);assert.equal(m.collectFood(full),0);advanceKitchen(full,m.COOKED_FOOD_HOP_SECONDS+m.STEP);
 const first=full.loot[0];Object.assign(full.player,{x:first.x,y:first.y});assert(!m.pickup(full));
 assert.deepEqual(full.loot.map(l=>l.kind),['cookedVenison','cookedRabbit'],'Full pack leaves meals on the ground');
 const stoke=make();atFire(stoke);stoke.bag.pallets=1;stoke.camp.hearth.fuel=480;const stock=stoke.bag.pallets;assert(!m.feedFire(stoke));assert.equal(stoke.bag.pallets,stock,'Full fire does not consume wood');stoke.camp.hearth.fuel=0;stoke.bag.pallets=0;stoke.stock.pallets=1;assert(m.feedFire(stoke));assert.equal(stoke.stock.pallets,0);
 const well=make();Object.assign(well.player,m.stationFront(well.camp,'well'));well.thirst=20;const wellWeight=m.packWeight(well);assert(m.doAction(well,'drink'));assert.equal(well.thirst,100);assert.equal(m.packWeight(well),wellWeight,'Drinking adds no carried weight');assert(!m.doAction(well,'drink'),'No drinking at full water');
 Object.assign(well.player,snapshot.layout.spawn);well.thirst=10;well.tick+=120;assert(!m.doAction(well,'drink'),'Cannot drink away from the well');
 const thirsty=make();Object.assign(thirsty.player,m.stationFront(thirsty.camp,'well'));thirsty.thirst=20;m.addInventory(thirsty,'fuel',999);assert(m.doAction(thirsty,'drink'));assert.equal(thirsty.thirst,100);assert(m.packWeight(thirsty)<=24,'Well cannot overload pack');
 const eat=empty();eat.cooked=3;eat.hunger=20;eat.player.hp=50;assert(m.doAction(eat,'eat','chicken'));assert.equal(eat.hunger,55);assert.equal(eat.player.hp,58);assert(!m.doAction(eat,'eat','chicken'));eat.tick+=480;assert(m.doAction(eat,'eat','chicken'));eat.tick+=480;eat.player.hp=100;eat.hunger=100;assert(!m.doAction(eat,'eat','chicken'),'Do not waste food at full vitals');
 const storage=m.createCampPlaySession(snapshot.layout,undefined,'survival');
 Object.assign(storage.player,m.headquartersDock(m.headquartersBench(storage)));
 assert.equal(m.addInventory(storage,'pallets',4),4);
 assert.equal(m.addInventory(storage,'rawMeat',3),3);
 const controller=new m.FieldKitController();const shown=controller.sample(storage).action;assert.equal(shown.key,'headquarters');assert(controller.press(storage,shown));controller.release();
 assert(m.restoreCampBuilding(storage,'headquarters'));assert(m.openHeadquartersStorage(storage));assert.equal(controller.sample(storage).stationPanel,'storage');
 assert.equal(m.storeItem(storage,'rawMeat','all'),3);assert.equal(m.storedCount(storage,'rawMeat'),3);assert.equal(m.withdrawItem(storage,'rawMeat',1),1);assert.equal(storage.bag.rawMeat,1);storage.cookedVenison=3;assert.equal(m.storeItem(storage,'cookedVenison','all'),3);assert.equal(m.withdrawItem(storage,'cookedVenison','all'),3);
 m.addInventory(storage,'fuel',999);assert.equal(m.withdrawItem(storage,'rawMeat','all'),0);assert.equal(m.storedCount(storage,'rawMeat'),2);const player={x:storage.player.x,y:storage.player.y};m.movePlayer(storage,{x:1,y:0});assert.equal(storage.player.x,player.x);assert(!m.requestAttack(storage));assert(!m.dodgePlayer(storage));
 storage.enemies.push({id:9999,x:player.x+50,y:player.y,hp:100,maxHp:100,attackAt:0,path:[],repathAt:0,flashUntil:0});controller.sample(storage);assert.equal(storage.stationPanel,undefined,'Danger closes station immediately on HUD sample');
 storage.enemies=[];storage.player.x+=1000;assert.equal(m.storeItem(storage,'pallets','all'),0,'No remote storage');
 const travelSource=make();atFire(travelSource);Object.assign(travelSource.bag,{rawMeat:1,rawVenison:1});assert(m.queueFood(travelSource,'chicken'));assert(m.queueFood(travelSource,'venison'));advanceKitchen(travelSource,2);m.expeditionKit(travelSource).mealReadyAt=10;
 const travel=new m.SceneTravel(travelSource,{ready:()=>true,prepare:async()=>{},pin:()=>{}}),room=empty();travel.transfer(room,{x:1500,y:1500,direction:'up'});assert.equal(room.cycle,travelSource.cycle,'Run clock travels into interiors');assert.equal(room.weather,travelSource.weather);room.tick+=600;travel.transfer(travelSource,{...snapshot.layout.spawn,direction:'down'});m.stepKitchen(travelSource);assert.equal(travelSource.kit.mealReadyAt,10);assert.deepEqual(travelSource.loot.map(l=>l.kind),['cookedMeat']);assert.equal(travelSource.fire.queue.length,1);close(travelSource.camp.hearth.fuel,168,'Fire catches up across interiors');travel.dispose();
 const repopulate=make(),victim=repopulate.animals.find(a=>a.chicken),slot=repopulate.ecology.slots.find(s=>s.id===victim.wildlife.slot);m.hitAnimal(repopulate,victim,999);m.stepWildlife(repopulate);const id=victim.id;repopulate.tick=599*60;m.stepWildlife(repopulate);assert.equal(slot.entityId,id);repopulate.tick=601*60;Object.assign(repopulate.player,slot.home);m.stepWildlife(repopulate);assert.equal(slot.entityId,id,'No respawn beside player');Object.assign(repopulate.player,{x:10000,y:10000});repopulate.tick+=60;m.stepWildlife(repopulate);assert.equal(slot.entityId,id,'Uncollected harvest prevents duplicate food');repopulate.loot=[];repopulate.tick+=60;m.stepWildlife(repopulate);assert.notEqual(slot.entityId,id);assert.equal(repopulate.animals.length,69,'Population stays bounded');
 const flock=empty(),group=authored.animals.filter(a=>a.chicken&&a.wildlife.group==='camp-meadow').map(a=>structuredClone(a));flock.animals=group;flock.ecology={slots:[],nextCheck:0};group.forEach((a,i)=>{a.x=1500+i*90;a.y=1500;a.chicken.home={x:a.x,y:a.y};a.chicken.thinkAt=0});flock.player.x=1370;m.stepWildlife(flock);assert(group.every(a=>a.wildlife.alertUntil>0));m.stepCampChickens(flock,m.STEP);assert(group.every(a=>a.chicken.state==='run'),'Flock alarm reaches members beyond individual notice range');
 const pack=empty(),wolves=authored.animals.filter(a=>a.predator?.kind==='wolf'&&a.wildlife.group==='south-wolves').map(a=>structuredClone(a));pack.animals=wolves;wolves.forEach((a,i)=>{a.x=1640;a.y=1460+i*80;Object.assign(a.predator,{home:{x:a.x,y:a.y},target:{x:1500,y:1500},thinkAt:0,readyAt:0,wolf:undefined,state:'idle',engaged:false})});let maxTells=0;for(let i=0;i<300;i++){pack.tick++;pack.player.hp=100;pack.player.hurtUntil=0;m.stepCampPredators(pack,m.STEP);maxTells=Math.max(maxTells,wolves.filter(a=>['warn','attack'].includes(a.predator.state)).length)}assert.equal(maxTells,1,'Pack attacks alternate');assert(wolves.every(a=>a.predator.wolf.strikes>0),'Both pack members take turns');
 const panel=make(),stats=controller.sample(panel),kitItems=m.backpackItems(stats);assert(kitItems.length&&kitItems.every(i=>i.count>0));
 assert.deepEqual(m.availableQuickItems(stats).map(item=>item.id),['fists','repairHammer','torch','bow','woodenSpear','metalSpear','woodenSword','metalSword']);
 for(const item of kitItems)assert(fs.existsSync('public'+item.image));
 atFire(panel);panel.stationPanel='fire';assert(m.campStationView(panel).buttons.some(b=>b.label==='Add log · +1:30'));
 panel.stationPanel=undefined;Object.assign(panel.player,m.headquartersDock(m.headquartersBench(panel)));
 assert(m.openHeadquarters(panel)&&m.openHeadquartersStorage(panel));m.setStoredCount(panel,'pallets',1);
 assert(m.chestItems(panel,'chest').some(r=>r.id==='logs'));
 const report={passed:true,capacityKg:24,comfortableKg:18,wildlife:counts,habitats:m.WILDLIFE_HABITATS.length,range,checks:['weight-based partial pickup and conserved stacks','all foods share backpack capacity','heavy movement and sprint cost','FIFO cooking, cold pause, ground collection and legacy rack migration','atomic cancellation and full-pack collection','fuel consumption, relighting and no wood waste','well-only drinking without carried water weight','meal cooldown and no waste at full vitals','real chest storage and guarded transfers','station movement lock and danger escape','interior travel preserves gear and catches up fire','map-wide collision-clear populations and safe start','slow, offscreen, capped respawn without duplicate harvest','flock alarm and alternating pack attacks','owned quick items and shared UI models','authored layout unchanged'],browserTested:false,physicalIPhoneTested:false};
 fs.mkdirSync('docs/qa/expedition-v1',{recursive:true});fs.writeFileSync('docs/qa/expedition-v1/checks.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}finally{fs.rmSync(temp,{recursive:true,force:true})}
