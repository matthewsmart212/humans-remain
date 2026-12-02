import {yardPoint,yardUnit} from './depot-space';
import type {FoliageViewport} from './foliage-renderer';

export const railworksArtRoot='/survival/reclamation-depot-v9/';
// These registered 4× paintings share rooflines, shed footprints and rail angles
// with the yard survey. Keeping their original canvases preserves saved pivots.
const retainedLandmarks=new Set([
 'engine-shed','dispatch-platform','control-room','terrace-pumps','hall-boilers',
 'hall-stores','parts-library','west-shelter','west-workbench','dispatch-engine',
 'incoming-1','incoming-2','incoming-3','incoming-4','wreck-crane','reclaim-counter',
 'salvage-shear','upper-jib','upper-stores','upper-power',
]);
export const railworksSprite=(id:string)=>(retainedLandmarks.has(id)?'/survival/reclamation-depot-v8/':railworksArtRoot)+id+'.webp';
export const railworksGroundRoot='/survival/reclamation-depot-v10/';
export const groundArtScale=6;
export const railworksArtScale=4;
const cell=256;
const tileSize=cell*yardUnit;
const origin=yardPoint(0,0);

export const yardTiles=Array.from({length:24},(_,index)=>{
 const col=index%6,row=Math.floor(index/6);
 return {
  key:'depotGroundTile-'+col+'-'+row,url:railworksGroundRoot+'ground-'+col+'-'+row+'.webp',
  x:origin.x+col*tileSize,y:origin.y+row*tileSize,size:tileSize,
  u:col*cell,v:row*cell,cell,gutterX:col?2:0,gutterY:row?2:0,
 };
});
export const yardTileImages=Object.fromEntries(yardTiles.map(tile=>[tile.key,tile.url]));

export function detailView(view:FoliageViewport){
 return (view.scale??1)*yardUnit>1.15;
}
export function visibleYardTiles(view:FoliageViewport,padding=0){
 return yardTiles.filter(t=>t.x<view.x+view.width+padding&&t.y<view.y+view.height+padding&&
  t.x+t.size>view.x-padding&&t.y+t.size>view.y-padding);
}
