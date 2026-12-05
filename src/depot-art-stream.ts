import {yardWorksFreightVisible,yardWorksLoaderSources,yardWorksLoaderVisible,yardWorksPlateFreightKey} from './robot-yard-works-freight';
import {yardWorksImageSources,visibleYardWorksSources} from './robot-yard-works-art';
import {factoryYardImageSources,visibleFactoryYardImageSources} from './robot-yard-fabrication-art';
import {yardGantryImageSources} from './robot-yard-gantry-operations';
import {visibleYardRailOperationSources,yardRailOperationSources} from './robot-yard-rail-operations';
import {residentImageSources,visibleResidentImages} from './yard-resident-art';
import type {YardResident} from './yard-residents';
import {yardUnit} from './depot-space';
import type {ArtworkPriority} from './artwork-loading';
import type {FoliageViewport} from './foliage-renderer';
import {GameplayArtwork} from './gameplay-artwork';
import {robotYardFixtures,robotYardImageSources} from './robot-yard-fixtures';
import {visibleYardFloorSources} from './robot-yard-floors';
import {robotYardGroundSources,robotYardGroundVisible,visibleYardTrackDetails} from './robot-yard-ground';
import {yardBounds,yardDetailVisible,yardImageSources,yardOverlaps,yardOverview,yardTiles} from './yard-shell-art';

export const robotYardOverview={
 key:'robotYardOverview',
 url:'/survival/reclamation-robot-yard/fixtures-overview.webp',
};

// The atlas has 1.8 pixels per survey unit. Zooming out across a terrace
// should not page in every full-resolution building and robot at once.
export const robotYardDetailVisible=(view:FoliageViewport)=>(view.scale??1)*yardUnit>1.8;

export const depotImageSources={
 ...yardImageSources,
 ...robotYardImageSources,
 ...robotYardGroundSources,
 ...yardRailOperationSources,
 ...yardGantryImageSources,
 ...factoryYardImageSources,
 ...yardWorksImageSources,
 ...residentImageSources,
 [robotYardOverview.key]:robotYardOverview.url,
};

export function createDepotArtStream(warm:(images:Record<string,string>,priority:ArtworkPriority)=>Promise<void>,release:(keys:string[])=>void,unusedFallbacks?:ReadonlySet<string>){
 const overview=new GameplayArtwork(sources=>warm(sources,'foreground'),release,unusedFallbacks);
 const details=new GameplayArtwork(sources=>warm(sources,'background'),release,new Set(),1800);
 let base:Record<string,string>={},nearby:Record<string,string>={};
 let lastVisible=false,lastCrewSize=0,lastView:FoliageViewport|undefined,lastRefresh=-Infinity;
 return {
  request(visible:boolean,view?:FoliageViewport,residents:readonly YardResident[]=[]){
   const now=performance.now();
   const detailed=!!view&&yardDetailVisible(view);
   // The 150-unit lookahead covers these small camera changes between refreshes.
   const sameView=view&&lastView
    ?Math.abs(view.x-lastView.x)+Math.abs(view.width-lastView.width)<64
     &&Math.abs(view.y-lastView.y)+Math.abs(view.height-lastView.height)<64
     &&detailed===yardDetailVisible(lastView)&&robotYardDetailVisible(view)===robotYardDetailVisible(lastView)
    :view===lastView;
   if(visible===lastVisible&&residents.length===lastCrewSize&&(!visible&&!residents.length||sameView)&&now-lastRefresh<750)return;
   const shellVisible=visible&&(!view||yardOverlaps(view,yardBounds,150));
   base=shellVisible?{[yardOverview.key]:yardOverview.url,[robotYardOverview.key]:robotYardOverview.url}:{};
   nearby={};
   if(view&&residents.length)Object.assign(base,visibleResidentImages(residents,view));
   if(visible&&view){
    const railOperationImages=visibleYardRailOperationSources(view);
    Object.assign(base,robotYardGroundVisible(view),railOperationImages);
    if(shellVisible||Object.keys(railOperationImages).length)Object.assign(base,yardGantryImageSources);
    if(shellVisible)Object.assign(base,visibleFactoryYardImageSources(view),visibleYardWorksSources(view));
    if(yardWorksFreightVisible(view))base[yardWorksPlateFreightKey]=yardWorksImageSources[yardWorksPlateFreightKey];
    if(yardWorksLoaderVisible(view))Object.assign(base,yardWorksLoaderSources);
    if(detailed){
     Object.assign(nearby,visibleYardFloorSources(view,160),visibleYardTrackDetails(view));
     for(const tile of yardTiles)if(yardOverlaps(view,tile.bounds,150))nearby[tile.key]=tile.url;
    }
    if(robotYardDetailVisible(view)){
     for(const fixture of robotYardFixtures)if(yardOverlaps(view,fixture.bounds,150))nearby[fixture.key]=fixture.url;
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
