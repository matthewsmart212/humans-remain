import strips from './railworks-masonry.json';
import {depotOverlaps} from './depot-ground';
import {yardPoint,yardUnit} from './depot-space';
import {detailView,groundArtScale,visibleYardTiles} from './railworks-terrain';
import type {FoliageViewport} from './foliage-renderer';
import type {World} from './survival-engine';

type Images=Record<string,HTMLImageElement>;
type Draw={y:number;draw:()=>void};
const walls=strips.map(([u,v,x,y,w,h,foot])=>({
 u,v,w,h,depth:yardPoint(0,foot).y,
 bounds:{...yardPoint(x,y),width:w*yardUnit,height:h*yardUnit},
}));
type Wall=typeof walls[number];

function drawStrip(ctx:CanvasRenderingContext2D,art:HTMLImageElement,scale:number,wall:Wall){
 const {u,v,w,h,bounds:b}=wall;
 ctx.drawImage(art,u*scale,v*scale,w*scale,h*scale,b.x,b.y,b.width,b.height);
}

/** The ground contains the original stonework. Remove only the vine pixels
 * from that layer in the foliage editor, before actors are drawn over it. */
export function drawBareRailworksWalls(ctx:CanvasRenderingContext2D,images:Images,view:FoliageViewport){
 const bare=images.depotBareMasonry;
 if(!bare)return;
 for(const wall of walls)if(depotOverlaps(view,wall.bounds))drawStrip(ctx,bare,2,wall);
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
 const overview=images[hideFoliage?'depotBareYardPainting':'depotYardPainting'];
 for(const {x,y,w,h,bounds:b,points,depth} of fenceCuts){
  if(!depotOverlaps(view,b))continue;
  const tiles=detailView(view)?visibleYardTiles(b,0,hideFoliage):[];
  draws.push({y:depth,draw:()=>{
   ctx.save();ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
   for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);
   ctx.closePath();ctx.clip();
   if(overview)ctx.drawImage(overview,x,y,w,h,b.x,b.y,b.width,b.height);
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
 const overview=!detailView(view)&&images.depotMasonryOverview;
 const art=overview||images.depotMasonryPainting;
 if(!art)return;
 const bare=hideFoliage&&images.depotBareMasonry;
 for(const wall of walls){
  const b=wall.bounds;
  if(!depotOverlaps(view,b))continue;
  // Depth is the foot of this exact painted strip on the survey. The soft
  // local overdraw lets a player remain readable behind the tall stonework.
  const dx=Math.max(0,b.x-world.player.x,world.player.x-b.x-b.width);
  const behind=wall.depth>world.player.y&&b.y<world.player.y&&b.y+b.height>world.player.y-85&&dx<58;
  draws.push({y:wall.depth,draw:()=>{
   const alpha=ctx.globalAlpha;
   if(behind)ctx.globalAlpha*=.28+.72*dx/58;
   drawStrip(ctx,art,overview?1:4,wall);
   if(bare)drawStrip(ctx,bare,2,wall);
   ctx.globalAlpha=alpha;
  }});
 }
}
