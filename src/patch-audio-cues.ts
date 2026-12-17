import {windBellStrike} from './wind-bell';
import {RESTORATION_HALL_ID} from './robot-yard-rooms';
import {patchChat} from './patch-chat';
import {STEP,timeOf,type World} from './survival-engine';
import {patchRescueSite} from './patch-placement';
import type {PatchQuestState} from './patch-quest';

export const PATCH_SOUND_KEY='humans-remain-patch-sounds';
export const PATCH_CUES=['beacon','ledger','brake','servo','home','yard-alarm'] as const;
// The school trail can be found before meeting Patch. Its recordings are
// bundled on native and fetched as the trail unfolds on web.
export type PatchCue=typeof PATCH_CUES[number]|'wind-cart'|'wind-tent'|'wind-water'|'wind-cup'|'wind-harness'|'wind-bell'|'wind-answer';

/** Observe field discoveries, the homecoming and the local distress transmitter.
 * Entering a loaded run or resuming after a pause never replays its milestones. */
export class PatchCueTracker{
 private owner?:PatchQuestState;
 private matched=false;
 private servoClaimed=false;
 private installed=false;
 private delivered=false;
 private pulse=-1;
 private alarmTick?:number;
 private expedition?:World['progression'];
 private milestones=0;
 private bellTick?:number;
 get alarming(){return this.alarmTick!==undefined}
 update(w:World,active:boolean):{cue:PatchCue;volume:number}|undefined{
  // Use simulation time for short, non-overlapping bursts. A stalled frame
  // cannot leave a siren looping, and a skipped beat never queues a backlog.
  if(active&&(w.yardScan?.locked||w.middleScan?.locked)&&!w.scene&&w.phase!=='over'&&w.player.hp>0){
   this.owner=undefined;this.expedition=undefined;
   const last=this.alarmTick;
   if(last!==undefined&&w.tick>=last&&w.tick-last<Math.round(1.8/STEP))return;
   this.alarmTick=w.tick;
   return {cue:'yard-alarm',volume:last===undefined||w.tick<last ? .72 : .48};
  }
  this.alarmTick=undefined;
  // Track the expedition rather than windPass, which is first created when
  // using a site. Only new flags play, in whichever order players find them.
  const run=active&&!w.scene&&w.phase!=='over'&&w.player.hp>0?w.progression:undefined;
  const pass=run?.windPass;
  const flags=(pass?.cart?1:0)|(pass?.tent?2:0)|(pass?.pump?4:0)|(pass?.tank?8:0)|
   (pass?.harness?16:0)|(pass?.answered?32:0)|(pass?.cup?64:0);
  const added=run===this.expedition?flags&~this.milestones:0;
  // A deliberate pull can be repeated, unlike a journal discovery.
  const strike=run&&windBellStrike(w);
  const rang=run===this.expedition&&strike!==undefined&&strike!==this.bellTick;
  this.expedition=run;this.milestones=flags;this.bellTick=strike;
  if(rang)return {cue:added&32?'wind-answer':'wind-bell',volume:.78};
  if(added&16)return {cue:'wind-harness',volume:.75};
  if(added&64)return {cue:'wind-cup',volume:.70};
  if(added&8)return {cue:'wind-water',volume:.72};
  if(added&4)return {cue:'brake',volume:.85};
  if(added&2)return {cue:'wind-tent',volume:.75};
  if(added&1)return {cue:'wind-cart',volume:.72};
  const q=w.patchQuest;
  if(!active||!q||w.scene&&w.scene.id!==RESTORATION_HALL_ID||w.phase==='over'){this.owner=undefined;return}
  const t=timeOf(w),beat=Math.floor(t/.9+1e-7),same=this.owner===q;
  const arrived=same&&q.suppliesDelivered&&!this.delivered;
  const repaired=same&&q.servoInstalled&&!this.installed;
  const released=same&&q.servoClaimed&&!this.servoClaimed;
  const match=!!(q.driveLocated||q.depotCabinetScanned);
  const opened=same&&match&&!this.matched;
  const ping=same&&beat!==this.pulse&&beat%6<3;
  this.matched=match;this.servoClaimed=q.servoClaimed;
  this.owner=q;this.installed=q.servoInstalled;this.delivered=q.suppliesDelivered;this.pulse=beat;
  if(arrived)return{cue:'home',volume:.85};
  if(repaired)return{cue:'servo',volume:.8};
  if(released)return{cue:'brake',volume:.72};
  if(opened)return{cue:'ledger',volume:.62};
  if(!ping||q.servoInstalled||w.stationPanel||w.patchRepair||patchChat(w))return;
  const distance=Math.hypot(q.position.x-w.player.x,q.position.y-w.player.y);
  if(distance<480&&patchRescueSite(w.layout))return{cue:'beacon',volume:.55*(1-distance/480)};
 }
}
