import {yardPoint,yardUnit as U} from './depot-space';
import {lowerActuatorTool,lowerPlateTool} from './robot-yard-reference';
import {yardDownhillReceivePins,yardDownhillReleaseAge,type YardDownhillProduct} from './robot-yard-downhill-line';
import {yardWorksCadenceSeconds} from './robot-yard-works-cycle';
import {walkerFistOffset} from './walker-sprites';
import type {Direction} from './survival-engine';
import type {YardResident} from './yard-residents';

type Pin=readonly [number,number];
export const yardPickupCrewIds={
 plates:'works-cast-plate-porter',
 actuator:'works-cast-actuator-porter',
} as const;
export const yardPickupCrewKinds=['plates','actuator'] as const;
export const yardPickupCrewFacing={plates:'up-left',actuator:'left'} as const;
const atTool=(p:Pin):Pin=>[p[0]-1,p[1]+17];
const reach=(kind:YardDownhillProduct):Pin=>{
 const p=yardDownhillReceivePins[kind],f=walkerFistOffset(yardPickupCrewFacing[kind],5);
 return [p[0]-f.x/U,p[1]-f.y/U];
};
export const yardPickupCrewRoutes={
 plates:{
  inbound:[reach('plates'),[819,563],[819,569],[838,571],[846,607],[780,613],atTool(lowerPlateTool)] as readonly Pin[],
  outbound:[atTool(lowerPlateTool),[788,613],[864,614],[925,603],[978,588],[991,579]] as readonly Pin[],
  approach:[[807,575],[813,568],[814,561],reach('plates')] as readonly Pin[],
  return:[[991,579],[975,590],[928,595],[867,600],[857,600],[846,578],[831,572],[807,575]] as readonly Pin[],
  approachAt:41.4,workUntil:67,returnAt:67.8,homeAt:86.2,
 },
 actuator:{
  inbound:[reach('actuator'),[852,548],[853,599],[830,611],atTool(lowerActuatorTool)] as readonly Pin[],
  outbound:[atTool(lowerActuatorTool),[848,625],[921,620],[970,617],[1004,585],[1005,579]] as readonly Pin[],
  approach:[[847,545],[843,547],[838,549],reach('actuator')] as readonly Pin[],
  return:[[1005,579],[1007,594],[988,623],[921,635],[871,634],[861,605],[854,565],[852,551],[847,545]] as readonly Pin[],
  approachAt:44.4,workUntil:74,returnAt:73.4,homeAt:90.4,
 },
} as const;

const span=(a:Pin,b:Pin)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const length=(route:readonly Pin[])=>route.slice(1).reduce((sum,p,i)=>sum+span(route[i],p),0)*U;
const face:Direction[]=['right','down-right','down','down-left','left','up-left','up','up-right'];
function lookup(route:readonly Pin[],p:number){
 const lengths=route.slice(1).map((b,i)=>span(route[i],b));
 const total=lengths.reduce((sum,n)=>sum+n,0);
 const distance=total*p;
 let i=0,remain=distance;
 while(i<lengths.length-1&&remain>lengths[i])remain-=lengths[i++];
 const a=route[i],b=route[i+1],x=b[0]-a[0],y=b[1]-a[1],t=remain/(lengths[i]||1);
 return {pin:[a[0]+t*x,a[1]+t*y] as Pin,heading:face[(Math.round(Math.atan2(y,x)/(Math.PI/4))+8)%8],distance:distance*U};
}
function travel(t:number,a:number,b:number){
 const x=Math.max(0,Math.min(1,(t-a)/(b-a))),edge=.115;
 return x<edge?x*x/(2*edge*(1-edge)):x>1-edge?1-(1-x)**2/(2*edge*(1-edge)):(x-edge/2)/(1-edge);
}

export const yardPickupCrewDistance=(kind:YardDownhillProduct,carrying:'raw'|'finished')=>{
 const d=yardPickupCrewRoutes[kind];
 return length(d.approach)+(carrying==='finished'?length(d.inbound):0);
};

/** Position for each persistent worker whenever neither of their two carrying
 * tasks is active. Cargo sampling replaces this pose, never creates a crew. */
export function yardPickupCrewIdleAt(kind:YardDownhillProduct,localAge:number,reduced=false):YardResident {
 const d=yardPickupCrewRoutes[kind],entry=yardDownhillReleaseAge[kind],t=reduced?25:localAge;
 const age=t<d.homeAt-yardWorksCadenceSeconds?t+yardWorksCadenceSeconds:t;
 const toolAge=(d.workUntil-entry);
 const delivered=entry+.262*toolAge,leavesTool=entry+.447*toolAge;
 const deliveredOutput=entry+.94*toolAge;
 let feet:Pin=d.approach[0],heading:Direction='down',moving=false,walkDistance=0;
 let activity:YardResident['activity']='inspect',duty:YardResident['duty']='lookout',activityTime=0;
 if(age>=d.approachAt&&age<entry-.4){
  const walk=lookup(d.approach,travel(age,d.approachAt,entry-.4));
  feet=walk.pin;heading=walk.heading;moving=true;walkDistance=walk.distance;
 }else if(age>=entry-.4&&age<=entry){
  feet=d.inbound[0];heading=yardPickupCrewFacing[kind];walkDistance=length(d.approach);
  // Plant the feet, lift the gauntlet and settle it on the registered billet.
  activity='work';duty='controls';activityTime=.48+.38*((age-entry+.4)/.4);
 }else if(age>=delivered&&age<=leavesTool){
  feet=d.inbound[d.inbound.length-1];heading='up';walkDistance=yardPickupCrewDistance(kind,'finished');
  activity='inspect';duty='diagnose';activityTime=age-delivered;
 }else if(age>=deliveredOutput&&age<d.returnAt){
  feet=d.outbound[d.outbound.length-1];heading='up';walkDistance=yardPickupCrewDistance(kind,'finished')+length(d.outbound);
  if(d.returnAt-age>1){duty='verify';activityTime=age-deliveredOutput}
 }else if(age>=d.returnAt&&age<d.homeAt){
  const walk=lookup(d.return,travel(age,d.returnAt,d.homeAt));
  feet=walk.pin;heading=walk.heading;moving=true;
  walkDistance=yardPickupCrewDistance(kind,'finished')+length(d.outbound)+walk.distance;
 }
 if(moving)activity='walk';
 return {...yardPoint(...feet),id:yardPickupCrewIds[kind],kind:'scrap-walker',direction:heading,
  moving,walkDistance,next:0,activity,activityTime,remaining:0,duty};
}
