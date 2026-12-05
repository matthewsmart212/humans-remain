import {furnaceU} from './robot-yard-reference';
import {yardPoint} from './depot-space';
import {yardWorksAt,yardWorksCadenceSeconds} from './robot-yard-works-cycle';
import {yardRailCycleSeconds,yardRailOperationAt} from './robot-yard-rail-operations';
import {robotYardRooms} from './robot-yard-rooms';
import type {Direction} from './survival-engine';
import type {YardResident} from './yard-residents';

type Point = {x:number;y:number};
type Activity = 'inspect'|'work';
type Duty = NonNullable<YardResident['duty']>;
type Mark = {position:Point;heading:Direction;activity:Activity;duty:Duty};
type Leg = {from:number;until:number;mark:Mark;to?:Mark;via?:readonly Point[]};
type Assignment = {
  id:string; kind:YardResident['kind']; circuit:readonly Leg[];
};

const max = (t:number)=>Math.max(0,Math.min(1,t));
const survey = ([u,v]:readonly [number,number])=>yardPoint(u,v);
const mark = (at:readonly [number,number], lookAt:readonly [number,number], duty:Duty='lookout', activity:Activity='inspect'):Mark=>{
 const position=survey(at),target=survey(lookAt);
 return {position,heading:direction(target.x-position.x,target.y-position.y),duty,activity};
};
const wait=(from:number,until:number,m:Mark):Leg=>({from,until,mark:m});
const go=(from:number,until:number,a:Mark,b:Mark,via:readonly (readonly [number,number])[]=[]):Leg=>
 ({from,until,mark:a,to:b,via:via.map(survey)});
const headings:Direction[]=['right','down-right','down','down-left','left','up-left','up','up-right'];
function direction(dx:number,dy:number):Direction{
 return headings[(Math.round(Math.atan2(dy,dx)/(Math.PI/4))+8)%8];
}
function distance(a:Point,b:Point){return Math.hypot(a.x-b.x,a.y-b.y)}
function poseOnPath(leg:Leg,progress:number){
 const path=[leg.mark.position,...(leg.via??[]),leg.to!.position];
 const legs=path.slice(1).map((p,i)=>distance(path[i],p));
 const total=legs.reduce((sum,span)=>sum+span,0);
 const walk=total*max(progress);
 let i=0,s=walk;
 while(i<legs.length-1&&s>legs[i])s-=legs[i++];
 const a=path[i],b=path[i+1],q=s/(legs[i]||1);
 return {x:a.x+(b.x-a.x)*q,y:a.y+(b.y-a.y)*q,direction:direction(b.x-a.x,b.y-a.y),walk,span:total};
}

// All positions are shoe contacts in the masonry survey, not sprite centers.
// These authored short trips stay off the cargo spine and public stair routes.
const foremanWait=mark([746,405],[714,434]);
const foremanArrival=mark([732,405],[712,434]);
const foremanInspect=mark([732,405],[715,431],'diagnose');
const foremanClear=mark([741,411],[719,435]);

const screenWait=mark([furnaceU(891),414],[furnaceU(869),400]);
const screenLever=mark([furnaceU(884),413],[furnaceU(873),402],'controls','work');
const screenVerify=mark([furnaceU(876),414],[furnaceU(870),402],'verify');
const screenCool=mark([furnaceU(883),416],[furnaceU(871),402]);

const plateBench=mark([1166,234],[1169,220],'diagnose');
const housingBench=mark([1178,234],[1177,220],'verify');
const qcStandby=mark([1189,234],[1179,220]);

// Stand south of the sorter plinth. Its transfer is near the (1190,514)
// return; the operator watches the near-side rollers rather than stepping
// under the chute or following the freight out into the public route.
const packingWait=mark([1031,566],[998,559]);
const sortingInspect=mark([1018,571],[999,565],'verify');
const packingCheck=mark([1034,584],[1005,563]);

const length=yardWorksCadenceSeconds;
const crew:readonly Assignment[]=[
 {id:'works-mine-foreman',kind:'skitter',circuit:[
  wait(0,4,foremanWait),go(4,6,foremanWait,foremanArrival),
  wait(6,11,foremanArrival),wait(11,15,foremanInspect),go(15,16.2,foremanInspect,foremanClear),
  wait(16.2,21,foremanClear),go(21,22.1,foremanClear,foremanWait),wait(22.1,length,foremanWait),
 ]},
 {id:'works-ore-screen-operator',kind:'scrap-walker',circuit:[
  wait(0,11,screenWait),go(11,12,screenWait,screenLever),wait(12,14.8,screenLever),
  go(14.8,15.8,screenLever,screenVerify),wait(15.8,19,screenVerify),
  go(19,20,screenVerify,screenCool),wait(20,22,screenCool),go(22,23.2,screenCool,screenWait),
  wait(23.2,length,screenWait),
 ]},
 {id:'works-quality-inspector',kind:'skitter',circuit:[
  wait(0,1,plateBench),go(1,3.6,plateBench,housingBench),
  wait(3.6,4,{...housingBench,duty:'lookout'}),wait(4,9,housingBench),
  go(9,10.3,housingBench,qcStandby),wait(10.3,64,qcStandby),
  go(64,66.6,qcStandby,plateBench),wait(66.6,67,{...plateBench,duty:'lookout'}),
  wait(67,length,plateBench),
 ]},
 {id:'works-packing-attendant',kind:'skitter',circuit:[
  wait(0,12.8,packingWait),go(12.8,14,packingWait,sortingInspect),
  // Plate age 84–89: sorting return and handoff toward export.
  wait(14,19,sortingInspect),go(19,21.4,sortingInspect,packingCheck,[[1032,571]]),
  wait(21.4,29,packingCheck),go(29,31.2,packingCheck,packingWait),
  wait(31.2,length,packingWait),
 ]},
];

const controlRoom='robot-yard-dispatch-office';
const serviceRoom='robot-yard-engine-house';
function roomMark(sceneId:string,x:number,y:number,heading:Direction,duty:Duty,activity:Activity='inspect'):Mark{
 const scale=robotYardRooms.find(room=>room.id===sceneId)!.width/1536;
 return {position:{x:x*scale,y:y*scale},heading,duty,activity};
}
// These are surveyed pixels of the room paintings. The facing-up Walker's
// lever pull travels from around the base of this lever to its handle, without
// standing on the painted rack. The service shop's door and railway stay clear.
const signalLever=roomMark(controlRoom,945,563,'up','controls','work');
const signalWatch={...signalLever,duty:'lookout' as const,activity:'inspect' as const};
const signalDesk=roomMark(controlRoom,456,585,'up-left','lookout');
const serviceBench=roomMark(serviceRoom,1068,521,'up','hammer','work');
const serviceInspect={...serviceBench,duty:'verify' as const,activity:'inspect' as const};
const serviceShelf=roomMark(serviceRoom,858,505,'up','diagnose');
const signalShift:Assignment={id:'works-factory-control-attendant',kind:'scrap-walker',circuit:[
 wait(0,1.25,signalLever),wait(1.25,11.5,signalWatch),wait(11.5,16.6,signalLever),
 go(16.6,22.6,signalLever,signalDesk),wait(22.6,45,signalDesk),
 go(45,51,signalDesk,signalLever),wait(51,53.4,signalWatch),
 wait(53.4,yardRailCycleSeconds,signalLever),
]};
const serviceShift:Assignment={id:'works-rail-service-mechanic',kind:'scrap-walker',circuit:[
 wait(0,13,serviceBench),wait(13,16,serviceInspect),
 go(16,19.25,serviceInspect,serviceShelf),wait(19.25,29,serviceShelf),
 go(29,32.25,serviceShelf,serviceBench),wait(32.25,34,serviceInspect),
 wait(34,yardRailCycleSeconds,serviceBench),
]};

function legLength(leg:Leg){
 if(!leg.to)return 0;
 const path=[leg.mark.position,...(leg.via??[]),leg.to.position];
 return path.slice(1).reduce((sum,p,i)=>sum+distance(path[i],p),0);
}
const register=(a:Assignment)=>{
 let distanceAt=0;
 const circuit=a.circuit.map(leg=>{
  const prior=distanceAt;distanceAt+=legLength(leg);
  return {...leg,distanceAt:prior};
 });
 return {...a,circuit};
};
const registered=crew.map(register),controlCrew=register(signalShift),serviceCrew=register(serviceShift);

function sample(person:ReturnType<typeof register>,t:number,reducedMotion:boolean):YardResident{
  const next=person.circuit.findIndex(leg=>t>=leg.from&&t<leg.until);
  const leg=person.circuit[Math.max(0,next)],age=t-leg.from,span=leg.until-leg.from;
  const progress=max(age/span);
  // Short 80 ms easing at the start and end keeps the chassis from lurching
  // while preserving near-constant leg cadence through the main travel span.
  const ease=Math.min(.15,.08/span);
  const travel=progress<ease?progress*progress/(2*ease*(1-ease)):
   progress>1-ease?1-(1-progress)**2/(2*ease*(1-ease)):(progress-ease/2)/(1-ease);
  const walking=leg.to?poseOnPath(leg,travel):undefined;
  const activity: YardResident['activity']=reducedMotion?'inspect':walking?'walk':leg.mark.activity;
  // The round boundary splits a single uninterrupted plate scan. Preserve
  // its frame age across the boundary so the Skitter optical head never jumps.
  const qcAge=person.id==='works-quality-inspector'&&!walking&&leg.mark===plateBench&&t<1?t+length-67:age;
  const activityTime=person.id===signalShift.id&&!walking&&leg.mark===signalLever&&t<1.25?
   t+yardRailCycleSeconds-53.4:qcAge;
  return {
   id:person.id,kind:person.kind,...(walking?{x:walking.x,y:walking.y}:leg.mark.position),
   direction:walking?.direction??leg.mark.heading,
   moving:!!walking&&!reducedMotion,walkDistance:leg.distanceAt+(walking?.walk??0),next,activity,
   activityTime,remaining:leg.until-t,...(reducedMotion?{duty:'lookout'}:walking?{}:{duty:leg.mark.duty}),
  };
}
/** Pure outdoor crew poses. The same works clock decides both whether a load
 * is ready and which machine the worker watches, regardless of camera culling.
 * Use through residentDrawables; the old roaming yard crew is independent.
 */
export function yardWorksResidentsAt(seconds:number,reducedMotion=false):readonly YardResident[]{
 const t=yardWorksAt(seconds,reducedMotion).time;
 return registered.map(person=>sample(person,t,reducedMotion));
}

/** Additional enclosed-room staff. Restoration Hall has its own machinist. */
export function yardWorksRoomResidentsAt(sceneId:string,seconds:number,reducedMotion=false):readonly YardResident[]{
 const crew=sceneId===controlRoom?controlCrew:sceneId===serviceRoom?serviceCrew:undefined;
 if(!crew)return [];
 const rail=yardRailOperationAt(reducedMotion?9:seconds);
 const shiftTime=(rail.phase==='depart'?13:rail.phase==='outside'?29:rail.phase==='return'?40:0)+rail.phaseTime;
 return [sample(crew,shiftTime,reducedMotion)];
}
