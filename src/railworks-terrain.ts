import {yardPoint,yardUnit} from './depot-space';
import type {FoliageViewport} from './foliage-renderer';

export const railworksArtRoot='/survival/reclamation-depot-v11/';
export const railworksSprite=(id:string)=>railworksArtRoot+id+'.webp';
export const groundArtScale=6;
export const railworksArtScale=4;
const cell=256;
const tileSize=cell*yardUnit;
const origin=yardPoint(0,0);

export const yardTiles=Array.from({length:24},(_,index)=>{
 const col=index%6,row=Math.floor(index/6);
 return {
  key:'depotGroundTile-'+col+'-'+row,url:railworksArtRoot+'ground-'+col+'-'+row+'.webp',
  x:origin.x+col*tileSize,y:origin.y+row*tileSize,size:tileSize,
  u:col*cell,v:row*cell,cell,gutterX:col?2:0,gutterY:row?2:0,
 };
});
// The eight interior tiles share the same ground in both views. Only the
// perimeter contains a baked forest floor outside the editable tree roots.
const bareYardTiles=yardTiles.map((tile,index)=>{
 const col=index%6,row=Math.floor(index/6);
 if(col>0&&col<5&&row>0&&row<3)return tile;
 return {...tile,key:'depotGroundTile-bare-'+col+'-'+row,url:railworksArtRoot+'bare-'+col+'-'+row+'.webp'};
});
export const yardTileImages=Object.fromEntries([...yardTiles,...bareYardTiles].map(tile=>[tile.key,tile.url]));

export function detailView(view:FoliageViewport){
 return (view.scale??1)*yardUnit>1.15;
}
export function visibleYardTiles(view:FoliageViewport,padding=0,hideFoliage=false){
 const tiles=hideFoliage?bareYardTiles:yardTiles;
 return tiles.filter(t=>t.x<view.x+view.width+padding&&t.y<view.y+view.height+padding&&
  t.x+t.size>view.x-padding&&t.y+t.size>view.y-padding);
}
