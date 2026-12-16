#!/usr/bin/env node
import assert from 'node:assert/strict';
import {collectStarterTools,establishBuilding,reachCampLevel} from './fixtures/camp-progression.mjs';
import {startSoloRoute} from './solo-route.mjs';

const {m,camp,travel,tick,wait,checkpoint,checkLayout}=await startSoloRoute({
 extraModules:['quest-reading','survival-cycle','camp-levels','camp-restoration','run-progression','expedition-inventory','coop-protocol','../native/coop-client'],
});
const state=w=>({
 tick:w.tick,round:w.round,phase:w.phase,left:w.phaseLeft,night:w.nightAmount,
 position:[w.player.x,w.player.y],vitals:[w.player.hp,w.player.stamina,w.hunger,w.thirst],
 siege:{...w.progression.siege},hq:w.progression.hqHp,buildings:{...w.progression.buildingHp},
 raiders:camp.enemies.filter(e=>e.siegeNight).map(e=>[e.id,e.x,e.y,e.hp]),
});

// The starter chest stays live. Only an opened paper takes a reading break.
collectStarterTools(m,camp);
camp.phaseLeft=8+m.STEP;
tick({x:1,y:0},true);
assert(camp.player.sprinting);
assert(m.openLootChest(camp));
assert(m.readPatchNote(camp));
camp.stationPanel='patch-note';
assert.equal(m.cycleStatus(camp).stage,'DUSK');
const dusk=state(camp);
const closeLetter=m.beginQuestReading(camp);
tick({x:1,y:0},true);
wait(60*120);
assert.deepEqual(state(camp),dusk);
assert.equal(camp.player.walkBlend+camp.player.runBlend,0);

// Use the native presence client with an in-memory transport. Reading must
// publish an idle pose even if the last input was a sprint.
const packets=[],client=new m.CoopClient('ABCDEFGH','Hunter','hunter','https://coop.test');
const socket=Object.getOwnPropertyDescriptor(globalThis,'WebSocket');
try{
 Object.defineProperty(globalThis,'WebSocket',{configurable:true,value:{OPEN:1}});
 client.ws={readyState:1,send:text=>packets.push(JSON.parse(text))};
 client.status='connected';
 client.sendPose(camp,1000);
 client.sendPose(camp,1100);
 assert.equal(packets.length,2);
 for(const {pose} of packets){
  assert(m.validCoopPose(pose));
  assert.deepEqual([pose.x,pose.y,pose.moving,pose.sprinting],[...dusk.position,false,false]);
 }
}finally{
 if(socket)Object.defineProperty(globalThis,'WebSocket',socket);
 else delete globalThis.WebSocket;
}

const restored=checkpoint('reading-at-dusk');
assert(restored.patchQuest.noteRead);
assert.equal(restored.phaseLeft,dusk.left,'Save keeps the time shown on the page');
assert(!m.questReading.has(restored));
m.stepCampPlaySession(restored,{x:0,y:0},false,false);
assert.equal(restored.tick,dusk.tick+1,'Reload must never inherit a pause');
assert.equal(camp.tick,dusk.tick,'Reading is local to one world');
closeLetter();
camp.stationPanel='rare-cache';
tick();
assert.equal(camp.phaseLeft,dusk.left-m.STEP,'No catch-up or pause in supplies');

// Reading at the restored bunker doorway cannot put another scene under the book.
camp.stationPanel=undefined;
reachCampLevel(m,camp,4);
establishBuilding(m,camp,'bunker');
const portal=m.scenePortals(camp).find(p=>p.destination.sceneId==='bunker');
assert(portal);
const center=portal.area.reduce((p,[x,y])=>({x:p.x+x/portal.area.length,y:p.y+y/portal.area.length}),{x:0,y:0});
Object.assign(camp.player,center);
camp.stepOnMotions={[portal.animationPlacementId]:{position:99,active:true}};
const closeAtPortal=m.beginQuestReading(camp);
wait(60);
assert(!travel.busy&&travel.current===camp);
closeAtPortal();
for(let i=0;i<40;i++)travel.tick(m.STEP);
const inside=travel.current;
assert.equal(inside.scene?.id,'bunker');

// The travel loop advances outdoor raids while the survivor is indoors.
inside.round=m.FIRST_CAMP_RAID_NIGHT;
inside.phaseLeft=m.STEP;
tick();
assert.equal(inside.phase,'night');
wait(280);
const raid=state(inside);
assert(raid.raiders.length>0,'Fixture must include live raiders');
const closeInside=m.beginQuestReading(inside);
wait(60*120);
assert.deepEqual(state(inside),raid,'No background raid movement while reading');
closeInside();
wait(30);
assert.equal(inside.tick,raid.tick+30);
assert.notDeepEqual(state(inside).raiders,raid.raiders,'Raid resumes when closed');
checkLayout();
console.log('PASS quest time at dusk, idle co-op poses, independent reload, supplies, portals and indoor raids');
