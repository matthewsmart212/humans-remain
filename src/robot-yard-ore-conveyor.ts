import {yardPoint,yardUnit as U} from './depot-space';
import {mineSkipContact,yardMineLiftAt} from './robot-yard-mine-lift';
import {yardWorksCadenceSeconds,yardWorksPhaseOffsetSeconds,type YardWorksPose} from './robot-yard-works-cycle';
import {mineLiftDepth} from './robot-yard-mine-lift';
import {oreConveyorSupportFeet} from './robot-yard-reference';
import {yardOverlaps,type YardBox} from './yard-shell-art';

type Pin=readonly [number,number];
type Quad=readonly [Pin,Pin,Pin,Pin];
type Crop=readonly [number,number,number,number];
type ImageMap=Record<string,HTMLImageElement>;
type Draw={y:number;bounds:YardBox;draw:()=>void};
const key='robot-yard:works-conveyor',oreKey='robot-yard:works-ore';
const intakeKey='robot-yard:works-belt-intake',slatsKey='robot-yard:works-belt-slats';
const trestleKey='robot-yard:works-belt-trestle',mouthKey='robot-yard:works-belt-mouth';
export const yardOreConveyorImageSources={
 [key]:'/survival/reclamation-robot-yard/works-conveyor.webp',
 [oreKey]:'/survival/reclamation-robot-yard/works-ore.webp',
 [intakeKey]:'/survival/reclamation-robot-yard/works-belt-intake.webp',
 [slatsKey]:'/survival/reclamation-robot-yard/works-belt-slats.webp',
 [trestleKey]:'/survival/reclamation-robot-yard/works-belt-trestle.webp',
 [mouthKey]:'/survival/reclamation-robot-yard/works-belt-mouth.webp',
};

export const oreConveyorIntake=[733,474] as const;
export const oreConveyorDischarge=[839,378] as const;
export const oreChargeMouth=[850,371] as const;
const box=(u:number,v:number,w:number,h:number):YardBox=>({...yardPoint(u,v),width:w*U,height:h*U});
const bounds=box(704,371,224,150);
const outputFeed=box(827,356,38,29);
const width=14;
const rise=oreConveyorDischarge[1]-oreConveyorIntake[1];
const run=oreConveyorDischarge[0]-oreConveyorIntake[0];
export const oreConveyorLength=Math.hypot(run,rise);
const clamp=(v:number)=>Math.min(1,Math.max(0,v));
const ease=(v:number)=>{const t=clamp(v);return t*t*(3-2*t)};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const blend=(a:Pin,b:Pin,t:number):Pin=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
const step=5.1;
export const oreConveyorFeet:readonly Pin[]=oreConveyorSupportFeet;

export function visibleYardOreConveyorSources(view:YardBox){
 return yardOverlaps(view,bounds,150)?yardOreConveyorImageSources:{};
}

/** The width axis is foreshortened toward the near side. The moving top
 * slats, rails and the ore use this one registered belt coordinate space. */
export function oreConveyorPoint(distance:number,across=0,height=0):Pin{
 const t=distance/oreConveyorLength;
 return [oreConveyorIntake[0]+run*t+across*.37,oreConveyorIntake[1]+rise*t+across*.94-height];
}
type OrePose={pin:Pin;stage:'fall'|'slats'|'feed';beltDistance?:number;scale:number};
const intakeFraction=.17;
export function yardOreConveyorAt(shift:YardWorksPose,reducedMotion=false):{travel:number;ore?:OrePose}{
 if(reducedMotion)return {travel:0};
 const {ore,time}=shift;
 if(ore.station==='ore-intake'&&ore.visible){
  const travel=clamp((ore.progress-intakeFraction)/(1-intakeFraction))*oreConveyorLength;
  if(ore.progress<intakeFraction){
   // Registered to the vessel's actual moving tip, not to the image bounds.
   const lip=mineSkipContact(yardMineLiftAt(shift),7,-6);
   const t=ore.progress/intakeFraction;
   const natural=blend(lip,oreConveyorIntake,t);
   return {travel,ore:{pin:[natural[0],natural[1]-2.25*Math.sin(Math.PI*t)],stage:'fall',scale:1}};
  }
  return {travel,ore:{pin:oreConveyorPoint(travel),stage:'slats',beltDistance:travel,scale:1}};
 }
 if(ore.station==='furnace'){
  const duration=Math.max(0,time-19);
  const travel=oreConveyorLength+15*clamp(duration/3)*(2-clamp(duration/3));
  if(ore.visible&&duration<3){
   const progress=ease(duration/3);
   const pin=blend(oreConveyorDischarge,oreChargeMouth,progress);
   // The charge moves into the scanner-dark intake mouth. It is occluded
   // by a metal brow rather than fading in open air onto the paved terrace.
   return {travel,ore:{pin,stage:'feed',scale:1}};
  }
  return {travel};
 }
 return {travel:time>=22?oreConveyorLength+15:0};
}

const steel:Crop=[154,153,122,30],rollers:Crop=[88,51,13,72],
 oxidized:Crop=[217,158,102,30],rim:Crop=[74,151,132,8],basePlate:Crop=[317,184,27,23];
function trace(ctx:CanvasRenderingContext2D,points:readonly Pin[]){
 ctx.beginPath();
 for(let i=0;i<points.length;i++){
  const p=yardPoint(...points[i]);if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);
 }
 ctx.closePath();
}
function face(ctx:CanvasRenderingContext2D,points:readonly Pin[],color:string){
 ctx.fillStyle=color;trace(ctx,points);ctx.fill();
}
function texture(ctx:CanvasRenderingContext2D,image:HTMLImageElement|undefined,crop:Crop,
 q:Quad,opacity=1){
 if(!image)return;
 const [a,b,,d]=q.map(p=>yardPoint(...p));
 ctx.save();trace(ctx,q);ctx.clip();ctx.globalAlpha*=opacity;
 ctx.transform(b.x-a.x,b.y-a.y,d.x-a.x,d.y-a.y,a.x,a.y);
 ctx.drawImage(image,...crop,0,0,1,1);ctx.restore();
}
function ring(ctx:CanvasRenderingContext2D,p:Pin,w:number,h:number,color:string){
 const {x,y}=yardPoint(...p);ctx.fillStyle=color;ctx.beginPath();
 ctx.ellipse(x,y,w*U,h*U,0,0,Math.PI*2);ctx.fill();
}
function along(from:number,to:number,lo:number,hi:number,z=0):Quad {
 return [oreConveyorPoint(from,lo,z),oreConveyorPoint(to,lo,z),
  oreConveyorPoint(to,hi,z),oreConveyorPoint(from,hi,z)];
}
function move(p:Pin,x:number,y:number):Pin{return [p[0]+x,p[1]+y]}
function plate(ctx:CanvasRenderingContext2D,image:HTMLImageElement|undefined,
 a:Pin,b:Pin,wide:number,shade:string,crop:Crop=steel){
 const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy)||1;
 const nx=-dy/d*wide/2,ny=dx/d*wide/2;
 const q:Quad=[move(a,-nx,-ny),move(b,-nx,-ny),move(b,nx,ny),move(a,nx,ny)];
 face(ctx,q,shade);texture(ctx,image,crop,q,.82);
}
function pedestal(ctx:CanvasRenderingContext2D,image:HTMLImageElement|undefined,
 foot:Pin,distance:number,index:number){
 const head=oreConveyorPoint(distance,5,-3);
 const upper:[Pin,Pin]=[move(head,-4,-.7),move(head,4,1)];
 const lower:[Pin,Pin]=[move(foot,-4,-1),move(foot,5,1)];
 const a=lower[0],b=lower[1],c=upper[0],d=upper[1];
 ring(ctx,move(foot,1.3,4),9,3.2,'#29201c63');
 const base:Quad=[move(a,-2,-3),move(b,2,-2),move(b,2,4),move(a,-2,4)];
 face(ctx,base,'#65554a');texture(ctx,image,basePlate,base,.9);
 face(ctx,[base[3],base[2],move(base[2],0,2),move(base[3],0,2)],'#3d362e');
 plate(ctx,image,c,a,2.7,'#332820');
 plate(ctx,image,d,b,3.2,'#2e251e');
 plate(ctx,image,c,b,1.7,'#483a30');
 if(index<4)plate(ctx,image,d,a,1.2,'#493a2f');
 for(const p of [c,d,a,b]){
  ring(ctx,p,.87,.78,'#3f342b');ring(ctx,move(p,-.16,-.17),.50,.42,'#9f8264');
 }
}
function underFrame(ctx:CanvasRenderingContext2D,image:HTMLImageElement|undefined,trestle:HTMLImageElement|undefined){
 const L=oreConveyorLength;
 const spanFractions=[0,.25,.53,.75,.91];
 oreConveyorFeet.forEach((foot,i)=>{
  if(!trestle){pedestal(ctx,image,foot,spanFractions[i]*L,i);return}
  const head=oreConveyorPoint(spanFractions[i]*L,5,-3);
  const height=Math.max(10,foot[1]-head[1]+4);
  const span=i===0?15:13;
  const p=yardPoint(foot[0]-span/2,foot[1]-height+3);
  ring(ctx,move(foot,1,4),9,2.4,'#2d251d63');
  ctx.drawImage(trestle,p.x,p.y,span*U,height*U);
 });
 for(let t=0;t<L;t+=12.5){
  const n=Math.min(L,t+12.5);
  const hi=oreConveyorPoint(t,width/2,-.5),lo=oreConveyorPoint(n,width/2,-.5);
  const deep=oreConveyorPoint(t,width/2,-5),upper=oreConveyorPoint(n,width/2,-5);
  plate(ctx,image,t%25===0?deep:hi,t%25===0?lo:upper,1.5,'#3e2e23');
 }
 const rail=(side:number)=>plate(ctx,image,oreConveyorPoint(0,side,-5),
  oreConveyorPoint(L,side,-5),1.7,'#3f312a',oxidized);
 rail(width/2+1);rail(-width/2-1);
}
function beltTop(ctx:CanvasRenderingContext2D,image:HTMLImageElement|undefined,slats:HTMLImageElement|undefined,travel:number,broad:boolean){
 const L=oreConveyorLength,edge=width/2;
 face(ctx,along(0,L,-edge,edge),'#302b25');
 const pitch=step*(broad?2:1);
 const offset=((travel%pitch)+pitch)%pitch;
 if(slats){
  // Five individually painted plates repeat as one affine batch. Clip
  // only the end batches so an entire slope is ~9 image draws, not ~40.
  // The first plate centre is half a pitch from each group's left edge.
  const group=pitch*5,sourceX=22,sourceW=365;
  for(let start=offset-pitch/2-group;start<L;start+=group){
   const left=Math.max(0,start),right=Math.min(L,start+group);
   if(right<=left)continue;
   const skip=(left-start)/group,portion=(right-left)/group;
   texture(ctx,slats,[sourceX+sourceW*skip,47,sourceW*portion,137],
    along(left,right,-edge+.58,edge-.58),.97);
  }
 }else for(let n=offset-pitch;n<L+pitch;n+=pitch){
  const left=Math.max(0,n-pitch*.36),right=Math.min(L,n+pitch*.36);
  if(right<=0||left>=L||right<=left)continue;
  const q=along(left,right,-edge+.7,edge-.7);
  face(ctx,q,'#6b6255');texture(ctx,image,rollers,q,.92);
  face(ctx,along(left,Math.min(right,left+.38),-edge+.7,edge-.7,.05),'#a99a815e');
 }
 // Rivet spacing follows the frame, not the moving plate spacing.
 for(const side of [-edge,edge]){
  for(let t=0;t<L;t+=27){
   const n=Math.min(L,t+27),q=along(t,n,side-.48,side+.48,.6);
   face(ctx,q,'#71604c');texture(ctx,slats??image,slats?[43,203,88,44]:rim,q,.95);
  }
  for(let t=2;t<L;t+=10)ring(ctx,oreConveyorPoint(t,side,1),.45,.44,'#c2a78a');
 }
}
function hopper(ctx:CanvasRenderingContext2D,image:HTMLImageElement|undefined,asset:HTMLImageElement|undefined,front:boolean){
 const [u,v]=oreConveyorIntake;
 if(asset){
  const p=yardPoint(u-21,v-13),w=27*U,h=32*U;
  // Intake slot on the drawing is exactly on the bed's first slat.
  if(!front)ctx.drawImage(asset,p.x,p.y,w,h);
  else{
   const start=261/460;
   ctx.drawImage(asset,0,261,402,199,p.x,p.y+start*h,w,(1-start)*h);
   if(image){
    const motor=yardPoint(u+2.5,v+5.7);
    ctx.drawImage(image,404,68,127,141,motor.x,motor.y,10*U,11*U);
   }
  }
  return;
 }
 const tl:Pin=[u-15,v-6],tr:Pin=[u+3,v-7],br:Pin=[u+7,v+2],bl:Pin=[u-12,v+4];
 if(!front){
  face(ctx,[tl,tr,br,bl],'#242322');
  const left:Quad=[tl,bl,[u-7,v+10],[u-11,v+2]];
  const floor:Quad=[move(tl,1,1),move(tr,-1,1),move(br,-2,-1),move(bl,2,-1)];
  texture(ctx,image,rollers,floor,.55);
  face(ctx,left,'#765244');texture(ctx,image,oxidized,left,.89);
  plate(ctx,image,tl,tr,.95,'#aa8a6b');plate(ctx,image,tl,bl,.95,'#997b60');
  return;
 }
 const panel:Quad=[bl,br,[u+2,v+11],[u-8,v+12]];
 face(ctx,panel,'#614b38');texture(ctx,image,oxidized,panel,.88);
 plate(ctx,image,bl,br,1,'#8c6b50');
 plate(ctx,image,bl,panel[3],.72,'#4a382c');
 plate(ctx,image,panel[3],panel[2],.6,'#3e2e26');
 // Reuse the existing painted motor, casing and cable. The only moving
 // roller here belongs to the belt's slats on its outgoing right side.
 if(image){
  const p=yardPoint(u+4,v+3);
  ctx.drawImage(image,404,68,127,141,p.x,p.y,10.9*U,11.8*U);
 }
 for(const p of [move(bl,2,1),move(br,-1.5,1.2),panel[2],panel[3]]){
  ring(ctx,p,.8,.8,'#3a2b25');ring(ctx,move(p,0,-.22),.44,.48,'#a38c71');
 }
}

function furnaceFeed(ctx:CanvasRenderingContext2D,image:HTMLImageElement|undefined,mouth:HTMLImageElement|undefined,front:boolean){
 const [u,v]=oreConveyorDischarge;
 if(mouth){
  // Its painted mouth faces down the incoming ramp, while its back is inset
  // into the foundry apron. The front lip covers ore disappearing inside.
  const p=yardPoint(u-10,v-16),w=18*U,h=22*U;
  if(!front)ctx.drawImage(mouth,p.x,p.y,w,h);
  else{
   ctx.save();trace(ctx,[[u-10,v-16],[u+8,v-16],[u+8,v-4],[u-10,v-4]]);ctx.clip();
   ctx.drawImage(mouth,p.x,p.y,w,h);ctx.restore();
  }
  return;
 }
 const a:Pin=[u+3,v-8],b:Pin=[u+5,v+2],c:Pin=[u-8,v+2],d:Pin=[u-14,v-7];
 if(!front){
  const floor:Quad=[a,b,c,d];face(ctx,floor,'#2f2822');
  texture(ctx,image,rollers,floor,.72);
  // Raised lip follows the old foundry apron instead of paving a platform.
  const far:Quad=[move(a,-1,-5),move(d,0,-4),d,a];
  face(ctx,far,'#3b2d24');texture(ctx,image,steel,far,.84);
  return;
 }
 const frontRim:Quad=[b,c,move(c,0,4),move(b,0,4)];
 face(ctx,frontRim,'#47372a');texture(ctx,image,oxidized,frontRim,.88);
 const brow:Quad=[[u-14,v-14],[u-8,v-13],[u-8,v-2],[u-14,v-3]];
 face(ctx,brow,'#362c24');texture(ctx,image,steel,brow,.90);
 plate(ctx,image,b,c,.6,'#896b52',rim);
}
export function yardOreConveyorDrawables(ctx:CanvasRenderingContext2D,images:ImageMap,view:YardBox,
 shift:YardWorksPose,seconds:number,reducedMotion=false):Draw[]{
 if(!yardOverlaps(view,bounds))return [];
 const pose=yardOreConveyorAt(shift,reducedMotion),conveyor=images[key],ore=images[oreKey];
 const intake=images[intakeKey],slats=images[slatsKey],trestle=images[trestleKey],mouth=images[mouthKey];
 const broad=((view as YardBox&{scale?:number}).scale??1)*U<1.8;
 // The belt physically keeps the same slat under the motor when stopped;
 // its UV phase advances through successive batches, rather than jumping.
 const rounds=reducedMotion?0:Math.floor(((Number.isFinite(seconds)?seconds:0)+yardWorksPhaseOffsetSeconds)/yardWorksCadenceSeconds);
 const runningSurface=pose.travel+rounds*(oreConveyorLength+15);
 const drawings:Draw[]=[];
 const add=(region:YardBox,depth:number,draw:()=>void)=>{
  if(yardOverlaps(view,region))drawings.push({bounds:region,y:yardPoint(0,depth).y,draw});
 };
 add(bounds,490,()=>underFrame(ctx,conveyor,trestle));
 const beltDepth=550,hopperDepth=mineLiftDepth+.15;
 // Top run sits on taller trestles above the separate low roof. The
 // molded steel feet still sort normally underneath both decks.
 add(bounds,beltDepth,()=>beltTop(ctx,conveyor,slats,runningSurface,broad));
 add(box(708,457,43,40),hopperDepth,()=>hopper(ctx,conveyor,intake,false));
 add(outputFeed,beltDepth+.1,()=>furnaceFeed(ctx,conveyor,mouth,false));
 if(pose.ore&&ore){
  const material=pose.ore;
  const [x,y]=material.pin,p=yardPoint(x,y);
  const w=14.9*material.scale*U,h=10.2*material.scale*U;
  add(box(x-8,y-11,16,14),material.stage==='fall'?hopperDepth+.1:beltDepth+.2,()=> {
   ctx.save();
   if(material.stage==='feed'){
    // Behind this fixed steel threshold the sprite is actually occluded.
    trace(ctx,[[827,355],[849,355],[851,386],[827,386]]);ctx.clip();
   }
   if(material.stage!=='fall')ring(ctx,[x,y-.8],4,.82,'#1c171384');
   // Bottom of the pile equals its current slat surface/contact point.
   ctx.drawImage(ore,p.x-w/2,p.y-h,w,h);
   ctx.restore();
  });
 }
 add(box(708,457,43,40),hopperDepth+.2,()=>hopper(ctx,conveyor,intake,true));
 add(outputFeed,beltDepth+.3,()=>furnaceFeed(ctx,conveyor,mouth,true));
 return drawings;
}
