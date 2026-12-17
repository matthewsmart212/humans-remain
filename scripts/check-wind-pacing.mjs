#!/usr/bin/env node
// Use contact positions to isolate UI timing. check-wind-walk covers the route.
import assert from 'node:assert/strict';
import {startSoloRoute} from './solo-route.mjs';

const {m,camp,ctrl,tap,wait,checkpoint,checkLayout}=await startSoloRoute({
 extraModules:['wind-pass-quest','survival-cycle','wind-bell','quest-reading'],
});
function contact(w,site){
 const p=m.windFixture(w.layout,site);
 assert(p,site);
 Object.assign(w.player,{x:p.x,y:p.y+45*p.scale,direction:'up'});
 assert(!m.worldBlocked(w,w.player.x,w.player.y,19),site+' approach');
}
const sample=()=>ctrl.sample(camp);
const fresh=()=>m.createCampPlaySession(camp.layout,undefined,'survival');

// Passing one site after another must not issue a series of instructions.
contact(camp,'cart');
const intro=sample();
assert.equal(intro.wind.kind,'thought');
assert(!intro.guidance&&!intro.hasJournal);
assert(!m.sameFieldKit(intro,{...intro,hasJournal:true}));
wait(100);
contact(camp,'pump');
assert.equal(sample().wind,intro.wind,'Changing targets should not interrupt the first thought');
wait(150);
for(const site of ['tank','tent','spring','bench','cart']){
 contact(camp,site);
 assert(!sample().wind&&!sample().guidance,site+' should be quiet');
}
assert(m.opensPatchPanelOnRelease('wind-cart:READ'));
assert(m.opensPatchPanelOnRelease('wind-tent:READ'));
for(const key of ['wind-tank:CHECK','wind-pump:RELEASE','wind-tank:OPEN','wind-spring:FILL','wind-spring:DRINK','wind-bell:CHECK','wind-bench:FIT','wind-bell:RING'])
 assert(!m.opensPatchPanelOnRelease(key));
tap('wind-cart:READ');
assert.equal(sample().stationPanel,'patch-evidence');
assert(sample().hasJournal&&!sample().wind);
assert(m.isWindQuestStart(camp));
assert(!m.isWindQuestStart(checkpoint('first-page')));
camp.stationPanel=undefined;
assert(!m.isWindQuestStart(camp));
tap('wind-cart:READ');
assert(!m.isWindQuestStart(camp),'Rereading a letter is not a second quest');
camp.stationPanel=undefined;
contact(camp,'tent');
tap('wind-tent:READ');
assert(!m.isWindQuestStart(camp),'The second register continues the quest');
camp.stationPanel=undefined;

function result(site,verb,kind,pattern){
 contact(camp,site);
 tap('wind-'+site+':'+verb);
 const hud=sample();
 assert(!hud.stationPanel&&!hud.guidance);
 assert.equal(hud.wind?.kind,kind);
 assert.match(hud.wind.text,pattern);
 assert(hud.wind.text.length<=44,'Result should fit on a phone');
 return hud.wind;
}
const dry=result('spring','CHECK','result',/Spring dry/);
wait(120);
assert.equal(result('spring','CHECK','result',/Spring dry/),dry);
wait(130);
assert(!sample().wind,'Rapid taps do not restart the same line');
assert.deepEqual(camp.progression.windPass,{cart:true,tent:true});
result('bench','CHECK','result',/Pump/);
result('tank','CHECK','result',/Tank empty/);
result('pump','RELEASE','result',/Valve/);
result('tank','OPEN','reward',/Lantern Fold/);
result('spring','FILL','result',/cup/i);
assert(!sample().stationPanel);
contact(camp,'bell');
tap('wind-bell:RING');
assert.equal(m.windBellStrike(camp),camp.tick);
assert(!sample().stationPanel);
const ringing=camp.tick;
const closeSignal=m.beginQuestReading(camp);
assert(!sample().wind);
wait(360);
assert.equal(camp.tick,ringing,'Reading pauses the delivery clock');
closeSignal();
wait(235);
assert(!sample().wind,'Give the notes space before the response');
wait(20);
assert.equal(sample().wind?.kind,'thought');
assert.match(sample().wind.text,/Two/);
wait(Math.ceil(m.LINE_SECONDS/m.STEP)-255);
result('bench','FIT','gear',/\+8 kg.*20%/);
const closeBook=m.beginQuestReading(camp);
assert(!sample().wind,'Do not repeat the reward behind the journal');
closeBook();
assert(!sample().wind);
const saved=checkpoint('fitted');
assert(saved.progression.windPass.harness);
const resumed=new m.FieldKitController().sample(saved);
assert(resumed.hasJournal&&!resumed.wind&&!resumed.guidance,'No replay or starter-camp chores on resume');
wait(340);
assert(!sample().wind);
result('bench','CHECK','result',/20%/);

// A warning preempts the caption and the old caption never pops back up.
camp.thirst=10;
assert.match(sample().notice,/Low water/);
assert(!sample().wind);
camp.thirst=100;
assert(!sample().wind);
contact(camp,'bell');
tap('wind-bell:RING');
assert.equal(m.windBellStrike(camp),camp.tick);
assert(!ctrl.press(camp,sample().action),'A second strike needs a cooldown');
wait(255);
assert(!sample().wind,'Repeat strikes never replay the first answer');
assert.equal(sample().rescueHarness,true);
const travelling=fresh(),hud=new m.FieldKitController();
contact(travelling,'tent');
travelling.patchQuest.discovered=true;
const first=hud.sample(travelling);
assert(first.hasJournal&&first.patchTracker&&!first.guidance);
assert.equal(first.wind?.kind,'thought');
travelling.round=m.FIRST_CAMP_RAID_NIGHT;
travelling.phaseLeft=m.RUN_DAY_SECONDS;
assert.match(hud.sample(travelling).guidance,/Raid tonight/);
assert(!hud.sample(travelling).wind);
travelling.phaseLeft=55;
assert(hud.sample(travelling).campThreat&&!hud.sample(travelling).wind);
// Approaching the summit first never bypasses the spring or opens a reader.
const bell=fresh(),ringer=new m.FieldKitController();
contact(bell,'bell');
const ring=ringer.sample(bell);
assert.equal(ring.action.key,'wind-bell:CHECK');
assert(!ring.wind&&!ring.hasJournal);
assert(ringer.press(bell,ring.action));
ringer.release();
assert.equal(m.windBellStrike(bell),undefined);
assert(!bell.progression.windPass&&!bell.stationPanel&&!ringer.sample(bell).hasJournal);

// The pump can unlock the book without a register. Reading the tent
// after that will not announce the same quest a second time.
const pump=fresh(),operator=new m.FieldKitController();
contact(pump,'pump');
assert(operator.press(pump,operator.sample(pump).action));
operator.release();
assert(operator.sample(pump).hasJournal);
contact(pump,'tent');
assert(operator.press(pump,operator.sample(pump).action));
assert(!m.isWindQuestStart(pump));
checkLayout();
console.log('PASS Wind Pass pacing, brief reactions, priority survival warnings, quiet reload and mixed quest HUD');
