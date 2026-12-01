import {depotLength,DEPOT_EAST_GATE_PIER,DEPOT_FENCE} from './depot-layout';
import {depotOverlaps,type DepotGroundMesh} from './depot-ground';
import type {FoliageViewport} from './foliage-renderer';
import type {World} from './survival-engine';

type Point={x:number;y:number};
type Draw={y:number;draw:()=>void};
type Crop=readonly [number,number,number,number];
type Piece={matrix:[number,number,number,number,number,number];crop:Crop};
type Strip={depth:number;pieces:Piece[];mesh?:DepotGroundMesh};
type Panel={a:Point;b:Point;cell:number;strips:Strip[];bounds:FoliageViewport;shadowBounds:FoliageViewport};
type Post={foot:Point;crop:Crop;bounds:FoliageViewport};
type FenceContext=CanvasRenderingContext2D&{drawDepotMaterial?:(image:HTMLImageElement,mesh:DepotGroundMesh)=>void};
type SilhouetteContext=CanvasRenderingContext2D&{drawDepotShadow?:(image:HTMLImageElement,bounds:FoliageViewport,crop:Crop,opacity:number)=>void};

export const westGateFoot=DEPOT_FENCE[2][0];
export const eastGateFoot=DEPOT_EAST_GATE_PIER;
const inkScale=depotLength(185)/394;
const atlasFoot=398,atlasHeight=416,meshLeft=67,meshWidth=378;
const top=-atlasFoot*inkScale,height=atlasHeight*inkScale;
const upperTube=(atlasFoot-47)*inkScale,lowerTube=(atlasFoot-384)*inkScale;
const atlasWidth=1024;
const tubeCrop=[210,35,146,27] as const;

const mix=(a:Point,b:Point,t:number)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
function footing(p:Point){
 if(p===westGateFoot)return {x:p.x-depotLength(37),y:p.y-depotLength(10)};
 if(p===eastGateFoot)return {x:p.x+depotLength(37),y:p.y-depotLength(10)};
 return p;
}
// Each piece maps a unit square onto the painted mesh face or a round rail.
// The native renderer can submit all the pieces at one footing depth together.
function tube(a:Point,b:Point,riseA:number,riseB:number,width:number,u:number,v:number):Piece{
 const dx=b.x-a.x,dy=(b.y-riseB)-(a.y-riseA),length=Math.hypot(dx,dy);
 const nx=-dy*width/length,ny=dx*width/length;
 return {matrix:[dx,dy,nx,ny,a.x-nx/2,a.y-riseA-ny/2],
  crop:[tubeCrop[0]+tubeCrop[2]*u,tubeCrop[1],tubeCrop[2]*(v-u),tubeCrop[3]]};
}
function combine(pieces:Piece[]):DepotGroundMesh{
 const mesh:DepotGroundMesh={positions:[],uv:[],alpha:[],indices:[]};
 for(const {matrix,crop} of pieces){
  const [dx,dy,nx,ny,x,y]=matrix,[sx,sy,sw,sh]=crop;
  const i=mesh.positions.length;
  for(const [u,v] of [[0,0],[1,0],[0,1],[1,1]]){
   mesh.positions.push({x:x+u*dx+v*nx,y:y+u*dy+v*ny});
   mesh.uv.push({x:(sx+u*sw)/atlasWidth,y:(sy+v*sh)/atlasHeight});
   mesh.alpha.push(1);
  }
  mesh.indices.push(i,i+1,i+2,i+1,i+3,i+2);
 }
 return mesh;
}
function strip(a:Point,b:Point,cell:number,edgeOn:boolean,gate:boolean,u:number,v:number):Strip{
 const dx=b.x-a.x,dy=b.y-a.y,pieces:Piece[]=[];
 if(Math.abs(dx)>.1)pieces.push({matrix:[dx,dy,0,height,a.x,a.y+top],
  crop:[cell+meshLeft+meshWidth*u,0,meshWidth*(v-u),atlasHeight]});
 // Seen end-on, the chain has no projected area but the round rails retain
 // their diameter. Use the lit and rusted faces from the painted top tube.
 if(edgeOn){
  pieces.push(tube(a,b,upperTube,upperTube,depotLength(8),u,v),
   tube(a,b,lowerTube,lowerTube,depotLength(6),u,v));
 }
 if(gate){
  const brace=(t:number)=>lowerTube+(upperTube-lowerTube)*t;
  pieces.push(tube(a,b,brace(u),brace(v),depotLength(8),u,v));
 }
 return {depth:(a.y+b.y)/2,pieces,mesh:pieces.length>1?combine(pieces):undefined};
}
function panel(a:Point,b:Point,index:number,gate=false):Panel{
 // Change the handedness of the ivy as well as the amount of sag.
 const mirrored=index%3===1;
 if(mirrored?a.x<b.x:a.x>b.x)[a,b]=[b,a];
 const dx=b.x-a.x,dy=b.y-a.y,edgeOn=Math.abs(dx)<Math.abs(dy)*.39;
 const cell=!gate&&!edgeOn&&(index%5===1||index%7===3)?512:0;
 // Stable world depth along steep bays lets an actor pass a post or mesh without
 // moving an entire panel in front of the plants or machinery next to it.
 const count=Math.max(1,Math.ceil(Math.abs(dy)/depotLength(83)));
 const strips=Array.from({length:count},(_,i)=>{
  const u=i/count,v=(i+1)/count;
  return strip(mix(a,b,u),mix(a,b,v),cell,edgeOn,gate,u,v);
 });
 const margin=depotLength(14);
 const x=Math.min(a.x,b.x)-margin,y=Math.min(a.y,b.y)-margin,width=Math.abs(dx)+2*margin;
 return {a,b,cell,strips,bounds:{x,y:y+top,width,height:Math.abs(dy)+height+2*margin},
  shadowBounds:{x,y,width:width+.31*height,height:Math.abs(dy)+.20*height+2*margin}};
}
function post(foot:Point,index:number,narrow=false):Post{
 // Keep the cylinder, its individual bands and the little tuft at the foot.
 // The posts are round even where the chain-link face turns edge-on.
 const cell=index%3===1?512:0,left=index%2===0;
 const center=left?44:466,width=(narrow?36:52)*inkScale;
 return {foot,crop:[cell+center-26,0,52,416],
  bounds:{x:foot.x-width/2,y:foot.y+top,width,height}};
}
const panels:Panel[]=[],posts:Post[]=[];
for(const run of DEPOT_FENCE){
 const start=footing(run[0]);
 if(run[0]!==westGateFoot)posts.push(post(start,posts.length));
 for(let i=1;i<run.length;i++){
  const a=footing(run[i-1]),b=footing(run[i]);
  const count=Math.max(1,Math.round(Math.hypot(b.x-a.x,b.y-a.y)/depotLength(216)));
  for(let j=1;j<=count;j++){
   const end=mix(a,b,j/count);
   panels.push(panel(mix(a,b,(j-1)/count),end,panels.length));
   if(j<count||run[i]!==eastGateFoot)posts.push(post(end,posts.length));
  }
 }
}
type Box=Point&{width:number;height:number};
type PierArt='depotPier'|'depotPierEast';
type Door={art:PierArt;sourceWidth:number;hinge:Point;tip:Point;outline:Point[];pier:Point[];bounds:Box};
const doorBounds=(foot:Point,width:number,height:number,u:number,v:number):Box=>({
 x:foot.x-depotLength(width)*u,y:foot.y-depotLength(height)*v,width:depotLength(width),height:depotLength(height),
});
// The original pier paintings also contain parked doors. Separate those same
// pixels at the hinges, so one pair of ornate leaves owns every visible pose.
const doors:Door[]=[
 {art:'depotPier',sourceWidth:546,hinge:{x:294,y:637},tip:{x:546,y:471},
  outline:[[291,294],[546,128],[546,477],[291,644]].map(([x,y])=>({x,y})),
  pier:[[0,0],[326,0],[326,213],[291,245],[291,644],[273,667],[273,720],[0,720]].map(([x,y])=>({x,y})),
  bounds:doorBounds(westGateFoot,263,346,.28,.955)},
 {art:'depotPierEast',sourceWidth:461,hinge:{x:160,y:636},tip:{x:0,y:455},
  outline:[[164,289],[0,114],[0,463],[164,643]].map(([x,y])=>({x,y})),
  pier:[[164,0],[461,0],[461,720],[128,720],[128,670],[164,643]].map(([x,y])=>({x,y})),
  bounds:doorBounds(eastGateFoot,221,346,.63,.95)},
];
function polygon(ctx:CanvasRenderingContext2D,points:Point[]){
 ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();
}
export function clipDepotGatePier(ctx:CanvasRenderingContext2D,art:PierArt,b:Box){
 const d=doors[art==='depotPier'?0:1];
 polygon(ctx,d.pier.map(p=>({x:b.x+p.x/d.sourceWidth*b.width,y:b.y+p.y/720*b.height})));ctx.clip();
}
export function drawDepotGatePier(ctx:CanvasRenderingContext2D,image:HTMLImageElement,art:PierArt,b:Box){
 ctx.save();clipDepotGatePier(ctx,art,b);ctx.drawImage(image,b.x,b.y,b.width,b.height);ctx.restore();
}
const doorHinge=(d:Door)=>({x:d.bounds.x+d.hinge.x/d.sourceWidth*d.bounds.width,y:d.bounds.y+d.hinge.y/720*d.bounds.height});
const doorMiddle=mix(doorHinge(doors[0]),doorHinge(doors[1]),.5);
/** Closed and parked vectors form the two axes of the projected swing. */
function doorPose(d:Door,amount:number){
 const hinge=doorHinge(d),t=Math.max(0,Math.min(1,amount))*Math.PI/2;
 const dx=d.tip.x-d.hinge.x,dy=d.tip.y-d.hinge.y,scale=d.bounds.height/720;
 const latchOverlap=depotLength(d===doors[0]?5:-5);
 const closed={x:doorMiddle.x-hinge.x+latchOverlap,y:doorMiddle.y-hinge.y};
 const open={x:dx/d.sourceWidth*d.bounds.width,y:dy*scale};
 const end={x:hinge.x+closed.x*Math.cos(t)+open.x*Math.sin(t),y:hinge.y+closed.y*Math.cos(t)+open.y*Math.sin(t)};
 const a=(end.x-hinge.x)/dx,b=(end.y-hinge.y-dy*scale)/dx;
 const matrix:[number,number,number,number,number,number]=[a,b,0,scale,hinge.x-a*d.hinge.x,hinge.y-b*d.hinge.x-scale*d.hinge.y];
 const points=d.outline.map(p=>({x:matrix[0]*p.x+matrix[4],y:matrix[1]*p.x+matrix[3]*p.y+matrix[5]}));
 const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
 return {hinge,end,matrix,bounds:{x:Math.min(...xs),y:Math.min(...ys),width:Math.max(...xs)-Math.min(...xs),height:Math.max(...ys)-Math.min(...ys)}};
}
export function addDepotGateDoors(ctx:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,w:World,view:FoliageViewport,draws:Draw[]){
 const amount=w.gateMotions?.['depot-main']?.amount??0;
 for(const d of doors){
  const image=images[d.art],pose=doorPose(d,amount);
  if(!image||!depotOverlaps(view,pose.bounds,3))continue;
  draws.push({y:(pose.hinge.y+pose.end.y)/2+.015,draw:()=>{
   ctx.save();ctx.transform(...pose.matrix);polygon(ctx,d.outline);ctx.clip();ctx.drawImage(image,0,0);ctx.restore();
  }});
 }
}
export function drawDepotGateDoorShadows(ctx:SilhouetteContext,images:Record<string,HTMLImageElement>,w:World,view:FoliageViewport){
 if(!ctx.drawDepotShadow)return;
 const opacity=.22*(1-.83*(w.nightAmount??(w.phase==='night'?1:0)));
 for(const door of doors){
  const image=images[door.art],pose=doorPose(door,w.gateMotions?.['depot-main']?.amount??0);
  if(!image||!depotOverlaps(view,pose.bounds,depotLength(160)))continue;
  const [a,b,,d,e,f]=pose.matrix;
  const groundSlope=(pose.end.y-pose.hinge.y)/(door.tip.x-door.hinge.x),groundOffset=pose.hinge.y-groundSlope*door.hinge.x;
  // Project each pixel about the sloping bottom rail, keeping both hinge feet
  // and the free end grounded as the actual leaf turns.
  ctx.save();ctx.transform(a-.31*(b-groundSlope),groundSlope-.20*(b-groundSlope),-.31*d,-.20*d,e-.31*(f-groundOffset),groundOffset-.20*(f-groundOffset));
  polygon(ctx,door.outline);ctx.clip();
  ctx.drawDepotShadow(image,{x:0,y:0,width:door.sourceWidth,height:720},[0,0,door.sourceWidth,720],opacity*ctx.globalAlpha);ctx.restore();
 }
}

function drawStrip(ctx:FenceContext,image:HTMLImageElement,s:Strip){
 if(s.mesh&&ctx.drawDepotMaterial){
  ctx.drawDepotMaterial(image,s.mesh);return;
 }
 for(const piece of s.pieces){
  ctx.save();ctx.transform(...piece.matrix);
  ctx.drawImage(image,...piece.crop,0,0,1,1);ctx.restore();
 }
}

export function drawDepotFenceShadows(ctx:SilhouetteContext,image:HTMLImageElement,w:World,view:FoliageViewport){
 if(!ctx.drawDepotShadow)return;
 const opacity=.22*(1-.83*(w.nightAmount??(w.phase==='night'?1:0)));
 const draw=(p:Panel)=>{
  if(!depotOverlaps(view,p.shadowBounds))return;
  // Project the actual open chain mesh toward the southeast. The bottom
  // edge stays pinned to its own sloping foundation at every point.
  ctx.save();ctx.transform(p.b.x-p.a.x,p.b.y-p.a.y,-.31,-.20,p.a.x,p.a.y);
  ctx.drawDepotShadow!(image,{x:0,y:top,width:1,height},[p.cell+43,0,426,atlasHeight],opacity);
  ctx.restore();
 };
 panels.forEach(draw);
}

export function addDepotFence(ctx:CanvasRenderingContext2D,image:HTMLImageElement,w:World,view:FoliageViewport,draws:Draw[]){
 const addPanel=(p:Panel)=>{
  if(!depotOverlaps(view,p.bounds))return;
  for(const s of p.strips)draws.push({y:s.depth,draw:()=>drawStrip(ctx,image,s)});
 };
 const addPost=(p:Post)=>{
  const b=p.bounds;
  if(depotOverlaps(view,b))draws.push({y:p.foot.y+.02,draw:()=>ctx.drawImage(image,...p.crop,b.x,b.y,b.width,b.height)});
 };
 panels.forEach(addPanel);posts.forEach(addPost);
}
