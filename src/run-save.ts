import {placeEastRelay} from './east-relay';
import {placeWindPass} from './wind-pass';
import {keepWindFenceTogether} from './wind-basin';
import {validWindPassVersion} from './wind-pass-version';
import {validWindPass} from './wind-pass-quest';
import {terraceCycle,terracePeriod,trainBlocked} from './terrace-cycle';
import {scanReach} from './yard-scan';
import {restoreYardResidents} from './yard-residents';
import {patchDriveLead} from './patch-drive-site';
import {patchRouteSite} from './patch-placement';
import {hallBench,RESTORATION_HALL_ID} from './robot-yard-rooms';
import {clearDepotLanding,depotBlocked,depotEnabled,DEPOT_POINTS} from './depot-layout';
import {depotGateBlocked} from './depot-gates';
import {depotHatches,SHAFT_ID} from './depot-hatches';
import {robotYardBlocked,watchPosts} from './robot-yard-fixtures';
import {combatEnemyBody} from './enemy-types';
import {yardShellContains} from './yard-shell-collision';
import {placeRailworks,relocatedYardPoint} from './railworks-placement';
import {plantYardWorldStyle} from './robot-yard-style-planting';
import {validDepotRaid,validDepotEnemies} from './depot-raid-state';
import {placeStillwaterFishingSite} from './fishing-site-placement';
import {validFishingProgress} from './fishing-save';
import {validPatchQuest,restorePatchQuest} from './patch-quest';
import {placePatchMaintenanceStation} from './patch-placement';
import {placeEvacuationVan} from './evacuation-van-placement';
import {placeSoutheastSmallholding,smallholdingReturnPoint} from './smallholding-placement';
import {placeNorthwestIronMine} from './iron-mine-placement';
import {placeNorthwestAbandonedCamp} from './abandoned-camp-placement';
import {placeCampWorksites} from './camp-worksites-placement';
import {expandHeadquartersSpace} from './headquarters-space';
import {refineCampVegetation} from './camp-vegetation';
import {grantStarterPickaxe} from './player-gear';
import {grantStarterRepairHammer} from './repair-hammer';
import {validRestorationSave} from './camp-restoration';
import {validBlueprintSave} from './headquarters-plans';
import {migrateCampLevel,validCampLevelSave} from './camp-levels';
import {validJournalSave} from './headquarters-journal';
import {worldBlocked,type World} from './survival-engine';
import {FIRST_CAMP_RAID_NIGHT} from './survival-cycle';
import {nearbyClearGround} from './nearby-clear-ground';
import {shareRun,type SceneTravel,type TravelSnapshot} from './scene-travel';
import {SCENES,CAMP_SCENE_ID} from './world-scenes';
import {resetHound} from './hound-ai';
import {addApprovedCampGarden} from './camp-garden-placement';
import {addWildPotatoes,addWildCarrots,addNorthwestTestCrops} from './potato-planting';
import {GARDEN_PLACEMENT_ID} from './camp-garden-art';
import {placementBodies,layoutBlocked,type Placement} from './world-layout';
import {placeSouthFacingHeadquarters} from './headquarters-south-placement';
import {fitHeadquartersInterior,headquartersRefitReturnPoint} from './headquarters-interior';
import {hitCollider} from './camp-collision';
import {addApprovedCampPerimeter} from './camp-perimeter';
import {requiredImages} from './world-assets';
import {migrateCableWorksWolfDen,migrateRailworksGrazing,retireDepotWolfDen,seedSmallholdingRabbits,seedWoodlandChestWolves} from './wildlife-population';

import {RUN_SAVE_KEY} from './solo-run';
export {RUN_SAVE_KEY};
/** Saved camps may retain older or owner-edited assets. Prepare their own
 * images even when the active save is inside another scene. */
export async function prepareSavedCampArtwork(snapshot:TravelSnapshot,load:(sources:Record<string,string>)=>Promise<unknown>){
 const camp=snapshot.worlds.find(([id])=>id===CAMP_SCENE_ID)?.[1];
 if(camp?.layout)await load(requiredImages(camp.layout.items.map(p=>p.assetId),camp.layout.terrainImage));
}
const MAX_SAVE_BYTES=12_000_000;
const OMIT=new Set(['resumeProtectionUntil','playTestTools','patchRepair','fishingSession','scene','outdoorReady','foliageMotions','puddleMotion','stepOnMotions','effects','combatStats','stationPanel','lootChestId','rareCacheMenuAt','repairHammerUntil','buildingRepair','buildingHits','fieldKitTarget','fieldKitBuildingFocus','repairCheckpoint','furnaceId','smithyId','attackQueuedUntil','axeSwing','spearThrust','swordThrust','bowShot','bowLock','bruteGrab','dodge']);
/** Shared with the native compact store so both formats retain identical state. */
export function runSaveValue(key:string,value:unknown):unknown{return OMIT.has(key)?undefined:value instanceof Set?{$set:[...value]}:value}
export function encodeRun(travel:SceneTravel):string|null{
 if(travel.busy||!travel.current.progression)return null;
 const snapshot=travel.capture();
 return JSON.stringify({version:1,savedAt:new Date().toISOString(),...snapshot},runSaveValue);
}
function validateNumbers(value:unknown,depth=0):boolean{if(depth>35)return false;if(typeof value==='number')return Number.isFinite(value);if(Array.isArray(value))return value.length<15000&&value.every(v=>validateNumbers(v,depth+1));if(value&&typeof value==='object')return Object.entries(value).every(([k,v])=>!['__proto__','constructor','prototype'].includes(k)&&validateNumbers(v,depth+1));return true}
const point=(p:any)=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y);
const counters=(p:any)=>p&&typeof p==='object'&&!Array.isArray(p)&&Object.values(p).every(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0);
type SavedPoint={x:number;y:number};

// Both previous Halls used the same 1536-wide survey and centred door.
// SceneTravel saves that spawn even when this is an inactive interior.
function resizeSavedHall(w:World){
 const scene=w.scene,oldWidth=2*(w.layout?.spawn?.x??0);
 if(!scene||!w.layout||(oldWidth!==1792&&oldWidth!==2544))return;
 const door=scene.spawns.door,oldScale=oldWidth/1536;
 // Anchor the old floor to the bench and door. Leave the outer fifth on
 // each side for intake and the water course, and stay off the exit trigger.
 const exitY=Math.min(...scene.portals[0].area.map(([,y])=>y));
 const move=(p?:SavedPoint,radius?:number)=>{
  if(!p||!point(p))return;
  const depth=Math.max(0,(p.y/oldScale-542)/(804-542));
  const centre=hallBench.x+(door.x-hallBench.x)*Math.min(1,depth);
  p.x=centre+(p.x/oldWidth-.5)*scene.width*.6;
  p.y=Math.min(exitY-24,hallBench.y+(door.y-hallBench.y)*depth);
  if(radius){
   const clear=nearbyClearGround(p,(x,y)=>y>=exitY||worldBlocked(w,x,y,radius))??door;
   p.x=clear.x;p.y=clear.y;
  }
 };
 move(w.player,19);
 for(const e of w.enemies)move(e,combatEnemyBody(e.kind));
 if(Array.isArray(w.yardResidents))for(const resident of w.yardResidents)move(resident,22);
 for(const item of w.loot){move(item,19);move(item.flight?.from)}
 if(Array.isArray(w.bowArrows))for(const arrow of w.bowArrows)move(arrow);
 const pin=w.waypoint;
 if(pin?.sceneId===RESTORATION_HALL_ID){
  if(pin.x===oldWidth/2&&pin.y===542*oldWidth/1536){pin.x=hallBench.x;pin.y=hallBench.y}
  else move(pin,19);
 }
 w.layout.spawn={x:door.x,y:door.y};
}

// The saved outdoor world owns the return landings even while a survivor is
// indoors. Only move coordinates within the former perimeter. Interior scenes
// have their own local coordinates, and the layout migrates its own spawn.
function relocateSavedYard(w:World,route:TravelSnapshot['route']){
 const move=(p?:SavedPoint)=>{
  if(!p||!point(p))return;
  const next=relocatedYardPoint(p);
  if(next!==p)Object.assign(p,next);
 };
 move(w.player);
 for(const landing of route)if(landing?.sceneId===CAMP_SCENE_ID)move(landing.spawn);
 if(w.waypoint?.sceneId===CAMP_SCENE_ID)move(w.waypoint);
 if(w.patchQuest?.servoInstalled){
  move(w.patchQuest.position);
  w.patchQuest.followTrail.forEach(move);
  w.patchQuest.homeTrail.forEach(move);
 }
 if(Array.isArray(w.yardResidents))w.yardResidents.forEach(move);
 w.enemies.forEach(move);
 for(const item of [...w.loot,...w.breakables]){
  move(item);move(item.flight?.from);
 }
 for(const animal of w.animals){
  const motion=animal.predator??animal.deer??animal.rabbit??animal.chicken;
  move(animal);move(motion?.home);move(motion?.target);
 }
 for(const slot of w.ecology?.slots??[])move(slot.home);
}

/** Continued expeditions own their own layout snapshots. Upgrade only their
 * perimeter, retaining all run state and safe camp return points. */
export function migrateSavedCampPerimeter(w:World,route:{sceneId:string;spawn:SavedPoint}[]){
 if(!w.layout)return false;
 const structures=placeCampWorksites(expandHeadquartersSpace(fitHeadquartersInterior(placeSouthFacingHeadquarters(addApprovedCampPerimeter(w.layout)))));
 const next=placePatchMaintenanceStation(placeStillwaterFishingSite(placeEvacuationVan(placeSoutheastSmallholding(placeNorthwestIronMine(placeNorthwestAbandonedCamp(structures))))));if(next===w.layout)return false;
 const previous=new Map(w.layout.items.map(p=>[p.id,p]));
 const added=next.items.filter(p=>{
  const old=previous.get(p.id);
  return p.assetId.startsWith('camp_circular_wall_')||!old||old.x!==p.x||old.y!==p.y||old.scale!==p.scale||JSON.stringify(old.collision)!==JSON.stringify(p.collision);
 }).flatMap(p=>placementBodies(p));
 const occupied=(p:SavedPoint)=>added.some(c=>hitCollider(c,p.x,p.y,19));
 const priorLayout=w.layout;
 const coveredTrailPoint=(p:SavedPoint)=>occupied(p)&&!layoutBlocked(priorLayout,p.x,p.y,15)&&layoutBlocked(next,p.x,p.y,15);
 const companion=w.patchQuest?.servoInstalled&&coveredTrailPoint(w.patchQuest.position)?[w.patchQuest.position]:[];
 const points=[w.player,next.spawn,...companion,...route.filter(r=>r?.sceneId===CAMP_SCENE_ID&&point(r.spawn)).map(r=>r.spawn)];
 const moves:{target:SavedPoint;position:SavedPoint}[]=[];
 for(const target of points){
  const refit=headquartersRefitReturnPoint(w.layout,next,target)??smallholdingReturnPoint(w.layout,next,target);
  if(!refit&&!occupied(target))continue;
  const position=nearbyClearGround(refit||target,(x,y)=>layoutBlocked(next,x,y,19));
  // An unusually obstructed custom landing keeps the old snapshot until a
  // later load. Never trap the survivor or discard progress to force an edit.
  if(!position)return false;
  moves.push({target,position});
 }
 // The migration returns a new layout but may share its spawn object. Keep
 // the previous snapshot immutable when a spawn adjustment is necessary.
 const spawn=moves.find(move=>move.target===next.spawn)?.position;
 w.layout=spawn?{...next,spawn:{...spawn}}:next;
 for(const move of moves)if(move.target!==next.spawn)Object.assign(move.target,move.position);
 if(w.patchQuest?.servoInstalled){
  // New scenery can cover an old breadcrumb even if the actor is standing
  // clear. Keep the remaining walked route and let normal navigation bridge the gap.
  w.patchQuest.followTrail=w.patchQuest.followTrail.filter(p=>!coveredTrailPoint(p));
  w.patchQuest.homeTrail=w.patchQuest.homeTrail.filter(p=>!coveredTrailPoint(p));
 }
 return true;
}
/** The approach crosses older playable ground. Leave every saved occupant
 * and landing exactly where it was. New or moved scenery yields to them. */
function migrateWindPass(w:World,landings:SavedPoint[]){
 const layout=w.layout!,next=placeWindPass(layout);
 if(next===layout)return;
 const q=w.patchQuest;
 const occupied=[...landings,layout.spawn,...w.loot,...w.animals,...w.enemies,
  ...(q?.servoInstalled?[q.position,...q.followTrail,...q.homeTrail]:[])];
 const coversOccupant=(p:Placement)=>placementBodies(p).some(c=>occupied.some(a=>hitCollider(c,a.x,a.y,22)));
 const existing=new Map(layout.items.map(p=>[p.id,p]));
 const items=[];
 for(const p of next.items){
  const old=existing.get(p.id);
  if(p.solid&&p.id.startsWith('wind-')&&(!old||old.x!==p.x||old.y!==p.y)&&coversOccupant(p)){
   // Revert scenery to the saved position, retaining harvest and mining IDs.
   // The 22-unit safety margin is only for a proposed move. A player can
   // legally be 19 units from the old trunk, with Patch or loot even closer.
   if(old&&(p.id.startsWith('wind-grove-')||p.id.startsWith('wind-ridge-')||p.id.startsWith('wind-rail-')))items.push(old);
   else if(p.id===p.assetId||p.id==='wind-supply')items.push({...p,solid:false}); // retain interactions
   continue;
  }
  items.push(p);
 }
 keepWindFenceTogether(layout.items,items);
 w.layout={...next,items};
}

export function decodeRun(text:string):TravelSnapshot{
 if(text.length>MAX_SAVE_BYTES)throw Error('The saved expedition is too large to open.');
 let data:any;try{data=JSON.parse(text)}catch{throw Error('The saved expedition could not be read.')}
 if(data?.version!==1||!Array.isArray(data.worlds)||data.worlds.length<1||data.worlds.length>12||!Array.isArray(data.route)||data.route.length>12||!validateNumbers(data))throw Error('The saved expedition is not a supported version.');
 // The original short shaft used different floor coordinates. Its survivors
 // keep their equipment and return outdoors. The extended walkway can resume.
 const retiredRooms=new Set(['robot-yard-engine-house']);
 if(data.worlds.some((pair:unknown)=>Array.isArray(pair)&&pair[0]===SHAFT_ID&&pair[1]?.depotShaftRevision!==2))retiredRooms.add(SHAFT_ID);
 const ids=new Set<string>();
 for(const pair of data.worlds){
  if(!Array.isArray(pair)||pair.length!==2)throw Error('The saved world is incomplete.');
  const [id,w]=pair as [string,World];
  if(typeof id!=='string'||ids.has(id)||id!==CAMP_SCENE_ID&&!retiredRooms.has(id)&&!SCENES.has(id)||!w?.layout||!Array.isArray(w.layout.items)||!w.player||!Number.isFinite(w.player.x)||!Number.isFinite(w.player.y)||!Number.isFinite(w.player.hp)||!Number.isSafeInteger(w.tick)||w.tick<0||!Array.isArray(w.enemies)||!Array.isArray(w.animals)||!Array.isArray(w.loot)||!w.bag||!w.stock||!w.camp||!w.fire||!['day','night','over'].includes(w.phase))throw Error('The saved world is incomplete.');
  if(w.layout.fishingSiteVersion!==undefined&&w.layout.fishingSiteVersion!==1)throw Error('The saved fishing site version is unsupported.');
  if(!validFishingProgress(w.fishing))throw Error('The saved fishing progress is incomplete.');
  if(w.layout.patchRouteVersion!==undefined&&w.layout.patchRouteVersion!==1)throw Error('The saved rescue route version is unsupported.');
  if(w.layout.patchSiteVersion!==undefined&&w.layout.patchSiteVersion!==1)throw Error('The saved maintenance site version is unsupported.');
  if(!validPatchQuest(w.patchQuest))throw Error('The saved companion progress is incomplete.');
  if(!validWindPass(w.progression?.windPass))throw Error('The saved Wind Pass progress is incomplete.');
  if(!validWindPassVersion(w.layout.windPassVersion))throw Error('The saved Wind Pass version is unsupported.');
  if(!validDepotRaid(w.depotRaid)||!validDepotEnemies(w.enemies,w.depotRaid))throw Error('The saved depot encounter is incomplete.');
  if(['cookedFish','cookedCarp','cookedPike'].some(key=>{const value=w[key as 'cookedFish'|'cookedCarp'|'cookedPike'];return value!==undefined&&(!Number.isSafeInteger(value)||value<0)}))throw Error('The saved fish inventory is incomplete.');
  if(w.progression&&!validRestorationSave(w.progression))throw Error('The saved building repairs are incomplete.');
  if(w.progression&&!validBlueprintSave(w.progression.blueprints))throw Error('The saved blueprints are incomplete.');
  if(w.progression&&!validJournalSave(w.progression))throw Error('The saved journal is incomplete.');
  if(w.progression){
   const p=w.progression;
   if(p.version!==1&&p.version!==2)throw Error('The saved expedition progress is incomplete.');
   if(!validCampLevelSave(p.campLevel)||p.version===2&&p.campLevel===undefined)throw Error('The saved camp level is unsupported.');
   migrateCampLevel(w);
   grantStarterRepairHammer(w);grantStarterPickaxe(w);
  }
  ids.add(id);const set=(w.minedRockColliders as unknown as {$set?:unknown})?.$set;
  if(![w.player.stamina,w.player.hurtUntil,w.hunger,w.thirst,w.phaseLeft,w.round,w.survived,w.serial].every(Number.isFinite)||!w.cycle||!Number.isInteger(w.cycle.pattern)||w.cycle.pattern<0||w.cycle.pattern>5||!counters(w.bag)||!counters(w.stock)||!counters(w.gear?.bag)||!counters(w.gear?.chest)||!w.camp.hearth||!Number.isFinite(w.camp.hearth.fuel)||w.fire.queue!==undefined&&!Array.isArray(w.fire.queue)||w.fire.rack!==undefined&&!Array.isArray(w.fire.rack)||w.enemies.some(e=>!point(e)||!Number.isFinite(e.hp)||!Array.isArray(e.path))||w.loot.some(l=>!point(l)||!Number.isFinite(l.amount)))throw Error('The saved expedition contains incomplete game data.');
  w.minedRockColliders=new Set(Array.isArray(set)?set.filter((v):v is string=>typeof v==='string'):[]);
  w.fire.queue??=[];w.fire.rack??=[];w.effects=[];w.patchRepair=undefined;w.fishingSession=undefined;w.buildingRepair=undefined;w.buildingHits=undefined;w.repairCheckpoint=undefined;w.stationPanel=undefined;w.attackUntil=0;w.attackQueuedUntil=undefined;w.axeSwing=undefined;w.spearThrust=undefined;w.swordThrust=undefined;w.bowShot=undefined;w.dodge=undefined;w.bruteGrab=undefined;
  // A quiet resume is not a hit. Preserve real hit recovery, but do not
  // blink, suppress nearby actions or close station panels on every load.
  w.player.moving=false;w.player.sprinting=false;w.resumeProtectionUntil=w.tick/60+1;
  // Retire the old outdoor patrols only. A live Yardkeeper in the hall keeps its HP and identity.
  w.enemies=w.enemies.filter(e=>!e.depot||id===RESTORATION_HALL_ID&&e.depot==='yardkeeper');
  for(const e of w.enemies){resetHound(w,e);e.path=[];e.repathAt=w.tick/60+.3;e.attackAt=w.tick/60+1;if(e.motion){e.motion.phase='recover';e.motion.since=w.tick/60;e.motion.resolved=true}if(e.brute){e.brute.phase='stalk';e.brute.since=w.tick/60;e.brute.hook=undefined;e.brute.jump=undefined;e.brute.recovery=undefined;e.brute.meleeAt=w.tick/60+1}}
  w.scene=id===CAMP_SCENE_ID?undefined:SCENES.get(id);
  if(id===RESTORATION_HALL_ID)resizeSavedHall(w);
  if(id===CAMP_SCENE_ID){
   // Older expeditions added a separate furniture chest for the furnace bellows.
   const items=w.layout.items.filter(p=>p.id!=='expedition-repair-cache'||p.assetId!=='art_hq_storage_chest');
   if(items.length!==w.layout.items.length)w.layout={...w.layout,items};
   migrateSavedCampPerimeter(w,data.route);
   const next=addNorthwestTestCrops(addWildCarrots(addWildPotatoes(addApprovedCampGarden(w.layout)))),garden=next.items.find(p=>p.id===GARDEN_PLACEMENT_ID);
   // A returning player standing on the new lot keeps their position. Add it on
   // a later load once clear rather than trapping or teleporting the player.
   const landings=[w.player,...data.route.filter((r:any)=>r?.sceneId===CAMP_SCENE_ID&&point(r.spawn)).map((r:any)=>r.spawn)];
   if(!garden||!placementBodies(garden).some(c=>[...landings,next.spawn].some(landing=>hitCollider(c,landing.x,landing.y,19))))w.layout=next;
   const oldLayout=w.layout;
   w.layout=placeRailworks(refineCampVegetation(oldLayout));
   if(w.layout.railworksVersion===5||w.layout.yardCanopyVersion||w.layout.yardWorldStyleVersion){
    w.layout=placeEastRelay(plantYardWorldStyle(w.layout));
   }
   if(depotEnabled(w.layout)&&w.layout!==oldLayout){
    const activeIds=new Set(w.layout.items.map(p=>p.id));
    const removedIds=new Set(oldLayout.items.filter(p=>!activeIds.has(p.id)).map(p=>p.id));
    w.breakables=w.breakables.filter(b=>!b.placementId||!removedIds.has(b.placementId));
    w.loot=w.loot.filter(l=>(!l.placementId||!removedIds.has(l.placementId))&&
     !(l.salvageVariant!==undefined&&yardShellContains(l.x,l.y,80)));
    if(oldLayout.railworksVersion===5&&!oldLayout.yardLocationVersion&&w.layout.yardLocationVersion){
     relocateSavedYard(w,data.route);
    }
   }
   migrateWindPass(w,landings);
   // Re-evaluate automatic doors from current occupants, never a stale
   // approach from an earlier session. Recover a saved sill position below.
   if(w.gateMotions){
    delete w.gateMotions['depot-main'];
    delete w.gateMotions['depot-rail'];
    if(retiredRooms.has(SHAFT_ID))for(const {id} of depotHatches)delete w.gateMotions[id];
   }
   for(const {key} of watchPosts){
    const scan=w[key];
    if(scan&&(scan.version!==2||typeof scan.locked!=='boolean'||![scan.since,scan.lastSeen].every(t=>Number.isInteger(t)&&t>=0&&t<=w.tick)||
     !Number.isFinite(scan.angle)||!Number.isFinite(scan.distance)||scan.distance<0||scan.distance>scanReach))delete w[key];
   }
   if(w.terraceSeconds!==undefined){
    if(!Number.isFinite(w.terraceSeconds)||w.terraceSeconds<0||w.terraceSeconds>=terracePeriod)delete w.terraceSeconds;
    if(terraceCycle(w).needsClearance)(w.gateMotions??={})['depot-rail']={amount:1,target:1};
   }
   const companion=w.patchQuest;
   // The notebook pins exact destinations. Preserve all other player-placed waypoints.
   const pin=w.waypoint;
   if(companion?.scannerLoaned&&!companion.servoClaimed&&pin?.sceneId===CAMP_SCENE_ID){
    const oldLeads=[DEPOT_POINTS.cabinetApproach,DEPOT_POINTS.yardkeeper,DEPOT_POINTS.scanner,DEPOT_POINTS.workshopDoor,DEPOT_POINTS.mainGate];
    const previous=patchRouteSite(w.layout,'hauler')?.approach;
    if(previous)oldLeads.push(previous);
    const nextLead=oldLeads.some(p=>p.x===pin.x&&p.y===pin.y)&&patchDriveLead(w);
    if(nextLead)w.waypoint={sceneId:CAMP_SCENE_ID,x:nextLead.x,y:nextLead.y};
   }
   if(companion?.servoInstalled&&depotEnabled(w.layout)){
    companion.followTrail=companion.followTrail.filter(p=>!depotBlocked(p.x,p.y,15));
    companion.homeTrail=companion.homeTrail.filter(p=>!depotBlocked(p.x,p.y,15));
   }
   // Rebuild the ignored IDs from the current geometry. A depleted boulder
   // saved with the old rectangular body remains walkable after retracing.
   if(w.rockMining)for(const p of w.layout.items){
    if(w.rockMining[p.id]?.hp===0)for(const c of placementBodies(p))w.minedRockColliders.add(c.id);
   }
   // The same saved layout can acquire new shared art outlines. Check actual
   // gameplay collision after restoring mined rocks, gates and building state.
   const yard=depotEnabled(w.layout);
   const covered=(x:number,y:number,r:number)=>robotYardBlocked(x,y,r)||depotGateBlocked(w,x,y,r)||trainBlocked(w,x,y,r);
   function restoreLanding(target:SavedPoint,radius:number){
    const blocked=(x:number,y:number)=>worldBlocked(w,x,y,radius);
    const clear=yard?clearDepotLanding(target,radius,blocked):nearbyClearGround(target,blocked);
    if(clear&&clear!==target)Object.assign(target,clear);
   }
   for(const target of [...landings,w.layout.spawn])restoreLanding(target,19);
   if(yard){
    if(companion?.servoInstalled)restoreLanding(companion.position,15);
    for(const item of w.loot){
     if(covered(item.x,item.y,19))restoreLanding(item,19);
    }
    for(const e of w.enemies){
     const body=combatEnemyBody(e.kind);
     if(covered(e.x,e.y,body))restoreLanding(e,body);
    }
    for(const a of w.animals){
     const body=a.predator?22:a.deer?20:12;
     const motion=a.predator??a.deer??a.rabbit??a.chicken;
     for(const p of motion?[a,motion.home,motion.target]:[a]){
      if(covered(p.x,p.y,body))restoreLanding(p,body);
     }
    }
   }
   migrateCableWorksWolfDen(w);
   migrateRailworksGrazing(w);
   retireDepotWolfDen(w);
   seedWoodlandChestWolves(w);
   seedSmallholdingRabbits(w);
   if(yard)for(const slot of w.ecology?.slots??[]){
    if(covered(slot.home.x,slot.home.y,30))restoreLanding(slot.home,30);
   }
   restorePatchQuest(w);
  }
  restoreYardResidents(w);
 }
 if(!ids.has(CAMP_SCENE_ID)||!ids.has(data.currentId)||data.route.some((r:any)=>!ids.has(r?.sceneId)||!r.spawn||!Number.isFinite(r.spawn.x)||!Number.isFinite(r.spawn.y)))throw Error('The expedition return route is missing.');
 const active=data.worlds.find(([id]:[string])=>id===data.currentId)[1] as World,p=active.progression;
 if(!p||p.version!==2||!point(p.camp)||!p.siege||![p.hqHp,p.hqMax,p.defence,p.defenceMax,p.siege.spawned,p.siege.nextAt,p.siege.night,p.siege.ended].every(n=>Number.isFinite(n)&&n>=0)||p.hqMax<=0||p.defenceMax<=0||p.hqHp>p.hqMax||p.defence>p.defenceMax||(p.repairPart!==undefined&&typeof p.repairPart!=='boolean')||![p.briefed,p.furnaceRestored,p.metalCrafted,p.fortified,p.completed].every(v=>typeof v==='boolean'))throw Error('The saved expedition progress is incomplete.');
 // A previous release could save a live attack on night one, including while indoors.
 // Keep explicit editor spawns, existing building health and every later raid in progress.
 for(const [id,world] of data.worlds as [string,World][]){
  const siege=world.progression?.siege;
  if(siege&&siege.night>0&&siege.night<FIRST_CAMP_RAID_NIGHT){siege.spawned=0;siege.nextAt=0}
  if(id===CAMP_SCENE_ID)world.enemies=world.enemies.filter(e=>!e.siegeNight||e.siegeNight>=FIRST_CAMP_RAID_NIGHT);
 }
 // The old shaft and station only led outdoors. Restore the active player's
 // condition and equipment at their saved outdoor landing before dropping it.
 if([...ids].some(id=>retiredRooms.has(id))){
  if(retiredRooms.has(data.currentId)){
   const home=(data.worlds as [string,World][]).find(([id])=>id===CAMP_SCENE_ID)![1];
   const back=(data.route as TravelSnapshot['route']).find(r=>r.sceneId===CAMP_SCENE_ID)?.spawn??home.layout!.spawn;
   const blocked=(x:number,y:number)=>worldBlocked(home,x,y,19);
   const landing=nearbyClearGround(back,blocked)??nearbyClearGround(home.layout!.spawn,blocked);
   if(!landing)throw Error('The saved expedition has no clear outdoor return point.');
   shareRun(active,home);
   home.player={...active.player,...landing,moving:false,sprinting:false,walkBlend:0,runBlend:0};
   data.currentId=CAMP_SCENE_ID;data.route=[];
  }
  data.worlds=data.worlds.filter(([id]:[string])=>!retiredRooms.has(id));
  data.route=data.route.filter((r:TravelSnapshot['route'][number])=>!retiredRooms.has(r.sceneId));
 }
 return{currentId:data.currentId,worlds:data.worlds,route:data.route};
}
/** Async adapters serialize writes; an older autosave can never overtake a new run. */
export class RunSaveWriter{
 private pending:Promise<void>=Promise.resolve();
 error='';
 constructor(private write:(key:string,value:string)=>Promise<unknown>){}
 save(text:string){this.pending=this.pending.catch(()=>{}).then(async()=>{try{await this.write(RUN_SAVE_KEY,text);this.error=''}catch{this.error='Progress could not be saved on this device.'}});return this.pending}
 flush(){return this.pending}
}
