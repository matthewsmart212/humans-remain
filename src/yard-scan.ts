import {depotEnabled} from './depot-layout';
import {yardPoint,yardUnit} from './depot-space';
import {watchFoot} from './robot-yard-fixtures';
import {yardFaceStations} from './yard-shell-collision';
import {STEP,type World} from './survival-engine';

export const sweepSeconds=9,scanHalfAngle=.21,scanReach=286;
export const alarmMemory=8;
const origin=yardPoint(watchFoot.u,watchFoot.v);
const angularSpeed=2*Math.PI/sweepSeconds;

// The only solid obstructions in this corner are the perimeter, retaining
// wall and stair cheeks. Use their actual collision faces for both the light
// and the sight test. Filter distant edges once, outside the render loop.
type Edge={x:number;y:number;dx:number;dy:number;cross:number};
const edges:Edge[]=[];
function edge(ax:number,ay:number,bx:number,by:number){
 const x=ax-watchFoot.u,y=ay-watchFoot.v,dx=bx-ax,dy=by-ay;
 if(Math.abs(x+dx/2)>scanReach+Math.abs(dx/2)||Math.abs(y+dy/2)>scanReach+Math.abs(dy/2))return;
 edges.push({x,y,dx,dy,cross:x*dy-y*dx});
}
for(const line of yardFaceStations){
 for(let i=1;i<line.length;i++){
  const [a,b,c,d]=line[i-1],[e,f,g,h]=line[i];
  edge(a,b,e,f);edge(c,d,g,h);
  if(i===1)edge(a,b,c,d);
  if(i===line.length-1)edge(e,f,g,h);
 }
}
export function scanDistance(angle:number){
 const dx=Math.cos(angle),dy=Math.sin(angle);
 let limit=scanReach;
 for(const wall of edges){
  const det=dx*wall.dy-dy*wall.dx;
  if(Math.abs(det)<1e-8)continue;
  const distance=wall.cross/det;
  if(distance<=0||distance>=limit)continue;
  const t=(wall.x*dy-wall.y*dx)/det;
  if(t>=0&&t<=1)limit=distance;
 }
 return limit;
}

export type YardScan={locked:boolean;since:number;lastSeen:number;angle:number;distance:number};
export function scanHeading(w:World){
 const scan=w.yardScan;
 if(scan?.locked)return scan.angle;
 return (scan?.angle??0)+((w.tick??0)-(scan?.since??0))*STEP*angularSpeed;
}

// The alarm remembers the last visible point, never a target behind a wall.
// Resume turning from that bearing when the search ends, without snapping.
export function stepYardScan(w:World){
 const scan=w.yardScan;
 if(w.scene||w.phase==='over'||w.player.hp<=0||!w.combatTest||!depotEnabled(w.layout)){
  if(scan)delete w.yardScan;
  return false;
 }
 const dx=(w.player.x-origin.x)/yardUnit,dy=(w.player.y-origin.y)/yardUnit;
 const distance=Math.hypot(dx,dy);
 if(distance<=scanReach){
  const angle=Math.atan2(dy,dx);
  if((scan?.locked||Math.cos(angle-scanHeading(w))>=Math.cos(scanHalfAngle))&&distance<=scanDistance(angle)){
   if(!scan?.locked){
    w.yardScan={locked:true,since:w.tick,lastSeen:w.tick,angle,distance};
    w.notice='Spotted!  ·  Yard patrol alerted';w.noticeUntil=w.tick*STEP+1.8;
   }else{
    scan.lastSeen=w.tick;scan.angle=angle;scan.distance=distance;
   }
   return true;
  }
 }
 if(!scan?.locked)return false;
 if((w.tick-scan.lastSeen)*STEP<alarmMemory)return true;
 scan.locked=false;scan.since=w.tick;
 return false;
}
