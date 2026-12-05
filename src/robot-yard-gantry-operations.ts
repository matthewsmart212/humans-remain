import {yardPoint, yardUnit} from './depot-space';
import type {FoliageViewport} from './foliage-renderer';
import {yardRailOperationAt} from './robot-yard-rail-operations';
import {yardOverlaps,type YardBox} from './yard-shell-art';

type Point={x:number;y:number};
type Draw={y:number;draw:()=>void;bounds:YardBox};
type GantryPose={
 trolley:Point;hook:Point;freight?:Point;freightDepth:number;
 floor:Point;lift:number;grip:number;engaged:boolean;stationActive:boolean;rollerTravel:number;freightOpacity:number;offloadTravel:number;externalDischarge:boolean;
};
const artKey='robot-yard:engine-bogie';
export const yardGantryImageSources={[artKey]:'/survival/reclamation-robot-yard/engine-bogie.webp'};
const cargoW=31*yardUnit,cargoH=28*yardUnit;
const pad=yardPoint(889,718),supply=yardPoint(875,736),machine=yardPoint(968,723);
const transferBounds={...yardPoint(843,571),width:144*yardUnit,height:183*yardUnit};
const trolleyHeight=(x:number)=>yardPoint(885,601).y+(x-pad.x)*.096;
const gripRise=22*yardUnit;
const on=(lo:number,hi:number,t:number)=>t>=lo&&t<hi;
const unit=(t:number)=>Math.min(1,Math.max(0,t));
const ramp=(t:number,a:number,b:number)=>{const u=unit((t-a)/(b-a));return u*u*(3-2*u)};
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const at=(a:Point,b:Point,t:number):Point=>({x:lerp(a.x,b.x,t),y:lerp(a.y,b.y,t)});
const box=(x:number,y:number,width:number,height:number)=>({x,y,width,height});
const dock=yardRailOperationAt(29);
const dockHead={x:dock.cargoAnchor.x+13*yardUnit,y:dock.cargoAnchor.y+19*yardUnit};
const dockMouth={x:dockHead.x+12*yardUnit,y:dockHead.y+18*yardUnit};
const dockBin={x:dockMouth.x+16*yardUnit,y:dockMouth.y+13*yardUnit};
const dockBounds=box(dock.cargoAnchor.x-12*yardUnit,dock.cargoAnchor.y+8*yardUnit,79*yardUnit,64*yardUnit);

/** The original frame contains a hung robot. Mask only that silhouette and its rigging.
 * The plated beam, motor, legs, painted background cables and both concrete shoes are retained.
 * Use the same mask for the overview atlas and the walking sprite.
 */
export function clipYardGantryStructure(ctx:CanvasRenderingContext2D,b:YardBox,draw:()=>void){
 const hole=[
  [.445,.230],[.480,.236],[.537,.242],[.532,.331],[.562,.384],[.626,.432],
  [.648,.604],[.641,.875],[.290,.875],[.297,.440],[.347,.387],
  [.399,.383],[.432,.323],
 ];
 ctx.save();ctx.beginPath();
 ctx.moveTo(b.x,b.y);ctx.lineTo(b.x+b.width,b.y);ctx.lineTo(b.x+b.width,b.y+b.height);
 ctx.lineTo(b.x,b.y+b.height);ctx.closePath();
 hole.reverse().forEach(([u,v],i)=>{
  const x=b.x+u*b.width,y=b.y+v*b.height;
  if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
 });
 ctx.closePath();ctx.clip();draw();ctx.restore();
}

/** Positions are evaluated directly from the 58-second rail shift; no wall-clock drift or per-frame simulation.
 * The world/Skia view only decides what gets painted, never when the crane moves.
 */
export function yardGantryPoseAt(seconds:number,reducedMotion=false):GantryPose{
 const rail=yardRailOperationAt(reducedMotion?0:seconds);
 const t=rail.phaseTime;
 const target=rail.cargoAnchor;
 const railFloor={x:target.x,y:rail.cargoDepth};
 const staged={x:pad.x,y:pad.y-4*yardUnit};
 let floor=pad,freight:Point|undefined=staged,freightDepth=pad.y+3*yardUnit;
 let rollerTravel=0,freightOpacity=1,offloadTravel=0,externalDischarge=false;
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
  const offload=t<4.2?at(target,dockHead,ramp(t,2.1,4.2)):
   t<5.9?at(dockHead,dockMouth,ramp(t,4.2,5.9)):at(dockMouth,dockBin,ramp(t,5.9,8.4));
  freight=t<8.4?offload:undefined;
  floor=offload;
  freightDepth=Math.max(rail.cargoDepth,offload.y+2*yardUnit);
 }else if(rail.phase==='return'){
  rollerTravel=ramp(t,2.4,7);
  floor=at(supply,pad,rollerTravel);
  freight={x:floor.x,y:floor.y-4*yardUnit};
  freightDepth=floor.y+3*yardUnit;
  // The cassette passes the hood before emerging onto the exposed rollers.
  freightOpacity=ramp(t,2.4,3.25);
  if(t<2.4)freight=undefined;
 }else{
  freight=undefined;
 }
 const trolley={x,y:trolleyHeight(x)};
 return {trolley,hook:{x,y:trolley.y+drop},freight,freightDepth,floor,lift,grip,engaged,
  stationActive:rail.phase==='load'&&!reducedMotion,rollerTravel,freightOpacity,offloadTravel,externalDischarge};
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
const darkSteel:MatCrop=[476,251,412,23],sleeperWood:MatCrop=[640,145,320,42];
const cashBox:MatCrop=[1038,742,20,94],railOchre:MatCrop=[67,607,18,125];
/** Map actual depot art onto a low-resolution object's faces in projection. */
function material(ctx:CanvasRenderingContext2D,image:HTMLImageElement|undefined,crop:MatCrop,
 quad:readonly [Pixel,Pixel,Pixel,Pixel],opacity=1){
 if(!image)return;
 const [a,b,c,d]=quad;
 ctx.save();ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.lineTo(...c);ctx.lineTo(...d);ctx.closePath();ctx.clip();
 ctx.globalAlpha*=opacity;
 ctx.transform(b[0]-a[0],b[1]-a[1],d[0]-a[0],d[1]-a[1],a[0],a[1]);
 ctx.drawImage(image,...crop,0,0,1,1);ctx.restore();
}
function contact(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,alpha:string){
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
 const shade=ctx.createRadialGradient(0,0,0,0,0,1);
 shade.addColorStop(0,'#211912'+alpha);shade.addColorStop(1,'#21191200');
 ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
function local(ctx:CanvasRenderingContext2D,at:Point,draw:()=>void){
 ctx.save();ctx.translate(at.x,at.y);ctx.scale(yardUnit,yardUnit);draw();ctx.restore();
}

export function drawYardGantryContacts(ctx:CanvasRenderingContext2D,view:FoliageViewport,seconds:number,reducedMotion=false){
 if(!yardOverlaps(view,transferBounds))return;
 const pose=yardGantryPoseAt(seconds,reducedMotion);
 if(!pose.freight||Math.abs(pose.floor.x-pad.x)>65*yardUnit)return;
 const drift=pose.lift*.14;
 const opacity=Math.round(99-56*unit(pose.lift/(44*yardUnit))).toString(16).padStart(2,'0');
 ctx.save();
 ctx.translate(pose.floor.x+drift,pose.floor.y+drift*.20);ctx.scale(19*yardUnit+drift,6.2*yardUnit+drift*.38);
 const shade=ctx.createRadialGradient(0,0,0,0,0,1);
 shade.addColorStop(0,'#211810'+opacity);shade.addColorStop(1,'#21181000');
 ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);ctx.restore();
}

function drawSaddle(ctx:CanvasRenderingContext2D,p:GantryPose,steel?:HTMLImageElement){
 // A low skewed chain-roller bed feeds the next cassette from the hood to
 // a positive stop. Its moving edge marks advance with the physical load.
 local(ctx,pad,()=>{
  const depth=[-14,18],across=[12.5,3.15];
  const pt=(u:number,v:number,h=0):[number,number]=>
   [u*across[0]+v*depth[0],u*across[1]+v*depth[1]-h];
  contact(ctx,-8,10,19,13,'8c');
  polygon(ctx,[pt(-1.02,-.12,3),pt(.95,-.12,3),pt(1.06,1.14,3),pt(-1.06,1.14,3)],'#34342d');
  polygon(ctx,[pt(.94,-.12,3),pt(1.06,1.14,3),pt(1.03,1.14),pt(.94,-.12)],'#211f1b');
  material(ctx,steel,sleeperWood,[pt(-1,-.12,2.9),pt(1,-.12,2.9),pt(1,1.14,2.9),pt(-1,1.14,2.9)],.65);
  material(ctx,steel,darkSteel,[pt(.94,-.12,3),pt(1.06,1.14,3),pt(1.03,1.14),pt(.94,-.12)],.80);
  for(let i=0;i<7;i++){
   const v=i*.14,mark=p.rollerTravel*7.75;
   const gleam=(i+Math.floor(mark))%4===0?'#9a835d':'#776b57';
   stroke(ctx,[pt(-.87,v,3.7),pt(.86,v,3.7)],'#1e1c18',2.9);
   stroke(ctx,[pt(-.85,v-.04,4.4),pt(.84,v-.04,4.4)],gleam,1.3);
   material(ctx,steel,[darkSteel[0]+(i*63)%182,darkSteel[1],175,15],
    [pt(-.87,v-.06,4.4),pt(.85,v-.06,4.4),pt(.85,v+.06,4.4),pt(-.87,v+.06,4.4)],.76);
   stroke(ctx,[pt(-.84,v-.049,4.4),pt(.81,v-.049,4.4)],'#b198713c',.42);
  }
  for(const u of [-1,1]){
   stroke(ctx,[pt(u,-.08,3),pt(u,1.09,3)],'#6e6246',1.8);
   stroke(ctx,[pt(u,-.11,4.1),pt(u,1.09,4.1)],'#92815a',.75);
   material(ctx,steel,darkSteel,[pt(u-.049,-.10,4),pt(u+.049,-.10,4),pt(u+.049,1.10,4),pt(u-.049,1.10,4)],.86);
   for(const v of [.01,.29,.87,1.08]){
    const bolt=pt(u,v,4.7);ctx.fillStyle='#2d251c';ctx.fillRect(bolt[0]-.60,bolt[1]-.42,1.15,.9);
    ctx.fillStyle='#a18b65';ctx.fillRect(bolt[0]-.48,bolt[1]-.42,.5,.42);
   }
  }
  stroke(ctx,[pt(-1,-.15,3),pt(1,-.15,3)],'#463325',3.2);
  for(const u of [-.7,.04,.78])stroke(ctx,[pt(u,-.17,2.9),pt(u+.14,-.15,4.5)],'#b18a45',1.1);
 });
}
function drawSupplyHood(ctx:CanvasRenderingContext2D,p:GantryPose,steel?:HTMLImageElement){
 local(ctx,supply,()=>{
  polygon(ctx,[[-15,-1],[-10,-10],[18,-5],[14,4]],'#27231c');
  polygon(ctx,[[-14,-5],[-11,-13],[17,-8],[13,-2]],'#4b4b3f');
  material(ctx,steel,[648,226,240,30],[[-11,-13],[17,-8],[13,-2],[-14,-5]],.93);
  polygon(ctx,[[-14,-5],[13,-2],[13,1],[-14,-2]],'#34312a');
  material(ctx,steel,darkSteel,[[-14,-5],[13,-2],[13,1],[-14,-2]],.78);
  stroke(ctx,[[-13,-5],[12,-1]],'#7d7054',1.1);
  ctx.fillStyle=p.rollerTravel>0&&p.rollerTravel<1?'#e3c375':'#626752';
  ctx.fillRect(-11,-5.2,2.2,1.3);
  for(const x of [-7,0,7])stroke(ctx,[[x,-5],[x+1.5,-8]],'#2d2b26',.7);
 });
}
function drawExteriorRollers(ctx:CanvasRenderingContext2D,p:GantryPose,steel?:HTMLImageElement){
 // A separate ground-mounted loading shoe bridges the stopped flatbed to the
 // old tin-clad receiver. The turnaround cargo is never alpha-faded at the dock.
 const h=(point:Point,x:number,y:number):[number,number]=>[point.x+x*yardUnit,point.y+y*yardUnit];
 const lip={x:dockHead.x-5*yardUnit,y:dockHead.y-9*yardUnit};
 const c=h(lip,-12,0),d=h(lip,12,-3),e=h(dockMouth,12,-3),f=h(dockMouth,-12,0);
 polygon(ctx,[h(lip,-12,4),h(lip,12,1),h(dockMouth,13,3),h(dockMouth,-12,5)],'#211e187a');
 polygon(ctx,[c,d,e,f],'#46463c');
 material(ctx,steel,sleeperWood,[c,d,e,f],.83);
 for(let i=0;i<9;i++){
  const u=i/9;
  const a:[number,number]=[lerp(c[0],f[0],u),lerp(c[1],f[1],u)];
  const b:[number,number]=[lerp(d[0],e[0],u),lerp(d[1],e[1],u)];
  stroke(ctx,[a,b],'#262521',1.65*yardUnit);
  const active=(i+Math.floor(p.offloadTravel*10))%5===0;
  stroke(ctx,[[a[0],a[1]-.65*yardUnit],[b[0],b[1]-.65*yardUnit]],active?'#a58d63':'#746a56',.65*yardUnit);
  material(ctx,steel,[darkSteel[0]+(i*63)%182,darkSteel[1],175,13],
   [[a[0],a[1]-yardUnit],[b[0],b[1]-yardUnit],[b[0],b[1]+.2*yardUnit],[a[0],a[1]+.2*yardUnit]],.76);
 }
 stroke(ctx,[c,f],'#827254',1.1*yardUnit);stroke(ctx,[d,e],'#625840',1.4*yardUnit);
}
function drawExteriorReceiver(ctx:CanvasRenderingContext2D,p:GantryPose,steel?:HTMLImageElement){
 local(ctx,dockBin,()=>{
  // Dusty channel and dark mouth run under the foreground casing; no stock
  // remains visibly on the road after the skid disappears inside.
  polygon(ctx,[[-26,-15],[-1,-20],[24,-8],[18,5],[-14,1]],'#25231f72');
  polygon(ctx,[[-23,-21],[-1,-27],[21,-13],[19,-5],[-12,-8]],'#252421');
  polygon(ctx,[[-15,-24],[4,-27],[21,-17],[23,-9],[3,-10]],'#3b4137');
  polygon(ctx,[[-15,-24],[-13,-31],[6,-34],[28,-21],[21,-17],[4,-27]],'#676556');
  material(ctx,steel,[596,228,254,27],[[-13,-31],[6,-34],[28,-21],[4,-27]],.9);
  material(ctx,steel,darkSteel,[[-13,-23],[4,-27],[22,-16],[3,-12]],.68);
  polygon(ctx,[[21,-17],[28,-21],[28,-7],[23,-5]],'#363830');
  polygon(ctx,[[-4,-21],[14,-12],[20,-13],[13,-6],[-4,-17]],'#5d5949');
  for(let i=0;i<6;i++){
   stroke(ctx,[[-9+i*3,-30-i*.5],[10+i*3,-18-i*.6]],'#827963',.55);
   stroke(ctx,[[-8+i*3,-29.4-i*.5],[-2+i*3,-25.4-i*.55]],'#998c6e',.28);
   if(i%2===0)stroke(ctx,[[2+i*3,-23.2-i*.55],[5+i*3,-21.2-i*.55]],'#85694a',.55);
  }
  for(const [x,y] of [[-12,-29],[5,-32],[21,-20],[25,-21],[23,-9]]){
   ctx.fillStyle='#302d23';ctx.fillRect(x,y,.9,.9);
   ctx.fillStyle='#9d8b68';ctx.fillRect(x-.23,y-.22,.37,.35);
  }
  stroke(ctx,[[-16,-24],[-12,-31],[6,-33],[27,-21]],'#998766',.8);
  ctx.fillStyle=p.externalDischarge?'#ddaa5b':'#575d48';ctx.fillRect(24,-14,1.9,1.4);
 });
}
function drawPendant(ctx:CanvasRenderingContext2D,p:GantryPose,steel?:HTMLImageElement,gantry?:HTMLImageElement){
 local(ctx,machine,()=>{
  contact(ctx,1,1,7,3.2,'a8');
  polygon(ctx,[[-5,0],[-2,-2],[6,-1],[4,1.3],[-5,1.1]],'#43362d');
  ctx.fillStyle='#403e38';ctx.fillRect(-2,-12,4,12);
  ctx.fillStyle='#676150';ctx.fillRect(-2,-11,1,10);
  material(ctx,gantry,railOchre,[[-2,-11],[1.8,-11],[1.8,.55],[-2,.55]],.48);
  polygon(ctx,[[-4,-14],[-1,-17],[6,-17],[5,-13],[4,-10],[-4,-10]],'#333531');
  material(ctx,gantry,cashBox,[[-4,-14],[3.8,-13.1],[3.8,-10],[-4,-10.5]],.96);
  polygon(ctx,[[-4,-14],[-1,-17],[6,-17],[3,-13]],'#767459');
  material(ctx,steel,[615,225,150,20],[[-1,-17],[6,-17],[3,-13],[-4,-14]],.83);
  stroke(ctx,[[-4,-14],[-1,-17],[5.8,-17]],'#a58d6d',.55);
  stroke(ctx,[[2,-10.1],[2.2,-5],[3,-3],[2.1,.35]],'#211f19',.7);
  ctx.fillStyle=p.stationActive?'#dabb6d':'#6a7152';
  ctx.fillRect(-.5,-15.4,2.2,1.3);
  ctx.fillStyle='#986738';ctx.fillRect(2.4,-14.8,1.1,1.1);
 });
}
function drawHoist(ctx:CanvasRenderingContext2D,p:GantryPose,steel?:HTMLImageElement){
 const a=p.trolley,b=p.hook,s=yardUnit;
 // Two loaded wire ropes stay taut; their tips share the grab frame, so the hook never floats.
 stroke(ctx,[[a.x-2.5*s,a.y+1*s],[b.x-2.1*s,b.y]],'#201a14',1.65*s);
 stroke(ctx,[[a.x+2.5*s,a.y+1*s],[b.x+2.1*s,b.y]],'#201a14',1.65*s);
 stroke(ctx,[[a.x-2.8*s,a.y+1*s],[b.x-2.4*s,b.y]],'#8b7650',.48*s);
 stroke(ctx,[[a.x+2.25*s,a.y+1*s],[b.x+1.85*s,b.y]],'#8b7650',.48*s);
 local(ctx,a,()=>{
  polygon(ctx,[[-8,-3],[-5,-6],[8,-5],[11,-1],[9,3],[-8,3]],'#392719');
  polygon(ctx,[[-7,-3],[-4,-5],[8,-4],[9,-1],[-7,-1]],'#a67a33');
  ctx.fillStyle='#272520';ctx.fillRect(-6,-.7,13,3.8);
  ctx.fillStyle='#766242';ctx.fillRect(-4,0,8,1.1);
  ctx.fillStyle='#b08c49';ctx.fillRect(-5,2,1,1);ctx.fillRect(4,2,1,1);
 });
 local(ctx,b,()=>{
  const spread=lerp(8,5.1,p.grip),tip=lerp(5.8,8.3,p.grip);
  polygon(ctx,[[-5,-2],[4,-2],[6,1],[4,4],[-5,4],[-6,1]],'#332b23');
  polygon(ctx,[[-4,-2],[4,-2],[5,0],[-4,0]],'#8c6940');
  material(ctx,steel,darkSteel,[[-4.8,-1.8],[4.7,-1.8],[4.1,3.9],[-4.8,3.7]],.88);
  ctx.fillStyle='#a68c67';ctx.fillRect(-3.4,1.5,1.2,.85);ctx.fillRect(2.2,1.5,1.2,.85);
  for(const sign of [-1,1]){
   const link=[[sign*3,2],[sign*spread,5],[sign*(spread-1.7),tip],[sign*(spread-3),tip+.5]] as const;
   stroke(ctx,link,'#241c15',2.25);
   stroke(ctx,link,'#976d39',.75);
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
  result.push({y:dockBin.y+7*yardUnit,bounds:dockBounds,draw:()=>drawExteriorReceiver(ctx,p,steel)});
 }
 if(yardOverlaps(view,transferBounds)){
  const cradleBounds=box(pad.x-36*yardUnit,pad.y-13*yardUnit,61*yardUnit,39*yardUnit);
  result.push({y:pad.y+2*yardUnit,bounds:cradleBounds,draw:()=>drawSaddle(ctx,p,steel)});
  const hoodBounds=box(supply.x-15*yardUnit,supply.y-13*yardUnit,34*yardUnit,20*yardUnit);
  result.push({y:supply.y+3.5*yardUnit,bounds:hoodBounds,draw:()=>drawSupplyHood(ctx,p,steel)});
  const machineBounds=box(machine.x-7*yardUnit,machine.y-17*yardUnit,15*yardUnit,20*yardUnit);
  result.push({y:machine.y,bounds:machineBounds,draw:()=>drawPendant(ctx,p,steel,gantry)});
 }
 if(p.freight){
  const f=p.freight;
  const bounds=box(f.x-cargoW/2,f.y-cargoH,cargoW,cargoH);
  const image=images[artKey];
  if(yardOverlaps(view,bounds))result.push({y:p.freightDepth+.05*yardUnit,bounds,draw:()=>{
   ctx.save();ctx.globalAlpha*=p.freightOpacity;
   // The final section passes beneath a metal casing. Clip at the surveyed
   // mouth instead of fading independent of location or vanishing on the deck.
   if(p.externalDischarge){
    const mx=dockMouth.x+11*yardUnit,my=dockMouth.y-5*yardUnit;
    ctx.beginPath();ctx.moveTo(dockBounds.x-30*yardUnit,dockBounds.y-50*yardUnit);
    ctx.lineTo(mx+20*yardUnit,dockBounds.y-50*yardUnit);ctx.lineTo(mx-14*yardUnit,my+25*yardUnit);
    ctx.lineTo(dockBounds.x-30*yardUnit,my+25*yardUnit);ctx.closePath();ctx.clip();
   }
   if(image)ctx.drawImage(image,bounds.x,bounds.y,bounds.width,bounds.height);
   else local(ctx,f,()=>{
    polygon(ctx,[[-14,-6],[-11,-17],[-4,-24],[9,-23],[14,-15],[15,-4],[9,0],[-9,-1]],'#433d35');
    polygon(ctx,[[-12,-12],[-5,-20],[8,-19],[12,-13],[8,-9],[-11,-7]],'#787169');
    polygon(ctx,[[-9,-16],[-4,-18],[4,-16],[4,-6],[-7,-5]],'#514438');
   });
   ctx.restore();
  }});
 }
 if(yardOverlaps(view,transferBounds)){
  const a=p.trolley,b=p.hook;
  const bounds=box(a.x-13*yardUnit,a.y-7*yardUnit,26*yardUnit,Math.max(18*yardUnit,b.y-a.y+18*yardUnit));
  if(yardOverlaps(view,bounds))result.push({y:p.engaged?p.freightDepth+.12*yardUnit:pad.y+2.5*yardUnit,
   bounds,draw:()=>drawHoist(ctx,p,steel)});
 }
 return result;
}
