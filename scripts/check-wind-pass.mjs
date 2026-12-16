#!/usr/bin/env node
// Interaction, migration and reward tests. Set up contact positions directly.
// Optional --world <snapshot> --snapshots <directory> uses solo-route defaults.
import assert from 'node:assert/strict';
import {startSoloRoute} from './solo-route.mjs';

const {m,camp,ctrl,travel,tap,wait,checkpoint,checkLayout}=await startSoloRoute({
 extraModules:['wind-story-data','wind-moment','wind-pass','wind-pass-quest','world-layout','patch-evidence','patch-field-notes','coop-protocol','field-work','../native/run-save-store'],
});
const layout=camp.layout;
assert.equal(layout.windPassVersion,1);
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
assert.equal(restored.layout.items.length,layout.items.length);
assert.equal(restored.layout.windPassVersion,1);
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
assert.match(arrival.wind.line,/children/);
assert(!arrival.guidance);
for(const key of ['wind-cart:READ','wind-bench:FIT','wind-tank:CHECK','wind-tank:OPEN'])assert(m.opensPatchPanelOnRelease(key));
tap('wind-cart:READ');
assert(m.atPatchEvidence(camp));
assert.match(m.patchEvidence(camp).text,/East Relay/);
assert.equal(ctrl.sample(camp).stationPanel,'patch-evidence');
assert.deepEqual(checkpoint('roll-call').progression.windPass,{cart:true});
assert.match(m.windFrames(camp,'cart')[1].goal,/tent/);
assert(!JSON.stringify(m.windFrames(camp,'journal')).includes('All eighteen children safe'));
const fromProgress=progress=>({...camp,progression:{...camp.progression,windPass:progress}});
const mechanical=fromProgress({pump:true,tank:true});
const [log,water]=m.windFrames(mechanical,'pump');
assert.match(log.line,/rescue harness/);
assert.match(water.goal,/bench/);
assert.match(m.windFrames(mechanical,'journal')[0].goal,/harness/);
assert(!JSON.stringify(m.windFrames(mechanical,'journal')).includes('Kit'));
assert.match(m.windFrames(fromProgress({tent:true}),'tent')[1].goal,/northwest/);
assert.match(m.windFrames(fromProgress({cart:true,tent:true}),'cart')[1].body,/safe/);
assert.match(m.windFrames({...camp,patchQuest:{relayLogRead:true}},'cart')[1].body,/empty wagon/);
const paused=camp.tick;
m.windReading.add(camp);wait(240);
assert.equal(camp.tick,paused);
m.windReading.delete(camp);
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
assert.match(m.patchEvidence(camp).text,/Kit/);
close();
for(const site of ['bench','spring','tank']){
 contact(site);
 tap('wind-'+site+':CHECK');
 assert.equal(ctrl.sample(camp).stationPanel,'patch-evidence');
 assert.equal(m.patchEvidence(camp).wind,'pump');
 assert.match(m.windFrames(camp,'pump')[1].goal,/brake/);
 close();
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
assert.match(ctrl.sample(camp).wind.task,/red valve/);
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
assert.equal(m.patchEvidence(camp).wind,'pump');
assert.match(m.windFrames(camp,'pump')[1].title,/Clean water restored/);
close();
assert.match(ctrl.sample(camp).wind.task,/Lantern Fold/);
assert(checkpoint('water').progression.windPass.tank);
contact('spring');
camp.thirst=65;
tap('wind-spring:DRINK');
assert.equal(camp.thirst,100);
assert.equal(m.fieldWork(camp).action,'drink');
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
assert.equal(ctrl.sample(camp).stationPanel,'patch-evidence');
assert.equal(m.patchEvidence(camp).wind,'bench');
assert(m.windFrames(camp,'bench')[0].reward);
assert.match(m.patchEvidence(camp).annotation,/20%/);
close();
assert.equal(ctrl.sample(camp).action.label,'CHECK');
assert.deepEqual(camp.waypoint,pinned);
const after=checkpoint('harness');
assert.deepEqual(after.progression.windPass,{cart:true,tent:true,pump:true,tank:true,harness:true});
assert.equal(m.windPassInteraction(after).shortLabel,'CHECK');
assert.equal(after.stationPanel,undefined);
assert.equal(m.windFrames(after,'journal').length,5);
assert.match(m.windFrames(after,'journal')[0].body,/20%/);
assert.equal(m.patchJournal(after),undefined,'The rescued school register does not start the Patch quest');
after.patchQuest.noteRead=true;
const journal=m.patchJournal(after);
assert.equal(journal.entries.at(-1).id,'note','Preserve current Patch instruction');
const pages=journal.entries.filter(e=>e.id.startsWith('wind-'));
assert.deepEqual(pages.map(e=>e.id),['wind-cart','wind-tent','wind-tank','wind-bench']);
assert.match(pages.at(-1).text,/20%/);
assert.match(m.fieldNoteArt(pages[1].id),/tent.webp/);
assert.deepEqual(m.windJournalEntries({pump:true}).map(e=>e.id),['wind-tank'],'No undiscovered letters');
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
console.log('PASS Wind Pass old and fresh runs, collision, clues, loot, water, harness, web + native save formats and co-op poses');
