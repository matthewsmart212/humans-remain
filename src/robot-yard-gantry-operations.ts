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
export const yardGantryImageSources={
 [artKey]:assets+'engine-bogie.webp',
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
  const offload=t<4.2?at(target,dockHead,ramp(t,2.1,4.2)):
   t<5.9?at(dockHead,dockMouth,ramp(t,4.2,5.9)):at(dockMouth,dockBin,ramp(t,5.9,8.4));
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
 return {trolley,hook:{x,y:trolley.y+drop},freight,freightDepth,floor,lift,grip,engaged,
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

function clipRightOf(ctx:CanvasRenderingContext2D,b:YardBox,x:number){
 ctx.beginPath();ctx.moveTo(x,b.y);ctx.lineTo(b.x+b.width,b.y);ctx.lineTo(b.x+b.width,b.y+b.height);
 ctx.lineTo(x,b.y+b.height);ctx.closePath();ctx.clip();
}
export function drawYardGantryContacts(ctx:CanvasRenderingContext2D,view:FoliageViewport,seconds:number,reducedMotion=false){
 if(!yardOverlaps(view,workBounds))return;
 const pose=yardGantryPoseAt(seconds,reducedMotion);
 if(!pose.freight||!yardOverlaps(workBounds,box(pose.floor.x-1,pose.floor.y-1,2,2)))return;
 const drift=pose.lift*.14;
 const opacity=Math.round(99-56*unit(pose.lift/(44*yardUnit))).toString(16).padStart(2,'0');
 const contactBounds=box(pose.floor.x-28*yardUnit,pose.floor.y-9*yardUnit,56*yardUnit,18*yardUnit);
 if(pose.freightClipX!==undefined&&pose.freight.x+cargoW*.5<=pose.freightClipX)return;
 ctx.save();
 if(pose.freightClipX!==undefined&&pose.freightClipX>contactBounds.x)clipRightOf(ctx,contactBounds,pose.freightClipX);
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
// The strip is a straight, braided section of the original gantry cable.
const ropeStrip:MatCrop=[617,188,8,43];
function rope(ctx:CanvasRenderingContext2D,a:Point,b:Point,gantry:HTMLImageElement|undefined){
 const s=yardUnit,run=Math.hypot(b.x-a.x,b.y-a.y);
 if(run<.18*s)return;
 const nx=(b.y-a.y)/run*s,ny=(a.x-b.x)/run*s;
 const edge=(p:Point,d:number):Pixel=>[p.x+nx*d,p.y+ny*d];
 const segment=(fraction:number)=>at(a,b,fraction);
 stroke(ctx,[[a.x+nx*.32,a.y+ny*.32],[b.x+nx*.32,b.y+ny*.32]],'#1d1510bd',2.35*s);
 stroke(ctx,[[a.x,a.y],[b.x,b.y]],'#423227',1.85*s);
 // Repeat the weave instead of stretching it with cable length. The last
 // repeat terminates exactly at the socket so tension never opens a gap.
 const tiles=Math.ceil(run/(16*s));
 for(let i=0;i<tiles;i++){
  const frac=16*s/run,start=segment(i*frac),end=segment(Math.min(1,(i+1)*frac));
  const tail=Math.min(1,1/frac-i);
  material(ctx,gantry,[ropeStrip[0],ropeStrip[1],ropeStrip[2],ropeStrip[3]*tail],
   [edge(start,-.69),edge(start,.69),edge(end,.69),edge(end,-.69)],.95);
 }
 stroke(ctx,[edge(a,-.68),edge(b,-.68)],'#bfad8770',.34*s);
}
function drawRunner(ctx:CanvasRenderingContext2D,a:Point,images:Record<string,HTMLImageElement>){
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
 });
}
function drawHoist(ctx:CanvasRenderingContext2D,p:GantryPose,images:Record<string,HTMLImageElement>){
 const a=p.trolley,b=p.hook,s=yardUnit;
 const block=images[blockKey],gantry=images['robot-yard:gantry'];
 const left=images[jawLKey],right=images[jawRKey],steel=images['robot-yard:rail-flatbed'];
 const leadX=2.65*s;const reeveX=2.25*s;
 rope(ctx,{x:a.x-leadX,y:a.y+5.0*s},{x:b.x-reeveX,y:b.y-4.6*s},gantry);
 rope(ctx,{x:a.x+leadX,y:a.y+5.0*s},{x:b.x+reeveX,y:b.y-4.6*s},gantry);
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
  result.push({y:dockBin.y+7*yardUnit,bounds:dockBounds,draw:()=>drawExteriorReceiver(ctx,p,steel)});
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
  result.push({y:yardPoint(0,731).y,bounds:mounted,draw:()=>drawRunner(ctx,a,images)});
 }
 return result;
}
