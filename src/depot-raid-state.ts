import type {Enemy,World} from './survival-engine';
import type {DEPOT_PATROLS} from './depot-layout';

export type DepotPatrol=keyof typeof DEPOT_PATROLS;
export type DepotMember=DepotPatrol|'yardkeeper';
export const DEPOT_MEMBERS:readonly DepotMember[]=['outer-west','outer-east','yard-west','yard-east','yardkeeper'];
export const YARDKEEPER_PRESS={windup:.95,strike:.24,reach:172,trigger:147,halfArc:Math.PI*.29,damage:29,recovery:1.05} as const;
export type DepotRaid={bayActive:boolean;defeated:DepotMember[];health?:Partial<Record<DepotMember,number>>};

export function validDepotRaid(raid:DepotRaid|undefined){
 if(raid===undefined)return true;
 if(!raid||typeof raid.bayActive!=='boolean'||!Array.isArray(raid.defeated)||raid.defeated.length>DEPOT_MEMBERS.length)return false;
 if(!raid.defeated.every(id=>DEPOT_MEMBERS.includes(id))||new Set(raid.defeated).size!==raid.defeated.length)return false;
 return raid.health===undefined||!!raid.health&&typeof raid.health==='object'&&!Array.isArray(raid.health)&&Object.entries(raid.health).every(
  ([id,hp])=>DEPOT_MEMBERS.includes(id as DepotMember)&&Number.isFinite(hp)&&hp>0);
}

/** Active slots survive a save at combat range; absent slots are streamed
 * back from their patrol anchors using durable defeats and remaining health. */
export function validDepotEnemies(enemies:Enemy[],raid:DepotRaid|undefined){
 const active=new Set<DepotMember>();
 return enemies.every(e=>{
  const id=e?.depot;
  if(id===undefined)return true;
  if(!raid||!DEPOT_MEMBERS.includes(id)||active.has(id)||raid.defeated.includes(id)||!e.motion)return false;
  if(e.depotLeg!==undefined&&e.depotLeg!==1&&e.depotLeg!==2)return false;
  if(e.depotAlert!==undefined&&typeof e.depotAlert!=='boolean')return false;
  active.add(id);
  return id==='yardkeeper'?!!e.brute&&e.kind==='iron-brute':e.kind==='scrap-walker';
 });
}

/** Mark the slot in the same combat step that removes the enemy and awards scrap. */
export function recordDepotDefeat(w:World,e:Enemy){
 const raid=w.depotRaid,id=e.depot;
 if(!raid||!id||raid.defeated.includes(id))return;
 raid.defeated.push(id);
 if(raid.health)delete raid.health[id];
 w.repairCheckpoint=true;
 if(id==='yardkeeper'){
  w.notice=w.patchQuest?.depotCabinetScanned?'Yardkeeper down · Take the W-6 at the back bench.':'Yardkeeper down · Scan the back bench for the W-6.';
  w.noticeUntil=w.tick/60+4;
 }
}

export const yardkeeperDefeated=(w:World)=>w.depotRaid?.defeated.includes('yardkeeper')??false;
export const depotCabinetUnlocked=(w:World)=>!!w.depotRaid?.bayActive&&yardkeeperDefeated(w);
