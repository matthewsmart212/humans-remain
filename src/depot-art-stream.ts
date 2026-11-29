import {DEPOT_IMAGES} from './depot-art';
import {GameplayArtwork} from './gameplay-artwork';

export type DepotBayArt='closed'|'open';
const {depotInterior,depotInteriorOpen,depotWorkshopWings,depotReceivers,depotCabinet,depotEmptyCabinet,depotSwitch,depotYardkeeper,depotPressShoe,...exterior}=DEPOT_IMAGES;
const bay={depotWorkshopWings,depotReceivers,depotSwitch,depotYardkeeper,depotPressShoe};
// The W-6 can be collected while looking directly at the wall and cabinet.
// Warm their released states before the interaction so the open hatch appears in the same frame.
const closed={...exterior,...bay,depotInterior,depotCabinet,depotInteriorOpen,depotEmptyCabinet};
const open={...exterior,...bay,depotInteriorOpen,depotEmptyCabinet};

/** Follows the camera instead of the survivor, including Build and whole-map views. */
export function createDepotArtStream(warm:(images:Record<string,string>)=>Promise<void>,release:(keys:string[])=>void){
 const stream=new GameplayArtwork(warm,release);
 let lastSources:Record<string,string>|undefined,lastUpdate=-Infinity;
 const offsite={};
 return {
  request(visible:boolean,workshop?:DepotBayArt){
   const now=performance.now();
   const sources=!visible?offsite:workshop==='open'?open:workshop==='closed'?closed:exterior;
   if(sources===lastSources&&now-lastUpdate<1000)return;
   lastSources=sources;lastUpdate=now;
   void stream.update(sources,now).catch(()=>{/* Artwork retries on the next camera update. */});
  },
  dispose:()=>stream.dispose(),
 };
}
