#!/usr/bin/env node
// Interaction, migration and reward tests. Set up contact positions directly.
// Optional --world <snapshot> --snapshots <directory> uses solo-route defaults.
import assert from 'node:assert/strict';
import {startSoloRoute} from './solo-route.mjs';

const {m,camp,ctrl,travel,tap,wait,checkpoint,checkLayout}=await startSoloRoute({
 extraModules:['wind-story-data','wind-moment','quest-reading','wind-pass','wind-pass-quest','world-layout','patch-evidence','quest-ledger','coop-protocol','field-work','../native/run-save-store'],
});
const layout=camp.layout;
assert.equal(layout.windPassVersion,2);
assert.equal(m.placeWindPass(layout),layout);
const at=site=>layout.items.find(p=>p.id==='wind-'+site);
const contact=(site,offset=45)=>{
 const p=at(site);
 assert(p,site);
 const point={x:p.x,y:p.y+offset};
 assert(!m.worldBlocked(camp,point.x,point.y,19),'Clear approach to '+site);
 Object.assign(camp.player,point,{direction:'up'});
 assert(m.validCoopPose({...camp.player,sceneId:m.sceneId(camp)}));
};
const close=()=>{camp.stationPanel=undefined;ctrl.release()};
const state=()=>camp.progression.windPass;
const school=w=>m.questLedger(w).find(q=>q.id==='wind');
const ids=entries=>entries.map(e=>e.id);
function inPlay(kind,pattern){
 const hud=ctrl.sample(camp);
 assert.equal(hud.stationPanel,undefined,'Only reading a register should open the reader');
 assert(!m.atPatchEvidence(camp));
 assert.equal(hud.wind?.kind,kind);
 assert.match(hud.wind.text,pattern);
}
const save=()=>JSON.parse(m.encodeRun(travel));
const reload=envelope=>m.decodeRun(JSON.stringify(envelope)).worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
const pristine=save();
const previous=pristine.worlds[0][1];
delete previous.layout.windPassVersion;
previous.layout.items=previous.layout.items.filter(p=>!p.id.startsWith('wind-'));
previous.bag.pallets=3;
const restored=reload(pristine);
assert.equal(restored.bag.pallets,3);
assert.equal(restored.progression.windPass,undefined);
assert.deepEqual(m.questLedger(restored),[]);
assert.equal(restored.layout.items.length,layout.items.length);
assert.equal(restored.layout.windPassVersion,2);
assert.deepEqual([restored.player.x,restored.player.y],[camp.player.x,camp.player.y]);
assert.deepEqual(restored.patchQuest,{...camp.patchQuest,running:false});

// An old player can be parked where the cart or a grove now stands.
const cart=at('cart');
const grove=layout.items.find(p=>p.solid&&p.id.startsWith('wind-grove-')&&p.y> -5700&&m.placementBodies(p).length);
assert(grove);
for(const prop of [cart,grove]){
 const body=m.placementBodies(prop)[0];
 const {x,y}=body;
 assert(!m.layoutBlocked(previous.layout,x,y,19));
 assert(m.layoutBlocked(layout,x,y,19));
 Object.assign(previous.player,{x,y});
 const old=reload(pristine);
 assert.deepEqual([old.player.x,old.player.y],[x,y]);
 assert(!m.worldBlocked(old,x,y,19));
 assert(old.layout.items.some(p=>p.id==='wind-pump'));
 assert(!old.layout.items.find(p=>p.id===prop.id)?.solid);
}

const pinned={x:cart.x,y:cart.y,sceneId:'camp'};
camp.waypoint=pinned;
contact('cart');
const arrival=ctrl.sample(camp);
assert.equal(arrival.wind.kind,'thought');
assert.match(arrival.wind.text,/children/);
assert(!arrival.guidance);
assert.deepEqual(m.questLedger(camp),[]);
tap('wind-cart:READ');
assert(m.atPatchEvidence(camp));
assert.deepEqual(m.patchEvidence(camp),m.windRecords.cart);
assert.match(m.patchEvidence(camp).text,/East Relay/);
assert.equal(ctrl.sample(camp).stationPanel,'patch-evidence');
const rollCall=checkpoint('roll-call');
assert.deepEqual(rollCall.progression.windPass,{cart:true});
assert.deepEqual(ids(m.questLedger(rollCall)),['wind']);
const first=school(rollCall);
assert.equal(first.title,m.storyTitle);
assert(!first.complete);
assert.match(first.goal,/brake/);
assert.deepEqual(ids(first.entries),['cart']);
assert(!first.entries[0].text.includes(m.windRecords.tent.annotation));
assert.deepEqual(first.destination,{x:at('pump').x,y:at('pump').y+45});
assert(!m.questMarked(rollCall,first));
assert(m.markQuest(rollCall,first)&&m.questMarked(rollCall,first));
assert.deepEqual(camp.waypoint,pinned,'Reading never replaces a player pin');

// Finding the machines out of order cannot reveal either register.
const fromProgress=progress=>({...camp,progression:{...camp.progression,windPass:progress}});
const mechanical=school(fromProgress({pump:true,tank:true}));
assert.deepEqual(ids(mechanical.entries),['pump']);
assert.match(mechanical.entries[0].text,/harness/);
assert.match(mechanical.goal,/register/);
assert(!JSON.stringify(mechanical).includes('Kit'));
const tentFirst=school(fromProgress({tent:true}));
assert.deepEqual(ids(tentFirst.entries),['tent']);
assert.match(tentFirst.goal,/brake/);
const paused=camp.tick;
m.questReading.add(camp);wait(240);
assert.equal(camp.tick,paused);
m.questReading.delete(camp);
close();

// Check optional found supplies, including the wooden case's reveal delay.
for(const site of ['lunch','supply']){
 contact(site,site==='supply'?40:10);
 const id=m.placedLootContainerId(at(site));
 tap('rare-chest:'+id);
 if(site==='supply'){assert.equal(camp.stationPanel,undefined);wait(70)}
 assert.equal(camp.stationPanel,'rare-cache');
 assert(m.takeAllLootChestRewards(camp)>0);
 assert.equal(m.takeAllLootChestRewards(camp),0);
 close();
 assert.equal(m.lootChestRemaining(checkpoint(site),id),0);
}

contact('tent');
tap('wind-tent:READ');
assert(m.atPatchEvidence(camp));
assert.deepEqual(m.patchEvidence(camp),m.windRecords.tent);
assert.match(m.patchEvidence(camp).text,/Kit/);
close();
const both=school(camp);
assert.deepEqual(ids(both.entries),['cart','tent']);
assert.match(both.entries[1].text,/safe/);
assert.match(both.goal,/brake/);
for(const site of ['bench','spring','tank']){
 contact(site);
 tap('wind-'+site+':CHECK');
 inPlay('result',/Pump to the south/);
 assert.deepEqual(state(),{cart:true,tent:true});
}
contact('pump');
const brake=ctrl.sample(camp).action;
contact('bench');
assert(!brake.interaction.perform());
assert(!ctrl.press(camp,brake));
contact('pump');
tap('wind-pump:RELEASE');
assert.equal(m.fieldWork(camp).action,'gather');
inPlay('result',/Valve to the north/);
assert.match(school(camp).goal,/red valve/);
const base={x:0,y:0,scale:.47};
assert.equal(m.windReveal(camp,base,844,390),base);
const cameraWorld={...camp,tick:camp.tick+150};
const shot=m.windReveal(cameraWorld,base,844,390);
assert(shot.scale<base.scale);
assert((at('pump').y-735-shot.y)*shot.scale>0,'Blade tips in frame');
assert.equal(m.windReveal({...cameraWorld,weather:{reducedMotion:true}},base,844,390),base);
assert.equal(m.windReveal({...camp,tick:camp.tick+360},base,844,390),base);
assert.equal(ctrl.sample(camp).action.label,'CHECK');
assert(!brake.interaction.perform());
assert(checkpoint('pump').progression.windPass.pump);
contact('tank');
tap('wind-tank:OPEN');
assert(state().tank);
inPlay('reward',/Clean water at Lantern Fold/);
assert.match(school(camp).goal,/harness/);
assert(checkpoint('water').progression.windPass.tank);

// Recreate a v1 save halfway through the trip, stopped at the old valve.
// Restoring it should move the remaining goal, not the player or their progress.
const v1=save(),oldCamp=v1.worlds[0][1];
oldCamp.layout.windPassVersion=1;
oldCamp.layout.items=oldCamp.layout.items.filter(p=>p.id!=='wind-bell');
for(const [site,x,y] of [['tank',-2280,-7800],['tent',-1335,-7000],['spring',-912,-7045],['bench',-960,-6700]]){
 Object.assign(oldCamp.layout.items.find(p=>p.id==='wind-'+site),{x,y});
}
Object.assign(oldCamp.player,{x:-2280,y:-7755});
oldCamp.patchQuest.noteRead=true;
const resumed=reload(v1);
assert.deepEqual(resumed.progression.windPass,state());
assert.equal(resumed.layout.windPassVersion,2);
assert.deepEqual([resumed.player.x,resumed.player.y],[-2280,-7755]);
assert(!m.worldBlocked(resumed,resumed.player.x,resumed.player.y,19));
assert.deepEqual(ids(m.questLedger(resumed)),['patch','wind']);
assert.equal(m.lootChestRemaining(resumed,m.placedLootContainerId(at('supply'))),0);
for(const site of ['tank','tent','spring','bench','bell'])assert.deepEqual(m.windFixture(resumed.layout,site),at(site));
assert.deepEqual(school(resumed).destination,{x:at('bench').x,y:at('bench').y+45});

contact('spring');
camp.thirst=65;
tap('wind-spring:DRINK');
assert.equal(camp.thirst,100);
assert.equal(m.fieldWork(camp).action,'drink');
assert(!camp.stationPanel);
camp.thirst=95;
assert(ctrl.sample(camp).action.disabled);
wait(125);
tap('wind-spring:DRINK');
assert.equal(camp.thirst,100);

contact('bench');
const before=checkpoint('bench');
const fit=ctrl.sample(camp).action;
tap('wind-bench:FIT');
assert(!fit.interaction.perform(),'No double claim');
inPlay('reward',/20%/);
assert.equal(ctrl.sample(camp).action.label,'CHECK');
assert.deepEqual(camp.waypoint,pinned);
const after=checkpoint('harness');
assert.deepEqual(after.progression.windPass,{cart:true,tent:true,pump:true,tank:true,harness:true});
assert.equal(m.windPassInteraction(after).shortLabel,'CHECK');
assert.equal(after.stationPanel,undefined);
const done=school(after);
assert(done.complete&&!done.destination);
assert.match(done.goal,/20%/);
assert.deepEqual(ids(done.entries),['cart','pump','tent','bench']);
assert.deepEqual(done.entries.map(e=>e.plate),ids(done.entries));
assert.match(done.entries.at(-1).text,/20%/);
assert.equal(m.patchJournal(after),undefined,'The rescued school register does not start the Patch quest');
assert.deepEqual(ids(m.questLedger(after)),['wind']);
after.patchQuest.noteRead=true;
const journal=m.patchJournal(after);
assert.equal(journal.entries.at(-1).id,'note','Preserve current Patch instruction');
const mixed=m.questLedger(after);
assert.deepEqual(ids(mixed),['patch','wind']);
assert.deepEqual(ids(mixed[0].entries),['note']);
assert(!mixed[0].complete&&mixed[0].destination);
assert.deepEqual(mixed[1],done,'Patch progress never overwrites the school reward');
const relay=m.questLedger({...after,patchQuest:{...after.patchQuest,suppliesDelivered:true,nameIntroduced:true,relayLogRead:true}});
assert.deepEqual(ids(relay),['relay','patch','wind'],'Current lead first, completed quests stay separate');
assert.deepEqual(ids(relay[0].entries),['relay','log']);
assert.match(relay[0].goal,/946/);
assert.equal(relay[1].entries.at(-1).id,'home');
assert.match(relay[2].entries[0].text,/empty wagon/);
assert.equal(m.lootChestRemaining(after,m.placedLootContainerId(at('supply'))),0);
const spend=w=>{
 const old=w.player.stamina;
 m.movePlayer(w,{x:0,y:1},true);
 assert(w.player.sprinting);
 return old-w.player.stamina;
};
assert(Math.abs(spend(after)/spend(before)-.8)<1e-6,'20% less actual sprint drain, loaded');
const forged=save();
for(const bad of [{tank:true},{harness:true},{pump:1},[],null]){
 forged.worlds[0][1].progression.windPass=bad;
 assert.throws(()=>reload(forged),/Wind Pass/);
}
const storage=new Map();
const store=new m.NativeRunSaveStore({getItem:async k=>storage.get(k)??null,setItem:async (k,v)=>storage.set(k,v)});
await store.save(store.prepare(travel));
assert.equal(store.error,'');
assert.deepEqual((await store.load()).worlds[0][1].progression.windPass,state());
checkLayout();
console.log('PASS Wind Pass fresh, legacy and v1 saves, quest ledger, collision, loot, water, harness, web + native save formats and co-op poses');
