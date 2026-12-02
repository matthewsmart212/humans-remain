import {wallPageFrames} from './railworks-wall-pages';
import {walkingDetailView} from './railworks-landmarks';
import strips from './railworks-masonry.json';
import pieces from './railworks-boundary.json';
import wingFrames from './railworks-terrace-wing-frames.json';
import {depotOverlaps} from './depot-ground';
import {yardPoint,yardUnit} from './depot-space';
import {detailView} from './railworks-terrain';
import type {YardCover} from './railworks-cover';
import type {FoliageViewport} from './foliage-renderer';
import type {World} from './survival-engine';

type Images=Record<string,HTMLImageElement>;
type Draw={y:number;draw:()=>void};
type Bounds={x:number;y:number;width:number;height:number};
const walls=strips.map(([u,v,x,y,w,h,foot],i)=>({
 frame:wallPageFrames[i],u,v,w,h,depth:yardPoint(0,foot).y,
 bounds:{...yardPoint(x,y),width:w*yardUnit,height:h*yardUnit},
}));
const boundaries=(pieces as [string,number,number,number,number,number,number,number][]).map(
 ([name,u,v,w,h,x,y,foot])=>({name,u,v,w,h,depth:yardPoint(0,foot).y,
  bounds:{...yardPoint(x,y),width:w*yardUnit/8,height:h*yardUnit/8}}),
);

const wings=wingFrames.map(([u,v,w,h,x,y,foot])=>({
 u,v,w,h,depth:yardPoint(0,foot).y,
 bounds:{...yardPoint(x,y),width:w*yardUnit/4,height:h*yardUnit/4},
}));

const store=yardPoint(1145,148);
const storeBounds={...store,width:40*yardUnit,height:30*yardUnit};
const passage=yardPoint(1165,174);
const drain=yardPoint(373.4,884);
const drainBounds={...yardPoint(359,882),width:28*yardUnit,height:12*yardUnit};
function addDrainWater(ctx:CanvasRenderingContext2D,world:World,view:FoliageViewport,draws:Draw[]){
 if(!depotOverlaps(view,drainBounds))return;
 // The droplet leaves the bottom lip, falls, then disturbs its small pool.
 // Keep the water below characters and the metal above it at its true foot.
 const t=(world.tick%71)/71;
 draws.push({y:yardPoint(0,883.8).y,draw:()=>{
  ctx.save();
  if(t<.44){
   const f=t/.44,fall=f*f;
   const x=drain.x,y=drain.y+(1+4.1*fall)*yardUnit;
   ctx.fillStyle='rgba(159,174,155,.70)';ctx.beginPath();
   ctx.ellipse(x,y,.30*yardUnit,(.36+.40*f)*yardUnit,0,0,Math.PI*2);ctx.fill();
  }else{
   const f=(t-.44)/.56;
   ctx.strokeStyle='rgba(148,153,129,'+(.38*(1-f))+')';ctx.lineWidth=.19*yardUnit;
   ctx.beginPath();ctx.ellipse(drain.x,drain.y+5.3*yardUnit,(.8+4.5*f)*yardUnit,(.22+1.08*f)*yardUnit,0,0,Math.PI*2);ctx.stroke();
  }
  ctx.restore();
 }});
}
function addStoreGate(images:Images,world:World,view:FoliageViewport,queue:(draw:Draw,bounds:Bounds)=>void,ctx:CanvasRenderingContext2D){
 const art=images.depotStoreGate;
 if(!art||!depotOverlaps(view,storeBounds))return;
 const distance=Math.hypot(world.player.x-passage.x,world.player.y-passage.y)/yardUnit;
 const span=Math.max(0,Math.min(1,(distance-12)/30))*20;
 if(!span)return;
 queue({y:yardPoint(0,178.05).y,draw:()=>{
  ctx.drawImage(art,(20-span)*4,0,span*4,120,store.x,store.y,span*yardUnit,storeBounds.height);
  ctx.drawImage(art,80,0,span*4,120,store.x+(40-span)*yardUnit,store.y,span*yardUnit,storeBounds.height);
 }},storeBounds);
}

export function addRailworksWalls(ctx:CanvasRenderingContext2D,images:Images,world:World,view:FoliageViewport,draws:Draw[],hideFoliage:boolean,cover?:YardCover){
 const queue=(drawable:Draw,bounds:Bounds)=>{
  draws.push(drawable);
  cover?.(drawable,bounds);
 };
 const wingArt=images.depotTerraceWings;
 if(wingArt)for(const {u,v,w,h,depth,bounds:b} of wings){
  if(!depotOverlaps(view,b))continue;
  queue({y:depth,draw:()=>ctx.drawImage(wingArt,u,v,w,h,b.x,b.y,b.width,b.height)},b);
 }
 const boundary=images.depotBoundary;
 if(boundary)for(const piece of boundaries){
  const {u,v,w,h,bounds:b}=piece;
  if(!depotOverlaps(view,b))continue;
  const drawable={y:piece.depth,draw:()=>ctx.drawImage(boundary,u,v,w,h,b.x,b.y,b.width,b.height)};
  if(piece.name==='drain-pad')draws.push(drawable);
  else queue(drawable,b);
 }
 if(boundary)addDrainWater(ctx,world,view,draws);
 addStoreGate(images,world,view,queue,ctx);
 const walking=walkingDetailView(view);
 const medium=detailView(view)&&images[hideFoliage?'depotBareMasonryMedium':'depotMasonryPainting'];
 const fallback=medium||images[hideFoliage?'depotBareMasonryOverview':'depotMasonryOverview'];
 for(const wall of walls){
  const b=wall.bounds;
  if(!depotOverlaps(view,b))continue;
  const page=walking&&images[hideFoliage?wall.frame.bareKey:wall.frame.key];
  if(!page&&!fallback)continue;
  // Keep the stone at its actual opacity as the player moves. Only actual
  // foreground ink contributes to the existing masked survivor outline.
  queue({y:wall.depth,draw:()=>{
   if(page)ctx.drawImage(page,wall.frame.u,wall.frame.v,wall.w*4,wall.h*4,b.x,b.y,b.width,b.height);
   else if(fallback){
    const s=medium?2:1;
    ctx.drawImage(fallback,wall.u*s,wall.v*s,wall.w*s,wall.h*s,b.x,b.y,b.width,b.height);
   }
  }},b);
 }
}
