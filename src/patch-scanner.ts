import {setEquippedItem} from './equipment-change';
import {patchChat} from './patch-chat';
import {SHAFT_ID} from './depot-hatches';
import {patchDriveLead,patchDriveSite,patchReturnLead,usesHallDrive} from './patch-drive-site';
import {yardkeeperDefeated} from './depot-raid-state';
import {RESTORATION_HALL_ID} from './robot-yard-rooms';
import {canTalkToPatch,type PatchQuestState} from './patch-quest';
import {patchScannerTrail,yardScannerTrail,type PatchTrack,type PatchTrailStage} from './patch-scanner-trail';
import {DIRECTION_ANGLES,STEP,timeOf,type Vec,type World} from './survival-engine';

const RADIUS=410,HALF_ANGLE=52*Math.PI/180;
const SWEEP_SECONDS=3.2,PRINT_HOLD=.7,PRINT_FADE=2.1,UPDATE_SECONDS=.08;
export type PatchScanPrint=PatchTrack&{opacity:number};
type Ray={angle:number;radius:number};
export type PatchScanFrame={origin:Vec;angle:number;halfAngle:number;radius:number;rays:readonly Ray[];
 sweep:number;opacity:number;prints:readonly PatchScanPrint[];aperture?:Vec;equipped?:boolean};
type RevealedPrint={mark:PatchTrack;seen:number};
type Scan={room?:string;tick:number;stage:PatchTrailStage;prints:Map<PatchTrack,RevealedPrint>;hint:string};
const scans=new WeakMap<PatchQuestState,Scan>();

export function canBorrowPatchScanner(w:World){
 const q=w.patchQuest;
 return !!q?.diagnosed&&!q.scannerLoaned&&!q.servoClaimed&&canTalkToPatch(w);
}
export function borrowPatchScanner(w:World){
 if(!patchChat(w)||!canBorrowPatchScanner(w))return false;
 w.patchQuest!.scannerLoaned=true;w.patchQuest!.scannerOn=true;setEquippedItem(w,'scanner');w.repairCheckpoint=true;
 w.notice='Scanner equipped · '+(patchDriveLead(w)?.label??'W-6 drive')+' marked on the map.';w.noticeUntil=timeOf(w)+5;
 return true;
}
export function patchScannerAvailable(w:World){
 const q=w.patchQuest;
 return !!q?.scannerLoaned&&!!q.diagnosed&&!!w.layout&&!!w.progression&&(!w.scene||w.scene.id===RESTORATION_HALL_ID||w.scene.id===SHAFT_ID)&&w.phase!=='over'&&
  w.player.hp>0&&!w.player.downedUntil&&!patchChat(w)&&!w.stationPanel&&!w.patchRepair&&!w.buildingRepair&&!w.fishingSession&&!w.bruteGrab;
}
const stageFor=(q:PatchQuestState):PatchTrailStage=>q.dispatchRead?'haulage':'footprints';

/** The scanner reads through scenery; its light never uses collision geometry. */
export function isPatchScannerEquipped(w:World){
 return w.player.equipped==='scanner'&&patchScannerAvailable(w);
}
export const holdingPatchScanner=(w:World)=>isPatchScannerEquipped(w)&&!w.dodge&&!w.axeSwing&&!w.spearThrust&&!w.swordThrust&&!w.bowShot;
/** Old saves did not record power: their equipped scanner remains on. */
export function isPatchScannerOn(w:World){return !!w.patchQuest?.scannerLoaned&&w.patchQuest.scannerOn!==false}
const emitting=(w:World)=>holdingPatchScanner(w)&&isPatchScannerOn(w);
/** Power belongs to this run and survives tool changes and save/resume. */
export function togglePatchScanner(w:World){
 if(!isPatchScannerEquipped(w))return false;
 const q=w.patchQuest!;
 q.scannerOn=!isPatchScannerOn(w);w.repairCheckpoint=true;
 // Switching the device off clears its whole display, including lingering marks.
 if(!q.scannerOn)scans.delete(q);
 else stepPatchScanner(w,true);
 return true;
}
function reading(w:World,prints:readonly PatchTrack[]){
 const q=w.patchQuest!;
 if(q.servoInstalled)return '';
 if(q.servoClaimed){
  if(w.patchRepair||canTalkToPatch(w))return '';
  const exit=patchReturnLead(w);
  return exit?exit.action+' · '+exit.location:'W-6 secure · Return to P-04';
 }
 const lead=patchDriveLead(w);
 if(lead?.kind==='hatch')return 'Maintenance hatch · Southwest wall';
 if(lead?.kind==='ladder')return 'Yard ladder · Follow the tunnel northeast';
 if(lead?.kind==='door')return 'Restoration Hall · Top of the stairs';
 if(lead?.kind==='bench'&&!yardkeeperDefeated(w))return 'Yardkeeper · Switch to a weapon';
 if(q.depotCabinetScanned||q.driveLocated&&lead?.kind!=='bench')return 'W-6 matched. Take the drive.';
 if(!prints.length)return 'W-6 search · '+(patchDriveSite(w)?.label??'Rescue equipment');
 const has=(kind:PatchTrack['kind'])=>prints.some(mark=>mark.kind===kind);
 if(has('crawler'))return 'Broad crawler cleats pressed into the ground.';
 if(has('rope'))return 'Twin runners scored the mud.';
 if(has('right-tread')&&has('left-skid'))return 'A deep right tread. A scraped left toe.';
 return has('left-skid')?'A shallow scrape from the left toe.':'A deep right tread.';
}

function outdoorTrail(w:World,q:PatchQuestState,stage:PatchTrailStage){
 if(w.scene||q.servoInstalled)return [];
 if(usesHallDrive(w)){
  const yard=yardScannerTrail(w);
  if(yard)return yard;
  if(!q.dispatchRead)return patchScannerTrail(w.layout!,'bank');
 }
 return patchScannerTrail(w.layout!,stage,!q.servoClaimed);
}
/** Update only on simulation ticks: rendering/interpolation never advances the quest. */
export function stepPatchScanner(w:World,force=false){
 const q=w.patchQuest;if(!q)return false;
 const stage=stageFor(q),now=timeOf(w);
 let scan=scans.get(q);
 if(scan&&(scan.room!==w.scene?.id||stage!==scan.stage||w.tick<scan.tick)){scans.delete(q);scan=undefined}
 if(scan)for(const [key,print] of scan.prints)if(now-print.seen>=PRINT_HOLD+PRINT_FADE)scan.prints.delete(key);
 if(!emitting(w))return false;
 if(!force&&scan&&(w.tick-scan.tick)*STEP<UPDATE_SECONDS)return true;
 if(!scan){scan={room:w.scene?.id,tick:w.tick,stage,prints:new Map(),hint:''};scans.set(q,scan)}
 scan.tick=w.tick;
 const angle=DIRECTION_ANGLES[w.player.direction],origin=w.player;
 const visible=outdoorTrail(w,q,stage).filter(mark=>{
  const dx=mark.x-origin.x,dy=mark.y-origin.y;
  return dx*dx+dy*dy<=RADIUS*RADIUS&&Math.cos(Math.atan2(dy,dx)-angle)>=Math.cos(HALF_ANGLE);
 });
 for(const mark of visible)scan.prints.set(mark,{mark,seen:now});
 if((!q.driveLocated||w.scene)&&!q.depotCabinetScanned&&!q.servoClaimed){
  const site=patchDriveSite(w);
  if(site){
   const dx=site.x-origin.x,dy=site.y-origin.y,distance=Math.hypot(dx,dy);
   if(distance<24||(distance<=RADIUS&&Math.cos(Math.atan2(dy,dx)-angle)>=Math.cos(HALF_ANGLE))){
    if(site.kind==='bench'){
     q.depotCabinetScanned=true;
     (w.depotRaid??={bayActive:false,defeated:[]}).bayActive=true;
    }else q.driveLocated=true;
    w.repairCheckpoint=true;
    w.notice=site.kind==='bench'&&!yardkeeperDefeated(w)?'W-6 located · Defeat the Yardkeeper.':'W-6 signal matched · Take the drive.';
    w.noticeUntil=now+3;
   }
  }
 }
 scan.hint=reading(w,visible);
 return true;
}
/** Kept for scripted quest interactions; normal play scans continuously while equipped. */
export function pulsePatchScanner(w:World){return stepPatchScanner(w,true)}
export function patchScannerHint(w:World){
 const scan=w.patchQuest&&scans.get(w.patchQuest);
 return emitting(w)&&scan?.room===w.scene?.id&&scan?.stage===stageFor(w.patchQuest!)?scan.hint:undefined;
}
export function samplePatchScan(w:World):PatchScanFrame|undefined{
 if(!patchScannerAvailable(w))return;
 const equipped=holdingPatchScanner(w),active=equipped&&isPatchScannerOn(w),q=w.patchQuest!,scan=scans.get(q),now=timeOf(w);
 const prints=scan?.room===w.scene?.id&&scan?.stage===stageFor(q)&&w.tick>=scan.tick?[...scan.prints.values()].flatMap(({mark,seen})=>{
  const opacity=Math.max(0,Math.min(1,1-(now-seen-PRINT_HOLD)/PRINT_FADE));
  return opacity>0?[{...mark,opacity}]:[];
 }):[];
 if(!equipped&&!prints.length)return;
 const angle=DIRECTION_ANGLES[w.player.direction];
 const rays=Array.from({length:13},(_,i)=>({angle:angle-HALF_ANGLE+2*HALF_ANGLE*i/12,radius:RADIUS}));
 return {origin:{x:w.player.x,y:w.player.y},angle,halfAngle:HALF_ANGLE,radius:RADIUS,rays,
  sweep:(now%SWEEP_SECONDS)/SWEEP_SECONDS,opacity:active?1:0,prints,equipped};
}
