import atlas from './railworks-survey-atlas.json';
import {detailView,railworksArtScale} from './railworks-terrain';
import type {FoliageViewport} from './foliage-renderer';

type Crop=[number,number,number,number];
const rects:Record<string,number[]>=atlas;

/** Use the original survey pixels at map scale and the registered 4× export
 * on approach. Each part still owns its source rectangle and draw depth. */
export function landmarkFrame(id:string,images:Record<string,HTMLImageElement>,detailKey:string,view?:FoliageViewport){
 const crop=rects[id] as Crop|undefined;
 if(!crop)return;
 if(view&&!detailView(view)&&images.depotLandmarksOverview)return {image:images.depotLandmarksOverview,crop};
 const detail=images[detailKey];
 if(detail)return {image:detail,crop:[0,0,crop[2]*railworksArtScale,crop[3]*railworksArtScale] as Crop};
 if(images.depotLandmarksOverview)return {image:images.depotLandmarksOverview,crop};
}
