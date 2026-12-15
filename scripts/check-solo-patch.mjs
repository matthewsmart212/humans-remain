#!/usr/bin/env node
// node scripts/check-solo-patch.mjs [--world snapshot.json] [--snapshots dir]
// Add --resume <check-solo-camp snapshots>/09-dawn.json to continue after Night 2.
// This exercises shared simulation and HUD actions. Artwork is always ready.
// No teleports, gear grants, time jumps, quest edits or disabled opponents.
import assert from 'node:assert/strict';
import {startSoloRoute} from './solo-route.mjs';

const {m,camp,ctrl,q,travel,saved,idle,checkpoint,tick,wait,walk,path,press,tap,checkLayout}=await startSoloRoute();
function finishLine(){
 const pages=[];
 let page=m.patchChat(camp);
 while(page){
  pages.push(page.line);
  if(!page.choices.some(c=>c.id==='more'))break;
  assert(m.choosePatchChat(camp,'more',page));
  page=m.patchChat(camp);
 }
 return pages.join(' ');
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
assert(!q.discovered);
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
talk('welcome');assert(q.nameIntroduced);
assert.match(finishLine(),/East Relay/i,'Patch passes on the next lead');
m.closePatchChat(camp);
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
const loadedCamp=checkpoint('parcel-claimed','East rail relay');
assert.equal(loadedCamp.bag.scrap,scrap+2);
assert.equal(loadedCamp.bag.pallets,pallets+2);
assert(!m.deliverPatchSupplies(loadedCamp),'Patch cannot refill the chest after a reload');
checkLayout();
console.log('PASS ordinary-gear W-6 route, escort and one-time parcel.',camp.progression.hqHp,'HQ health');
