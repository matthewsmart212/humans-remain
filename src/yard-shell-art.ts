import placement from './yard-shell-tiles.json';
import {yardPoint,yardUnit} from './depot-space';
import type {FoliageViewport} from './foliage-renderer';

// Canvas and the shared Skia adapter use the same stone and paving grade.
export const yardStoneFilter='saturate(0.63) brightness(0.90)';
const directory='/survival/reclamation-robot-yard/';
export const yardOverview={key:'reclamationWalls',url:directory+'terrace-ground.webp'};
export const yardBounds={...yardPoint(0,0),width:1536*yardUnit,height:1024*yardUnit};
export const yardPixelsPerUnit=placement.width/1536;
const pixel=yardUnit/yardPixelsPerUnit;
export const yardTiles=placement.tiles.map(tile=>({
 ...tile,key:tile.filename.slice(0,-5),url:directory+tile.filename,
 bounds:{x:yardBounds.x+tile.x*pixel,y:yardBounds.y+tile.y*pixel,width:tile.width*pixel,height:tile.height*pixel},
}));
export const yardImageSources=Object.fromEntries([yardOverview,...yardTiles].map(image=>[image.key,image.url]));
export type YardBox=Pick<FoliageViewport,'x'|'y'|'width'|'height'>;
type YardQuery=YardBox&{recordYardCull?:(box:YardBox,padding:number,visible:boolean)=>void};
export function yardOverlaps(a:YardQuery,b:YardBox,padding=0){
 const visible=a.x+a.width+padding>b.x&&a.y+a.height+padding>b.y&&a.x-padding<b.x+b.width&&a.y-padding<b.y+b.height;
 a.recordYardCull?.(b,padding,visible);
 return visible;
}
export function yardDetailVisible(view:FoliageViewport){return (view.scale??1)*yardUnit>1.15}
