import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
const modules = ['world-layout','studio-play','survival-engine','survivor-roles','player-gear','quick-items',
 'expedition-inventory','food-items','food-provisions','field-kit','backpack','scene-travel','run-save','bow-combat','fishing',
 'player-presentation','equipment-change'];
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'item-handoffs-'));
let game;
try {
 const outfile = path.join(temp, 'model.cjs');
 await build({stdin:{contents:modules.map(name => `export * from './src/${name}';`).join('\n'), resolveDir:process.cwd()},
  bundle:true, platform:'node', format:'cjs', outfile});
 game = createRequire(import.meta.url)(outfile);
} finally {
 fs.rmSync(temp, {recursive:true, force:true});
}
const resources = {ready:()=>true, prepare:async()=>{}, pin(){}};
function make(role='hunter'){
 const w = game.createCampPlaySession({...game.emptyLayout(), spawn:{x:1500,y:1500}}, undefined, 'survival');
 w.enemies=[];w.animals=[];w.breakables=[];w.loot=[];w.survivorRole=role;
 return w;
}
function step(w, count, controller){
 for(let i=0;i<count;i++)game.stepCampPlaySession(w,{x:0,y:0},false,controller?.holdingAttack??false);
}
function reload(w){
 const travel = new game.SceneTravel(w,resources);
 const save = game.encodeRun(travel);
 travel.dispose();
 return game.decodeRun(save).worlds[0][1];
}
const cooked = {
 meal:'cookedMeat', rabbitMeal:'cookedRabbit', venisonMeal:'cookedVenison',
 fishMeal:'cookedFish', carpMeal:'cookedCarp', pikeMeal:'cookedPike',
};
function grant(w,id){
 if(id==='torch')w.tools.torch=true;
 else if(id==='scanner')Object.assign(w.patchQuest,{discovered:true,diagnosed:true,scannerLoaned:true,scannerOn:true});
 else if(game.isGear(id)){
  w.gear.bag[id]=1;
  if(id==='bow')w.gear.bag.arrows=2;
 }else if(id!=='fists')game.setItemCount(w,cooked[id]??id,1);
}
function exercise(role,id){
 const w=make(role),kit=new game.FieldKitController();
 assert.equal(game.secondsSinceEquip(w),Infinity);
 if(id!=='fists')assert(!game.selectQuickItem(w,id),'Unavailable item');
 grant(w,id);
 assert(game.selectQuickItem(w,id));
 assert.equal(kit.sample(w).selected,id);
 w.stationPanel='storage';
 assert(!game.selectQuickItem(w,'fists'),'No switching inside a station');
 w.stationPanel=undefined;
 const age=game.secondsSinceEquip(w);
 assert.equal(age,id==='fists'?Infinity:0);
 assert.equal(game.secondsSinceEquip(game.presentPlayer(w,game.samplePlayer(w),.5)),age);
 step(w,3);
 assert(game.selectQuickItem(w,id));
 assert.equal(game.secondsSinceEquip(w),age+.05,'Reselecting does not replay an equip');
 const loaded=reload(w);
 assert.equal(loaded.survivorRole,role);
 assert.equal(game.selectedQuickItem(loaded),id);
 assert.equal(game.secondsSinceEquip(loaded),Infinity,'No animation on resume');
 w.hunger=40;w.thirst=40;w.player.stamina=50;
 const action=kit.sample(w).action;
 const blocked=id==='repairHammer'||id==='fishingRod';
 assert.equal(action.disabled,blocked,'Idle away from sites');
 assert.equal(kit.press(w,action),!blocked);
 assert(!kit.press(w,action),'Single press owns the input');
 kit.release('repair');
 assert.equal(kit.holdingAttack,action.attack);
 kit.release('primary');
 assert(!kit.holdingAttack);
 if(action.attack){
  assert(w.attackReady>game.timeOf(w));
  grant(w,'repairHammer');
  assert(!game.selectQuickItem(w,'repairHammer'));
  assert(!game.useBackpackItem(w,'repairHammer'));
  for(const food of ['apple',...Object.keys(cooked)]){
   grant(w,food);
   assert(!game.useBackpackItem(w,food),food+' waits until hands are free');
   assert.equal(game.itemCount(w,cooked[food]??food),1);
  }
  const bag=()=>game.backpackItems(kit.sample(w)).filter(item=>item.useLabel);
  assert(bag().every(item=>item.useDisabled&&item.useLabel==='Busy'),'Paused backpack reflects occupied hands');
  const interrupted=reload(w);
  assert(!interrupted.axeSwing&&!interrupted.swordThrust&&!interrupted.spearThrust&&!interrupted.bowShot);
  assert.equal(interrupted.attackReady,w.attackReady,'Reload preserves recovery');
  step(w,65);
  if(id==='bow')assert.equal(w.gear.bag.arrows,1,'A tap fires once');
  assert(bag().every(item=>!item.useDisabled),'Resume play to finish the current action');
  assert(game.useBackpackItem(w,'meal'),'Eating resumes after the action ends');
  assert.equal(w.cooked,0);
 }else if(id==='torch')assert(!w.torchOn);
 else if(id==='scanner')assert(!w.patchQuest.scannerOn);
 else if(!blocked){
  assert.equal(game.itemCount(w,cooked[id]??id),0);
  assert.equal(game.selectedQuickItem(w),'fists');
  assert.equal(game.secondsSinceEquip(w),0,'Final portion returns to empty hands');
 }else assert(!game.requestAttack(w),'Non-combat tools never punch');
 if(game.isGear(id)){
  assert(game.useBackpackItem(w,id));
  assert.equal(game.selectedQuickItem(w),'fists');
  assert.equal(game.secondsSinceEquip(w),0);
  step(w,12);
  assert.equal(game.secondsSinceEquip(w),.2);
  assert(game.useBackpackItem(w,id));
  assert.equal(game.secondsSinceEquip(w),0);
 }
 const busy=kit.sample(w).action;
 w.player.downedUntil=30;w.player.hp=0;
 assert(!kit.press(w,busy)&&!game.selectQuickItem(w,'fists'),'Downed');
}
for(const {id:role} of game.SURVIVOR_ROLES){
 for(const {id} of game.QUICK_ITEMS){
  try{exercise(role,id)}catch(error){console.error(role,id);throw error}
 }
 console.log('PASS',role,game.QUICK_ITEMS.length,'items, selection, stow, commitment, restore and downed input');
}
for(const end of ['release','cancel','reset']){
 const w=make(),kit=new game.FieldKitController();
 grant(w,'woodenAxe');
 assert(game.selectQuickItem(w,'woodenAxe'));
 assert(kit.press(w,kit.sample(w).action));
 step(w,16,kit);
 assert(w.axeSwing.queued);
 kit.release('repair',true);
 assert(kit.holdingAttack&&w.axeSwing.queued,'Unrelated touch cannot cancel a hold');
 if(end==='reset')kit.cancel();else kit.release('primary',end==='cancel');
 assert(!kit.holdingAttack);
 assert(w.axeSwing.resolved,'The first cut still counts');
 step(w,15,kit);
 assert.equal(w.axeSwing?.cut===2,end==='release','Only normal release retains a queued cut');

 const f=make();
 assert(kit.press(f,kit.sample(f).action));
 kit.release('primary');
 const ready=f.attackReady;
 step(f,27);
 assert(kit.press(f,kit.sample(f).action));
 assert(f.attackQueuedUntil>game.timeOf(f));
 kit.release('primary',end==='cancel');
 if(end==='reset')kit.cancel();
 step(f,7);
 assert.equal(f.attackReady>ready,end==='release','Buffered taps are dropped on cancellation and input reset');
}
console.log('PASS held and tapped actions on release, interruption and input reset');
