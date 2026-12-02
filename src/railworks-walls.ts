import {wallPageFrames} from './railworks-wall-pages';
import {walkingDetailView} from './railworks-landmarks';
import strips from './railworks-masonry.json';
import {depotOverlaps} from './depot-ground';
import {yardPoint,yardUnit} from './depot-space';
import {detailView,groundArtScale,visibleYardTiles} from './railworks-terrain';
import type {FoliageViewport} from './foliage-renderer';
import type {World} from './survival-engine';

type Images=Record<string,HTMLImageElement>;
type Draw={y:number;draw:()=>void};
const walls=strips.map(([u,v,x,y,w,h,foot],i)=>({
 frame:wallPageFrames[i],
 u,v,w,h,depth:yardPoint(0,foot).y,
 bounds:{...yardPoint(x,y),width:w*yardUnit,height:h*yardUnit},
}));
type Wall=typeof walls[number];

function drawStrip(ctx:CanvasRenderingContext2D,art:HTMLImageElement,scale:number,wall:Wall){
 const {u,v,w,h,bounds:b}=wall;
 ctx.drawImage(art,u*scale,v*scale,w*scale,h*scale,b.x,b.y,b.width,b.height);
}

function drawPage(ctx:CanvasRenderingContext2D,page:HTMLImageElement,wall:Wall){
 const b=wall.bounds;
 ctx.drawImage(page,wall.frame.u,wall.frame.v,wall.w*4,wall.h*4,b.x,b.y,b.width,b.height);
}

function foregroundOpacity(wall:Wall,player:{x:number;y:number}){
 const b=wall.bounds;
 if(wall.depth<=player.y||b.y>=player.y||b.y+b.height<=player.y-85)return 1;
 const dx=Math.max(0,b.x-player.x,player.x-b.x-b.width);
 return dx<58?.28+.72*dx/58:1;
}

/** The actor shows through nearby stonework. Paint its current joints beneath
 * that actor as well, so the original survey mortar cannot ghost through. */
export function drawRailworksWallBases(ctx:CanvasRenderingContext2D,images:Images,view:FoliageViewport,player:{x:number;y:number},hideFoliage:boolean){
 const bare=hideFoliage&&images.depotBareMasonry;
 const detailed=detailView(view),walking=walkingDetailView(view);
 if(!detailed&&!bare)return;
 for(const wall of walls){
  if(!depotOverlaps(view,wall.bounds))continue;
  if(detailed&&foregroundOpacity(wall,player)<1){
   const page=walking&&images[wall.frame.key];
   if(page)drawPage(ctx,page,wall);
   else if(!walking&&images.depotMasonryPainting)drawStrip(ctx,images.depotMasonryPainting,2,wall);
  }
  if(bare)drawStrip(ctx,bare,2,wall);
 }
}

const store=yardPoint(1145,148);
const storeBounds={...store,width:40*yardUnit,height:30*yardUnit};
const passage=yardPoint(1165,174);
function drawStoreGate(ctx:CanvasRenderingContext2D,images:Images,world:World,view:FoliageViewport,draws:Draw[]){
 const art=images.depotStoreGate;
 if(!art||!depotOverlaps(view,storeBounds))return;
 // There has always been a walkable gap here. The painted leaves retract into
 // their own posts as the player approaches either side of the opening.
 const distance=Math.hypot(world.player.x-passage.x,world.player.y-passage.y)/yardUnit;
 const span=Math.max(0,Math.min(1,(distance-12)/30))*20;
 if(!span)return;
 draws.push({y:yardPoint(0,178).y,draw:()=>{
  ctx.drawImage(art,(20-span)*4,0,span*4,120,store.x,store.y,span*yardUnit,storeBounds.height);
  ctx.drawImage(art,80,0,span*4,120,store.x+(40-span)*yardUnit,store.y,span*yardUnit,storeBounds.height);
 }});
}

// The stores' wire front and its returns are on the yard plate, outside the
// original masonry strip atlas. Cut along their painted top and bottom edges
// so someone walking behind the mesh is covered only by that fence section.
const storeFaces=[
 [[1004,116,150],[1042,136,169],[1137,148,178]],
 [[1191,148,178],[1250,145,177],[1293,136,166],[1318,115,150]],
];
const fenceCuts=storeFaces.flatMap(line=>line.slice(1).flatMap((end,i)=>{
 const start=line[i],count=Math.ceil((end[0]-start[0])/16);
 const edge=(n:number)=>start.map((v,k)=>v+(end[k]-v)*n/count);
 return Array.from({length:count},(_,n)=>{
  const [x1,t1,b1]=edge(n),[x2,t2,b2]=edge(n+1);
  const x=x1,y=Math.min(t1,t2),w=x2-x1,h=Math.max(b1,b2)-y;
  return {x,y,w,h,depth:yardPoint(0,(b1+b2)/2).y,
   bounds:{...yardPoint(x,y),width:w*yardUnit,height:h*yardUnit},
   points:[yardPoint(x1,t1),yardPoint(x2,t2),yardPoint(x2,b2),yardPoint(x1,b1)]};
 });
}));
function addStoreFence(ctx:CanvasRenderingContext2D,images:Images,view:FoliageViewport,draws:Draw[],hideFoliage:boolean){
 const walking=walkingDetailView(view);
 const medium=!walking&&detailView(view)?images[hideFoliage?'depotBareYardMedium':'depotYardMedium']:undefined;
 const overview=medium||images[hideFoliage?'depotBareYardPainting':'depotYardPainting'];
 const density=medium?2:1;
 for(const {x,y,w,h,bounds:b,points,depth} of fenceCuts){
  if(!depotOverlaps(view,b))continue;
  const tiles=walking?visibleYardTiles(b,0,hideFoliage):[];
  draws.push({y:depth,draw:()=>{
   ctx.save();ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
   for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);
   ctx.closePath();ctx.clip();
   if(overview)ctx.drawImage(overview,x*density,y*density,w*density,h*density,b.x,b.y,b.width,b.height);
   for(const tile of tiles){
    const art=images[tile.key];if(!art)continue;
    const left=Math.max(x,tile.u),top=Math.max(y,tile.v);
    const width=Math.min(x+w,tile.u+tile.cell)-left,height=Math.min(y+h,tile.v+tile.cell)-top;
    if(width<=0||height<=0)continue;
    ctx.drawImage(art,tile.gutterX+(left-tile.u)*groundArtScale,tile.gutterY+(top-tile.v)*groundArtScale,
     width*groundArtScale,height*groundArtScale,b.x+(left-x)*yardUnit,b.y+(top-y)*yardUnit,width*yardUnit,height*yardUnit);
   }
   ctx.restore();
  }});
 }
}

export function addRailworksWalls(ctx:CanvasRenderingContext2D,images:Images,world:World,view:FoliageViewport,draws:Draw[],hideFoliage:boolean){
 addStoreFence(ctx,images,view,draws,hideFoliage);
 drawStoreGate(ctx,images,world,view,draws);
 const walking=walkingDetailView(view);
 const medium=!walking&&detailView(view)?images.depotMasonryPainting:undefined;
 const fallback=medium||images.depotMasonryOverview;
 const bare=hideFoliage&&images.depotBareMasonry;
 for(const wall of walls){
  const b=wall.bounds;
  if(!depotOverlaps(view,b))continue;
  const page=walking?images[wall.frame.key]:undefined;
  if(!page&&!fallback)continue;
  // Depth is the foot of this exact painted strip on the survey. The soft
  // local overdraw lets a player remain readable behind the tall stonework.
  const opacity=foregroundOpacity(wall,world.player);
  draws.push({y:wall.depth,draw:()=>{
   const alpha=ctx.globalAlpha;
   ctx.globalAlpha*=opacity;
   if(page)drawPage(ctx,page,wall);
   else if(fallback)drawStrip(ctx,fallback,medium?2:1,wall);
   if(bare)drawStrip(ctx,bare,2,wall);
   ctx.globalAlpha=alpha;
  }});
 }
}
