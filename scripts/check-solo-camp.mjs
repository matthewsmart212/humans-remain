#!/usr/bin/env node
// Rehearse a solo expedition with ordinary game inputs from the authored spawn.
// Usage: node scripts/check-solo-camp.mjs [--world snapshot.json] [--snapshots dir] [--starter]
// The simulation runs at 60 steps per game second. Only artwork loading is mocked.
// Saved states can be replayed separately. This is not a device or rendering test.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {build} from 'esbuild';

const {values:{world,snapshots,starter}}=parseArgs({options:{
 world:{type:'string',default:'native/assets/world-snapshot.json'},
 snapshots:{type:'string'},
 starter:{type:'boolean',default:false},
}});
const modules=[
 'studio-play','survival-engine','authored-world','imported-art','loot-chest',
 'field-kit','quick-items','camp-materials','camp-restoration','camp-repair-site',
 'expedition-inventory','camp-smithy','warehouse-storage','run-progression',
 'tree-chopping','patch-quest','placement-contact','outdoor-terrain',
 'scene-travel','run-save','camp-furnace','furnace-menu','survival-cycle','foraging',
];
const built=await build({
 stdin:{contents:modules.map(n=>"export * from './src/"+n+"';").join('\n'),resolveDir:process.cwd()},
 bundle:true,write:false,format:'esm',platform:'node',
});
const m=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));

// Keep salvage placement, mining rolls, weather and wildlife reproducible.
let seed=50;
Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
const source=readFileSync(world),saved=JSON.parse(source);
m.installImportedArt(saved.records);
const layout=m.prepareAuthoredWorld(saved.layout),before=JSON.stringify(layout);
console.log(world,createHash('sha256').update(source).digest('hex'),layout.items.length,'prepared placements');
const w=m.createCampPlaySession(layout,undefined,'survival'),player=w.player;
w.outdoorReady=new Set(m.OUTDOOR_TILES.map(tile=>tile.key));
const controller=new m.FieldKitController(),travel=new m.SceneTravel(w,{pin(){},ready:()=>true});
const xy=p=>[Math.round(p.x),Math.round(p.y)].join(',');
const distance=p=>m.distance(player,p);
const nearest=(a,b)=>distance(a)-distance(b);
const action=()=>controller.sample(w).action;
const dock=id=>m.campRepairSite(w,id);
const raiders=()=>w.enemies.filter(e=>e.hp>0&&e.siegeNight===2).sort(nearest);
function log(label){
 const {logs,stone,scrap,weight,health,thirst,hunger}=controller.sample(w);
 console.log('t'+m.timeOf(w).toFixed(1),xy(player),label,'|',logs,'logs',stone,'stone',scrap,'scrap',weight,'kg',health,'HP',hunger,'food',thirst,'water');
}
function checkpoint(name){
 const text=m.encodeRun(travel);
 assert(text,'Cannot save '+name);
 const restored=m.decodeRun(text).worlds[0][1];
 assert.equal(restored.tick,w.tick);
 assert.equal(restored.phaseLeft,w.phaseLeft);
 assert.equal(m.daylightSeconds(restored.cycle),m.daylightSeconds(w.cycle));
 assert.equal(m.itemCount(restored,'apple'),m.itemCount(w,'apple'));
 assert.equal(restored.player.hp,player.hp);
 assert.equal(restored.progression.hqHp,w.progression.hqHp);
 assert.equal(restored.patchQuest.noteRead,true);
 assert.equal(restored.progression.campLevel,w.progression.campLevel);
 assert.deepEqual(restored.gear.bag,w.gear.bag);
 assert.deepEqual(restored.progression.restoredBuildings,w.progression.restoredBuildings);
 assert.deepEqual(restored.enemies.filter(e=>e.siegeNight).map(e=>e.id),raiders().map(e=>e.id));
 if(snapshots){
  mkdirSync(snapshots,{recursive:true});
  writeFileSync(resolve(snapshots,name+'.json'),text);
 }
}
function step(input={x:0,y:0},sprint=false){
 m.stepCampPlaySession(w,input,sprint,controller.holdingAttack);
 travel.tick(m.STEP);
 assert(!travel.busy&&travel.current===w,'Unexpected transfer from camp');
 assert(w.phase!=='over'&&player.hp>0,w.cause||'Run ended');
 assert(w.tick<=540*60,'Dawn did not arrive on schedule');
}
function wait(n){for(let i=0;i<n;i++)step()}
function steer(point,sprint=false){
 const d=distance(point)||1;
 step({x:(point.x-player.x)/d,y:(point.y-player.y)/d},sprint);
}
// A route supplies directions only. Player movement owns collision, stamina and time.
function walk(target,radius){
 const route=m.pathTo(player,target,w,20000,24);
 assert(route.length||distance(target)<=80,'No route from '+xy(player)+' to '+xy(target));
 for(const point of [...route,target]){
  let last=Infinity,stuck=0;
  while(distance(target)>radius&&distance(point)>4){
   const d=distance(point);
   stuck=d>last-.2?stuck+1:0;
   assert(stuck<9,'Blocked at '+xy(player)+' walking to '+xy(target));
   last=d;
   steer(point,d>16);
  }
  if(distance(target)<=radius)break;
 }
 step();
}
function press(prefix){
 const a=action();
 assert(a.key.startsWith(prefix),xy(player)+' wanted '+prefix+', got '+a.key+' / '+a.description);
 assert(controller.press(w,a),a.description);
}
function tap(prefix){press(prefix);controller.release();step()}
// The same close callback used by CampStationPanel.
function close(){w.stationPanel=undefined;step()}
function equip(item){assert(m.selectQuickItem(w,item),'Select '+item)}

function harvest(site){
 if(starter)wait(36*60);
 const p=w.layout.items.find(p=>p.id==='camp-outskirts-v1-'+site);
 assert(p,'Missing '+site);
 const tree=m.TREE_ART.has(p.assetId),kind=tree?'pallets':'stone';
 equip(tree?'woodenAxe':'woodenPickaxe');
 const contact=m.placementContact(p,player);
 const approach={x:contact.x+45*(player.x-contact.x)/distance(contact),y:contact.y+45*(player.y-contact.y)/distance(contact)};
 walk(approach,9);
 steer(m.placementContact(p,player));step();
 const hit=action();
 assert.equal(tree?hit.target?.treeId:hit.target?.rockId,p.id,'Target '+site+' from '+xy(player)+' action '+hit.key);
 press(tree?'cut':'mine:');
 const drop=()=>w.loot.find(l=>(tree?l.sourceTreeId:l.sourceRockId)===p.id&&l.amount>0&&l.kind===kind);
 for(let i=0;!drop()&&i<600;i++)step();
 controller.release();
 wait(70); // Wait for the swing and falling item to settle.
 const item=drop();
 assert(item,'No drop from '+site);
 assert(m.withinActionReach(w,item),'Drop out of reach at '+site);
 const expected=m.itemCount(w,kind)+item.amount;
 tap('pickup:'+item.id);
 assert.equal(m.itemCount(w,kind),expected);
 log('Gathered '+site);
}
function visit(id){
 walk(dock(id),26);
 assert(m.atCampRepairSite(w,id),'Reach '+id+' from '+xy(player));
}
function restore(id){
 if(starter)wait(30*60);
 equip('repairHammer');
 visit(id);
 if(id==='headquarters'){
  tap('headquarters');
  assert.equal(w.stationPanel,id);
  assert(m.restoreCampBuilding(w,id),m.buildingRepairStatus(w,id));
  close();
 }else{
  press('broken:');
  assert(controller.holdingRepair,'Hold repair for '+id);
  wait(360);
  controller.release();
  step();
 }
 assert(m.buildingRestored(w,id),'Rebuilt '+id);
 log('Restored '+id);
}
function expand(level){
 visit('headquarters');
 tap('headquarters');
 assert.equal(w.stationPanel,'headquarters');
 assert(m.expandCamp(w),m.campExpansionStatus(w));
 close();
 assert.equal(w.progression.campLevel,level);
 log('Camp level '+level);
}
function salvage(near){
 const pile=w.loot.filter(l=>l.kind==='scrap'&&l.amount>0).sort((a,b)=>m.distance(a,near)-m.distance(b,near))[0];
 assert(pile,'No scrap pile');
 walk(pile,39);
 const expected=m.itemCount(w,'scrap')+pile.amount;
 tap('pickup:'+pile.id);
 assert.equal(m.itemCount(w,'scrap'),expected);
 log('Collected scrap');
}

// Day one. Read the letter, take the kit, then use western oaks and northern birches.
log('Fresh Survival');
assert.equal(m.packWeight(w),0);
assert.equal(w.progression.campLevel,0);
const chest=m.campLootChest(w);
walk({x:chest.x,y:chest.y+65},15);
tap('rare-chest:');
for(let i=0;i<240&&!w.stationPanel;i++)step();
assert.equal(w.stationPanel,'rare-cache');
assert.equal(m.takeAllLootChestRewards(w),3);
assert.equal(m.takeAllLootChestRewards(w),0);
assert(m.readPatchNote(w));
for(const id of ['woodenAxe','woodenPickaxe','repairHammer'])assert.equal(w.gear.bag[id],1);
close();
log('Claimed starter tools and read P-04 note');
checkpoint('01-tools');
// A second route leaves room to learn the controls. Wait through actual
// simulation steps, including weather, hunger, nightfall and the first dawn.
if(starter)wait(48*60);
harvest('west-near-tree-4');
harvest('west-near-rock-2');
harvest('west-near-tree-5');
harvest('west-near-rock-1');
checkpoint('02-gathered');
restore('headquarters');
restore('well');
restore('fire');
checkpoint('03-repairs');
if(starter){
 equip('woodenAxe');
 assert.equal(w.round,2);
 assert.equal(w.progression.campLevel,1);
 log('Still Camp 1. No workshop, spear or smelting');
}else prepareExpedition();
while(w.phaseLeft>45)step();
checkpoint('07-before-raid');
while(w.phase==='day')step();

// Intercept each scheduled raider with the equipped tool. No spawn helpers.
assert.equal(w.round,2);
log('Night 2 begins');
const killsBefore=w.kills,seen=new Map();
let inCombat=false;
while(w.phase==='night'){
 const e=raiders()[0];
 if(!e){controller.release();step();continue}
 if(!seen.has(e.id)){
  if(seen.size===0)assert.equal(m.timeOf(w),454.5,'First scheduled spawn');
  log('Engage '+e.kind+' '+xy(e));
  seen.set(e.id,e.kind);
 }
 if(distance(e)<=(starter?96:172)&&m.lineClear(player,e,w)){
  if(!inCombat){checkpoint('08-raid');inCombat=true}
  if(!controller.holdingAttack){steer(e);press('attack')}
  else if(w.tick%10===0)steer(e);
  else step();
 }else{
  controller.release();
  const next=m.pathTo(player,e,w,5000,24).find(p=>distance(p)>12)||e;
  steer(next,true);
 }
}
controller.release();
assert.deepEqual([...seen.values()],['scrap-walker','scrap-hound','scrap-walker','scrap-walker']);
assert.equal(w.kills-killsBefore,4);
assert.equal(w.progression.siege.ended,2);
assert.equal(w.round,3);
assert.equal(w.phase,'day');
assert.equal(m.daylightSeconds(w.cycle),m.EXPEDITION_DAY_SECONDS);
assert.equal(w.phaseLeft,m.EXPEDITION_DAY_SECONDS);
if(starter){
 assert(w.hunger>60&&w.thirst>50);
 assert.equal(player.equipped,'woodenAxe');
 assert.equal(w.progression.campLevel,1);
 assert(!w.gear.bag.woodenSpear);
}else{
 assert.equal(m.itemCount(w,'apple'),3);
 assert(w.hunger>85&&w.thirst>85,'Enough provisions for the journey');
 assert.equal(w.progression.ingotsSmelted,2);
 assert.equal(w.gear.bag.metalPickaxe,1);
 assert.equal(w.gear.bag.woodenSpear,1);
}
assert.equal(w.tick,540*60);
assert(w.progression.hqHp>0);
assert(!w.creativeMode&&!w.playTestTools);
assert(JSON.stringify(layout)===before,'Run changed the authored map');
log('Night 2 survived. Day 3 starts with '+w.phaseLeft+'s daylight');
checkpoint('09-dawn');
console.log('PASS',w.tick,'steps,',seen.size,'raid kills, HQ',w.progression.hqHp,'Camp',w.progression.campLevel);

function prepareExpedition(){
 harvest('west-lower-tree-2');
 harvest('west-lower-tree-4');
 expand(2);
 harvest('north-near-tree-2');
 harvest('north-near-rock-3');
 harvest('north-near-tree-3');
 salvage(dock('well'));
 restore('warehouse');
 tap('warehouse:');
 for(const kind of ['stone','scrap']){
  const count=m.itemCount(w,kind);
  assert(count>0);
  assert.equal(m.transferWarehouse(w,kind,false,'all'),count);
  assert.equal(m.storedCount(w,kind),count);
 }
 close();
 log('Stocked warehouse');
 restore('garden');
 harvest('west-lower-tree-2');
 harvest('west-lower-tree-4');
 harvest('west-near-tree-5');
 harvest('west-near-tree-4');

 // Night one. Expansion is locked until dawn. Stage the next ingredients in storage.
 visit('headquarters');
 assert.equal(w.phase,'night');
 assert.equal(w.round,1);
 tap('headquarters');
 assert.equal(m.campExpansionStatus(w),'Expand at dawn');
 close();
 visit('well');
 tap('camp:drink');
 visit('warehouse');
 tap('warehouse:');
 assert.equal(m.transferWarehouse(w,'pallets',false,'all'),16);
 close();
 log('Stored logs for Camp 3');
 checkpoint('04-first-night');
 while(m.materialTotal(w,'scrap')<12)salvage(player);
 harvest('south-near-rock-2');
 visit('headquarters');
 assert.equal(w.progression.siege.spawned,0);
 while(w.phase==='night')step();

 // Day two. Craft using the pack and warehouse, and run two real furnace batches.
 expand(3);
 restore('workshop');
 harvest('west-near-tree-1');
 visit('workshop');
 tap('smithy:');
 assert(m.craftSmithyGear(w,'woodenSpear'),m.smithyCraftStatus(w,'woodenSpear'));
 close();
 equip('woodenSpear');
 log('Crafted and equipped wooden spear');
 checkpoint('05-workshop');
 harvest('west-near-tree-4');
 restore('furnace');
 tap('furnace:');
 assert.equal(w.stationPanel,'furnace');
 assert(m.addFurnaceLog(w));
 assert.equal(m.queueFurnaceBatches(w,'scrap',2),2);
 close();
 log('Queued two ingots');
 wait(8*60);
 checkpoint('06-smelting');
 wait(24*60);
 tap('furnace:');
 assert.equal(m.collectIngots(w),2);
 assert.equal(m.collectIngots(w),0);
 close();
 visit('workshop');
 tap('smithy:');
 assert(m.craftSmithyGear(w,'metalPickaxe'));
 close();
 log('Crafted metal pickaxe');

 // Pack fruit for the longer expedition before the raid ties us to camp.
 for(const id of ['forage-v1-apple-18','forage-v1-apple-19']){
  const tree=w.layout.items.find(p=>p.id===id);
  assert(tree,'Missing orchard tree '+id);
  walk(tree,54);
  assert.equal(m.forageRemaining(w,tree),3);
  for(let remaining=2;remaining>=0;remaining--){
   tap('forage:'+id);
   assert.equal(m.forageRemaining(w,tree),remaining);
   wait(26); // Allow the gather cooldown to elapse.
  }
  log('Picked three apples at '+id);
 }
 assert.equal(m.itemCount(w,'apple'),6);
 visit('well');
 tap('camp:drink');
 equip('woodenSpear');
 walk(w.progression.camp,32);
 while(w.phaseLeft>50)step();
 equip('apple');
 const foodBefore=w.hunger;
 for(let count=5;count>=3;count--){
  tap('eat:apple:');
  assert.equal(m.itemCount(w,'apple'),count);
  wait(73); // Allow the eating cooldown to elapse.
 }
 assert(w.hunger>foodBefore+25);
 equip('woodenSpear');
 log('Ate three apples and packed three for the road');
}
