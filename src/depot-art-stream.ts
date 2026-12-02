import {visibleYardTiles,detailView} from './railworks-terrain';
import type {FoliageViewport} from './foliage-renderer';
import {DEPOT_IMAGES} from './depot-art';
import type {ArtworkPriority} from './artwork-loading';
import {GameplayArtwork} from './gameplay-artwork';

export type DepotBayArt='closed'|'open';
const {depotInterior,depotHandBench,depotReceivers,depotCabinet,depotEmptyCabinet,depotSwitch,depotYardkeeper,depotPressShoe}=DEPOT_IMAGES;
const paintedKeys=['depotYardPainting','depotMasonryPainting','depotHallPainting','depotDoorwayPainting','depotGatePainting','depotStoreGate'] as const;
const exteriorKeys=[
 'depotYardStone','depotYardShingle','depotPier','depotPierEast','depotGuardFaces','depotWall','depotGate','depotStairs','depotRetaining','depotCulvert','depotShaftHatch','depotTrack',
 'depotWorkshop','depotWorkshopWings','depotVerge','depotSurface','depotBoulevardPavers','depotBallast',
 'depotAutumnCanopy','depotAutumnUnderstory','depotYardDetails','depotSwitch','depotCachePoster','depotCacheSheet',
] as const;
const exterior=Object.fromEntries(exteriorKeys.map(key=>[key,DEPOT_IMAGES[key]]));
const bay={depotInterior,depotHandBench,depotReceivers,depotSwitch,depotYardkeeper,depotPressShoe,
 depotYardDetails:DEPOT_IMAGES.depotYardDetails,depotWorkshopSigns:DEPOT_IMAGES.depotWorkshopSigns,depotGroundDetails:DEPOT_IMAGES.depotGroundDetails,
 depotGroundScatter:DEPOT_IMAGES.depotGroundScatter,depotTools:DEPOT_IMAGES.depotTools};
// The W-6 can be collected while looking directly at the wall and cabinet.
// Warm the empty cabinet before the interaction so the open shelves appear that frame.


// The road, gate and building silhouette should be complete together when a
// saved expedition opens here. Yard props can continue loading during play.
const structuralKeys=new Set([...paintedKeys,'depotSurveyFoliage','depotBareYardPainting','depotBareMasonry',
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
function region(exterior:Record<string,string>){
 const room={...exterior,...bay,depotWorkshopWings:DEPOT_IMAGES.depotWorkshopWings};
 return {exterior:splitArt(exterior),closed:splitArt({...room,depotCabinet,depotEmptyCabinet}),open:splitArt({...room,depotEmptyCabinet})};
}
const paintedExterior=[...paintedKeys,'depotSurveyFoliage','depotWatchmen','depotStackSmoke','depotGuardFaces','depotTrack','depotShaftHatch','depotSwitch','depotAutumnCanopy','depotAutumnUnderstory','depotCachePoster','depotCacheSheet'] as const;
const paintedRegion=region(Object.fromEntries(paintedExterior.map(key=>[key,DEPOT_IMAGES[key]])));
const barePaintedRegion=region({...Object.fromEntries(paintedExterior.map(key=>{
 const name=key==='depotYardPainting'?'depotBareYardPainting':key;
 return [name,DEPOT_IMAGES[name]];
})),depotBareMasonry:DEPOT_IMAGES.depotBareMasonry});
const legacyRegion=region(exterior),offsite=splitArt({});

/** Follows the camera instead of the survivor, including Build and whole-map views. */
export function createDepotArtStream(warm:(images:Record<string,string>,priority:ArtworkPriority)=>Promise<void>,release:(keys:string[])=>void){
 const structure=new GameplayArtwork(sources=>warm(sources,'foreground'),release);
 const details=new GameplayArtwork(sources=>warm(sources,'background'),release);
 const ground=new GameplayArtwork(sources=>warm(sources,'foreground'),release,new Set(),1800);
 let tileSources:Record<string,string>={},tileSignature='';
 let current=offsite,lastUpdate=-Infinity;
 return {
  request(visible:boolean,workshop?:DepotBayArt,painted=false,view?:FoliageViewport,hideFoliage=false){
   const now=performance.now();
   const art=painted?(hideFoliage?barePaintedRegion:paintedRegion):legacyRegion;
   const next=visible?art[workshop??'exterior']:offsite;
   const surveyView=visible&&painted&&view;
   const tiles:readonly {key:string;url:string}[]=surveyView
    ?detailView(surveyView)?visibleYardTiles(surveyView,120,hideFoliage):[{key:'depotLandmarksOverview',url:DEPOT_IMAGES.depotLandmarksOverview},{key:'depotMasonryOverview',url:DEPOT_IMAGES.depotMasonryOverview}]
    :[];
   const signature=tiles.map(t=>t.key).join('|');
   if(next===current&&signature===tileSignature&&now-lastUpdate<1000)return;
   if(signature!==tileSignature){
    tileSignature=signature;
    tileSources=Object.fromEntries(tiles.map(t=>[t.key,t.url]));
   }
   void ground.update(tileSources,now).catch(()=>{/* The overview covers a pending tile. */});
   current=next;lastUpdate=now;
   void structure.update(current.structure,now).catch(()=>{/* Retries on the next camera update. */});
   void details.update(current.details,now).catch(()=>{/* Optional dressing retries in play. */});
  },
  // The initial camera draw chooses the same regional set as during play.
  // Reuse pending loads and retry failed structural art on an explicit launch.
  prepareVisible:()=>Promise.all([structure.update(current.structure,performance.now(),true),ground.update(tileSources,performance.now(),true)]).then(()=>{}),
  dispose(){structure.dispose();details.dispose();ground.dispose()},
 };
}
