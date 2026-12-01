import {DEPOT_IMAGES} from './depot-art';
import type {ArtworkPriority} from './artwork-loading';
import {GameplayArtwork} from './gameplay-artwork';

export type DepotBayArt='closed'|'open';
const {depotInterior,depotHandBench,depotReceivers,depotCabinet,depotEmptyCabinet,depotSwitch,depotYardkeeper,depotPressShoe}=DEPOT_IMAGES;
const exteriorKeys=[
 'depotYardStone','depotYardShingle','depotPier','depotPierEast','depotGuardFaces','depotWall','depotGate','depotStairs','depotRetaining','depotCulvert','depotShaftHatch','depotTrack',
 'depotWorkshop','depotWorkshopWings','depotVerge','depotSurface','depotBoulevardPavers','depotBallast',
 'depotAutumnCanopy','depotAutumnUnderstory','depotYardDetails','depotSwitch','depotCachePoster','depotCacheSheet',
] as const;
const exterior=Object.fromEntries(exteriorKeys.map(key=>[key,DEPOT_IMAGES[key]]));
const bay={depotInterior,depotHandBench,depotReceivers,depotSwitch,depotYardkeeper,depotPressShoe,
 depotWorkshopSigns:DEPOT_IMAGES.depotWorkshopSigns,depotGroundDetails:DEPOT_IMAGES.depotGroundDetails,
 depotGroundScatter:DEPOT_IMAGES.depotGroundScatter,depotTools:DEPOT_IMAGES.depotTools};
// The W-6 can be collected while looking directly at the wall and cabinet.
// Warm the empty cabinet before the interaction so the open shelves appear that frame.
const closed={...exterior,...bay,depotCabinet,depotEmptyCabinet};
const open={...exterior,...bay,depotEmptyCabinet};

// The road, gate and building silhouette should be complete together when a
// saved expedition opens here. Yard props can continue loading during play.
const structuralKeys=new Set([
 'depotGuardFaces','depotWall','depotGate','depotStairs','depotRetaining','depotCulvert','depotShaftHatch',
 'depotGroundWorks','depotBoulevardSurface','depotBoulevardPavers',
 'depotSurface','depotConcrete','depotVerge','depotAutumnCanopy','depotAutumnUnderstory',
 'depotApronSlabs','depotBallast','depotTrack','depotPier','depotPierEast','depotFence','depotWorksFixtures',
 'depotWorkshop','depotWorkshopWings','depotWorkshopSigns','depotInterior',
 'depotCabinet','depotEmptyCabinet','depotReceivers','depotYardkeeper',
]);
function splitArt(sources:Record<string,string>){
 const structure:Record<string,string>={},details:Record<string,string>={};
 for(const [key,url] of Object.entries(sources)){
  (structuralKeys.has(key)?structure:details)[key]=url;
 }
 return {structure,details};
}
const exteriorArt=splitArt(exterior),closedArt=splitArt(closed),openArt=splitArt(open),offsite=splitArt({});

/** Follows the camera instead of the survivor, including Build and whole-map views. */
export function createDepotArtStream(warm:(images:Record<string,string>,priority:ArtworkPriority)=>Promise<void>,release:(keys:string[])=>void){
 const structure=new GameplayArtwork(sources=>warm(sources,'foreground'),release);
 const details=new GameplayArtwork(sources=>warm(sources,'background'),release);
 let current=offsite,lastUpdate=-Infinity;
 return {
  request(visible:boolean,workshop?:DepotBayArt){
   const now=performance.now();
   const next=!visible?offsite:workshop==='open'?openArt:workshop==='closed'?closedArt:exteriorArt;
   if(next===current&&now-lastUpdate<1000)return;
   current=next;lastUpdate=now;
   void structure.update(current.structure,now).catch(()=>{/* Retries on the next camera update. */});
   void details.update(current.details,now).catch(()=>{/* Optional dressing retries in play. */});
  },
  // The initial camera draw chooses the same regional set as during play.
  // Reuse pending loads and retry failed structural art on an explicit launch.
  prepareVisible:()=>structure.update(current.structure,performance.now(),true),
  dispose(){structure.dispose();details.dispose()},
 };
}
