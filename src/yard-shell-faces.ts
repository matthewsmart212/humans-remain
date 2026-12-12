import {yardPoint} from './depot-space';
import {yardFaceStations,type YardFaceStation} from './yard-shell-collision';

// Use the collision survey for the drawing order as well. Break steep slopes
// into short depth intervals so an actor can pass a curved wall on either side.
function interpolate(a:YardFaceStation,b:YardFaceStation,t:number){
 return a.map((v,i)=>v+(b[i]-v)*t) as YardFaceStation;
}
function face(a:YardFaceStation,b:YardFaceStation){
 // The ground image includes the paving. Clip to the surveyed wall itself
 // so its replay cannot paint over a survivor on the adjacent landing.
 const points=[yardPoint(a[0],a[1]),yardPoint(b[0],b[1]),yardPoint(b[2],b[3]),yardPoint(a[2],a[3])];
 const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
 const x=Math.min(...xs),y=Math.min(...ys);
 return {points,depth:yardPoint(0,(Math.max(a[1],a[3])+Math.max(b[1],b[3]))/2).y,
  bounds:{x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y}};
}
export const yardWallFaces=yardFaceStations.flatMap(run=>run.slice(1).flatMap((b,i)=>{
 const a=run[i];
 // Bound the replay area even on long, straight runs of retaining wall.
 const width=Math.max(Math.abs(b[0]-a[0]),Math.abs(b[2]-a[2]));
 const depth=Math.max(Math.abs(b[1]-a[1]),Math.abs(b[3]-a[3]));
 const sections=Math.max(1,Math.ceil(width/80),Math.ceil(depth/16));
 return Array.from({length:sections},(_,j)=>face(interpolate(a,b,j/sections),interpolate(a,b,(j+1)/sections)));
}));
