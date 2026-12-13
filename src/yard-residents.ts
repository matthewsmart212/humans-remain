import {depotEnabled} from './depot-layout';
import {BRUTE} from './brute-model';
import {yardPoint} from './depot-space';
import {hallScale,robotYardRooms} from './robot-yard-rooms';
import {outdoorTerrainReadyAt} from './outdoor-terrain';
import {distance, facing, moveBody, pathTo, STEP, worldBlocked, type Direction, type Vec, type World} from './survival-engine';
import {yardBounds} from './yard-shell-art';

type Job = 'scrap-walker'|'skitter'|'iron-brute';
type Activity = 'patrol'|'walk'|'inspect'|'work';
type Duty = 'lookout'|'diagnose'|'hammer'|'controls'|'release'|'verify';
type Station = Vec & {direction:Direction; activity:'inspect'|'work'; seconds:number; duty?:Duty};
type Shift = {id:string; kind:Job; speed:number; patrolling:boolean; route:Station[]};
export type YardResident = Vec & {
  id:string; kind:Job; direction:Direction; moving:boolean; walkDistance:number;
  next:number; activity:Activity; activityTime:number; remaining:number;
  duty?:Duty; responding?:boolean; returning?:boolean; disabledRound?:number; health?:number;
};

const post=(u:number,v:number,direction:Direction='down',seconds=0,activity:Station['activity']='inspect',duty?:Duty):Station=>
  ({...yardPoint(u,v),direction,activity,seconds,duty});

// Each circuit has a clear apron beside the doorway, staircase or railway it
// serves. Only the service stops use the raised tool / inspection animations.
const shifts:Shift[]=[
  {id:'signal-patrol',kind:'scrap-walker',speed:78,patrolling:true,route:[
    post(410,714,'left'),post(370,774,'left',3,'inspect','lookout'),post(310,749,'up'),
    post(342,710,'up',2.3,'inspect','lookout'),
  ]},
  {id:'salvage-fitter',kind:'scrap-walker',speed:63,patrolling:false,route:[
    post(535,461,'left',4,'work','diagnose'),post(553,447),post(535,382,'left',3,'inspect','verify'),post(553,427),
  ]},
  {id:'freight-inspector',kind:'skitter',speed:81,patrolling:false,route:[
    post(1338,737,'left',3,'inspect','verify'),post(1298,716,'left',2.5,'work','controls'),
    post(1306,771,'down',2.6,'inspect','lookout'),post(1356,766),
  ]},
];
const hall=robotYardRooms.find(room=>room.id==='robot-yard-restoration-hall')!;
const bench=(x:number,y:number,direction:Direction='up',seconds=0,duty:Duty='hammer'):Station=>
  ({x:x*hallScale,y:y*hallScale,direction,seconds,activity:'work',duty});
const hallShifts:Shift[]=[{id:'hall-machinist',kind:'scrap-walker',speed:56,patrolling:false,route:[
  bench(694,456,'up',6.8),bench(896,456,'up',5.4,'diagnose'),
  bench(906,527),bench(467,533),bench(447,476,'up',5.4),
  bench(414,528,'left',4.1,'controls'),bench(479,531),bench(663,527),
]}];
const shiftById=new Map([...shifts,...hallShifts].map(shift=>[shift.id,shift]));
function initial(shift:Shift,index=0):YardResident {
  const home=shift.route[index];
  return {id:shift.id,kind:shift.kind,x:home.x,y:home.y,direction:home.direction,
    moving:false,walkDistance:0,next:(index+1)%shift.route.length,activity:home.seconds?home.activity:shift.patrolling?'patrol':'walk',
    activityTime:0,remaining:home.seconds,...(home.seconds&&home.duty?{duty:home.duty}:{})};
}
// Sentries hold fixed posts. They have a body and depth like the crew, but
// don't join a work circuit or get swept up by the nightly combat wave.
const sentry=(id:string,u:number):YardResident=>({
  id,kind:'iron-brute',...yardPoint(u,1043),direction:'down',moving:false,walkDistance:0,
  next:0,activity:'inspect',duty:'lookout',activityTime:0,remaining:0,
});
const sentries=[sentry('gate-west',622),sentry('gate-east',810)];
const initialCrew=[...shifts.map(shift=>initial(shift)),...sentries];
const initialHallCrew=hallShifts.map(shift=>initial(shift));
const bodyRadius=(kind:Job)=>kind==='iron-brute'?BRUTE.body:kind==='skitter'?15:22;
const closeToYard=(p:Vec)=>p.x>=yardBounds.x-720&&p.x<=yardBounds.x+yardBounds.width+720&&
  p.y>=yardBounds.y-720&&p.y<=yardBounds.y+yardBounds.height+720;

export function yardResidentsForWorld(w:World):readonly YardResident[] {
  if(w.scene)return w.scene.id===hall.id?w.yardResidents??initialHallCrew:[];
  return depotEnabled(w.layout)?(w.yardResidents??initialCrew).filter(r=>!r.responding&&r.disabledRound!==w.round):[];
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
    // Move previous upper-deck patrols to the new west terrace circuit.
    const formerPost=r?.id==='signal-patrol'&&!r.responding&&!r.returning&&r.y<yardPoint(0,300).y;
    if(r&&!formerPost&&r.kind===shift.kind&&headings.has(r.direction)&&typeof r.moving==='boolean'&&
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
  // Restore the authored posts even in older saves. A player resuming on a
  // post can step away thanks to the outward movement check below.
  if(!w.scene)for(const guard of sentries){
    if(!worldBlocked(w,guard.x,guard.y,BRUTE.body))w.yardResidents.push({...guard});
  }
}

// Yield when closing the gap. A survivor resuming in contact can always move away.
export function yardResidentBlocksPlayer(w:World,x:number,y:number,r:number) {
  return !!w.yardResidents?.some(p=>{
    if(p.responding||p.disabledRound===w.round)return false;
    const limit=r+bodyRadius(p.kind);
    if(Math.abs(p.x-x)>=limit||Math.abs(p.y-y)>=limit)return false;
    const next=Math.hypot(x-p.x,y-p.y);
    return next<limit&&next<distance(w.player,p)-.001;
  });
}

type Detour={path:Vec[];retry:number};
const detours=new WeakMap<YardResident,Detour>();
export function resumeYardShift(r:YardResident){
  r.remaining=0;r.moving=false;r.returning=true;delete r.responding;delete r.duty;
  detours.delete(r);
}
function nextStop(r:YardResident,shift:Shift){
  r.next=(r.next+1)%shift.route.length;
  detours.delete(r);
}

function stepResident(w:World,r:YardResident,shift:Shift) {
  const radius=bodyRadius(r.kind);
  r.moving=false;
  if(!w.scene&&!outdoorTerrainReadyAt(w.outdoorReady,r.x,r.y,radius))return;
  r.activityTime+=STEP;
  if(r.remaining>0){r.remaining=Math.max(0,r.remaining-STEP);return}
  const goal=shift.route[r.next],gap=distance(r,goal);
  if(gap<3){
    delete r.returning;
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
    const around=pathTo(r,goal,w,r.returning?4800:900,radius);
    if(!around.length)nextStop(r,shift);
    detours.set(r,{path:around,retry:w.tick+90});
  }
}

export function stepYardResidents(w:World) {
  if(w.scene?w.scene.id!==hall.id:!depotEnabled(w.layout)||!closeToYard(w.player))return;
  if(!w.yardResidents)restoreYardResidents(w);
  for(const r of w.yardResidents??[]){
    const shift=shiftById.get(r.id);
    if(!shift||r.responding||r.disabledRound===w.round)continue;
    // Finishing a cross-terrace walk must not depend on camera streaming.
    stepResident(r.returning&&w.outdoorReady?{...w,outdoorReady:undefined}:w,r,shift);
  }
}
