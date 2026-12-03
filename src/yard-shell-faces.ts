import {yardPoint} from './depot-space';
import {yardFaceStations,type YardFaceStation} from './yard-shell-collision';

// Use the collision survey for the drawing order as well. Break steep slopes
// into short depth intervals so an actor can pass a curved wall on either side.
function interpolate(a:YardFaceStation,b:YardFaceStation,t:number){
 return a.map((v,i)=>v+(b[i]-v)*t) as YardFaceStation;
}
function face(a:YardFaceStation,b:YardFaceStation){
 const ends=[a,b].map(([x1,y1,x2,y2])=>{
  // Caps and iron railings rise slightly above the stone contact band.
  const topFirst=y1<y2,cap=10;
  return [yardPoint(x1,y1-(topFirst?cap:0)),yardPoint(x2,y2-(topFirst?0:cap))];
 });
 const points=[ends[0][0],ends[1][0],ends[1][1],ends[0][1]];
 const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
 const x=Math.min(...xs),y=Math.min(...ys);
 return {points,depth:yardPoint(0,(Math.max(a[1],a[3])+Math.max(b[1],b[3]))/2).y,
  bounds:{x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y}};
}
export const yardWallFaces=yardFaceStations.flatMap(run=>run.slice(1).flatMap((b,i)=>{
 const a=run[i],sections=Math.max(1,Math.ceil(Math.max(Math.abs(b[1]-a[1]),Math.abs(b[3]-a[3]))/16));
 return Array.from({length:sections},(_,j)=>face(interpolate(a,b,j/sections),interpolate(a,b,(j+1)/sections)));
}));
