import type {ArtworkPriority} from './artwork-loading';
import type {FoliageViewport} from './foliage-renderer';
import {GameplayArtwork} from './gameplay-artwork';
import {yardDetailVisible,yardOverlaps,yardOverview,yardTiles} from './yard-shell-art';

export function createDepotArtStream(warm:(images:Record<string,string>,priority:ArtworkPriority)=>Promise<void>,release:(keys:string[])=>void){
 const overview=new GameplayArtwork(sources=>warm(sources,'foreground'),release);
 const details=new GameplayArtwork(sources=>warm(sources,'background'),release,new Set(),1800);
 let base:Record<string,string>={},nearby:Record<string,string>={},lastMask=-1,lastRefresh=-Infinity;
 return {
  request(visible:boolean,view?:FoliageViewport){
   const now=performance.now();
   let mask=visible?1:0;
   if(visible&&view&&yardDetailVisible(view)){
    for(const [i,tile] of yardTiles.entries())if(yardOverlaps(view,tile.bounds,150))mask|=2<<i;
   }
   if(mask===lastMask&&now-lastRefresh<750)return;
   if(mask!==lastMask){
    base=visible?{[yardOverview.key]:yardOverview.url}:{};
    nearby=Object.fromEntries(yardTiles.filter((_,i)=>mask&(2<<i)).map(t=>[t.key,t.url]));
    lastMask=mask;
   }
   lastRefresh=now;
   void overview.update(base,now).catch(()=>{/* Retry when the camera refreshes. */});
   void details.update(nearby,now).catch(()=>{/* The overview covers missing tiles. */});
  },
  prepareVisible:()=>overview.update(base,performance.now(),true),
  dispose(){overview.dispose();details.dispose()},
 };
}
export type DepotArtworkRequest=ReturnType<typeof createDepotArtStream>['request'];
