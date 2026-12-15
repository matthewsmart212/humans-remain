#!/usr/bin/env node
// node scripts/check-solo-patch.mjs [--world snapshot.json] [--snapshots dir]
// Add --resume <check-solo-camp snapshots>/09-dawn.json to continue after Night 2.
// This exercises shared simulation and HUD actions. Artwork is always ready.
// No teleports, gear grants, time jumps, quest edits or disabled opponents.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {build} from 'esbuild';

const {values:{world,snapshots,resume}}=parseArgs({options:{
 world:{type:'string',default:'native/assets/world-snapshot.json'},
 snapshots:{type:'string'},resume:{type:'string'},
}});
const modules=[
 'authored-world','imported-art','studio-play','survival-engine','run-save',
 'scene-travel','world-scenes','field-kit','quick-items','loot-chest',
 'patch-quest','patch-chat','patch-scanner','patch-map','patch-journal','patch-placement',
 'depot-space','depot-hatches','robot-yard-rooms','depot-raid-state',
];
const built=await build({
 stdin:{contents:modules.map(k=>"export * from './src/"+k+"';").join('\n'),resolveDir:process.cwd()},
 write:false,bundle:true,platform:'node',format:'esm',
});
const m=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
let seed=50;
Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
const source=readFileSync(world),snapshot=JSON.parse(source);
m.installImportedArt(snapshot.records);
const layout=m.prepareAuthoredWorld(snapshot.layout),prepared=JSON.stringify(layout);
const digest=data=>createHash('sha256').update(data).digest('hex');
console.log(world,digest(source),layout.items.length,'prepared placements');
const saved=resume?m.decodeRun(readFileSync(resume,'utf8')):undefined;
if(resume)assert.equal(saved?.currentId,m.CAMP_SCENE_ID,'Resume from the outdoor camp');
const camp=saved?saved.worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1]:m.createCampPlaySession(layout,undefined,'survival');
const travel=new m.SceneTravel(camp,{pin(){},ready:()=>true,prepare:async()=>{}});
if(saved){
 await travel.restore(saved);
 assert.equal(digest(JSON.stringify(camp.layout)),digest(prepared),'Save and requested world must match');
 console.log('Resuming',resume);
}
const ctrl=new m.FieldKitController();
const q=camp.patchQuest,start=camp.tick;
const idle={x:0,y:0};
const show=(w=travel.current)=>[w.tick,m.sceneId(w),Math.round(w.player.x),Math.round(w.player.y),Math.round(w.player.hp)+'HP',w.player.equipped].join(' ');
let seq=0;
function checkpoint(label,lead){
 const w=travel.current;
 const text=m.encodeRun(travel);
 assert(text,'Cannot save '+label);
 const roundTrip=m.decodeRun(text);
 assert.equal(roundTrip.currentId,m.sceneId(w));
 const restored=roundTrip.worlds.find(([id])=>id===roundTrip.currentId)[1];
 assert.equal(restored.tick,w.tick);
 assert.equal(restored.player.hp,w.player.hp);
 assert.equal(restored.progression.hqHp,w.progression.hqHp);
 for(const key of ['scannerLoaned','scannerOn','depotCabinetScanned','servoClaimed','servoInstalled','recruited','suppliesDelivered'])
  assert.equal(restored.patchQuest?.[key],q[key],label+': '+key);
 if(lead){
  assert.equal(m.patchMapLead(w)?.label,lead);
  assert.equal(m.patchMapLead(restored)?.label,lead,'Lead after loading '+label);
 }
 if(snapshots){
  mkdirSync(snapshots,{recursive:true});
  writeFileSync(resolve(snapshots,String(++seq).padStart(2,'0')+'-'+label+'.json'),text);
 }
 const hud=ctrl.sample(w);
 console.log('+'+((w.tick-start)*m.STEP).toFixed(1)+'s',label,show(),hud.action.label,lead??'',hud.hunger,'food',hud.thirst,'water');
}
function tick(input=idle){
 const w=travel.current;
 if(!travel.busy){
  m.stepCampPlaySession(w,input,false,ctrl.holdingAttack);
  // Sample between taps, including the combat grace period at the hatch.
  if(w.tick%6===0)ctrl.sample(w);
 }
 travel.tick(m.STEP);
 assert(!travel.error,travel.error);
 if(w.phase==='over'||w.player.hp<=0)throw Error(w.cause+' at '+show(w));
}
function wait(ticks){for(let i=0;i<ticks;i++)tick()}
function walk(to,range=4,max=3000){
 const w=travel.current;
 for(let n=0;n<max;n++){
  if(w!==travel.current)return;
  const x=to.x-w.player.x,y=to.y-w.player.y,d=Math.hypot(x,y);
  if(d<range)return;
  tick({x:x/d,y:y/d});
 }
 throw Error('Blocked to '+JSON.stringify(to)+' at '+show(w));
}
// Plan outdoor waypoints around real collisions, then walk every step.
function path(to,range=6){
 const w=travel.current;
 const route=m.pathTo(w.player,to,w,Infinity,31);
 assert(route.length||m.distance(to,w.player)<100,'No route to '+JSON.stringify(to));
 for(const t of [...route,to])walk(t,range,110);
}
function press(key){
 const w=travel.current;
 const shown=ctrl.sample(w).action;
 assert.equal(shown.key,key,'Expected '+key+', saw '+shown.key+' at '+show(w));
 assert(ctrl.press(w,shown),key+' unavailable at '+show(w));
}
function tap(key){press(key);ctrl.release()}
function finishLine(){
 while(m.patchChat(camp)?.choices.some(c=>c.id==='more'))assert(m.choosePatchChat(camp,'more'));
}
function talk(choice){
 tap('patch:robot');
 finishLine();
 assert(m.choosePatchChat(camp,choice),'Could not choose '+choice);
}
function middle(area){return {x:(area[0][0]+area[2][0])/2,y:(area[0][1]+area[2][1])/2}}
function climb(hatch,ticks){
 assert.equal(ctrl.sample(travel.current).action.label,'CLIMB');
 tap(hatch.id);wait(ticks);
 assert(!travel.busy);
}

// Start empty-handed, or use the actual supplies brought through the siege.
assert(!camp.creativeMode&&!camp.playTestTools&&!q.discovered);
const chest=m.campLootChest(camp);
checkpoint('start');
if(!saved){
 assert(Object.values(camp.gear.bag).every(n=>n===0));
 path({x:chest.x,y:chest.y+55});
 tap('rare-chest:'+chest.id);wait(70);
 assert.equal(camp.stationPanel,'rare-cache');
 assert(m.readPatchNote(camp));
 assert.equal(m.takeAllLootChestRewards(camp),3);
 camp.stationPanel=undefined;
 checkpoint('tools-letter','Rescue shelter');
}
assert(q.noteRead&&camp.gear.bag.woodenAxe);
const robot=m.patchQuestSite(camp.layout).robot;
const approach={x:robot.x,y:robot.y+45};
path(approach);
talk('borrow-scanner');
assert(q.scannerLoaned&&m.isPatchScannerOn(camp));
checkpoint('scanner','Maintenance hatch');
const [west,yard]=m.depotHatches;
path(m.patchMapLead(camp));
assert(m.samplePatchScan(camp)?.prints.length,'The scanner reveals marks near the hidden hatch');
checkpoint('west-hatch','Maintenance hatch');
climb(west,90);
assert.equal(travel.current.scene.id,m.SHAFT_ID);
checkpoint('tunnel','Yard ladder');
walk(m.patchMapLead(travel.current));
climb(yard,90);
assert.equal(travel.current,camp);
checkpoint('yard','Restoration Hall');
const stairs=m.yardLine([[237,684],[401,683],[405,521],[582,505],[757,485],[757,343],[758,240]]);
for(const p of stairs)walk(p);
const door=m.scenePortals(camp).find(p=>p.destination.sceneId===m.RESTORATION_HALL_ID);
walk(middle(door.area));wait(30);
const room=travel.current;
assert.equal(room.scene.id,m.RESTORATION_HALL_ID);
checkpoint('hall','W-6 workbench');

// Dodge the telegraphed press, then scan and collect once.
assert(m.selectQuickItem(room,'woodenAxe'));
const boss=room.enemies.find(e=>e.depot==='yardkeeper');
assert(boss);
for(let i=0;i<1600&&!m.yardkeeperDefeated(room);i++){
 const d=m.distance(room.player,boss);
 const warning=boss.brute.phase==='melee-windup'&&m.timeOf(room)-boss.brute.since>.48;
 const strike=d<116&&!warning;
 if(ctrl.holdingAttack&&!strike)ctrl.release();
 if(!ctrl.holdingAttack&&strike)press('attack');
 if(warning&&d<180)m.fieldKitDodge(room,{x:0,y:1});
 const input=d>=112&&!warning?{x:(boss.x-room.player.x)/d,y:(boss.y-room.player.y)/d}:idle;
 tick(input);
}
ctrl.release();
assert(m.yardkeeperDefeated(room));
assert(!m.claimPatchServo(room));
checkpoint('yardkeeper-down');
wait(120);walk(m.hallBench);
assert(m.selectQuickItem(room,'scanner'));wait(20);
assert(q.depotCabinetScanned);
checkpoint('matched');
tap('patch:drive');wait(5);
assert(q.servoClaimed&&!m.claimPatchServo(room));
checkpoint('w6-claimed','South doors');

// Follow exit leads through the same doors, stairs and shaft in reverse.
walk(m.patchMapLead(room));wait(80);
assert.equal(travel.current,camp);
checkpoint('back-outside','Yard hatch');
for(const p of [...stairs].reverse())walk(p);
assert(m.samplePatchScan(camp)?.prints.length,'Return tracks through the yard');
walk(m.patchMapLead(camp));
checkpoint('inner-hatch','Yard hatch');
climb(yard,100);
assert.equal(travel.current.scene.id,m.SHAFT_ID);
checkpoint('tunnel-return','West stairs');
walk(m.patchMapLead(travel.current));
climb(west,100);
assert.equal(travel.current,camp);
checkpoint('left-yard','P-04');
path(approach);
talk('repair');
press('patch:repair');wait(359);
assert(!q.servoInstalled);wait(1);ctrl.release();
assert(q.servoInstalled);
checkpoint('fitted');
talk('recruit');assert(q.recruited);
path(m.patchMapLead(camp),7);wait(100);
assert(q.suppliesDelivered);
checkpoint('escort-home');
walk(q.position,20);
talk('welcome');assert(q.nameIntroduced);m.closePatchChat(camp);
walk({x:chest.x,y:chest.y+30});
tap('rare-chest:'+chest.id);
const {pallets,scrap}=camp.bag;
assert.equal(m.takeAllLootChestRewards(camp),4);
assert.equal(camp.bag.pallets,pallets+2);
assert.equal(camp.bag.scrap,scrap+2);
assert.equal(m.takeAllLootChestRewards(camp),0);
assert(!m.deliverPatchSupplies(camp));
camp.stationPanel=undefined;
assert(m.patchJournal(camp).complete);
checkpoint('parcel-claimed');
const loadedCamp=m.decodeRun(m.encodeRun(travel)).worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
assert.equal(loadedCamp.bag.scrap,scrap+2);
assert.equal(loadedCamp.bag.pallets,pallets+2);
assert(!m.deliverPatchSupplies(loadedCamp),'Patch cannot refill the chest after a reload');
assert.equal(digest(JSON.stringify(layout)),digest(prepared),'Authored layout mutated');
console.log('PASS ordinary-gear W-6 route, escort and one-time parcel.',camp.progression.hqHp,'HQ health');
