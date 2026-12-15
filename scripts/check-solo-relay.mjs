#!/usr/bin/env node
// Continue the actual post-raid W-6 save from check-solo-patch.mjs.
// node scripts/check-solo-relay.mjs --resume 16-parcel-claimed.json [--world snapshot.json] [--snapshots dir]
import assert from 'node:assert/strict';
import {startSoloRoute} from './solo-route.mjs';

const {m,camp,ctrl,q,checkpoint,path,walk,tap,wait,checkLayout}=await startSoloRoute({
 requireResume:true,extraModules:['east-relay','patch-evidence','patch-letter'],
});
assert(q.suppliesDelivered&&q.nameIntroduced,'Welcome Patch home before heading to the relay');
assert(!q.relayLogRead&&!q.relayRewardClaimed&&!camp.tools.torch);
assert(!m.selectQuickItem(camp,'torch'));
assert(!m.examinePatchSite(camp,'relay'),'A map clue cannot read the log from camp');
const chest=m.campLootChest(camp);
assert.equal(m.lootChestRemaining(camp,chest.id),0,'Take the original parcel first');
const site=m.eastRelaySite(camp.layout);
assert(site&&!m.worldBlocked(camp,site.x,site.y,19),'Relay doorstep is accessible');
checkpoint('clue','East rail relay');
assert.equal(m.distance(m.patchMapLead(camp),site),0,'The clue targets the actual door');
const clue=m.patchJournal(camp);
assert.equal(clue.relay,'inspect');
assert.match(clue.entries.at(-1).text,/east relay/i);
assert(m.patchLetterPostscript(camp).includes(clue.entries.at(-1).text));
assert(!clue.entries.some(page=>page.id==='log'||page.id==='torch'));
assert.match(ctrl.sample(camp).patchTracker,/relay log/i);

path(m.patchMapLead(camp));
const inspect=ctrl.sample(camp).action;
assert.equal(inspect.label,'INSPECT');
checkpoint('door','East rail relay');
walk({x:site.x,y:site.y+110});
assert(!ctrl.press(camp,inspect),'Walking away invalidates a stale inspect action');
assert(!m.examinePatchSite(camp,'relay')&&!q.relayLogRead);
walk(site);
tap('patch:relay');
wait(60);
assert.equal(ctrl.sample(camp).stationPanel,'patch-evidence');
assert(m.atPatchEvidence(camp));
const entry=m.patchEvidence(camp);
assert.match(entry.text,/empty wagon/);
const code=entry.annotation.match(/\b\d{3}\b/)?.[0];
assert(code,'Relay log includes the torch case combination');
assert(q.relayLogRead&&!q.relayRewardClaimed&&!camp.tools.torch);
camp.stationPanel=undefined;
wait(1);
assert(!m.examinePatchSite(camp,'relay')&&!ctrl.press(camp,inspect),'The log triggers once');
assert.equal(m.lootChestRemaining(camp,chest.id),0,'No remote reward');
const log=checkpoint('log','Camp chest');
assert(log.patchQuest.relayLogRead&&!log.tools.torch,'The unclaimed reward survives a save');
const opened=m.patchJournal(log);
assert.equal(opened.relay,'claim');
assert(opened.objective.includes(code));
assert(opened.entries.find(page=>page.id==='log').text.includes(code));
assert.match(ctrl.sample(camp).patchTracker,/torch.*Camp chest/i);

// Stay south of the Brutes at the main gate on the way back.
path(m.yardPoint(1200,1180));
path(m.patchMapLead(camp));
assert(m.distance(camp.player,chest)<100);
checkpoint('return','Camp chest');
tap('rare-chest:'+chest.id);
assert.equal(camp.stationPanel,'rare-cache');
assert.equal(m.lootChestRemaining(camp,chest.id),1);
assert(m.lootChestRewards(chest.id).find(item=>item.kind==='torch').description.includes(code));
assert.equal(m.takeAllLootChestRewards(camp),1);
assert(q.relayRewardClaimed&&camp.tools.torch);
assert.equal(m.takeAllLootChestRewards(camp),0);
camp.stationPanel=undefined;
const claimed=checkpoint('claimed');
assert(claimed.tools.torch&&claimed.patchQuest.relayRewardClaimed);
assert.equal(m.relayLead(claimed),undefined);
assert.equal(m.patchJournal(claimed).entries.at(-1).id,'torch');
assert(m.availableQuickItems(ctrl.sample(camp)).some(item=>item.id==='torch'));
assert(m.openLootChest(claimed,chest.id));
assert.equal(m.lootChestRemaining(claimed,chest.id),0,'Loading never refills the chest');
assert.equal(m.takeAllLootChestRewards(claimed),0,'Reopening after a reload grants nothing');

// Outside the chest prompt the quick bar exposes the normal light switch.
path(camp.layout.spawn);
assert(m.selectQuickItem(camp,'torch'));
assert(camp.torchOn);
assert.equal(ctrl.sample(camp).action.label,'OFF');
tap('torch:true');
assert(!camp.torchOn);
assert.equal(ctrl.sample(camp).action.label,'LIGHT');
tap('torch:false');
assert(camp.torchOn);
const lit=checkpoint('torch-lit');
assert(lit.torchOn&&lit.tools.torch&&lit.patchQuest.relayRewardClaimed);
assert.equal(m.selectedQuickItem(lit),'torch');
checkLayout();
console.log('PASS East rail relay, return, one-time reward and lit torch.',Math.round(camp.phaseLeft),'seconds left in',camp.phase);
