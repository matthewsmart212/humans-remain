import type {SkCanvas,SkPicture,Skia} from '@shopify/react-native-skia';
import type {DrawStaticDepotGround} from './depot-renderer';
import type {FoliageViewport} from './foliage-renderer';
import {yardDetailVisible,type YardBox} from './yard-shell-art';

type Images=Parameters<DrawStaticDepotGround>[1];
type RecordGround=(canvas:SkCanvas,view:FoliageViewport,images:Images,draw:DrawStaticDepotGround)=>void;

/** Each culled draw contributes a separating edge. Each submitted draw
 * contributes its four overlap constraints. Staying inside their intersection
 * preserves the original command list, including antialiased strokes that
 * extend slightly past the fixture bounds used by the game. */
function trackGroundVisibility(view:FoliageViewport){
 const padding=96;
 const area={x:view.x-padding,y:view.y-padding,width:view.width+2*padding,height:view.height+2*padding};
 let minX=area.x,minY=area.y,maxRight=area.x+area.width,maxBottom=area.y+area.height;
 let maxX=Infinity,maxY=Infinity,minRight=-Infinity,minBottom=-Infinity;
 const recordYardCull=(box:YardBox,margin:number,visible:boolean)=>{
  const left=box.x-margin,top=box.y-margin,right=box.x+box.width+margin,bottom=box.y+box.height+margin;
  if(visible){
   minRight=Math.max(minRight,left);minBottom=Math.max(minBottom,top);
   maxX=Math.min(maxX,right);maxY=Math.min(maxY,bottom);
  }else if(view.x+view.width<=left)maxRight=Math.min(maxRight,left);
  else if(view.y+view.height<=top)maxBottom=Math.min(maxBottom,top);
  else if(view.x>=right)minX=Math.max(minX,right);
  else minY=Math.max(minY,bottom);
 };
 return {area,view:{...view,cropBounds:area,recordYardCull},matches(next:FoliageViewport){
  const right=next.x+next.width,bottom=next.y+next.height;
  return next.x>=minX&&next.x<maxX&&next.y>=minY&&next.y<maxY&&
   right>minRight&&right<=maxRight&&bottom>minBottom&&bottom<=maxBottom;
 }};
}

/** Keep one command list around the camera. Paths, meshes and sampled images
 * replay with the current canvas transform at the original resolution. */
export function createDepotGroundPicture(api:Pick<typeof Skia,'PictureRecorder'|'XYWHRect'>,record:RecordGround){
 let cache:{picture:SkPicture;matches:(next:FoliageViewport)=>boolean;revision:number;detail:boolean}|undefined;
 const clear=()=>{cache?.picture.dispose();cache=undefined};
 return {
  clear,
  draw(canvas:SkCanvas,view:FoliageViewport,revision:number,images:Images,draw:DrawStaticDepotGround){
   const detail=yardDetailVisible(view);
   if(!cache||cache.revision!==revision||cache.detail!==detail||!cache.matches(view)){
    clear();
    const visibility=trackGroundVisibility(view),area=visibility.area;
    const recorder=api.PictureRecorder();
    try{
     record(recorder.beginRecording(api.XYWHRect(area.x,area.y,area.width,area.height)),visibility.view,images,draw);
     cache={matches:visibility.matches,detail,revision,picture:recorder.finishRecordingAsPicture()};
    }finally{recorder.dispose()}
   }
   canvas.drawPicture(cache.picture);
  },
 };
}
