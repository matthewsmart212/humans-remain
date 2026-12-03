import type {DepotArtworkRequest} from './depot-art-stream';
import {depotEnabled} from './depot-layout';
import type {FoliageViewport} from './foliage-renderer';
import type {YardCover} from './railworks-cover';
import type {World} from './survival-engine';
import type {CoopPeer} from './coop-protocol';
import {layoutViews,visiblePlacements} from './layout-views';
import {placementBounds,type WorldLayout} from './world-layout';
import {yardBounds,yardDetailVisible,yardOverlaps,yardOverview,yardTiles,type YardBox} from './yard-shell-art';
import {yardWallFaces} from './yard-shell-faces';

type Images=Record<string,HTMLImageElement>;
type Draw={y:number;draw:()=>void};

function drawWalls(ctx:CanvasRenderingContext2D,images:Images,view:FoliageViewport,region:YardBox){
 const overview=images[yardOverview.key];
 if(!yardDetailVisible(view)&&overview){
  ctx.drawImage(overview,yardBounds.x,yardBounds.y,yardBounds.width,yardBounds.height);
  return;
 }
 for(const tile of yardTiles){
  const b=tile.bounds;
  if(!yardOverlaps(region,b))continue;
  const image=images[tile.key];
  if(image){
   ctx.drawImage(image,tile.sourceX,tile.sourceY,tile.width,tile.height,b.x,b.y,b.width,b.height);
  }else if(overview){
   ctx.drawImage(overview,tile.x/5,tile.y/5,tile.width/5,tile.height/5,b.x,b.y,b.width,b.height);
  }
 }
}

export function drawDepotGround(ctx:CanvasRenderingContext2D,images:Images,w:World,view:FoliageViewport){
 const visible=!w.scene&&depotEnabled(w.layout)&&yardOverlaps(view,yardBounds,150);
 (ctx as CanvasRenderingContext2D&{requestDepotArtwork?:DepotArtworkRequest}).requestDepotArtwork?.(visible,view);
 if(visible)drawWalls(ctx,images,view,view);
}

const placedBounds=new WeakMap<ReturnType<typeof layoutViews>,YardBox[]>();
function propsAtWalls(layout:WorldLayout){
 const index=layoutViews(layout);
 const cached=placedBounds.get(index);
 if(cached)return cached;
 const props=visiblePlacements(layout,yardBounds).map(p=>{
  const b=placementBounds(p);
  if(!p.rotation)return b;
  const radius=Math.max(Math.hypot(b.x-p.x,b.y-p.y),Math.hypot(b.x+b.width-p.x,b.y+b.height-p.y),
   Math.hypot(b.x-p.x,b.y+b.height-p.y),Math.hypot(b.x+b.width-p.x,b.y-p.y));
  return {x:p.x-radius,y:p.y-radius,width:radius*2,height:radius*2};
 });
 const boxes=props.filter(b=>yardWallFaces.some(face=>yardOverlaps(b,face.bounds)));
 placedBounds.set(index,boxes);
 return boxes;
}

export function addDepotDrawables(ctx:CanvasRenderingContext2D,images:Images,w:World,view:FoliageViewport,draws:Draw[],cover?:YardCover,peers:readonly CoopPeer[]=[]){
 if(w.scene||!depotEnabled(w.layout)||!yardOverlaps(view,yardBounds))return;
 // Only narrow faces are painted over actors. The decks, landings and stair treads are walked on.
 const depths=draws.map(drawable=>drawable.y);
 // At overview scale an entire district can share a screen. Limit the depth
 // passes to the actual occupants and any editor props that touch a wall.
 let occupants:YardBox[]|undefined;
 if(!yardDetailVisible(view)&&w.layout){
  const moving:{x:number;y:number}[]=[w.player,...w.enemies,...w.animals,...w.loot,...w.effects,...(w.bowArrows??[]),
   ...peers.filter(p=>p.sceneId==='camp')];
  if(w.patchQuest)moving.push(w.patchQuest.position);
  occupants=[...propsAtWalls(w.layout),...moving.map(p=>({x:p.x-160,y:p.y-300,width:320,height:340}))];
 }
 for(const face of yardWallFaces){
  if(!yardOverlaps(view,face.bounds))continue;
  // Empty spans are already visible in the ground pass. Replay only where a
  // depth-sorted sprite or its contact shadow could appear behind this face.
  if(!depths.some(y=>y>=face.bounds.y-40&&y<=face.depth))continue;
  if(occupants&&!occupants.some(b=>yardOverlaps(face.bounds,b)))continue;
  const drawable={y:face.depth,draw:()=>{
   ctx.save();
   ctx.beginPath();
   const [start,...rest]=face.points;
   ctx.moveTo(start.x,start.y);
   for(const point of rest)ctx.lineTo(point.x,point.y);
   ctx.closePath();ctx.clip();
   drawWalls(ctx,images,view,face.bounds);ctx.restore();
  }};
  draws.push(drawable);cover?.(drawable,face.bounds);
 }
}
