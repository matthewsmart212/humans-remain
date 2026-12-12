import {depotHatches,SHAFT_ID} from './depot-hatches';
import {depotEnabled} from './depot-layout';
import {campLootChest} from './loot-chest';
import {patchRescueSite,patchRouteSite} from './patch-placement';
import {hallBench,hallDoor,RESTORATION_HALL_ID} from './robot-yard-rooms';
import {yardShellContains} from './yard-shell-collision';
import type {World} from './survival-engine';

/** Only the bench is lootable. A waypoint at a ladder or an outdoor door
 * must never let a scanner reach the drive through the walls. */
export function usesHallDrive(w:World){
 return w.scene?w.scene.id===RESTORATION_HALL_ID||w.scene.id===SHAFT_ID:
  depotEnabled(w.layout)&&!!patchRescueSite(w.layout);
}
export function patchDriveSite(w:World){
 if(w.scene)return w.scene.id===RESTORATION_HALL_ID?hallBench:undefined;
 if(usesHallDrive(w))return;
 // Custom maps without Reclamation Yard retain the original rescue hardware.
 const hauler=patchRouteSite(w.layout,'hauler');
 if(hauler)return {...hauler.approach,label:'Logging road cable-hauler',kind:'hauler' as const};
 const chest=campLootChest(w);
 return chest?{x:chest.x,y:chest.y+78,label:'Camp chest',kind:'chest' as const}:undefined;
}
const tunnel={...depotHatches[0].surface,label:'Maintenance hatch',kind:'hatch' as const};
const shaft={...depotHatches[1].below,label:'Yard ladder',kind:'ladder' as const};
export function patchDriveLead(w:World){
 if(w.scene?.id===SHAFT_ID)return shaft;
 if(w.scene||!usesHallDrive(w))return patchDriveSite(w);
 return yardShellContains(w.player.x,w.player.y)?hallDoor:tunnel;
}
