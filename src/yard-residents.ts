import {depotEnabled} from './depot-layout';
import {yardPoint} from './depot-space';
import {robotYardRooms} from './robot-yard-rooms';
import {yardRailOperationAt} from './robot-yard-rail-operations';
import {outdoorTerrainReadyAt} from './outdoor-terrain';
import {distance, facing, moveBody, pathTo, STEP, worldBlocked, type Direction, type Vec, type World} from './survival-engine';
import {yardBounds} from './yard-shell-art';

type Job = 'scrap-walker'|'skitter';
type Activity = 'patrol'|'walk'|'inspect'|'work';
type Duty = 'lookout'|'diagnose'|'hammer'|'controls'|'release'|'verify';
type Station = Vec & {direction:Direction; activity:'inspect'|'work'; seconds:number; duty?:Duty};
type Shift = {id:string; kind:Job; speed:number; patrolling:boolean; route:Station[]};
export type YardResident = Vec & {
  id:string; kind:Job; direction:Direction; moving:boolean; walkDistance:number;
  next:number; activity:Activity; activityTime:number; remaining:number;
  duty?:Duty;
};

const post=(u:number,v:number,direction:Direction='down',seconds=0,activity:Station['activity']='inspect',duty?:Duty):Station=>
  ({...yardPoint(u,v),direction,activity,seconds,duty});

// Each circuit has a clear apron beside the doorway, staircase or railway it
// serves. Only the service stops use the raised tool / inspection animations.
const shifts:Shift[]=[
  {id:'dispatch-patrol',kind:'scrap-walker',speed:78,patrolling:true,route:[
    post(633,224,'right'),post(770,218,'down',2.6,'inspect','lookout'),post(812,181,'up-right',1.7,'inspect','lookout'),
    post(765,179),post(684,183,'left',2.2,'inspect','lookout'),post(665,218),
  ]},
  {id:'gate-patrol',kind:'scrap-walker',speed:84,patrolling:true,route:[
    post(1298,818,'down-left'),post(1243,858,'down-right',2.4,'inspect','lookout'),post(1122,850,'left',3.4,'inspect','lookout'),
    post(1167,831),post(1249,829),post(1321,824,'down-right',2.0,'inspect','lookout'),
  ]},
  {id:'bay-fitter',kind:'scrap-walker',speed:63,patrolling:false,route:[
    post(454,372,'up',5.2,'work','hammer'),post(454,392),post(545,392),
    post(545,371,'up',4.4,'inspect','diagnose'),post(545,395),post(454,395,'up',1.4,'inspect','verify'),
  ]},
  {id:'switchboard-inspector',kind:'skitter',speed:81,patrolling:false,route:[
    post(1125,371,'up-left',4.3,'work','controls'),post(1137,378,'up-left',2.5,'inspect','diagnose'),post(1128,394),
    post(1022,389,'up',3.2,'inspect','diagnose'),post(1056,397),post(1137,393),
  ]},
  {id:'shed-mechanic',kind:'scrap-walker',speed:61,patrolling:false,route:[
    post(406,707,'up-left',4.8,'work','hammer'),post(450,712),post(477,691,'up-left',3.1,'inspect','diagnose'),
    post(479,652,'left',5.1,'work','hammer'),post(481,690),post(461,704),
  ]},
  {id:'gantry-tender',kind:'skitter',speed:85,patrolling:false,route:[
    // South of the right shoe and below the siding, never in a moving wagon's lane.
    post(963,730,'up-right',1.8,'inspect','release'),post(953,744),post(923,729,'up-left',3.1,'inspect','verify'),
    post(916,758),post(962,759,'down-right',5,'inspect','lookout'),post(983,754),
  ]},
];
const hall=robotYardRooms.find(room=>room.id==='robot-yard-restoration-hall')!;
const hallScale=hall.width/1536;
const bench=(x:number,y:number,direction:Direction='up',seconds=0,duty:Duty='hammer'):Station=>
  ({x:x*hallScale,y:y*hallScale,direction,seconds,activity:'work',duty});
const hallShifts:Shift[]=[{id:'hall-machinist',kind:'scrap-walker',speed:56,patrolling:false,route:[
  bench(666,538,'up',6.8),bench(741,565),bench(875,538,'up',5.4),
  bench(807,577),bench(280,599,'up-left',4.1,'controls'),bench(352,570),
]}];
const shiftById=new Map([...shifts,...hallShifts].map(shift=>[shift.id,shift]));
function initial(shift:Shift,index=0):YardResident {
  const home=shift.route[index];
  return {id:shift.id,kind:shift.kind,x:home.x,y:home.y,direction:home.direction,
    moving:false,walkDistance:0,next:(index+1)%shift.route.length,activity:home.seconds?home.activity:shift.patrolling?'patrol':'walk',
    activityTime:0,remaining:home.seconds,...(home.seconds&&home.duty?{duty:home.duty}:{})};
}
const initialCrew=shifts.map(shift=>initial(shift));
const initialHallCrew=hallShifts.map(shift=>initial(shift));
const bodyRadius=(kind:Job)=>kind==='skitter'?15:22;
const closeToYard=(p:Vec)=>p.x>=yardBounds.x-720&&p.x<=yardBounds.x+yardBounds.width+720&&
  p.y>=yardBounds.y-720&&p.y<=yardBounds.y+yardBounds.height+720;

export function yardResidentsForWorld(w:World):readonly YardResident[] {
  if(w.scene)return w.scene.id===hall.id?w.yardResidents??initialHallCrew:[];
  return depotEnabled(w.layout)?w.yardResidents??initialCrew:[];
}

const headings=new Set<Direction>(['down','down-left','left','up-left','up','up-right','right','down-right']);
const duties=new Set<Duty>(['lookout','diagnose','hammer','controls','release','verify']);
// Preserve residents individually across saved expeditions, including an older
// save without any crew. Authored jobs are identified by name, never array order.
export function restoreYardResidents(w:World) {
  const roster=w.scene?(w.scene.id===hall.id?hallShifts:[]):(depotEnabled(w.layout)?shifts:[]);
  if(!roster.length){delete w.yardResidents;return}
  const saved=Array.isArray(w.yardResidents)?w.yardResidents:[];
  w.yardResidents=roster.flatMap(shift=>{
    const r=saved.find(p=>p?.id===shift.id);
    if(r&&r.kind===shift.kind&&headings.has(r.direction)&&typeof r.moving==='boolean'&&
      Number.isInteger(r.next)&&r.next>=0&&r.next<shift.route.length&&
      [r.x,r.y,r.walkDistance,r.activityTime,r.remaining].every(Number.isFinite)&&
      (w.scene||closeToYard(r))&&r.remaining>=0&&r.walkDistance>=0&&r.activityTime>=0&&
      ['patrol','walk','inspect','work'].includes(r.activity)&&
      (r.duty===undefined||duties.has(r.duty))&&
      !worldBlocked(w,r.x,r.y,bodyRadius(r.kind)))return r;
    // Owner-placed scenery can cover a station. Only place a new resident on
    // clear ground, including enough space for a survivor resuming at that spot.
    const radius=bodyRadius(shift.kind);
    const i=shift.route.findIndex(p=>!worldBlocked(w,p.x,p.y,radius)&&distance(w.player,p)>=radius+20);
    return i<0?[]:[initial(shift,i)];
  });
}

// Yield when closing the gap. A survivor resuming in contact can always move away.
export function yardResidentBlocksPlayer(w:World,x:number,y:number,r:number) {
  return !!w.yardResidents?.some(p=>{
    const limit=r+bodyRadius(p.kind);
    if(Math.abs(p.x-x)>=limit||Math.abs(p.y-y)>=limit)return false;
    const next=Math.hypot(x-p.x,y-p.y);
    return next<limit&&next<distance(w.player,p)-.001;
  });
}

type Detour={path:Vec[];retry:number};
const detours=new WeakMap<YardResident,Detour>();
function nextStop(r:YardResident,shift:Shift){
  r.next=(r.next+1)%shift.route.length;
  detours.delete(r);
}

function stationWork(w:World,r:YardResident,shift:Shift){
  const stop=shift.route[(r.next+shift.route.length-1)%shift.route.length];
  if(stop.duty!=='release'||distance(r,stop)>=3||!r.duty)return false;
  const train=yardRailOperationAt(w.tick*STEP);
  // A Skitter at the controls watches for an arriving train, works only during
  // the transfer, then walks to inspect the cradle before resetting its shift.
  // Do not extend the hold into another cycle after the departure.
  if(train.phase==='depart'&&train.phaseTime>2)return false;
  const action=train.phase==='load'&&train.phaseTime>=.65&&train.phaseTime<10.8?'work':'inspect';
  if(r.activity!==action){r.activity=action;r.activityTime=0}
  if(train.phase==='depart')return false;
  return true;
}

function stepResident(w:World,r:YardResident,shift:Shift) {
  const radius=bodyRadius(r.kind);
  r.moving=false;
  if(!w.scene&&!outdoorTerrainReadyAt(w.outdoorReady,r.x,r.y,radius))return;
  r.activityTime+=STEP;
  if(stationWork(w,r,shift))return;
  if(r.remaining>0){r.remaining=Math.max(0,r.remaining-STEP);return}
  const goal=shift.route[r.next],gap=distance(r,goal);
  if(gap<3){
    r.activity=goal.activity;r.activityTime=0;r.remaining=goal.seconds;r.direction=goal.direction;
    if(goal.duty)r.duty=goal.duty;else delete r.duty;
    nextStop(r,shift);return;
  }
  r.activity=shift.patrolling?'patrol':'walk';
  delete r.duty;
  const detour=detours.get(r);
  if(detour?.path[0]&&distance(r,detour.path[0])<5)detour.path.shift();
  const target=detour?.path[0]??goal;
  const dx=target.x-r.x,dy=target.y-r.y,span=Math.hypot(dx,dy);
  if(span<.001)return;
  const stride=Math.min(shift.speed*STEP,span),vx=dx/span*stride,vy=dy/span*stride;
  const before={x:r.x,y:r.y},next={x:r.x+vx,y:r.y+vy};
  const playerGap=distance(next,w.player);
  if(playerGap<radius+20&&playerGap<distance(r,w.player))return;
  moveBody(w,r,vx,vy,radius);
  const travelled=distance(before,r);
  if(travelled>.02){
    r.moving=true;r.walkDistance+=travelled;r.direction=facing(r.x-before.x,r.y-before.y);
  }
  if(travelled<stride*.5&&(!detour||w.tick>=detour.retry)){
    const around=pathTo(r,goal,w,900,radius);
    if(!around.length)nextStop(r,shift);
    detours.set(r,{path:around,retry:w.tick+90});
  }
}

export function stepYardResidents(w:World) {
  if(w.scene?w.scene.id!==hall.id:!depotEnabled(w.layout)||!closeToYard(w.player))return;
  if(!w.yardResidents)restoreYardResidents(w);
  for(const r of w.yardResidents??[]){
    const shift=shiftById.get(r.id);
    if(shift)stepResident(w,r,shift);
  }
}
