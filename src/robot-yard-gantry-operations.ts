import {clipExportReceiver,yardExportDock,yardExportDockBounds} from './robot-yard-export-dock';
import {yardPoint, yardUnit} from './depot-space';
import type {FoliageViewport} from './foliage-renderer';
import {yardRailOperationAt} from './robot-yard-rail-operations';
import {factoryShiftAt} from './robot-yard-fabrication-cycle';
import {yardOverlaps,type YardBox} from './yard-shell-art';

type Point={x:number;y:number};
type Draw={y:number;draw:()=>void;bounds:YardBox};
type GantryPose={
 trolley:Point;hook:Point;freight?:Point;freightDepth:number;
 floor:Point;lift:number;grip:number;engaged:boolean;stationActive:boolean;rollerTravel:number;freightOpacity:number;offloadTravel:number;externalDischarge:boolean;freightClipX?:number;
};
const artKey='robot-yard:engine-bogie';
const runnerKey='robot-yard:gantry-runner',blockKey='robot-yard:gantry-block';
const jawLKey='robot-yard:gantry-jaw-left',jawRKey='robot-yard:gantry-jaw-right';
const assets='/survival/reclamation-robot-yard/';
const binKey='robot-yard:works-bins';
export const yardGantryImageSources={
 [artKey]:assets+'engine-bogie.webp',[binKey]:assets+'works-bins.webp',
 [runnerKey]:assets+'gantry-runner.webp',[blockKey]:assets+'gantry-block.webp',
 [jawLKey]:assets+'gantry-jaw-left.webp',[jawRKey]:assets+'gantry-jaw-right.webp',
};
const cargoW=31*yardUnit,cargoH=28*yardUnit;
const pad=yardPoint(889,718),machine=yardPoint(968,723);
const transferBounds={...yardPoint(843,571),width:144*yardUnit,height:183*yardUnit};
const workBounds={...yardPoint(767,571),width:225*yardUnit,height:206*yardUnit};
const trolleyHeight=(x:number)=>yardPoint(885,601).y+(x-pad.x)*.096;
const gripRise=22*yardUnit;
const on=(lo:number,hi:number,t:number)=>t>=lo&&t<hi;
const unit=(t:number)=>Math.min(1,Math.max(0,t));
const ramp=(t:number,a:number,b:number)=>{const u=unit((t-a)/(b-a));return u*u*(3-2*u)};
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const at=(a:Point,b:Point,t:number):Point=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t)});
const box=(x:number,y:number,width:number,height:number)=>({x,y,width,height});
const dock=yardRailOperationAt(29);
const {head:dockHead,mouth:dockMouth,bin:dockBin}=yardExportDock;
const dockBounds=yardExportDockBounds;

type MeshVertex={x:number;y:number};
type QuadMesh={positions:MeshVertex[];uv:MeshVertex[];indices:number[];readonly immutable?:boolean};
type GantryContext=CanvasRenderingContext2D&{
 drawTexturedMesh?(image:HTMLImageElement,mesh:QuadMesh):void;
 clipStaticCompoundPath?(rings:readonly (readonly MeshVertex[])[]):void;
};
const gantryHole:readonly (readonly [number,number])[]=([
 [.445,.230],[.480,.236],[.537,.242],[.532,.331],[.562,.384],[.626,.432],
 [.648,.604],[.641,.875],[.290,.875],[.297,.440],[.347,.387],
 [.399,.383],[.432,.323],
] as const).slice().reverse();
const gantryClipRings=new WeakMap<YardBox,readonly (readonly MeshVertex[])[]>();
function gantryStructureRings(b:YardBox){
 let rings=gantryClipRings.get(b);
 if(rings)return rings;
 rings=[
  [{x:b.x,y:b.y},{x:b.x+b.width,y:b.y},{x:b.x+b.width,y:b.y+b.height},{x:b.x,y:b.y+b.height}],
  gantryHole.map(([u,v])=>({x:b.x+u*b.width,y:b.y+v*b.height})),
 ];
 gantryClipRings.set(b,rings);
 return rings;
}

/** The original frame contains a hung robot. Mask only that silhouette and its rigging.
 * The plated beam, motor, legs, painted background cables and both concrete shoes are retained.
 * Use the same mask for the overview atlas and the walking sprite.
 */
export function clipYardGantryStructure(ctx:GantryContext,b:YardBox,draw:()=>void){
 const rings=gantryStructureRings(b);
 ctx.save();
 if(ctx.clipStaticCompoundPath){
  ctx.clipStaticCompoundPath(rings);
 }else{
  ctx.beginPath();
  for(const ring of rings){
   for(let i=0;i<ring.length;i++){
    const p=ring[i];
    if(i===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
   }
   ctx.closePath();
  }
  ctx.clip();
 }
 draw();ctx.restore();
}

let cachedGantryKeySeconds=NaN,cachedGantryKeyReduced=false;
let cachedGantryPose:GantryPose;

/** Positions are evaluated directly from the 58-second rail shift; no wall-clock drift or per-frame simulation.
 * The world/Skia view only decides what gets painted, never when the crane moves.
 */
export function yardGantryPoseAt(seconds:number,reducedMotion=false):GantryPose{
 if(seconds===cachedGantryKeySeconds&&reducedMotion===cachedGantryKeyReduced)return cachedGantryPose;
 const rail=yardRailOperationAt(reducedMotion?0:seconds);
 const t=rail.phaseTime;
 const target=rail.cargoAnchor;
 const railFloor={x:target.x,y:rail.cargoDepth};
 const staged={x:pad.x,y:pad.y-4*yardUnit};
 let floor=pad,freight:Point|undefined=staged,freightDepth=pad.y+3*yardUnit;
 let rollerTravel=0,freightOpacity=1,offloadTravel=0,externalDischarge=false;
 let freightClipX:number|undefined;
 let lift=0,grip=0,x=pad.x,drop=13*yardUnit,engaged=false;
 if(rail.phase==='load'){
  const transfer=ramp(t,4.7,7.3),returnLeg=ramp(t,10.8,12.6);
  x=lerp(lerp(pad.x,target.x,transfer),pad.x,returnLeg);
  const carriedBase=at(staged,target,transfer);
  floor=at(pad,railFloor,transfer);
  const raise=44*yardUnit*ramp(t,3.1,4.7)*(1-ramp(t,7.35,9.65));
  const homeHook=trolleyHeight(pad.x)+13*yardUnit;
  const engagementY=carriedBase.y-gripRise-raise;
  const lowering=ramp(t,.5,2.25);
  const stowing=ramp(t,10.25,11.30);
  const hookY=lerp(lerp(homeHook,engagementY,lowering),trolleyHeight(x)+13*yardUnit,stowing);
  drop=hookY-trolleyHeight(x);
  grip=ramp(t,2.25,3.05)*(1-ramp(t,9.9,10.4));
  freight=t<9.65?{x:carriedBase.x,y:carriedBase.y-raise}:target;
  freightDepth=t<9.65?floor.y+3*yardUnit*(1-transfer):rail.cargoDepth;
  lift=raise;engaged=on(2.25,10.4,t);
 }else if(rail.phase==='depart'){
  freight=target;floor=railFloor;freightDepth=rail.cargoDepth;
 }else if(rail.phase==='outside'){
  externalDischarge=t>=2.1&&t<8.4;
  offloadTravel=ramp(t,2.1,8.4);
  const sink={x:dockBin.x,y:dockBin.y+39*yardUnit};
  const offload=t<4.2?at(target,dockHead,ramp(t,2.1,4.2)):
   t<5.9?at(dockHead,dockMouth,ramp(t,4.2,5.9)):
   t<7.0?at(dockMouth,dockBin,ramp(t,5.9,7.0)):at(dockBin,sink,ramp(t,7.0,8.4));
  freight=t<8.4?offload:undefined;
  floor=offload;
  freightDepth=Math.max(rail.cargoDepth,offload.y+2*yardUnit);
 }else{
  freight=undefined;
 }
 if(!freight&&(rail.phase==='outside'||rail.phase==='return')){
  const cargo=factoryShiftAt(seconds,reducedMotion).cargo;
  if(cargo){
   freight={x:cargo.x,y:cargo.y};floor=cargo.floor;
   freightDepth=cargo.depth;lift=cargo.lift;
   freightClipX=cargo.clipX;
   rollerTravel=cargo.owner==='cradle'?ramp(t,11.0,13.3):0;
  }
 }
 const trolley={x,y:trolleyHeight(x)};
 cachedGantryKeySeconds=seconds;cachedGantryKeyReduced=reducedMotion;
 return cachedGantryPose={trolley,hook:{x,y:trolley.y+drop},freight,freightDepth,floor,lift,grip,engaged,
  stationActive:rail.phase==='load'&&!reducedMotion,rollerTravel,freightOpacity,offloadTravel,externalDischarge,freightClipX};
}

function stroke(ctx:CanvasRenderingContext2D,points:readonly (readonly [number,number])[],color:string,width:number){
 ctx.strokeStyle=color;ctx.lineWidth=width;
 ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
}
function polygon(ctx:CanvasRenderingContext2D,points:readonly (readonly [number,number])[],fill:string){
 ctx.fillStyle=fill;ctx.beginPath();
 points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();
}
type Pixel=readonly [number,number];
type MatCrop=readonly [number,number,number,number];
type QuadItem={crop:MatCrop;quad:readonly [Pixel,Pixel,Pixel,Pixel]};
const darkSteel:MatCrop=[476,251,412,23],sleeperWood:MatCrop=[640,145,320,42];
const cashBox:MatCrop=[1038,742,20,94],railOchre:MatCrop=[67,607,18,125];
function buildQuadMesh(items:readonly QuadItem[],immutable=false):QuadMesh{
 const positions:MeshVertex[]=[],uv:MeshVertex[]=[],indices:number[]=[];
 for(const {crop:[sx,sy,sw,sh],quad:[a,b,c,d]} of items){
  const j=positions.length;
  positions.push({x:a[0],y:a[1]},{x:b[0],y:b[1]},{x:c[0],y:c[1]},{x:d[0],y:d[1]});
  uv.push({x:sx,y:sy},{x:sx+sw,y:sy},{x:sx+sw,y:sy+sh},{x:sx,y:sy+sh});
  indices.push(j,j+1,j+2,j,j+2,j+3);
 }
 return {positions,uv,indices,immutable};
}
/** Map actual depot art onto a low-resolution object's faces in projection. */
function material(ctx:GantryContext,image:HTMLImageElement|undefined,crop:MatCrop,
 quad:readonly [Pixel,Pixel,Pixel,Pixel],opacity=1){
 if(!image)return;
 const [a,b,c,d]=quad;
 ctx.save();ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineTo(...c);ctx.lineTo(...d);ctx.closePath();ctx.clip();
 ctx.globalAlpha*=opacity;
 ctx.transform(b[0]-a[0],b[1]-a[1],d[0]-a[0],d[1]-a[1],a[0],a[1]);
 ctx.drawImage(image,...crop,0,0,1,1);ctx.restore();
}
function drawQuadGroup(ctx:GantryContext,image:HTMLImageElement|undefined,mesh:QuadMesh,items:readonly QuadItem[],opacity=1){
 if(!image)return;
 if(ctx.drawTexturedMesh){
  if(opacity!==1){ctx.save();ctx.globalAlpha*=opacity;ctx.drawTexturedMesh(image,mesh);ctx.restore()}
  else ctx.drawTexturedMesh(image,mesh);
  return;
 }
 for(const item of items)material(ctx,image,item.crop,item.quad,opacity);
}
function contact(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,alpha:string){
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
 ctx.globalAlpha*=parseInt(alpha,16)/255;
 const shade=ctx.createRadialGradient(0,0,0,0,0,1);
 shade.addColorStop(0,'#211912');shade.addColorStop(1,'#21191200');
 ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
function local(ctx:CanvasRenderingContext2D,at:Point,draw:()=>void){
 ctx.save();ctx.translate(at.x,at.y);ctx.scale(yardUnit,yardUnit);draw();ctx.restore();
}

function clipRightOf(ctx:CanvasRenderingContext2D,b:YardBox,x:number){
 ctx.beginPath();ctx.moveTo(x,b.y);ctx.lineTo(b.x+b.width,b.y);ctx.lineTo(b.x+b.width,b.y+b.height);
 ctx.lineTo(x,b.y+b.height);ctx.closePath();ctx.clip();
}
export function drawYardGantryContacts(ctx:CanvasRenderingContext2D,view:FoliageViewport,seconds:number,reducedMotion=false){
 if(!yardOverlaps(view,workBounds))return;
 const pose=yardGantryPoseAt(seconds,reducedMotion);
 if(!pose.freight||!yardOverlaps(workBounds,box(pose.floor.x-1,pose.floor.y-1,2,2)))return;
 const drift=pose.lift*.14;
 const opacity=Math.round(99-56*unit(pose.lift/(44*yardUnit)))/255;
 const contactBounds=box(pose.floor.x-28*yardUnit,pose.floor.y-9*yardUnit,56*yardUnit,18*yardUnit);
 if(pose.freightClipX!==undefined&&pose.freight.x+cargoW*.5<=pose.freightClipX)return;
 ctx.save();
 if(pose.freightClipX!==undefined&&pose.freightClipX>contactBounds.x)clipRightOf(ctx,contactBounds,pose.freightClipX);
 ctx.translate(pose.floor.x+drift,pose.floor.y+drift*.20);ctx.scale(19*yardUnit+drift,6.2*yardUnit+drift*.38);
 ctx.globalAlpha*=opacity;
 const shade=ctx.createRadialGradient(0,0,0,0,0,1);
 shade.addColorStop(0,'#211810');shade.addColorStop(1,'#21181000');
 ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);ctx.restore();
}

const saddleStatic=(()=>{
 const depth=[-14,18],across=[12.5,3.15];
 const pt=(u:number,v:number,h=0):[number,number]=>
  [u*across[0]+v*depth[0],u*across[1]+v*depth[1]-h];
 const sleeperItems:QuadItem[]=[{crop:sleeperWood,quad:[pt(-1,-.12,2.9),pt(1,-.12,2.9),pt(1,1.14,2.9),pt(-1,1.14,2.9)]}];
 const edgeItems:QuadItem[]=[{crop:darkSteel,quad:[pt(.94,-.12,3),pt(1.06,1.14,3),pt(1.03,1.14),pt(.94,-.12)]}];
 const rollerItems:QuadItem[]=Array.from({length:7},(_,i)=>{
  const v=i*.14;
  return {crop:[darkSteel[0]+(i*63)%182,darkSteel[1],175,15] as MatCrop,
   quad:[pt(-.87,v-.06,4.4),pt(.85,v-.06,4.4),pt(.85,v+.06,4.4),pt(-.87,v+.06,4.4)]};
 });
 const railItems:QuadItem[]=[-1,1].map(u=>({crop:darkSteel,quad:[pt(u-.049,-.10,4),pt(u+.049,-.10,4),pt(u+.049,1.10,4),pt(u-.049,1.10,4)]}));
 return {
  pt,
  sleeperItems,sleeperMesh:buildQuadMesh(sleeperItems,true),
  edgeItems,edgeMesh:buildQuadMesh(edgeItems,true),
  rollerItems,rollerMesh:buildQuadMesh(rollerItems,true),
  railItems,railMesh:buildQuadMesh(railItems,true),
 };
})();
function drawSaddle(ctx:GantryContext,p:GantryPose,steel?:HTMLImageElement){
 // A low skewed chain-roller bed feeds the next cassette from the hood to
 // a positive stop. Its moving edge marks advance with the physical load.
 local(ctx,pad,()=>{
  const {pt}=saddleStatic;
  contact(ctx,-8,10,21,14,'98');
  polygon(ctx,[pt(-1.05,-.14,3),pt(.98,-.14,3),pt(1.09,1.16,3),pt(-1.09,1.16,3)],'#231b15');
  polygon(ctx,[pt(.94,-.12,3),pt(1.06,1.14,3),pt(1.03,1.14),pt(.94,-.12)],'#19130f');
  drawQuadGroup(ctx,steel,saddleStatic.sleeperMesh,saddleStatic.sleeperItems,.52);
  drawQuadGroup(ctx,steel,saddleStatic.edgeMesh,saddleStatic.edgeItems,.85);
  const mark=Math.floor(p.rollerTravel*7.75);
  for(let i=0;i<7;i++){
   const v=i*.14;
   const active=(i+mark)%4===0;
   stroke(ctx,[pt(-.89,v,3.6),pt(.88,v,3.6)],'#18120e',3.1);
   stroke(ctx,[pt(-.86,v-.03,4.2),pt(.85,v-.03,4.2)],active?'#b28c5c':'#6d5944',1.45);
  }
  drawQuadGroup(ctx,steel,saddleStatic.rollerMesh,saddleStatic.rollerItems,.68);
  for(let i=0;i<7;i++){
   const v=i*.14;
   stroke(ctx,[pt(-.84,v-.049,4.45),pt(.81,v-.049,4.45)],'#d8b88848',.48);
  }
  for(const u of [-1,1]){
   stroke(ctx,[pt(u,-.10,2.9),pt(u,1.12,2.9)],'#1d1510',2.8);
   stroke(ctx,[pt(u,-.08,3.2),pt(u,1.10,3.2)],'#6f4e32',1.85);
   stroke(ctx,[pt(u,-.11,4.25),pt(u,1.09,4.25)],'#a88356',.72);
  }
  drawQuadGroup(ctx,steel,saddleStatic.railMesh,saddleStatic.railItems,.76);
  for(const u of [-1,1]){
   for(const v of [.01,.29,.87,1.08]){
    const bolt=pt(u,v,4.7);ctx.fillStyle='#1c140e';ctx.fillRect(bolt[0]-.65,bolt[1]-.46,1.25,.98);
    ctx.fillStyle='#b89464';ctx.fillRect(bolt[0]-.48,bolt[1]-.42,.52,.44);
   }
  }
  // Forged iron stop bumper with subtle weathered hazard chevrons
  stroke(ctx,[pt(-1.04,-.16,3.1),pt(1.04,-.16,3.1)],'#1f1610',3.6);
  stroke(ctx,[pt(-1.0,-.16,3.4),pt(1.0,-.16,3.4)],'#583d28',2.2);
  for(const u of [-.68,.02,.72])stroke(ctx,[pt(u,-.18,3.0),pt(u+.14,-.16,4.2)],'#c29240',.95);
 });
}
const exteriorStatic=(()=>{
 const h=(point:Point,x:number,y:number):[number,number]=>[point.x+x*yardUnit,point.y+y*yardUnit];
 const lip={x:dockHead.x+3*yardUnit,y:dockHead.y-3*yardUnit};
 const c=h(lip,-10,-5),d=h(lip,10,5),e=h(dockMouth,10,5),f=h(dockMouth,-10,-5);
 const shadow=[h(lip,-12,4),h(lip,12,1),h(dockMouth,13,3),h(dockMouth,-12,5)] as const;
 const feet=[h(at(lip,dockMouth,.43),-9,-4),h(at(lip,dockMouth,.65),9,4)] as const;
 const s=yardUnit;
 const legItems:QuadItem[]=feet.map(([x,y])=>({crop:darkSteel,quad:[[x-1.8*s,y],[x+2.2*s,y],[x+2.2*s,y+11*s],[x-1.8*s,y+12*s]]}));
 const deckItems:QuadItem[]=[{crop:sleeperWood,quad:[c,d,e,f]}];
 const bars=Array.from({length:9},(_,i)=>{
  const u=i/9;
  const a:[number,number]=[lerp(c[0],f[0],u),lerp(c[1],f[1],u)];
  const b:[number,number]=[lerp(d[0],e[0],u),lerp(d[1],e[1],u)];
  return {a,b};
 });
 const rollerItems:QuadItem[]=bars.map(({a,b},i)=>({
  crop:[darkSteel[0]+(i*63)%182,darkSteel[1],175,13] as MatCrop,
  quad:[[a[0],a[1]-s],[b[0],b[1]-s],[b[0],b[1]+.2*s],[a[0],a[1]+.2*s]],
 }));
 return {
  c,d,e,f,shadow,feet,bars,
  legItems,legMesh:buildQuadMesh(legItems,true),
  deckItems,deckMesh:buildQuadMesh(deckItems,true),
  rollerItems,rollerMesh:buildQuadMesh(rollerItems,true),
 };
})();
function drawExteriorRollers(ctx:GantryContext,p:GantryPose,steel?:HTMLImageElement){
 // A separate ground-mounted loading shoe bridges the stopped flatbed to the
 // landward receiving hopper. The turnaround cargo is never alpha-faded at the dock.
 const {c,d,e,f,shadow,feet,bars}=exteriorStatic,s=yardUnit;
 polygon(ctx,shadow,'#19140f8c');
 // The outer shoe stands on both bolted legs; the bin receives the exit
 // end instead of supporting the ramp in mid-air.
 for(const [x,y] of feet){
  polygon(ctx,[[x-4.2*s,y+10*s],[x+4.2*s,y+9*s],[x+4.2*s,y+12.2*s],[x-4.2*s,y+13.2*s]],'#241a13');
  polygon(ctx,[[x-2.0*s,y],[x+2.4*s,y],[x+2.4*s,y+11.2*s],[x-2.0*s,y+12.2*s]],'#563e2c');
  stroke(ctx,[[x-1.8*s,y],[x-1.8*s,y+11.5*s]],'#94714d',.48*s);
 }
 drawQuadGroup(ctx,steel,exteriorStatic.legMesh,exteriorStatic.legItems,.78);
 polygon(ctx,[c,d,e,f],'#2d2219');
 drawQuadGroup(ctx,steel,exteriorStatic.deckMesh,exteriorStatic.deckItems,.72);
 const phase=Math.floor(p.offloadTravel*10);
 for(let i=0;i<bars.length;i++){
  const {a,b}=bars[i];
  stroke(ctx,[a,b],'#1a140f',1.85*s);
  const active=(i+phase)%4===0;
  stroke(ctx,[[a[0],a[1]-.65*s],[b[0],b[1]-.65*s]],active?'#be9866':'#755e47',.75*s);
 }
 drawQuadGroup(ctx,steel,exteriorStatic.rollerMesh,exteriorStatic.rollerItems,.68);
 stroke(ctx,[c,f],'#1e150f',2.2*s);stroke(ctx,[c,f],'#9a774f',1.05*s);
 stroke(ctx,[d,e],'#1e150f',2.5*s);stroke(ctx,[d,e],'#785a3c',1.35*s);
}
function drawExteriorReceiver(ctx:CanvasRenderingContext2D,image:HTMLImageElement,p:GantryPose,front:boolean){
 local(ctx,dockBin,()=>{
  if(!front)contact(ctx,1,16,22,7,'85');
  ctx.save();
  // Take the left rusted bin from the actual packing rack artwork, trimming
  // its neighbour while keeping the painted thickness and all the rivets.
  const outline:readonly Pixel[]=[[-18,22],[-18,1],[-11,-14],[16,-14],[11,6],[10,22]];
  ctx.beginPath();
  outline.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
  ctx.closePath();ctx.clip();
  if(front){
   ctx.beginPath();ctx.moveTo(-20,6);ctx.lineTo(22,6);ctx.lineTo(22,22);ctx.lineTo(-20,22);ctx.closePath();ctx.clip();
  }
  ctx.drawImage(image,0,0,201,291,-18,-15,36,37);
  ctx.restore();
  if(front&&p.externalDischarge){
   ctx.fillStyle='#edb46b';ctx.fillRect(8,11,1.35,.9);
  }
 });
}
const pendantStatic=(()=>{
 const gantryItems:QuadItem[]=[
  {crop:railOchre,quad:[[-2,-11],[1.8,-11],[1.8,.55],[-2,.55]]},
 ];
 const cashItems:QuadItem[]=[
  {crop:cashBox,quad:[[-4,-14],[3.8,-13.1],[3.8,-10],[-4,-10.5]]},
 ];
 const steelItems:QuadItem[]=[
  {crop:[615,225,150,20],quad:[[-1,-17],[6,-17],[3,-13],[-4,-14]]},
 ];
 return {
  gantryItems,gantryMesh:buildQuadMesh(gantryItems,true),
  cashItems,cashMesh:buildQuadMesh(cashItems,true),
  steelItems,steelMesh:buildQuadMesh(steelItems,true),
 };
})();
function drawPendant(ctx:GantryContext,p:GantryPose,steel?:HTMLImageElement,gantry?:HTMLImageElement){
 local(ctx,machine,()=>{
  contact(ctx,1,1,7,3.2,'a8');
  polygon(ctx,[[-5,0],[-2,-2],[6,-1],[4,1.3],[-5,1.1]],'#43362d');
  ctx.fillStyle='#403e38';ctx.fillRect(-2,-12,4,12);
  ctx.fillStyle='#676150';ctx.fillRect(-2,-11,1,10);
  drawQuadGroup(ctx,gantry,pendantStatic.gantryMesh,pendantStatic.gantryItems,.48);
  polygon(ctx,[[-4,-14],[-1,-17],[6,-17],[5,-13],[4,-10],[-4,-10]],'#333531');
  drawQuadGroup(ctx,gantry,pendantStatic.cashMesh,pendantStatic.cashItems,.96);
  polygon(ctx,[[-4,-14],[-1,-17],[6,-17],[3,-13]],'#767459');
  drawQuadGroup(ctx,steel,pendantStatic.steelMesh,pendantStatic.steelItems,.83);
  stroke(ctx,[[-4,-14],[-1,-17],[5.8,-17]],'#b09169',.6);
  stroke(ctx,[[2,-10.1],[2.2,-5],[3,-3],[2.1,.35]],'#1e1a14',.75);
  ctx.fillStyle=p.stationActive?'#ffcf6b':'#6a7152';
  ctx.fillRect(-.5,-15.4,2.2,1.3);
  if(p.stationActive){
   ctx.save();ctx.translate(.6,-14.75);ctx.scale(4.2,3.4);
   ctx.globalAlpha*=.48;
   const lamp=ctx.createRadialGradient(0,0,0,0,0,1);
   lamp.addColorStop(0,'rgba(255,204,96,1)');lamp.addColorStop(1,'rgba(255,160,54,0)');
   ctx.fillStyle=lamp;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  ctx.fillStyle='#986738';ctx.fillRect(2.4,-14.8,1.1,1.1);
 });
}
// The strip is a straight, braided section of the original gantry cable.
const ropeStrip:MatCrop=[617,188,8,43];
const parkedRopeCache:[{ax:number;ay:number;bx:number;by:number;mesh:QuadMesh}|undefined,{ax:number;ay:number;bx:number;by:number;mesh:QuadMesh}|undefined]=[undefined,undefined];
function rope(ctx:GantryContext,a:Point,b:Point,gantry:HTMLImageElement|undefined,slot:0|1,parked:boolean){
 const s=yardUnit,run=Math.hypot(b.x-a.x,b.y-a.y);
 if(run<.18*s)return;
 const nx=(b.y-a.y)/run*s,ny=(a.x-b.x)/run*s;
 const edge=(p:Point,d:number):Pixel=>[p.x+nx*d,p.y+ny*d];
 const segment=(fraction:number)=>at(a,b,fraction);
 stroke(ctx,[[a.x+nx*.32,a.y+ny*.32],[b.x+nx*.32,b.y+ny*.32]],'#1d1510bd',2.35*s);
 stroke(ctx,[[a.x,a.y],[b.x,b.y]],'#423227',1.85*s);
 // Repeat the weave instead of stretching it with cable length. The last
 // repeat terminates exactly at the socket so tension never opens a gap.
 if(gantry){
  const tiles=Math.ceil(run/(16*s)),frac=16*s/run;
  if(ctx.drawTexturedMesh){
   const cached=parked?parkedRopeCache[slot]:undefined;
   let mesh:QuadMesh;
   if(cached&&cached.ax===a.x&&cached.ay===a.y&&cached.bx===b.x&&cached.by===b.y){
    mesh=cached.mesh;
   }else{
    const positions:MeshVertex[]=[],uv:MeshVertex[]=[],indices:number[]=[];
    for(let i=0;i<tiles;i++){
     const start=segment(i*frac),end=segment(Math.min(1,(i+1)*frac)),tail=Math.min(1,1/frac-i);
     const [p0,p1,p2,p3]=[edge(start,-.69),edge(start,.69),edge(end,.69),edge(end,-.69)];
     const j=positions.length;
     positions.push({x:p0[0],y:p0[1]},{x:p1[0],y:p1[1]},{x:p2[0],y:p2[1]},{x:p3[0],y:p3[1]});
     const sx=ropeStrip[0],sy=ropeStrip[1],sw=ropeStrip[2],sh=ropeStrip[3]*tail;
     uv.push({x:sx,y:sy},{x:sx+sw,y:sy},{x:sx+sw,y:sy+sh},{x:sx,y:sy+sh});
     indices.push(j,j+1,j+2,j,j+2,j+3);
    }
    mesh={positions,uv,indices,immutable:parked};
    if(parked)parkedRopeCache[slot]={ax:a.x,ay:a.y,bx:b.x,by:b.y,mesh};
   }
   ctx.save();ctx.globalAlpha*=.95;ctx.drawTexturedMesh(gantry,mesh);ctx.restore();
  }else{
   for(let i=0;i<tiles;i++){
    const start=segment(i*frac),end=segment(Math.min(1,(i+1)*frac));
    const tail=Math.min(1,1/frac-i);
    material(ctx,gantry,[ropeStrip[0],ropeStrip[1],ropeStrip[2],ropeStrip[3]*tail],
     [edge(start,-.69),edge(start,.69),edge(end,.69),edge(end,-.69)],.95);
   }
  }
 }
 stroke(ctx,[edge(a,-.68),edge(b,-.68)],'#bfad8770',.34*s);
}
function drawRunner(ctx:CanvasRenderingContext2D,a:Point,images:Record<string,HTMLImageElement>,active:boolean,seconds:number){
 const runner=images[runnerKey],gantry=images['robot-yard:gantry'];
 local(ctx,a,()=>{
  if(runner){
   // The bearing/roller centre sits over the lower beam flange.
   ctx.drawImage(runner,-9.7,-11.6,19.4,17.3);
  }else if(gantry){
   // When walking art is paging in, use the existing painted motor.
   ctx.drawImage(gantry,650,41,203,93,-10,-6,20,11);
  }else{
   polygon(ctx,[[-8,-3],[-5,-6],[8,-5],[11,-1],[9,3],[-8,3]],'#352b20');
   stroke(ctx,[[-6,-2],[7,-1]],'#84714c',.5);
  }
  // Pulsing warm amber warning beacon on the overhead hoist trolley while moving freight
  if(active){
   const pulse=.55+.45*Math.sin(seconds*8.4);
   ctx.save();ctx.translate(4.8,-6.4);ctx.scale(5.2,4.4);
   ctx.globalAlpha*=.46*pulse;
   const g=ctx.createRadialGradient(0,0,0,0,0,1);
   g.addColorStop(0,'rgba(255,212,102,1)');g.addColorStop(.5,'rgba(255,156,52,.45)');g.addColorStop(1,'rgba(255,140,40,0)');
   ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
   ctx.fillStyle=`rgba(255,232,148,${.65+.35*pulse})`;
   ctx.beginPath();ctx.arc(4.8,-6.4,.95,0,Math.PI*2);ctx.fill();
  }
 });
}
function drawHoist(ctx:GantryContext,p:GantryPose,images:Record<string,HTMLImageElement>){
 const a=p.trolley,b=p.hook,s=yardUnit;
 const block=images[blockKey],gantry=images['robot-yard:gantry'];
 const left=images[jawLKey],right=images[jawRKey],steel=images['robot-yard:rail-flatbed'];
 const leadX=2.65*s;const reeveX=2.25*s;
 const parked=!p.stationActive;
 rope(ctx,{x:a.x-leadX,y:a.y+5.0*s},{x:b.x-reeveX,y:b.y-4.6*s},gantry,0,parked);
 rope(ctx,{x:a.x+leadX,y:a.y+5.0*s},{x:b.x+reeveX,y:b.y-4.6*s},gantry,1,parked);
 local(ctx,b,()=>{
  if(block)ctx.drawImage(block,-5.3,-7.0,10.6,14.3);
  else{
   polygon(ctx,[[-5,-2],[4,-2],[6,1],[4,4],[-5,4],[-6,1]],'#332b23');
   material(ctx,steel,darkSteel,[[-4.8,-1.8],[4.7,-1.8],[4.1,3.9],[-4.8,3.7]],.88);
  }
  for(const [sign,image] of [[-1,left],[1,right]] as const){
   const angle=lerp(.54,.04,p.grip)*sign*-1;
   ctx.save();ctx.translate(sign*2.45,4.25);ctx.rotate(angle);
   if(image)ctx.drawImage(image,sign<0?-6.15:-1.20,-1.15,7.35,10.3);
   else{
    const link=[[0,0],[sign*3.4,2.4],[sign*2.0,5.7],[sign*.75,6]] as const;
    stroke(ctx,link,'#211913',2.05);
    stroke(ctx,link,'#8f6840',.68);
   }
   ctx.restore();
  }
 });
}

export function yardGantryDrawables(ctx:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,view:FoliageViewport,
 seconds:number,reducedMotion=false):Draw[]{
 const p=yardGantryPoseAt(seconds,reducedMotion);
 const result:Draw[]=[];
 const steel=images['robot-yard:rail-flatbed'],gantry=images['robot-yard:gantry'];
 if(yardOverlaps(view,dockBounds)){
  result.push({y:dock.cargoDepth-.12*yardUnit,bounds:dockBounds,draw:()=>drawExteriorRollers(ctx,p,steel)});
  const receiver=images[binKey];
  if(receiver){
   result.push({y:dockBin.y-3*yardUnit,bounds:dockBounds,draw:()=>drawExteriorReceiver(ctx,receiver,p,false)});
   result.push({y:dockBin.y+39*yardUnit,bounds:dockBounds,draw:()=>drawExteriorReceiver(ctx,receiver,p,true)});
  }
 }
 if(yardOverlaps(view,transferBounds)){
  const cradleBounds=box(pad.x-36*yardUnit,pad.y-13*yardUnit,61*yardUnit,39*yardUnit);
  result.push({y:pad.y+2*yardUnit,bounds:cradleBounds,draw:()=>drawSaddle(ctx,p,steel)});
  const machineBounds=box(machine.x-7*yardUnit,machine.y-17*yardUnit,15*yardUnit,20*yardUnit);
  result.push({y:machine.y,bounds:machineBounds,draw:()=>drawPendant(ctx,p,steel,gantry)});
 }
 if(p.freight){
  const f=p.freight;
  const bounds=box(f.x-cargoW/2,f.y-cargoH,cargoW,cargoH);
  const image=images[artKey];
  const clipX=p.freightClipX;
  if((clipX===undefined||clipX<bounds.x+bounds.width)&&yardOverlaps(view,bounds))result.push({y:p.freightDepth+.05*yardUnit,bounds,draw:()=>{
   ctx.save();ctx.globalAlpha*=p.freightOpacity;
   if(clipX!==undefined&&clipX>bounds.x)clipRightOf(ctx,bounds,clipX);
   // The final section passes beneath a metal casing. Clip at the surveyed
   // mouth instead of fading independent of location or vanishing on the deck.
   if(p.externalDischarge)clipExportReceiver(ctx);
   if(image)ctx.drawImage(image,bounds.x,bounds.y,bounds.width,bounds.height);
   else local(ctx,f,()=>{
    polygon(ctx,[[-14,-6],[-11,-17],[-4,-24],[9,-23],[14,-15],[15,-4],[9,0],[-9,-1]],'#433d35');
    polygon(ctx,[[-12,-12],[-5,-20],[8,-19],[12,-13],[8,-9],[-11,-7]],'#787169');
    polygon(ctx,[[-9,-16],[-4,-18],[4,-16],[4,-6],[-7,-5]],'#514438');
   });
   ctx.restore();
  }});
 }
 // Evaluate both moving pieces against their painted extent, not the fixed
 // footprint of the staging pad. A beam-height camera may see the runner
 // without seeing the ground below it.
 const a=p.trolley,b=p.hook;
 const left=Math.min(a.x-6*yardUnit,b.x-10*yardUnit);
 const top=Math.min(a.y+3.5*yardUnit,b.y-7*yardUnit);
 const hoist=box(left,top,Math.max(a.x+6*yardUnit,b.x+10*yardUnit)-left,
  Math.max(a.y+6.5*yardUnit,b.y+17*yardUnit)-top);
 if(yardOverlaps(view,hoist))result.push({y:p.engaged?p.freightDepth+.12*yardUnit:pad.y+2.5*yardUnit,
  bounds:hoist,draw:()=>drawHoist(ctx,p,images)});
 const mounted=box(a.x-11*yardUnit,a.y-12*yardUnit,23*yardUnit,19*yardUnit);
 if(yardOverlaps(view,mounted)){
  // Its wheels ride the foreground flange, in front of the stationary beam.
  result.push({y:yardPoint(0,731).y,bounds:mounted,draw:()=>drawRunner(ctx,a,images,p.stationActive,seconds)});
 }
 return result;
}
