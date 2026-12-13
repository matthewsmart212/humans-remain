import {depotEnabled} from './depot-layout';
import {yardPoint,yardUnit} from './depot-space';
import {robotYardFixtures,watchPosts} from './robot-yard-fixtures';
import {yardFaceStations} from './yard-shell-collision';
import {STEP,type World} from './survival-engine';

export const sweepSeconds=9,scanHalfAngle=.21,scanReach=286;
export const alarmMemory=8;
const angularSpeed=2*Math.PI/sweepSeconds;
const clearance=14;
type Edge={x:number;y:number;dx:number;dy:number;cross:number};

// Share the collision survey with the light and sight tests. The middle
// scanner can see the salvage bay and foundry, so include their walls.
const stations=watchPosts.map(post=>{
 const origin=yardPoint(post.u,post.v),edges:Edge[]=[];
 function edge(ax:number,ay:number,bx:number,by:number){
  const x=ax-post.u,y=ay-post.v,dx=bx-ax,dy=by-ay;
  const range=scanReach+clearance;
  if(Math.abs(x+dx/2)>range+Math.abs(dx/2)||Math.abs(y+dy/2)>range+Math.abs(dy/2))return;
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
 const zero=yardPoint(0,0);
 for(const fixture of robotYardFixtures)for(const {points} of fixture.footprints){
  points.forEach(([x,y],i)=>{
   const [a,b]=points[(i+1)%points.length];
   edge((x-zero.x)/yardUnit,(y-zero.y)/yardUnit,(a-zero.x)/yardUnit,(b-zero.y)/yardUnit);
  });
 }
 return {...post,origin,edges};
});
export function scanDistance(angle:number,index=0){
 const dx=Math.cos(angle),dy=Math.sin(angle);
 let limit=scanReach+clearance;
 for(const wall of stations[index].edges){
  const det=dx*wall.dy-dy*wall.dx;
  if(Math.abs(det)<1e-8)continue;
  const distance=wall.cross/det;
  if(distance<=0||distance>=limit)continue;
  const t=(wall.x*dy-wall.y*dx)/det;
  if(t>=0&&t<=1)limit=distance;
 }
 return limit-clearance;
}

// Keep the entire cyan arc clear of the masonry. Start retracting before
// a corner so a single ray hitting a stair post cannot split the fan.
// Both the detector and the renderer interpolate the same quarter-degree table.
const samples=1440,turn=2*Math.PI,changePerSample=4*360/samples;
const radii=stations.map((_,index)=>{
 const half=Math.ceil(samples*scanHalfAngle/turn)+1;
 // Leave one extra survey pixel at obstructions for angular interpolation.
 const rays=Array.from({length:samples},(_,i)=>{
  const r=scanDistance(i*turn/samples,index);
  return r<scanReach?r-1:r;
 });
 const limits=rays.map((_,i)=>{
  let r=scanReach;
  for(let j=-half;j<=half;j++)r=Math.min(r,rays[(i+j+samples)%samples]);
  return r;
 });
 // Limit change to four survey pixels per degree in either direction.
 for(const step of [1,-1]){
  for(let n=0;n<2*samples;n++){
   const i=step>0?n%samples:samples-1-n%samples;
   limits[i]=Math.min(limits[i],limits[(i-step+samples)%samples]+changePerSample);
  }
 }
 return limits;
});
export function sweepDistance(angle:number,index=0){
 const x=((angle%turn+turn)%turn)*samples/turn,i=Math.floor(x);
 const r=radii[index];
 return r[i%samples]*(1-(x-i))+r[(i+1)%samples]*(x-i);
}

// Bearings recorded against the old foundation cannot be reused after moving it.
export type YardScan={version:2;locked:boolean;since:number;lastSeen:number;angle:number;distance:number};
export function scanHeading(w:World,index=0){
 const {key,phase,direction}=stations[index],scan=w[key];
 if(scan?.locked)return scan.angle;
 return (scan?.angle??phase)+((w.tick??0)-(scan?.since??0))*STEP*angularSpeed*direction;
}

function track(w:World,index:number){
 const {key,origin}=stations[index],scan=w[key];
 const dx=(w.player.x-origin.x)/yardUnit,dy=(w.player.y-origin.y)/yardUnit;
 const distance=Math.hypot(dx,dy);
 if(distance<=scanReach){
  const angle=Math.atan2(dy,dx);
  const heading=scanHeading(w,index);
  const visible=scan?.locked?distance<=scanDistance(angle,index):
   Math.cos(angle-heading)>=Math.cos(scanHalfAngle)&&distance<=sweepDistance(heading,index)&&distance<=scanDistance(angle,index);
  if(visible){
   if(!scan?.locked)w[key]={version:2,locked:true,since:w.tick,lastSeen:w.tick,angle,distance};
   else{scan.lastSeen=w.tick;scan.angle=angle;scan.distance=distance}
   return true;
  }
 }
 if(!scan?.locked)return false;
 if((w.tick-scan.lastSeen)*STEP<alarmMemory)return true;
 scan.locked=false;scan.since=w.tick;
 return false;
}

// Each lens tracks independently. The siren and responding crew are shared
// until the last tower loses contact, including during a handover.
export function stepYardScan(w:World){
 if(w.scene||w.phase==='over'||w.player.hp<=0||!w.combatTest||!depotEnabled(w.layout)){
  for(const {key} of watchPosts)if(w[key])delete w[key];
  return false;
 }
 const active=watchPosts.some(({key})=>w[key]?.locked);
 let alert=false;
 for(let i=0;i<stations.length;i++)if(track(w,i))alert=true;
 if(alert&&!active){
  w.notice='Spotted!  ·  Yard patrol alerted';w.noticeUntil=w.tick*STEP+1.8;
 }
 return alert;
}
