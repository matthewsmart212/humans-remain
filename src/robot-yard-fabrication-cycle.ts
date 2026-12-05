import {yardPoint,yardUnit} from './depot-space';
import {yardRailCycleSeconds} from './robot-yard-rail-operations';
import type {Direction} from './survival-engine';
import type {YardResident} from './yard-residents';

type Vec={x:number;y:number};
type Phase='idle'|'feed'|'weld'|'load-cart'|'haul'|'deposit'|'reset';
export type FactoryCargo={x:number;y:number;floor:Vec;lift:number;depth:number;owner:'jig'|'cart'|'cradle';clipX?:number};
export type FactoryCart={x:number;y:number;heading:Vec;direction:Direction;moving:boolean;distance:number;deckY:number;depth:number};

export const factoryWeldPoint=yardPoint(805,743);
export const factoryCradlePoint=yardPoint(889,718);
export const factoryCartSurvey=[
 [812,759],[828,759],[861,750],[884,731],
] as const;
const route=factoryCartSurvey.map(([u,v])=>yardPoint(u,v));
const weldFoot=yardPoint(785,753);
const latheFeed=yardPoint(772,724),latheLipX=yardPoint(789,724).x;
const epsilon=1e-5;
const jigHeight=5*yardUnit,deckHeight=7*yardUnit,saddleHeight=4*yardUnit;
// The supported part is drawn above the jig rim and below the near welder.
const jigDepth=6.25;
const releaseTime=53,reverseAt=54,reverseReady=55.4,returnHome=62.2,homeTurnDone=63.6,leaveEmptyCart=65.0;
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const at=(a:Vec,b:Vec,t:number):Vec=>({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)});
const bound=(t:number)=>Math.max(0,Math.min(1,t));
const flat=(x:number,a:number,b:number)=>bound((x-a)/(b-a));
const eased=(x:number,a:number,b:number)=>{const t=flat(x,a,b);return t*t*(3-2*t)};
const distance=(a:Vec,b:Vec)=>Math.hypot(b.x-a.x,b.y-a.y);
const normal=(a:Vec)=>{const h=Math.hypot(a.x,a.y)||1;return {x:a.x/h,y:a.y/h}};
const relative=(a:Vec,b:Vec)=>({x:a.x-b.x,y:a.y-b.y});
const angle=(p:Vec)=>Math.atan2(p.y,p.x);
const directionNames:Direction[]=['right','down-right','down','down-left','left','up-left','up','up-right'];
const toward=(p:Vec):Direction=>directionNames[(Math.round(angle(p)/(Math.PI/4))+8)%8];

function pointOnRoute(i:number,t:number){
 const a=route[Math.max(0,i-1)],b=route[i],c=route[i+1],d=route[Math.min(route.length-1,i+2)];
 const cubic=(a:number,b:number,c:number,d:number)=>.5*((2*b)+(-a+c)*t+
  (2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t);
 return {x:cubic(a.x,b.x,c.x,d.x),y:cubic(a.y,b.y,c.y,d.y)};
}
const samples:{p:Vec;distance:number}[]=[{p:route[0],distance:0}];
for(let i=0;i<route.length-1;i++)for(let j=1;j<=24;j++){
 const p=pointOnRoute(i,j/24),last=samples[samples.length-1];
 samples.push({p,distance:last.distance+distance(last.p,p)});
}
const totalDistance=samples[samples.length-1].distance;

function routeAt(travel:number){
 const target=bound(travel)*totalDistance;
 let low=1,high=samples.length-1;
 while(low<high){const mid=(low+high)>>1;if(samples[mid].distance<target)low=mid+1;else high=mid}
 const a=samples[low-1],b=samples[low];
 const p=at(a.p,b.p,(target-a.distance)/(b.distance-a.distance||1));
 const h=normal(relative(samples[Math.min(low+1,samples.length-1)].p,samples[Math.max(low-2,0)].p));
 return {p,h,distance:target};
}
const headingAt=(h:Vec,delta:number)=>({x:Math.cos(angle(h)+delta),y:Math.sin(angle(h)+delta)});
const handleFoot=(p:Vec,h:Vec)=>({x:p.x-h.x*15*yardUnit,y:p.y-h.y*15*yardUnit+2.1*yardUnit});
const home=routeAt(0);
const walkToHandle=distance(weldFoot,handleFoot(home.p,home.h));

function freight(floor:Vec,lift:number,depth:number,owner:FactoryCargo['owner']):FactoryCargo{
 return {x:floor.x,y:floor.y-lift,floor,lift,depth,owner};
}

/**
 * The worker, loaded trolley and serialised visual part share the rail clock.
 * At 58, ownership changes from this scene to the hoist, not the coordinates.
 * The empty trolley and worker are still in motion over the cycle boundary.
 */
let cachedFactorySec=NaN,cachedFactoryReduced=false;
let cachedFactoryShift:{phase:Phase;cycleTime:number;cargo:FactoryCargo|undefined;cart:FactoryCart;porter:YardResident;weldStrength:number};

export function factoryShiftAt(seconds:number,reducedMotion=false){
 if(seconds===cachedFactorySec&&reducedMotion===cachedFactoryReduced)return cachedFactoryShift;
 const valid=Number.isFinite(seconds)?seconds:0;
 const cycleTime=reducedMotion?0:((valid%yardRailCycleSeconds)+yardRailCycleSeconds)%yardRailCycleSeconds;
 const returnTime=cycleTime<leaveEmptyCart-yardRailCycleSeconds?cycleTime+yardRailCycleSeconds:cycleTime;
 const reset=returnTime>=releaseTime&&returnTime<leaveEmptyCart&&!reducedMotion;
 let leg=0,turn=0,cartMoving=false,cartDistance=0;
 const approach=eased(cycleTime,44.08,45);
 let footDistance=approach*walkToHandle;
 if(cycleTime>=45&&cycleTime<releaseTime){
  leg=eased(cycleTime,45,51);cartMoving=cycleTime<51;
  cartDistance=leg*totalDistance;footDistance=walkToHandle+cartDistance;
 }else if(reset){
  leg=1-eased(returnTime,reverseReady,returnHome);
  // Pivot the empty trolley in place; both the hauler and handle follow the same arc.
  const turnOut=eased(returnTime,reverseAt,reverseReady),turnIn=eased(returnTime,returnHome,homeTurnDone);
  turn=Math.PI*(turnIn-turnOut);
  cartMoving=returnTime>=reverseReady&&returnTime<returnHome;
  cartDistance=(2-leg)*totalDistance;
  footDistance=walkToHandle+cartDistance+15*yardUnit*Math.PI*(turnOut+turnIn)+
   eased(returnTime,homeTurnDone,leaveEmptyCart)*walkToHandle;
 }
 const cartPose=routeAt(leg),heading=headingAt(cartPose.h,turn);
 const p=cartPose.p;
 const cart:FactoryCart={...p,heading,direction:toward(heading),moving:cartMoving,distance:cartDistance,
  deckY:p.y-deckHeight,depth:p.y+2*yardUnit};

 const hand=handleFoot(p,heading);
 const walkBack=reset?eased(returnTime,homeTurnDone,leaveEmptyCart):0;
 let worker=reset?at(hand,weldFoot,walkBack):cycleTime>=45&&cycleTime<releaseTime?hand:at(weldFoot,hand,approach);
 const approaching=approach>epsilon&&approach<1-epsilon;
 const turning=reset&&(returnTime>reverseAt&&returnTime<reverseReady||returnTime>returnHome&&returnTime<homeTurnDone);
 const walkingBack=walkBack>epsilon&&walkBack<1-epsilon;
 const porterMoving=cartMoving||approaching||turning||walkingBack;
 const feeding=cycleTime>=38&&cycleTime<40;
 const workerHeading=approaching?relative(hand,weldFoot):walkingBack?relative(weldFoot,hand):
  cycleTime>=45&&cycleTime<releaseTime||reset&&walkBack===0?heading:relative(feeding?latheFeed:factoryWeldPoint,worker);
 // A reduced-motion view has no advancing machinery and no duplicated part.
 if(reducedMotion)worker=weldFoot;
 const phase:Phase=cycleTime<38?(reset?'reset':'idle'):cycleTime<40?'feed':cycleTime<44?'weld':
  cycleTime<45?'load-cart':cycleTime<51?'haul':cycleTime<53?'deposit':'reset';
 const work=phase==='feed'||phase==='weld'||phase==='load-cart'||phase==='deposit';
 const porter:YardResident={...worker,id:'fabrication-hauler',kind:'scrap-walker',direction:toward(workerHeading),
  moving:porterMoving,walkDistance:footDistance,next:0,
  activity:porterMoving?'walk':work?'work':'inspect',activityTime:Math.max(0,cycleTime-(phase==='feed'?38:phase==='weld'?40:phase==='load-cart'?44:51)),remaining:0,
  duty:work?'controls':'lookout'};
 let cargo:FactoryCargo|undefined;
 if(feeding){
  // Fabrication begins below the fixed shed lip. The renderer exposes the part
  // only as its occupied world rectangle moves past the lip, never by opacity.
  const feed=eased(cycleTime,38,40),floor=at(latheFeed,factoryWeldPoint,feed);
  cargo={...freight(floor,jigHeight,floor.y+jigDepth*yardUnit,'jig'),clipX:latheLipX};
 }else if(cycleTime>=40&&cycleTime<44.2){
  cargo=freight(factoryWeldPoint,jigHeight,factoryWeldPoint.y+jigDepth*yardUnit,'jig');
 }else if(cycleTime>=44.2&&cycleTime<45){
  const loading=eased(cycleTime,44.2,45),floor=at(factoryWeldPoint,p,loading);
  const lift=mix(jigHeight,deckHeight,loading)+Math.sin(Math.PI*loading)*4*yardUnit;
  cargo=freight(floor,lift,floor.y+mix(jigDepth,2.7,loading)*yardUnit,'cart');
 }else if(cycleTime>=45&&cycleTime<51){
  cargo=freight(p,deckHeight,p.y+2.7*yardUnit,'cart');
 }else if(cycleTime>=51&&cycleTime<releaseTime){
  const depositing=eased(cycleTime,51.15,releaseTime),floor=at(p,factoryCradlePoint,depositing);
  cargo=freight(floor,mix(deckHeight,saddleHeight,depositing),floor.y+mix(2.7,3,depositing)*yardUnit,'cart');
 }else if(cycleTime>=releaseTime){
  cargo=freight(factoryCradlePoint,saddleHeight,factoryCradlePoint.y+3*yardUnit,'cradle');
 }
 const weldEnvelope=eased(cycleTime,40.12,40.58)*(1-eased(cycleTime,43.5,43.98));
 const weldStrength=reducedMotion?0:weldEnvelope*(.62+.23*Math.sin(cycleTime*39)+.15*Math.sin(cycleTime*63));
 cachedFactorySec=seconds;cachedFactoryReduced=reducedMotion;
 return cachedFactoryShift={phase,cycleTime,cargo,cart,porter,weldStrength};
}
