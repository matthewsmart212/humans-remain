import {patchChat} from './patch-chat';
import {DEPOT_POINTS,inDepotWorkshop} from './depot-layout';
import {depotCabinetUnlocked} from './depot-raid-state';
import {canTalkToPatch,type PatchQuestState} from './patch-quest';
import {depotApproachTracks,onPatchBridge,patchScannerTrail,type PatchTrack,type PatchTrailStage} from './patch-scanner-trail';
import {DIRECTION_ANGLES,STEP,timeOf,type Vec,type World} from './survival-engine';

const RADIUS=410,HALF_ANGLE=52*Math.PI/180;
const SWEEP_SECONDS=3.2,PRINT_HOLD=.7,PRINT_FADE=2.1,UPDATE_SECONDS=.08;
export type PatchScanPrint=PatchTrack&{opacity:number};
type Ray={angle:number;radius:number};
export type PatchScanFrame={origin:Vec;angle:number;halfAngle:number;radius:number;rays:readonly Ray[];
 sweep:number;opacity:number;prints:readonly PatchScanPrint[];aperture?:Vec;equipped?:boolean};
type RevealedPrint={mark:PatchTrack;seen:number};
type Scan={tick:number;stage:PatchTrailStage;prints:Map<PatchTrack,RevealedPrint>;hint:string};
const scans=new WeakMap<PatchQuestState,Scan>();

export function canBorrowPatchScanner(w:World){
 const q=w.patchQuest;
 return !!q?.diagnosed&&!q.scannerLoaned&&!q.servoClaimed&&canTalkToPatch(w);
}
export function borrowPatchScanner(w:World){
 if(!patchChat(w)||!canBorrowPatchScanner(w))return false;
 w.patchQuest!.scannerLoaned=true;w.patchQuest!.scannerOn=true;w.player.equipped='scanner';w.repairCheckpoint=true;
 w.notice='Scanner equipped · Northeast maintenance depot marked on the map.';w.noticeUntil=timeOf(w)+5;
 return true;
}
export function patchScannerAvailable(w:World){
 const q=w.patchQuest;
 return !!q?.scannerLoaned&&!!q.diagnosed&&!!w.layout&&!!w.progression&&!w.scene&&w.phase!=='over'&&
  w.player.hp>0&&!w.player.downedUntil&&!patchChat(w)&&!w.stationPanel&&!w.patchRepair&&!w.buildingRepair&&!w.fishingSession&&!w.bruteGrab;
}
const stageFor=(q:PatchQuestState):PatchTrailStage=>q.dispatchRead?'haulage':'footprints';

/** The scanner reads through scenery; its light never uses collision geometry. */
export function isPatchScannerEquipped(w:World){
 return w.player.equipped==='scanner'&&patchScannerAvailable(w);
}
const holding=(w:World)=>isPatchScannerEquipped(w)&&!w.dodge&&!w.axeSwing&&!w.spearThrust&&!w.swordThrust&&!w.bowShot;
/** Old saves did not record power: their equipped scanner remains on. */
export function isPatchScannerOn(w:World){return !!w.patchQuest?.scannerLoaned&&w.patchQuest.scannerOn!==false}
const emitting=(w:World)=>holding(w)&&isPatchScannerOn(w);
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
 if(q.servoClaimed)return 'W-6 drive secure.';
 if(inDepotWorkshop(w.player)){
  if(depotCabinetUnlocked(w))return 'W-6 cabinet unlocked.';
  if(w.depotRaid?.bayActive)return 'Cabinet interlock active. Yardkeeper online.';
  if(q.depotCabinetScanned)return 'W-6 matched. Power the bay at the entrance.';
  return 'Sweep the green cabinet on the east side of the bay.';
 }
 if(!prints.length){
  if(onPatchBridge(w.player,100))return 'Dry boards. Depot marked northeast on the map.';
  return 'W-6 search · Restoration Hall, northeast railworks.';
 }
 const has=(kind:PatchTrack['kind'])=>prints.some(mark=>mark.kind===kind);
 if(has('crawler'))return 'Broad crawler cleats pressed into the ground.';
 if(has('rope'))return 'Twin runners scored the mud.';
 if(has('right-tread')&&has('left-skid'))return 'A deep right tread. A scraped left toe.';
 return has('left-skid')?'A shallow scrape from the left toe.':'A deep right tread.';
}
/** Update only on simulation ticks: rendering/interpolation never advances the quest. */
export function stepPatchScanner(w:World,force=false){
 const q=w.patchQuest;if(!q)return false;
 const stage=stageFor(q),now=timeOf(w);
 let scan=scans.get(q);
 if(scan&&(stage!==scan.stage||w.tick<scan.tick)){scans.delete(q);scan=undefined}
 if(scan)for(const [key,print] of scan.prints)if(now-print.seen>=PRINT_HOLD+PRINT_FADE)scan.prints.delete(key);
 if(!emitting(w))return false;
 if(!force&&scan&&(w.tick-scan.tick)*STEP<UPDATE_SECONDS)return true;
 if(!scan){scan={tick:w.tick,stage,prints:new Map(),hint:''};scans.set(q,scan)}
 scan.tick=w.tick;
 const angle=DIRECTION_ANGLES[w.player.direction],origin=w.player;
 const nearGate=Math.hypot(origin.x-DEPOT_POINTS.mainGate.x,origin.y-DEPOT_POINTS.mainGate.y)<2600;
 const trail=nearGate?depotApproachTracks:patchScannerTrail(w.layout!,stage);
 const visible=trail.filter(mark=>{
  const dx=mark.x-origin.x,dy=mark.y-origin.y;
  return dx*dx+dy*dy<=RADIUS*RADIUS&&Math.cos(Math.atan2(dy,dx)-angle)>=Math.cos(HALF_ANGLE);
 });
 for(const mark of visible)scan.prints.set(mark,{mark,seen:now});
 const cabinet=DEPOT_POINTS.cabinet;
 const dx=cabinet.x-origin.x,dy=cabinet.y-origin.y;
 if(!q.depotCabinetScanned&&!q.servoClaimed&&inDepotWorkshop(origin)&&
    dx*dx+dy*dy<=RADIUS*RADIUS&&Math.cos(Math.atan2(dy,dx)-angle)>=Math.cos(HALF_ANGLE)){
  q.depotCabinetScanned=true;w.repairCheckpoint=true;
  w.notice='W-6 signal matched · Use the repair bay switch by the door.';w.noticeUntil=now+5;
 }
 scan.hint=reading(w,visible);
 return true;
}
/** Kept for scripted quest interactions; normal play scans continuously while equipped. */
export function pulsePatchScanner(w:World){return stepPatchScanner(w,true)}
export function patchScannerHint(w:World){
 const scan=w.patchQuest&&scans.get(w.patchQuest);
 return emitting(w)&&scan?.stage===stageFor(w.patchQuest!)?scan.hint:undefined;
}
export function samplePatchScan(w:World):PatchScanFrame|undefined{
 if(!patchScannerAvailable(w))return;
 const equipped=holding(w),active=equipped&&isPatchScannerOn(w),q=w.patchQuest!,scan=scans.get(q),now=timeOf(w);
 const prints=scan?.stage===stageFor(q)&&w.tick>=scan.tick?[...scan.prints.values()].flatMap(({mark,seen})=>{
  const opacity=Math.max(0,Math.min(1,1-(now-seen-PRINT_HOLD)/PRINT_FADE));
  return opacity>0?[{...mark,opacity}]:[];
 }):[];
 if(!equipped&&!prints.length)return;
 const angle=DIRECTION_ANGLES[w.player.direction];
 const rays=Array.from({length:13},(_,i)=>({angle:angle-HALF_ANGLE+2*HALF_ANGLE*i/12,radius:RADIUS}));
 return {origin:{x:w.player.x,y:w.player.y},angle,halfAngle:HALF_ANGLE,radius:RADIUS,rays,
  sweep:(now%SWEEP_SECONDS)/SWEEP_SECONDS,opacity:active?1:0,prints,equipped};
}
