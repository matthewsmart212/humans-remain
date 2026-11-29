import {DEPOT_IMAGES} from './depot-art';
import {GameplayArtwork} from './gameplay-artwork';

/** Follows the camera instead of the survivor, including Build and whole-map views. */
export function createDepotArtStream(warm:(images:Record<string,string>)=>Promise<void>,release:(keys:string[])=>void){
 const stream=new GameplayArtwork(warm,release);
 let lastVisible:boolean|undefined,lastUpdate=-Infinity;
 return {
  request(visible:boolean){
   const now=performance.now();
   if(visible===lastVisible&&now-lastUpdate<1000)return;
   lastVisible=visible;lastUpdate=now;
   void stream.update(visible?DEPOT_IMAGES:{},now).catch(()=>{/* Artwork retries on the next camera update. */});
  },
  dispose:()=>stream.dispose(),
 };
}
