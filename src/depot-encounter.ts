import {RESTORATION_HALL_ID} from './robot-yard-rooms';
import {angleDelta,COMBAT_DODGE} from './combat-model';
import {BRUTE} from './brute-model';
import {combatEnemyBody} from './enemy-types';
import {DEPOT_PATROLS,DEPOT_POINTS,depotEnabled,inDepotWorkshop} from './depot-layout';
import {DEPOT_MEMBERS,YARDKEEPER_PRESS,depotCabinetUnlocked,type DepotMember,type DepotPatrol} from './depot-raid-state';
import {damagePlayer,distance,facing,lineClear,moveBody,pathTo,STEP,timeOf,withinActionReach,worldBlocked,type Enemy,type Vec,type World} from './survival-engine';
import type {spawnCombatEnemyAt} from './studio-combat';
export {yardkeeperDefeated} from './depot-raid-state';

const ROSTER_RANGE=1050,RETREAT_RANGE=1450;
const entranceOffset={x:DEPOT_POINTS.workshopDoor.x-DEPOT_POINTS.yardkeeper.x,y:DEPOT_POINTS.workshopDoor.y-DEPOT_POINTS.yardkeeper.y};
const keeperDirection=facing(entranceOffset.x,entranceOffset.y),keeperAngle=Math.atan2(entranceOffset.y,entranceOffset.x);
const guardHome=(id:DepotMember)=>id==='yardkeeper'?DEPOT_POINTS.yardkeeper:DEPOT_PATROLS[id][0];
const maxHealth=(id:DepotMember)=>id==='yardkeeper'?320:id.startsWith('outer')?80:104;

function encounterWorld(w:World){return !!w.progression&&!w.scene&&depotEnabled(w.layout)&&w.phase!=='over'}
function raid(w:World){return w.depotRaid??={bayActive:false,defeated:[]}}

export function activateDepotBay(w:World){
 if(!encounterWorld(w)||!w.patchQuest?.depotCabinetScanned||w.patchQuest.servoClaimed||w.depotRaid?.bayActive||w.player.hp<=0||w.player.downedUntil||!withinActionReach(w,DEPOT_POINTS.scanner,80))return false;
 raid(w).bayActive=true;
 w.repairCheckpoint=true;
 w.notice=depotCabinetUnlocked(w)?'Repair bay powered · W-6 cabinet unlocked':'Repair bay powered · Yardkeeper interlock active';
 w.noticeUntil=timeOf(w)+3.5;
 return true;
}

function clearSlot(w:World,id:DepotMember,body:number){
 const home=guardHome(id);
 // The workshop already exists while its terrain is streaming. Check the
 // real floor and props when placing its occupant, including cold resumes.
 const ground=id==='yardkeeper'&&w.outdoorReady?{...w,outdoorReady:undefined}:w;
 // An owner-placed prop can cover a patrol start. Try a few local positions
 // without spawning through the workshop walls or on the survivor.
 for(const radius of [0,54,104]){
  const count=radius?8:1;
  for(let i=0;i<count;i++){
   const angle=i*Math.PI/4,p={x:home.x+Math.cos(angle)*radius,y:home.y+Math.sin(angle)*radius};
   if(id==='yardkeeper'&&!inDepotWorkshop(p)||worldBlocked(ground,p.x,p.y,body)||distance(p,w.player)<body+25)continue;
   return p;
  }
 }
}

function faceWorkshopDoor(e:Enemy){
 e.brute!.direction=e.motion!.direction=keeperDirection;
 e.brute!.angle=e.motion!.angle=keeperAngle;
}

function spawnSlot(w:World,id:DepotMember,spawn:typeof spawnCombatEnemyAt){
 const kind=id==='yardkeeper'?'iron-brute':'scrap-walker';
 const position=clearSlot(w,id,combatEnemyBody(kind));
 if(!position)return;
 const enemy=spawn(w,kind,position,undefined,id);
 if(!enemy)return;
 enemy.maxHp=maxHealth(id);
 enemy.hp=Math.min(enemy.maxHp,w.depotRaid?.health?.[id]??enemy.maxHp);
 if(enemy.motion){
  enemy.motion.healthFrom=enemy.hp;
  if(id==='outer-west'||id==='outer-east'){
   enemy.motion.direction='down';enemy.motion.angle=Math.PI/2;
  }
 }
 if(id==='yardkeeper'){
  enemy.attackAt=timeOf(w)+1.2;
  // The resident faces the workshop entrance while the survivor approaches.
  faceWorkshopDoor(enemy);
 }
}

function populateSlot(w:World,id:DepotMember,spawn:typeof spawnCombatEnemyAt){
 if(distance(w.player,guardHome(id))>ROSTER_RANGE||w.depotRaid?.defeated.includes(id)||w.enemies.some(e=>e.depot===id))return;
 if(id==='yardkeeper'&&w.patchQuest?.servoClaimed)return;
 raid(w);spawnSlot(w,id,spawn);
}

/** New sessions and old saves starting at the workshop need its occupant in
 * the first playable frame, even between the regular roster updates. */
export function prepareDepotResident(w:World,spawn:typeof spawnCombatEnemyAt){
 if(!encounterWorld(w))return;
 const resident=w.enemies.find(e=>e.depot==='yardkeeper');
 if(resident){
  // Older rooms had their west wall and benches farther back. Keep the same
  // living enemy, health and ID when its saved footing is now solid.
  if(!inDepotWorkshop(resident)||worldBlocked(w,resident.x,resident.y,BRUTE.body)){
   const position=clearSlot(w,'yardkeeper',BRUTE.body);
   if(position)Object.assign(resident,position);
  }
 }else populateSlot(w,'yardkeeper',spawn);
}

/** Keep the remote district out of the active enemy/art budgets. Slot identity,
 * defeats and surviving health outlive both distance culling and save/restore. */
export function stepDepotRoster(w:World,spawn:typeof spawnCombatEnemyAt){
 if(!encounterWorld(w)||w.tick%24!==0)return;
 const state=w.depotRaid;
 if(state){
  let retired=false;
  for(const enemy of w.enemies){
   if(!enemy.depot||enemy.hp<=0||distance(w.player,guardHome(enemy.depot))<=RETREAT_RANGE)continue;
   retired=true;
   if(enemy.hp<enemy.maxHp)(state.health??={})[enemy.depot]=enemy.hp;
  }
  if(retired)w.enemies=w.enemies.filter(e=>!e.depot||distance(w.player,guardHome(e.depot))<=RETREAT_RANGE);
 }
 for(const id of DEPOT_MEMBERS)populateSlot(w,id,spawn);
}

function patrolStep(w:World,e:Enemy,target:Vec,speed:number,body:number){
 const t=timeOf(w),motion=e.motion;
 if(!motion)return;
 const dx=target.x-e.x,dy=target.y-e.y,len=Math.hypot(dx,dy);
 if(len<4)return;
 let next=target;
 if(e.path[0]&&distance(e,e.path[0])<8)e.path.shift();
 if(e.path.length)next=e.path[0];
 const oldX=e.x,oldY=e.y,gap=distance(e,next),amount=Math.min(gap,speed*STEP);
 if(gap>.01)moveBody(w,e,(next.x-e.x)/gap*amount,(next.y-e.y)/gap*amount,body);
 const travelled=Math.hypot(e.x-oldX,e.y-oldY);
 e.moving=travelled>.04;
 if(e.moving){e.walkDistance=(e.walkDistance??0)+travelled;motion.direction=facing(e.x-oldX,e.y-oldY);motion.angle=Math.atan2(e.y-oldY,e.x-oldX);e.faceRight=e.x>oldX}
 if(travelled<amount*.35&&t>=e.repathAt){
  e.path=pathTo(e,target,w,650,body);
  e.repathAt=t+1.1+(e.id%5)*.11;
 }
}

function guardStep(w:World,e:Enemy,id:DepotPatrol){
 const t=timeOf(w),motion=e.motion!;
 const route=DEPOT_PATROLS[id],home=route[0],target=w.player,d=distance(e,target);
 const sees=target.hp>0&&!target.downedUntil&&distance(home,target)<675&&
  (e.depotAlert&&d<490||d<295&&lineClear(e,target,w)||d<675&&t-motion.hitAt<2.2);
 if(sees){
  if(!e.depotAlert){e.depotAlert=true;e.path=[];e.repathAt=0}
  return false; // The normal Scrap Walker owns pursuit, wind-up, strikes and staggers.
 }
 if(e.depotAlert){
  e.depotAlert=false;e.path=[];e.repathAt=0;motion.phase='chase';motion.resolved=true;
 }
 if(!e.depotLeg)e.depotLeg=1;
 let goal=route[e.depotLeg-1];
 if(distance(e,goal)<9){e.depotLeg=e.depotLeg===1?2:1;goal=route[e.depotLeg-1];e.path=[]}
 patrolStep(w,e,goal,48,combatEnemyBody(e.kind));
 return true;
}

function yardkeeperStep(w:World,e:Enemy){
 const b=e.brute!,m=e.motion!,p=w.player,t=timeOf(w),age=t-b.since,press=YARDKEEPER_PRESS;
 function pose(phase:'stalk'|'melee-windup'|'melee-strike'|'slam-recover'){
  b.phase=phase;b.since=t;b.resolved=false;
  m.phase=phase==='stalk'?'chase':phase==='melee-windup'?'windup':phase==='melee-strike'?'strike':'recover';
  m.since=t;m.direction=b.direction;m.angle=b.angle;m.resolved=false;e.moving=false;
 }
 const hall=w.scene?.id===RESTORATION_HALL_ID;
 const inside=(hall||inDepotWorkshop(p))&&p.hp>0&&!p.downedUntil;
 if(!inside){
  if(b.phase!=='stalk')pose('stalk');
  if(e.depotAlert){e.path=[];e.depotAlert=false;e.attackAt=t+.65}
  if(hall)return;
  patrolStep(w,e,DEPOT_POINTS.yardkeeper,65,BRUTE.body);
  if(e.moving){b.direction=m.direction;b.angle=m.angle}
  else faceWorkshopDoor(e);
  return;
 }
 if(!e.depotAlert){e.depotAlert=true;e.path=[]}
 if(b.phase==='melee-windup'){if(age>=press.windup)pose('melee-strike');return}
 if(b.phase==='melee-strike'){
  if(!b.resolved){
   b.resolved=true;m.resolved=true;
   const hit=distance(e,p)<=press.reach&&Math.abs(angleDelta(Math.atan2(p.y-e.y,p.x-e.x),b.angle))<=press.halfArc&&lineClear(e,p,w);
   if(hit){
    if(w.dodge&&t-w.dodge.started<COMBAT_DODGE.invulnerable){
     if(w.combatStats)w.combatStats.evades++;
     w.effects.push({x:p.x,y:p.y,id:w.serial++,born:t,type:'evade',label:'EVADE'});
    }else if(damagePlayer(w,press.damage,false,e))moveBody(w,p,Math.cos(b.angle)*18,Math.sin(b.angle)*18);
   }
   w.effects.push({x:e.x+Math.cos(b.angle)*85,y:e.y+Math.sin(b.angle)*85,id:w.serial++,born:t,type:'brute-slam',label:'',radius:74,amount:1,direction:b.direction,angle:b.angle,enemyKind:'iron-brute'});
  }
  if(age>=press.strike){b.recovery=press.recovery;pose('slam-recover')}
  return;
 }
 if(b.phase==='stagger'||b.phase==='slam-recover'){
  if(age<(b.phase==='stagger'?BRUTE.stagger:press.recovery))return;
  pose('stalk');e.attackAt=Math.max(e.attackAt,t+.25);
 }
 if(distance(e,p)<=press.trigger&&lineClear(e,p,w)){
  if(t<e.attackAt){b.direction=m.direction=facing(p.x-e.x,p.y-e.y);return;}
  b.direction=facing(p.x-e.x,p.y-e.y);b.angle=Math.atan2(p.y-e.y,p.x-e.x);b.last='melee';b.poise=0;
  pose('melee-windup');
  w.effects.push({x:e.x,y:e.y,id:w.serial++,born:t,type:'brute-windup',label:'',angle:b.angle,direction:b.direction,enemyKind:'iron-brute'});
  return;
 }
 if(hall&&lineClear(e,p,w))e.path=[];
 patrolStep(w,e,p,89,BRUTE.body);b.direction=m.direction;b.angle=m.angle;
}

export function stepDepotEnemy(w:World,e:Enemy){
 if(!e.depot)return false;
 if(e.depot==='yardkeeper'){yardkeeperStep(w,e);return true}
 return guardStep(w,e,e.depot);
}
