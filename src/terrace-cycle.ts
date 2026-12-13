import {hitCollider,type Collider} from './camp-collision';
import type {CoopPeer} from './coop-protocol';
import {yardPoint,yardUnit} from './depot-space';
import {yardRailPerspective as perspective,yardRailSurvey} from './robot-yard-track';
import type {Vec,World} from './survival-engine';
import {segmentIntersection} from './world-plan-geometry';

// All distances and body poses come from the very same curve as the sleepers.
// Do the arc-length work in the ground plane (before camera foreshortening).
const path=yardRailSurvey[0],stations=[0];
for(let i=1;i<path.length;i++){
 const [x,y]=path[i],a=path[i-1];
 stations.push(stations[i-1]+Math.hypot(x-a[0],(y-a[1])/perspective));
}
function station(x:number){
 const i=path.findIndex(p=>p[0]>=x),a=path[i-1];
 return stations[i-1]+(stations[i]-stations[i-1])*(x-a[0])/(path[i][0]-a[0]);
}
const load=station(1106),delivery=station(1664),crossing=station(1352)-load;
function sample(s:number){
 let low=0,high=stations.length-1;
 while(high-low>1){
  const mid=(high+low)>>1;
  if(stations[mid]<s)low=mid;else high=mid;
 }
 const f=(s-stations[low])/(stations[high]-stations[low]);
 const a=path[low],b=path[high];
 return {x:a[0]+(b[0]-a[0])*f,y:a[1]+(b[1]-a[1])*f};
}

type Segment=Extract<Collider,{shape:'segment'}>;
export type TerraceCar={x:number;y:number;tx:number;ty:number;body:Segment};
function car(s:number,engine:boolean):TerraceCar{
 const axle=engine?29:44,a=sample(s-axle),b=sample(s+axle);
 const dx=b.x-a.x,dy=(b.y-a.y)/perspective,length=Math.hypot(dx,dy);
 const tx=dx/length,ty=dy/length,x=(a.x+b.x)/2,y=(a.y+b.y)/2;
 const reach=engine?34:65;
 const start=yardPoint(x-reach*tx,y-reach*ty*perspective-6);
 const end=yardPoint(x+reach*tx,y+reach*ty*perspective-6);
 return {x,y,tx,ty,body:{shape:'segment',id:engine?'yard-shunter':'yard-wagon',...start,ex:end.x,ey:end.y,r:14*yardUnit}};
}

function trainAt(distance:number){
 const wagon=car(load+distance,false);
 const engine=car(load+distance+136,true);
 return {wagon,engine,distance};
}
const yardStop=trainAt(0),forestStop=trainAt(delivery-load);
function travel(p:number){
 // Ease both ends; most of the run is at a constant line speed.
 const a=.18;
 if(p<a)return p*p/(2*a*(1-a));
 if(p>1-a)return 1-(1-p)*(1-p)/(2*a*(1-a));
 return (p-a/2)/(1-a);
}
export const terracePeriod=48;
export function terraceCycleAt(seconds:number){
 const t=((seconds%terracePeriod)+terracePeriod)%terracePeriod;
 const returning=t>=39.8;
 const train=t<24?yardStop:t<33?trainAt((delivery-load)*travel((t-24)/9)):
   !returning?forestStop:trainAt((delivery-load)*travel((48-t)/8.2));
 const slot=Math.min(2,Math.floor(t/8));
 const bars=t<24?slot+Number(t%8>=6):t<34?3:t<36?2:t<38?1:0;
 // The furnace accumulates ore while the train is out. Hold the empty
 // mould between batches, then pour just before each release at 32, 40, 0.
 // Each cast spends sixteen seconds travelling to the press.
 const foundry=t>=32?t%8:t<4?t:Math.max(4,t-24);
 const lead=returning?crossing-train.distance-183:train.distance-78-crossing;
 const nose=returning?train.distance-78-crossing:crossing-train.distance-183;
 return {...train,t,returning,bars,slot,press:t<24?t%8:-1,foundry,
  requestGate:nose<140&&lead<38,needsClearance:nose<25&&lead<24};
}

type State=Pick<World,'terraceSeconds'>;
type Cycle=ReturnType<typeof terraceCycleAt>;
let last=terraceCycleAt(0);
export function terraceCycle(w?:State){
 const seconds=w?.terraceSeconds??0;
 if(Math.abs(last.t-seconds)>1e-9)last=terraceCycleAt(seconds);
 return last;
}

const start=yardPoint(1000,755),end=yardPoint(1870,1180);
function touches(train:Cycle,x:number,y:number,r:number){
 return hitCollider(train.wagon.body,x,y,r)||hitCollider(train.engine.body,x,y,r);
}
export function trainBlocked(w:State|undefined,x:number,y:number,r:number){
 return x>=start.x-r&&x<=end.x+r&&y>=start.y-r&&y<=end.y+r&&touches(terraceCycle(w),x,y,r);
}
export function trainCrossed(w:State|undefined,ax:number,ay:number,bx:number,by:number,r:number){
 if(Math.max(ax,bx)<start.x-r||Math.min(ax,bx)>end.x+r||Math.max(ay,by)<start.y-r||Math.min(ay,by)>end.y+r)return false;
 const train=terraceCycle(w);
 if(touches(train,ax,ay,r)||touches(train,bx,by,r))return true;
 const sweep:Segment={id:'path',shape:'segment',x:ax,y:ay,ex:bx,ey:by,r};
 for(const {body:b} of [train.wagon,train.engine]){
  if(segmentIntersection([ax,ay],[bx,by],[b.x,b.y],[b.ex,b.ey])||
   hitCollider(sweep,b.x,b.y,b.r)||hitCollider(sweep,b.ex,b.ey,b.r))return true;
 }
 return false;
}

// Stop with clearance, including on the reverse trip. The saved production
// clock waits with the train so the next bar cannot fall onto empty tracks.
export function stepTerrace(w:World,dt:number,peers:readonly CoopPeer[],gateClear:boolean){
 const now=terraceCycle(w);
 let t=now.t+dt;
 if(Math.abs(t-Math.round(t))<1e-9)t=Math.round(t);
 if(t>=terracePeriod-1e-9)t=Math.max(0,t-terracePeriod);
 const next=terraceCycleAt(t);
 if(next.distance!==now.distance){
  if(next.needsClearance&&!gateClear)return;
  // Use the same radii as walking. Standing flush alongside the wagon
  // must not hold a departing train when its side moves parallel to you.
  const inPath=(p:Vec,r=19)=>p.x>start.x&&p.x<end.x&&p.y>start.y&&p.y<end.y&&touches(next,p.x,p.y,r);
  if(inPath(w.player)||peers.some(p=>p.sceneId==='camp'&&inPath(p))||
   w.patchQuest?.servoInstalled&&inPath(w.patchQuest.position,15)||w.yardResidents?.some(p=>!p.responding&&p.disabledRound!==w.round&&inPath(p,22))||
   w.animals.some(a=>a.hp>0&&inPath(a,23))||w.enemies.some(e=>e.hp>0&&inPath(e,23)))return;
 }
 w.terraceSeconds=t;
 last=next;
}
