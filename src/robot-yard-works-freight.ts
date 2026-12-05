import {yardPoint,yardUnit} from './depot-space';
import {yardRailCycleSeconds,yardRailOperationAt} from './robot-yard-rail-operations';
import {yardWorksCadenceSeconds,yardWorksPhaseOffsetSeconds} from './robot-yard-works-cycle';
import {yardOverlaps,type YardBox} from './yard-shell-art';
import {drawYardWorksHauler,type YardWorksHaul} from './robot-yard-works-haul';
import {residentDrawables,residentImageSources,yardResidentCarryKey,yardResidentCarryUrl} from './yard-resident-art';
import {walkerFistOffset} from './walker-sprites';
import type {YardResident} from './yard-residents';
import type {Direction} from './survival-engine';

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

type Pin=readonly [number,number];
const prepare=yardPoint(979,656);
const surveyOrigin=yardPoint(0,0);
const loadZone={...yardPoint(889,604),width:128*U,height:148*U};
export const yardWorksLoaderSources={yardResidentWalker:residentImageSources.yardResidentWalker,[yardResidentCarryKey]:yardResidentCarryUrl};
export const yardWorksLoaderVisible=(view:YardBox)=>yardOverlaps(view,loadZone,140);
const fist=(direction:Direction)=>walkerFistOffset(direction,5);
const up=fist('up-left'),side=fist('down-left');
const add=(a:Point,b:Point):Point=>({x:a.x+b.x,y:a.y+b.y});
const screenPin=(p:Point):Pin=>[(p.x-surveyOrigin.x)/U,(p.y-surveyOrigin.y)/U];
function footpath(points:readonly Point[],progress:number){
 const segments=points.slice(1).map((b,i)=>Math.hypot(b.x-points[i].x,b.y-points[i].y));
 const span=segments.reduce((a,b)=>a+b,0);
 const travelled=span*progress;
 let left=travelled,i=0;
 while(i<segments.length-1&&left>segments[i])left-=segments[i++];
 return {step:mix(points[i],points[i+1],left/(segments[i]||1)),travelled};
}
export function worksLoaderAt(time:number,car:Point,active:boolean) {
 // The planted face-up Walker's painted contact knuckle sets the station:
 // the hand lands exactly to the right of the deck-supported plate.
 const platform=add(car,{x:2.10*U,y:1.1*U});
 const send={x:platform.x-up.x,y:platform.y-up.y};
 const route=[prepare,yardPoint(960,666),yardPoint(949,688),send];
 const back=[send,yardPoint(954,698),yardPoint(967,677),prepare];
 const walking=active&&time>2.36&&time<6.78;
 const returning=active&&time>8.9&&time<12.65;
 const motion=walking?footpath(route,ease(2.36,6.78,time)):returning?footpath(back,ease(8.9,12.65,time)):undefined;
 const foot=motion?.step??(active&&time>=6.78&&time<=8.9?send:prepare);
 const pivot=active?ease(1.75,2.39,time)*(1-ease(6.82,7.55,time)):0;
 const paintHeading:Direction=returning?'up-right':pivot>.49?'down-left':'up-left';
 const gripping=active&&time>=loadMoment&&time<8.2;
 const walker:YardResident={...foot,id:'works-rail-freight-loader',kind:'scrap-walker',
  direction:paintHeading,moving:walking||returning,walkDistance:motion?.travelled??0,next:0,
  activity:walking||returning?'walk':gripping?'work':'inspect',activityTime:.86,remaining:0,duty:gripping?'controls':'lookout'};
 const smoothed=add(foot,mix(up,side,pivot));
 const inHand=add(smoothed,{x:-2.10*U,y:-1.1*U});
 const take=ease(loadMoment,1.75,time),seat=ease(7.6,8.2,time);
 const part=mix(mix(worksFreightStaging,inHand,take),car,seat);
 const actualKnuckle=add(foot,fist(paintHeading));
 const handHold=add(part,{x:2.10*U,y:1.1*U});
 const grip:YardWorksHaul={cargo:screenPin(part),foot:screenPin(foot),contact:screenPin(handHold),fist:screenPin(actualKnuckle),
  heading:[-1,0],walker,mode:'carry',engagement:.95,
  // Preserve the common grip registration through the turn and unload.
  handle:screenPin(handHold)};
 return {worker:walker,hold:handHold,gripping,grip,part};
}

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
 const stationRail=yardRailOperationAt(start+loadMoment),stationTangent=stationRail.wagon;
 const station={x:stationRail.cargoAnchor.x+stationTangent.tx*22*U,y:stationRail.cargoAnchor.y+stationTangent.ty*22*U-2*U};
 const loader=worksLoaderAt(t,station,!reducedMotion&&accepted>previous);
 let owner:'handoff'|'wagon'|'unload'|'none'='none';
 let at=car,depth=rail.cargoDepth+U,opacity=1;
 if(!reducedMotion&&accepted>previous&&t>=loadMoment&&t<38){
  if(t<8.2){
   owner='handoff';
   at=loader.part;
   const deck=ease(7.6,8.2,t);
   depth=(loader.worker.y+.15*U)*(1-deck)+(rail.cargoDepth+U)*deck;
  }else if(t<35.4)owner='wagon';
  else{
   owner='unload';
   at=mix(car,outletReceiver,ease(35.4,38,t));depth=at.y+5*U;
   opacity=1-ease(37.55,38,t); // covered lip of exterior receiver
  }
 }
 return {queued,owner,at,depth,opacity,loader};
}
export function yardWorksFreightVisible(view:YardBox){return yardOverlaps(view,zone,125)}
type Images=Record<string,HTMLImageElement>;
export function yardWorksFreightDrawables(ctx:CanvasRenderingContext2D,images:Images,view:YardBox,seconds:number,reducedMotion:boolean){
 const plate=images[yardWorksPlateFreightKey];
 if(!yardWorksFreightVisible(view))return [];
 const pose=yardWorksFreightAt(seconds,reducedMotion);
 const draws:{y:number;bounds:YardBox;draw:()=>void}[]=[];
 function add(p:Point,y:number,opacity=1){
  if(!plate)return;
  const bounds={x:p.x-11*U,y:p.y-10*U,width:22*U,height:22*U};
  if(!yardOverlaps(view,bounds))return;
  draws.push({y,bounds,draw:()=>{
   ctx.save();ctx.globalAlpha*=opacity;ctx.drawImage(plate,p.x-6*U,p.y-9*U,12*U,9*U);ctx.restore();
  }});
 }
 if(pose.queued)add(worksFreightStaging,worksFreightStaging.y+11*U);
 if(pose.owner!=='none')add(pose.at,pose.depth,pose.opacity);
 if(yardWorksLoaderVisible(view)){
  if(pose.loader.gripping)draws.push(...drawYardWorksHauler(ctx,images,view,pose.loader.grip,reducedMotion));
  else draws.push(...residentDrawables(ctx,images,[pose.loader.worker],view,reducedMotion));
 }
 return draws;
}
