import {yardPoint,yardUnit} from './depot-space';
import {yardRailCycleSeconds,yardRailOperationAt} from './robot-yard-rail-operations';
import {yardWorksCadenceSeconds,yardWorksPhaseOffsetSeconds} from './robot-yard-works-cycle';
import {yardOverlaps,type YardBox} from './yard-shell-art';

type Point={x:number;y:number};
const loadMoment=1.2;
const deliveryEpoch=95-yardWorksPhaseOffsetSeconds;
const delivered=(seconds:number)=>Math.floor((seconds-deliveryEpoch)/yardWorksCadenceSeconds);
export const worksFreightStaging=yardPoint(972,639);
const U=yardUnit;
const left=yardPoint(875,615);
const right=yardPoint(1550,1217);
const zone={...left,width:right.x-left.x,height:right.y-left.y};
const outletReceiver=yardPoint(1511,1174);
export const yardWorksPlateFreightKey='robot-yard:works-plates';
const clamp=(v:number)=>Math.min(1,Math.max(0,v));
const ease=(a:number,b:number,t:number)=>{const v=clamp((t-a)/(b-a));return v*v*(3-2*v)};
const mix=(a:Point,b:Point,t:number):Point=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});

export function yardWorksFreightAt(seconds:number,reducedMotion=false){
 seconds=reducedMotion?0:seconds;
 const rail=yardRailOperationAt(seconds);
 const tangent=rail.wagon;
 const car={
  x:rail.cargoAnchor.x+tangent.tx*22*U,
  y:rail.cargoAnchor.y+tangent.ty*22*U-2*U,
 };
 const start=Math.floor(seconds/yardRailCycleSeconds)*yardRailCycleSeconds;
 const t=seconds-start;
 const accepted=delivered(start+loadMoment),previous=delivered(start-yardRailCycleSeconds+loadMoment);
 const queued=delivered(seconds)>(t<loadMoment?previous:accepted);
 let owner:'handoff'|'wagon'|'unload'|'none'='none';
 let at=car,depth=rail.cargoDepth+U,opacity=1;
 if(!reducedMotion&&accepted>previous&&t>=loadMoment&&t<38){
  if(t<8.2){
   owner='handoff';
   const trolley=yardPoint(954,662);
   at=t<5?mix(worksFreightStaging,trolley,ease(loadMoment,5,t)):mix(trolley,car,ease(5,8.2,t));
   depth=at.y+(t<5?6:4)*U;
  }else if(t<35.4)owner='wagon';
  else{
   owner='unload';
   at=mix(car,outletReceiver,ease(35.4,38,t));depth=at.y+5*U;
   opacity=1-ease(37.55,38,t); // covered lip of exterior receiver
  }
 }
 return {queued,owner,at,depth,opacity,cart:owner==='handoff'&&t>=loadMoment&&t<4.8};
}
export function yardWorksFreightVisible(view:YardBox){return yardOverlaps(view,zone,125)}
type Images=Record<string,HTMLImageElement>;
export function yardWorksFreightDrawables(ctx:CanvasRenderingContext2D,images:Images,view:YardBox,seconds:number,reducedMotion:boolean){
 const plate=images[yardWorksPlateFreightKey];
 if(!plate||!yardWorksFreightVisible(view))return [];
 const pose=yardWorksFreightAt(seconds,reducedMotion);
 const draws:{y:number;bounds:YardBox;draw:()=>void}[]=[];
 function add(p:Point,y:number,opacity=1,cart=false){
  const bounds={x:p.x-11*U,y:p.y-10*U,width:22*U,height:22*U};
  if(!yardOverlaps(view,bounds))return;
  draws.push({y,bounds,draw:()=>{
   if(cart){
    const tray=images['robot-yard:factory-handcart'];
    if(tray)ctx.drawImage(tray,p.x-10*U,p.y-4*U,20*U,15*U);
   }
   ctx.save();ctx.globalAlpha*=opacity;ctx.drawImage(plate,p.x-6*U,p.y-6*U,12*U,10*U);ctx.restore();
  }});
 }
 if(pose.queued)add(worksFreightStaging,worksFreightStaging.y+11*U);
 if(pose.owner!=='none')add(pose.at,pose.depth,pose.opacity,pose.cart);
 return draws;
}
