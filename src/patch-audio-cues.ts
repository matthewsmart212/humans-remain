import {DEPOT_POINTS,depotEnabled} from './depot-layout';
import {patchChat} from './patch-chat';
import {timeOf,type World} from './survival-engine';
import {patchRescueSite} from './patch-placement';
import type {PatchQuestState} from './patch-quest';

export const PATCH_SOUND_KEY='humans-remain-patch-sounds';
export const PATCH_CUES=['beacon','ledger','brake','servo','home','depot-motor'] as const;
export type PatchCue=typeof PATCH_CUES[number];

/** Observe field discoveries, the homecoming and the local distress transmitter.
 * Entering a loaded run or resuming after a pause never replays its milestones. */
export class PatchCueTracker{
 private owner?:PatchQuestState;
 private matched=false;
 private servoClaimed=false;
 private installed=false;
 private delivered=false;
 private pulse=-1;
 private nextMotorAt=0;
 update(w:World,active:boolean):{cue:PatchCue;volume:number}|undefined{
  const q=w.patchQuest;
  if(!active||!q||w.scene||w.phase==='over'){this.owner=undefined;this.nextMotorAt=0;return}
  const t=timeOf(w),beat=Math.floor(t/.9+1e-7),same=this.owner===q;
  const arrived=same&&q.suppliesDelivered&&!this.delivered;
  const repaired=same&&q.servoInstalled&&!this.installed;
  const released=same&&q.depotCabinetScanned&&q.servoClaimed&&!this.servoClaimed;
  const opened=same&&q.depotCabinetScanned&&!this.matched;
  const ping=same&&beat!==this.pulse&&beat%6<3;
  this.matched=!!q.depotCabinetScanned;this.servoClaimed=q.servoClaimed;
  this.owner=q;this.installed=q.servoInstalled;this.delivered=q.suppliesDelivered;this.pulse=beat;
  if(arrived)return{cue:'home',volume:.85};
  if(repaired)return{cue:'servo',volume:.8};
  if(released)return{cue:'brake',volume:.72};
  if(opened)return{cue:'ledger',volume:.62};
  // A worn motor turns over intermittently as the survivor approaches the yard.
  // Keep the sound local and leave room for the beacon and quest cues.
  if(t>=this.nextMotorAt){
   this.nextMotorAt=t+1;
   const distance=Math.hypot(w.player.x-DEPOT_POINTS.chargingYard.x,w.player.y-DEPOT_POINTS.chargingYard.y);
   if(distance<2200&&depotEnabled(w.layout)&&!w.stationPanel&&!patchChat(w)){
    this.nextMotorAt=t+7;
    return{cue:'depot-motor',volume:.34*(1-distance/2200)};
   }
  }
  if(!ping||q.servoInstalled||w.stationPanel||w.patchRepair||patchChat(w))return;
  const distance=Math.hypot(q.position.x-w.player.x,q.position.y-w.player.y);
  if(distance<480&&patchRescueSite(w.layout))return{cue:'beacon',volume:.55*(1-distance/480)};
 }
}
