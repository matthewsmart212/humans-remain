import revised from './railworks-revised-landmarks.json';
import atlas from './railworks-survey-atlas.json';
import {detailView,railworksArtScale,railworksCurrentRoot,railworksWalkRoot} from './railworks-terrain';
import type {FoliageViewport} from './foliage-renderer';

import {yardUnit} from './depot-space';

type Crop=[number,number,number,number];
const rects:Record<string,number[]>=atlas;

const walkingArtScale=8;
const revisedLandmarks=new Set<string>(revised);
export const walkLandmarkKey=(id:string)=>'depotWalk-'+id;
export const walkLandmarkImages=Object.fromEntries(Object.keys(rects).map(id=>[walkLandmarkKey(id),(revisedLandmarks.has(id)?railworksCurrentRoot:railworksWalkRoot)+id+'.webp']));
export const walkingDetailView=(view:FoliageViewport)=>(view.scale??1)*yardUnit>=2.8;

/** Each tier uses the same painting and contact point, including the first frame after a pan. */
export function landmarkFrame(id:string,images:Record<string,HTMLImageElement>,detailKey:string,view?:FoliageViewport){
 const crop=rects[id] as Crop|undefined;
 if(!crop)return;
 if(view&&!detailView(view)&&images.depotLandmarksOverview)return {image:images.depotLandmarksOverview,crop};
 if(view&&walkingDetailView(view)){
  const walk=images[walkLandmarkKey(id)];
  if(walk)return {image:walk,crop:[0,0,crop[2]*walkingArtScale,crop[3]*walkingArtScale] as Crop};
 }
 const detail=images[detailKey];
 if(detail)return {image:detail,crop:[0,0,crop[2]*railworksArtScale,crop[3]*railworksArtScale] as Crop};
 if(images.depotLandmarksOverview)return {image:images.depotLandmarksOverview,crop};
}
