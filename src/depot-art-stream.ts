import {watchSources,watchBounds} from './terrace-watch';
import {yardRailGate} from './robot-yard-lift';
import {PATCH_SCENERY_IMAGE} from './patch-art';
import {hallMachinery} from './hall-art';
import {RESTORATION_HALL_ID,robotYardEntrances,robotYardRooms} from './robot-yard-rooms';
import {depotHatches,SHAFT_ID} from './depot-hatches';
import type {Vec,World} from './survival-engine';
import {yardGate} from './robot-yard-gate';
import {residentImageSources,visibleResidentImages} from './yard-resident-art';
import type {YardResident} from './yard-residents';
import {terraceTrainSources} from './terrace-train-art';
import {terraceReceiverSources} from './terrace-receiver';
import {yardPoint,yardUnit} from './depot-space';
import type {ArtworkPriority} from './artwork-loading';
import type {FoliageViewport} from './foliage-renderer';
import {GameplayArtwork} from './gameplay-artwork';
import {robotYardFixtures,robotYardImageSources} from './robot-yard-fixtures';
import {yardTrackVisible,robotYardGroundSources,robotYardGroundVisible,visibleYardTrackDetails} from './robot-yard-ground';
import {yardBounds,yardDetailVisible,yardImageSources,yardOverlaps,yardOverview,yardTiles} from './yard-shell-art';

export const robotYardOverview={
 key:'robotYardOverview',
 url:'/survival/reclamation-robot-yard/terrace-overview.webp',
};

// The atlas has 1.8 pixels per survey unit. Zooming out across a terrace
// should not page in every full-resolution building and robot at once.
export const robotYardDetailVisible=(view:FoliageViewport)=>(view.scale??1)*yardUnit>1.8;

const surfaceHatch='/survival/reclamation-depot-v3/shaft-hatch.webp';
const hatches=depotHatches.map(h=>({...h.surface,width:0,height:0}));
// URL ownership is shared with the interior scene cache and the scanner.
// Independent keys allow the outdoor camera to release only its own view.
const hallArt={
 terraceHallView:robotYardRooms.find(room=>room.id===RESTORATION_HALL_ID)!.terrain.url,
 terraceHallServo:PATCH_SCENERY_IMAGE,
 terraceHallRig:hallMachinery,
};
const hallOpening={...yardPoint(684,119),width:149*yardUnit,height:102*yardUnit};
const ironwork={terraceIronwork:'/survival/reclamation-robot-yard/terrace-ironwork.webp'};
export const depotImageSources={
 ...ironwork,...hallArt,
 depotSurfaceHatch:surfaceHatch,
 [yardRailGate.key]:yardRailGate.url,
 ...yardImageSources,
 [yardGate.key]:yardGate.url,
 ...watchSources,...robotYardImageSources,...terraceTrainSources,...terraceReceiverSources,
 ...robotYardGroundSources,
 ...residentImageSources,
 [robotYardOverview.key]:robotYardOverview.url,
};

const machineDetail=(view:FoliageViewport)=>(view.scale??1)*yardUnit>=.35;
const works=robotYardFixtures.filter(f=>['dispatch-office','calibration-annex','ore-foundry','ingot-incline','loading-jib','flywheel-press','rail-wagon'].includes(f.id));
const receiver={...yardPoint(1575,1010),width:175*yardUnit,height:185*yardUnit};

// A resumed interior may have no exterior textures. In the Hall, the central
// workbench is within 1,000 units of the door. Crossing its aisle shouldn't
// repeatedly rewarm the outdoor terrace. Start on the last approach, then
// keep the landing until the player is well clear of the entrance.
function nearbyLanding({scene,player}:Pick<World,'scene'|'player'>,previous?:Vec){
 if(!scene)return;
 const distance=(p:Vec)=>Math.hypot(player.x-p.x,player.y-p.y);
 if(scene.id===SHAFT_ID)return depotHatches.find(h=>distance(h.below)<1000)?.surface;
 const door=robotYardEntrances.find(p=>'sceneId' in p.destination&&p.destination.sceneId===scene.id);
 if(door&&distance(scene.spawns.door)<(previous===door.returnSpawn?1200:600))return door.returnSpawn;
}

export function createDepotArtStream(warm:(images:Record<string,string>,priority:ArtworkPriority)=>Promise<void>,release:(keys:string[])=>void,unusedFallbacks?:ReadonlySet<string>){
 const overview=new GameplayArtwork(sources=>warm(sources,'foreground'),release,unusedFallbacks);
 const details=new GameplayArtwork(sources=>warm(sources,'background'),release,new Set(),1800);
 let base:Record<string,string>={},nearby:Record<string,string>={};
 let lastVisible=false,lastCrewSize=0,lastView:FoliageViewport|undefined,lastRefresh=-Infinity;
 let lastLanding:Vec|undefined;
 return {
  request(visible:boolean,view?:FoliageViewport,residents:readonly YardResident[]=[],inside?:Pick<World,'scene'|'player'>){
   const residentView=view,landing=inside&&nearbyLanding(inside,lastLanding);
   lastLanding=landing;
   if(landing){
    visible=true;
    view={x:landing.x-600,y:landing.y-350,width:1200,height:700,scale:1/yardUnit};
   }
   const now=performance.now();
   const detailed=!!view&&yardDetailVisible(view);
   // The 150-unit lookahead covers these small camera changes between refreshes.
   const sameView=view&&lastView
    ?Math.abs(view.x-lastView.x)+Math.abs(view.width-lastView.width)<64
     &&Math.abs(view.y-lastView.y)+Math.abs(view.height-lastView.height)<64
     &&machineDetail(view)===machineDetail(lastView)
     &&detailed===yardDetailVisible(lastView)&&robotYardDetailVisible(view)===robotYardDetailVisible(lastView)
    :view===lastView;
   if(visible===lastVisible&&residents.length===lastCrewSize&&(!visible&&!residents.length||sameView)&&now-lastRefresh<750)return;
   const shellVisible=visible&&(!view||yardOverlaps(view,yardBounds,150));
   base=shellVisible?{...ironwork,[yardOverview.key]:yardOverview.url,[robotYardOverview.key]:robotYardOverview.url}:{};
   nearby={};
   if(residentView&&residents.length)Object.assign(base,visibleResidentImages(residents,residentView));
   if(visible&&view){
    if(yardOverlaps(view,yardGate.bounds,350))base[yardGate.key]=yardGate.url;
    if(yardOverlaps(view,yardRailGate.bounds,350))base[yardRailGate.key]=yardRailGate.url;
    if(hatches.some(p=>yardOverlaps(view,p,450)))base.depotSurfaceHatch=surfaceHatch;
    Object.assign(base,robotYardGroundVisible(view));
    // Moving parts use cropped source pixels even on a zoomed-out phone.
    // Keep one owner per key so detail eviction never drops a live car.
    const freight=yardTrackVisible(view,430);
    if(freight)Object.assign(base,terraceTrainSources);
    if(watchBounds.some(bounds=>yardOverlaps(view,bounds,122)))Object.assign(base,watchSources);
    if(yardOverlaps(view,receiver,240))Object.assign(base,terraceReceiverSources);
    const active=machineDetail(view);
    if(active&&yardOverlaps(view,hallOpening,260))Object.assign(base,hallArt);
    const transfer=active&&works.some(f=>(f.id==='loading-jib'||f.id==='flywheel-press')&&yardOverlaps(view,f.bounds,270));
    for(const f of works){
     const wanted=f.id==='rail-wagon'?freight:f.id==='loading-jib'?freight||transfer:
      f.id==='flywheel-press'?transfer:active&&yardOverlaps(view,f.bounds,220);
     if(wanted)base[f.key]=f.url;
    }
    if(detailed){
     Object.assign(nearby,visibleYardTrackDetails(view));
     for(const tile of yardTiles)if(yardOverlaps(view,tile.bounds,150))nearby[tile.key]=tile.url;
    }
    if(robotYardDetailVisible(view)){
     for(const fixture of robotYardFixtures)if(!works.includes(fixture)&&yardOverlaps(view,fixture.bounds,150))nearby[fixture.key]=fixture.url;
    }
   }
   lastVisible=visible;lastCrewSize=residents.length;lastView=view?{...view}:undefined;lastRefresh=now;
   void overview.update(base,now).catch(()=>{/* Retry when the camera refreshes. */});
   void details.update(nearby,now).catch(()=>{/* The overview covers missing details. */});
  },
  prepareVisible:()=>overview.update(base,performance.now(),true),
  dispose(){overview.dispose();details.dispose()},
 };
}
export type DepotArtworkRequest=ReturnType<typeof createDepotArtStream>['request'];
