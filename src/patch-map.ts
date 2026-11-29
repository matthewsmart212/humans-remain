import {DEPOT_POINTS,inDepotWorkshop} from './depot-layout';
import {depotCabinetUnlocked} from './depot-raid-state';
import {patchSpeakerName} from './patch-quest';
import {campLootChest} from './loot-chest';
import {patchRescueSite} from './patch-placement';
import type {Vec,World} from './survival-engine';

export type PatchMapLead=Vec&{label:string};

/** A lead only appears after the player has found evidence in this run.
 * Use actual placements so an edited station, or a waiting Patch, can be found. */
export function patchMapLead(world:World):PatchMapLead|undefined{
 const state=world.patchQuest;
 if(world.scene||!world.progression||!state)return;
 if(state.suppliesDelivered){
  const separated=Math.hypot(state.position.x-world.player.x,state.position.y-world.player.y)>450;
  if(state.command==='stay'||separated)return {...state.position,label:patchSpeakerName(state)};
  return;
 }
 if(state.recruited){
  const chest=campLootChest(world);
  if(chest)return {x:chest.x,y:chest.y+78,label:'Camp chest'};
  return;
 }
 if(state.servoInstalled)return {...state.position,label:'P-04'};
 if(!state.noteRead&&!state.discovered&&!state.servoClaimed)return;
 const site=patchRescueSite(world.layout);
 if(!site)return;
 if(!state.discovered)return {...site.approach,label:'Rescue shelter'};
 if(state.servoClaimed||!state.diagnosed)return {...site.robot,label:'P-04'};
 if(!state.scannerLoaned)return {...site.robot,label:'Field scanner'};
 if(depotCabinetUnlocked(world))return {...DEPOT_POINTS.cabinetApproach,label:'W-6 parts cabinet'};
 if(world.depotRaid?.bayActive)return {...DEPOT_POINTS.yardkeeper,label:'Yardkeeper'};
 if(state.depotCabinetScanned)return {...DEPOT_POINTS.scanner,label:'Repair bay switch'};
 if(inDepotWorkshop(world.player))return {...DEPOT_POINTS.cabinetApproach,label:'Scan the parts cabinet'};
 if(Math.hypot(world.player.x-DEPOT_POINTS.chargingYard.x,world.player.y-DEPOT_POINTS.chargingYard.y)<1450)return {...DEPOT_POINTS.workshopDoor,label:'Depot workshop'};
 return {...DEPOT_POINTS.mainGate,label:'Reclamation maintenance depot'};
}

export function samePatchMapLead(a:PatchMapLead|undefined,b:PatchMapLead|undefined){
 return a?.label===b?.label&&a?.x===b?.x&&a?.y===b?.y;
}
