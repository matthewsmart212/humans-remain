import {yardPoint,yardUnit} from './depot-space';
import {yardIngotCastPins,yardIngotCastRelease} from './robot-yard-ingot-casting';
import {refBounds,refPin,referenceFoundry} from './robot-yard-reference';

export type YardDownhillProduct='plates'|'actuator';
type Pin=readonly [number,number];
type Owner='casting'|'ejector'|'belt'|'table-slide'|'table'|'worker';
export type YardDownhillIngotPose={
 pin:Pin;world:{x:number;y:number};owner:Owner;visible:boolean;material:'ingot';heat:0;
 beltDistance:number|null;depth:number;
};

// Trace the guide lips directly in works-ingot-down-frame.webp pixel space.
export const yardDownhillFrameBounds=refBounds(654.78,187.02,974.61,570.68);
const framePin=(x:number,y:number):Pin=>[
 yardDownhillFrameBounds.x+yardDownhillFrameBounds.width*x/465,
 yardDownhillFrameBounds.y+yardDownhillFrameBounds.height*y/558,
];
const mid=(a:Pin,b:Pin):Pin=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
const rows=[
 [421,21,454,32],  // start of the upper drum wrap
 [398,31,457,47],  // level transfer point
 [380,54,438,76],
 [355,88,412,108],
 [325,124,382,148],
 [293,166,352,188],
 [260,203,320,229],
 [217,249,284,276],
 [175,293,241,320],
 [125,344,196,362],
 [76,390,147,406],
 [38,424,108,438],
 [23,445,89,452],  // last flat slat above the receiving guide
 [23,453,82,463],
 [25,462,76,472], // belt folds behind the lower end cap
] as const;
const boarding=1,offloading=rows.length-1;
let cumulative=0;
export const yardDownhillStations=rows.map(([fx,fy,nx,ny],i)=>{
 const far=framePin(fx,fy),near=framePin(nx,ny),center=mid(far,near);
 if(i){
  const [px,py,qx,qy]=rows[i-1];
  const previous=mid(framePin(px,py),framePin(qx,qy));
  cumulative+=Math.hypot(center[0]-previous[0],center[1]-previous[1]);
 }
 return {far,near,center,distance:cumulative};
});
const head=yardDownhillStations[boarding],tail=yardDownhillStations[offloading];
export const yardDownhillDeck={headFar:head.far,headNear:head.near,tailFar:tail.far,tailNear:tail.near} as const;
export const yardDownhillTopPin=head.center;
export const yardDownhillBottomPin=tail.center;
export const yardDownhillBoardDistance=head.distance;
export const yardDownhillTablePin=refPin(669.92,518.44);
export const yardDownhillReceivePins={
 plates:refPin(662,520),
 actuator:refPin(683,520),
} as const;
export const yardDownhillReleaseAge={plates:45,actuator:46.9} as const;
const timings={
 plates:{eject:31.3,board:35,beltExit:42.5,buffer:43.85,index:0},
 actuator:{eject:33.85,board:36.6,beltExit:44.1,buffer:45.7,index:1},
} as const;

const low=yardDownhillBottomPin,high=yardDownhillTopPin;
export const yardDownhillBeltLength=tail.distance-head.distance;
export const yardDownhillBeltSpeed=yardDownhillBeltLength/(timings.plates.beltExit-timings.plates.board);
export const yardDownhillSlatSpacing=13; // survey pixels, not time
export const yardDownhillBeltStartAge=34.65;
export const yardDownhillBeltStopAge=44.4;
export const yardDownhillShiftTravel=(yardDownhillBeltStopAge-yardDownhillBeltStartAge)*yardDownhillBeltSpeed;

const clamp=(x:number)=>Math.min(1,Math.max(0,x));
const interpolation=(age:number,a:number,b:number)=>clamp((age-a)/(b-a));
const at=(a:Pin,b:Pin,t:number):Pin=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const finite=(n:number)=>Number.isFinite(n)?n:0;
export function sampleYardDownhillRails(distance:number){
 const ends=yardDownhillStations;
 const d=Math.max(0,Math.min(ends[ends.length-1].distance,finite(distance)));
 const i=ends.findIndex((row,index)=>index>0&&d<=row.distance);
 const a=ends[i-1],b=ends[i],t=(d-a.distance)/(b.distance-a.distance);
 return {far:at(a.far,b.far,t),near:at(a.near,b.near,t),center:at(a.center,b.center,t),
  tangent:[(b.center[0]-a.center[0])/(b.distance-a.distance),(b.center[1]-a.center[1])/(b.distance-a.distance)] as Pin};
}
export function sampleYardDownhillBelt(distance:number){
 const along=Math.max(0,Math.min(yardDownhillBeltLength,finite(distance)));
 const {center:pin,tangent}=sampleYardDownhillRails(yardDownhillBoardDistance+along);
 return {pin,world:yardPoint(...pin),tangent,distance:along};
}

/** Slats move in survey-distance units at the very same speed as the solids.
 * Holding the visual belt in reduced-motion mode does not mutate ownership. */
export function yardDownhillBeltAt(age:number,reducedMotion=false){
 const t=finite(age);
 const travel=(reducedMotion?0:Math.min(yardDownhillBeltStopAge-yardDownhillBeltStartAge,
  Math.max(0,t-yardDownhillBeltStartAge)))*yardDownhillBeltSpeed;
 const phase=travel%yardDownhillSlatSpacing;
 return {
  active:!reducedMotion&&t>=yardDownhillBeltStartAge&&t<yardDownhillBeltStopAge,
  travelled:travel,phase,slatOffset:phase,spacing:yardDownhillSlatSpacing,
  speed:reducedMotion?0:yardDownhillBeltSpeed,sample:sampleYardDownhillBelt,
 };
}

export const yardDownhillFeedBends={plates:refPin(978,209.5),actuator:refPin(995,209.5)} as const;
export const yardDownhillForkPin=refPin(686,511);
const span=(a:Pin,b:Pin)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
function bend(a:Pin,middle:Pin,b:Pin,phase:number):Pin {
 // Interpolate both lengths instead of allocating an arbitrary duration to
 // the short final bend; this avoids an apparent speed jump at the docking lip.
 const first=span(a,middle);
 const second=span(middle,b);
 const d=clamp(phase)*(first+second);
 return d<=first?at(a,middle,d/first):at(middle,b,(d-first)/second);
}

/** Ages are local to one production batch. There is exactly one pictured
 * token per product: casting relinquishes it at 31, and this line relinquishes
 * it at its pickup age. Conveyor metal is solid and rendered without heat. */
export function yardDownhillIngotAt(kind:YardDownhillProduct,age:number):YardDownhillIngotPose{
 const t=finite(age),timing=timings[kind],cast=yardIngotCastPins[timing.index],
  receive=yardDownhillReceivePins[kind],takeAt=yardDownhillReleaseAge[kind];
 let owner:Owner,pin:Pin,beltDistance:number|null=null;
 if(t<yardIngotCastRelease){owner='casting';pin=cast}
 else if(t<timing.board){
  owner='ejector';
  const p=interpolation(t,timing.eject,timing.board);
  const bendAt=yardDownhillFeedBends[kind];
  const ratio=yardDownhillBeltSpeed*(timing.board-timing.eject)/(span(cast,bendAt)+span(bendAt,high));
  // Gentle acceleration only at the ejector. Its terminal speed equals
  // the belt speed, so motion carries onto the receiving slat naturally.
  pin=bend(cast,bendAt,high,p**ratio);
 }else if(t<timing.beltExit){
  owner='belt';beltDistance=(t-timing.board)*yardDownhillBeltSpeed;
  pin=sampleYardDownhillBelt(beltDistance).pin;
 }else if(t<timing.buffer){
  owner='table-slide';
  // After the shared belt's last slat, a side guide splits the selected
  // ingot into its own open pickup pocket.
  const bendAt=kind==='plates'?yardDownhillTablePin:yardDownhillForkPin;
  const ratio=yardDownhillBeltSpeed*(timing.buffer-timing.beltExit)/(span(low,bendAt)+span(bendAt,receive));
  const p=interpolation(t,timing.beltExit,timing.buffer);
  pin=bend(low,bendAt,receive,1-(1-p)**ratio);
 }else if(t<takeAt){owner='table';pin=receive}
 else {owner='worker';pin=receive}
 const depth=owner==='casting'||owner==='ejector'?Math.max(referenceFoundry.stageDepth,pin[1]+1.25):pin[1]+1.25;
 return {pin,world:yardPoint(...pin),owner,visible:owner!=='casting'&&owner!=='worker',material:'ingot',
  heat:0,beltDistance,depth};
}

/** For diagnostics and for the renderer when both tokens share the same belt. */
export function yardDownhillLineAt(age:number,reducedMotion=false){
 return {belt:yardDownhillBeltAt(age,reducedMotion),
  ingots:{plates:yardDownhillIngotAt('plates',age),actuator:yardDownhillIngotAt('actuator',age)}};
}

// Useful to native and art QA without requiring a canvas.
export const yardDownhillBeltWorldSpeed=yardDownhillBeltSpeed*yardUnit;
