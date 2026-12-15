#!/usr/bin/env node
// Continue the linked camp → Patch → relay run through the next scheduled raid.
// node scripts/check-solo-return.mjs --resume 06-torch-lit.json [--world snapshot.json] [--snapshots dir]
import assert from 'node:assert/strict';
import {startSoloRoute} from './solo-route.mjs';

const {m,camp,ctrl,q,checkpoint,path,walk,tick,wait,tap,press,checkLayout}=await startSoloRoute({
 requireResume:true,extraModules:['torch','camp-repair-site','camp-restoration','survival-cycle','expedition-inventory','camp-hud','camp-siege'],
});
const player=camp.player,chest=m.campLootChest(camp),home={x:chest.x,y:chest.y+78};
const gap=()=>m.distance(q.position,home);
const distance=point=>m.distance(player,point);
const equip=item=>assert(m.selectQuickItem(camp,item),'Equip '+item);
function check(label){
 const saved=checkpoint(label);
 assert.equal(saved.patchQuest.command,q.command);
 assert(saved.patchQuest.relayRewardClaimed&&saved.tools.torch);
 assert.equal(saved.torchOn,camp.torchOn);
 assert.equal(saved.phaseLeft,camp.phaseLeft);
 assert.equal(saved.round,camp.round);
 assert.equal(m.lootChestRemaining(saved,chest.id),0,'The reward stays claimed');
 assert.equal(m.daylightSeconds(saved.cycle),600);
}
function checkBeam(){
 const beam=m.torchBeam(camp);
 assert(beam&&Object.values(beam).every(Number.isFinite)&&beam.range>0,'Lit torch projects a beam');
}
function command(choice){
 tap('patch:robot');
 while(m.patchChat(camp)?.choices.some(c=>c.id==='more'))assert(m.choosePatchChat(camp,'more'));
 assert(m.choosePatchChat(camp,choice));
 assert.equal(q.command,choice);
}
function steer(point,sprint=false){
 const len=distance(point)||1;
 tick({x:(point.x-player.x)/len,y:(point.y-player.y)/len},sprint);
}

assert(q.suppliesDelivered&&q.relayRewardClaimed&&camp.tools.torch&&camp.torchOn,'Resume after lighting the relay torch');
assert(camp.phase==='day'&&camp.round===3&&m.cycleStatus(camp).longDay,'Use the linked Day 3 save');
checkBeam();
check('resumed');
wait(65);
path({x:q.position.x-48,y:q.position.y+5});
command('follow');
tick();
path(m.campRepairSite(camp,'well'));
checkBeam();
tap('camp:drink');
tick();
path(camp.layout.spawn);
equip('apple');
assert(!m.torchBeam(camp));
for(let i=0;i<2;i++){
 const {action}=ctrl.sample(camp);
 assert(action.key.startsWith('eat:apple:'));
 tap(action.key);
 wait(72);
}
assert.equal(m.itemCount(camp,'apple'),1);
// Repair the damage left by Night 2 using supplies carried home with Patch.
equip('repairHammer');
path(m.campRepairSite(camp,'workshop'));
const full=m.buildingMaxHp(camp,'workshop');
assert(m.buildingHp(camp,'workshop')<full);
const {repairAction,action}=ctrl.sample(camp);
assert((repairAction??action).repair);
assert(repairAction?ctrl.pressRepair(camp,repairAction):ctrl.press(camp,action));
wait(360);
ctrl.release();
tick();
assert.equal(m.buildingHp(camp,'workshop'),full);
equip('torch');
path(camp.progression.camp);
wait(90);
checkBeam();
assert(distance(q.position)<130,'Patch followed back to HQ');
while(camp.phaseLeft>59.9)tick();
assert.match(m.campRaidNotice(camp),/^Raid at dusk/);
check('warning');
while(camp.phase==='day'&&camp.tick<1140*60)tick();
assert.equal(camp.phase,'night');
assert.equal(camp.tick,1140*60);
assert.equal(camp.phaseLeft,90);
assert.equal(m.campRaidNotice(camp),'Defend camp');
check('dusk');
checkBeam();
tap('torch:true');
assert(!m.torchBeam(camp));
wait(20);
tap('torch:false');
checkBeam();
wait(60);
equip('woodenSpear');
assert(!m.torchBeam(camp));

// Sprint to intercept the scheduled raiders, then face and hold the attack.
const kills=camp.kills,seen=new Map();
let attacked=false;
while(camp.phase==='night'){
 assert(camp.tick<1230*60,'Dawn did not arrive on schedule');
 const enemy=camp.enemies.filter(e=>e.hp>0&&e.siegeNight===3).sort((a,b)=>distance(a)-distance(b))[0];
 if(!enemy){ctrl.release();tick();continue}
 if(!seen.has(enemy.id)){
  if(!seen.size)assert.equal(m.timeOf(camp),1144.5);
  seen.set(enemy.id,enemy.kind);
 }
 if(distance(enemy)<=172&&m.lineClear(player,enemy,camp)){
  if(!attacked){check('attack');attacked=true}
  if(!ctrl.holdingAttack){steer(enemy);press('attack')}
  else if(camp.tick%10===0)steer(enemy);
  else tick();
 }else{
  ctrl.release();
  const next=m.pathTo(player,enemy,camp,5000,24).find(p=>distance(p)>12)||enemy;
  steer(next,true);
 }
}
ctrl.release();
assert.deepEqual([...seen.values()],m.wavePlan(3));
assert.equal(camp.kills-kills,5);
assert.equal(camp.round,4);
assert.equal(camp.phaseLeft,600);
assert.equal(camp.progression.siege.ended,3);
assert.equal(camp.tick,1230*60);
assert(!m.campRaidNotice(camp));
assert.equal(q.command,'follow');
check('day-four');

// Patch has a long trail from the fight, but the home spot is a few steps away.
// Sending him home should never replay the circuit around the whole camp.
equip('torch');
checkBeam();
wait(65);
walk(q.position,52);
const start=gap(),sent=camp.tick;
assert(start>65&&start<340&&q.homeTrail.length>2,'Return begins near the chest with a real trail');
command('camp');
while(q.command==='camp'&&camp.tick-sent<120){
 tick();
 assert(gap()<=start,'Patch walked away from a clear home spot to retrace the raid');
}
assert.equal(q.command,'stay');
assert(gap()<65);
assert.equal(q.homeTrail.length,1);
check('home');
checkLayout();
console.log('PASS Night 3,',seen.size,'raid kills, HQ',camp.progression.hqHp,'Patch returned in',((camp.tick-sent)*m.STEP).toFixed(2)+'s');
