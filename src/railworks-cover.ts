import {depotOverlaps} from './depot-ground';
import type {playerOutlinePass} from './foliage-visibility';

type Bounds={x:number;y:number;width:number;height:number};
export type YardCover=(drawable:{y:number;draw:()=>void},bounds:Bounds,occludes?:(bounds:Bounds)=>boolean)=>void;

/** Feed the existing masked survivor outline the actual local masonry and gate
 * pixels. Open mesh, doorways and transparent roof corners leave the player alone. */
export function yardPlayerCover(outline:ReturnType<typeof playerOutlinePass>):YardCover|undefined{
 if(!outline)return;
 return (drawable,bounds,occludes)=>{
  if(depotOverlaps(outline.bounds,bounds)&&(!occludes||occludes(outline.bounds)))outline.addCover(drawable,bounds);
 };
}
