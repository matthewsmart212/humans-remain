import {depotLength,DEPOT_EAST_GATE_PIER,DEPOT_FENCE,DEPOT_SERVICE_BARRIER,depotServiceGateOpen} from './depot-layout';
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
// The service gate slides north along the inside of the existing fence. Both
// positions hug its real barrier and leave the post-quest exit clear.
const [southJamb,northJamb]=DEPOT_SERVICE_BARRIER;
const northRun=DEPOT_FENCE[1][1];
const gateLength=Math.hypot(northJamb.x-southJamb.x,northJamb.y-southJamb.y);
const storageEnd=mix(northJamb,northRun,gateLength/Math.hypot(northRun.x-northJamb.x,northRun.y-northJamb.y));
function serviceGate(a:Point,b:Point){
 const inside=(p:Point)=>({x:p.x+depotLength(7),y:p.y});
 const from=inside(a),to=inside(b);
 return {panel:panel(from,to,0,true),posts:[post(from,0,true),post(to,1,true)]};
}
const closed=serviceGate(southJamb,northJamb),parked=serviceGate(northJamb,storageEnd);
const gateFor=(w:World)=>depotServiceGateOpen(w)?parked:closed;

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
 panels.forEach(draw);draw(gateFor(w).panel);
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
 const gate=gateFor(w);addPanel(gate.panel);gate.posts.forEach(addPost);
}
