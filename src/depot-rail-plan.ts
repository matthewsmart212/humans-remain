import {depotLength,yardPoint} from './depot-space';

type Point={x:number;y:number};
type Pin=readonly [number,number];
type Arc=readonly [Pin,Pin,Pin];

function rail(start:Pin,arcs:Arc[]){
 const path=[yardPoint(...start)];
 let a=start;
 for(const [b,c,d] of arcs){
  const span=(p:Pin,q:Pin)=>Math.hypot(q[0]-p[0],q[1]-p[1]);
  const steps=Math.ceil((span(a,b)+span(b,c)+span(c,d))/5);
  for(let i=1;i<=steps;i++){
   const t=i/steps,u=1-t;
   path.push(yardPoint(u*u*u*a[0]+3*u*u*t*b[0]+3*u*t*t*c[0]+t*t*t*d[0],
    u*u*u*a[1]+3*u*u*t*b[1]+3*u*t*t*c[1]+t*t*t*d[1]));
  }
  a=d;
 }
 return path;
}
const entrance:Pin=[1476,780],dispatchToe:Pin=[896,625],engineToe:Pin=[766,625];
const main=rail([1441,1130],[
 [[1443,1010],[1469,865],entrance],[[1483,695],[1495,520],[1494,390]],
 [[1493,232],[1471,65],[1454,-4]],
]);
const salvage=rail(entrance,[
 [[1481,719],[1450,677],[1393,659]],
 [[1293,629],[1050,625],dispatchToe],
 [[853,625],[810,625],engineToe],
 [[620,625],[560,626],[454,604]],
 [[350,582],[170,550],[64,530]],
]);
// These sidings face the other way. The shunter draws clear to the west
// before propelling a consist onto the dispatch or engine road.
const dispatch=rail([1340,518],[
 [[1240,542],[1131,568],[1058,587]],[[991,604],[951,625],dispatchToe],
]);
const engine=rail([1170,376],[
 [[1165,405],[1070,420],[1018,451]],[[938,495],[949,625],engineToe],
]);
export const DEPOT_RAIL=[main,salvage,dispatch,engine];
export const DEPOT_TURNOUTS=[
 {toe:yardPoint(...entrance),through:main,branch:salvage,reverse:false},
 {toe:yardPoint(...dispatchToe),through:salvage,branch:dispatch,reverse:true},
 {toe:yardPoint(...engineToe),through:salvage,branch:engine,reverse:true},
];
export function nearestRail(p:Point,path:Point[]){
 let dist=Infinity;
 let x=path[0].x,y=path[0].y,dx=0,dy=1;
 for(let i=1;i<path.length;i++){
  const a=path[i-1],b=path[i],vx=b.x-a.x,vy=b.y-a.y;
  const length2=vx*vx+vy*vy;
  const t=Math.max(0,Math.min(1,((p.x-a.x)*vx+(p.y-a.y)*vy)/length2));
  const px=a.x+t*vx,py=a.y+t*vy,d=(px-p.x)**2+(py-p.y)**2;
  if(d>=dist)continue;
  dist=d;x=px;y=py;
  const length=Math.sqrt(length2);
  dx=vx/length;dy=vy/length;
 }
 return {x,y,dx,dy,distance:Math.sqrt(dist)};
}
// Broad bounds protect the rail clearance checks during map-wide planting.
const clearances=DEPOT_RAIL.map(path=>{
 const xs=path.map(p=>p.x),ys=path.map(p=>p.y);
 return {path,left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)};
});
export function depotTrackClearance(p:Point,radius:number){
 return clearances.some(({path,left,right,top,bottom})=>p.x>=left-radius&&p.x<=right+radius&&
  p.y>=top-radius&&p.y<=bottom+radius&&nearestRail(p,path).distance<radius);
}
// Keep the switch blades, crossing frog and throw lever readable. Project a
// tree from its trunk towards its crown; low brush only overhangs its roots.
const switchBeds=DEPOT_TURNOUTS.map(({through,branch,reverse})=>{
 const line:Point[]=[];
 for(const p of reverse?[...branch].reverse():branch){
  const mate=nearestRail(p,through);
  line.push({x:(p.x+mate.x)/2,y:(p.y+mate.y)/2});
  if(mate.distance>depotLength(106))break;
 }
 return line;
});
export function depotTurnoutClearance(p:Point,tree:boolean){
 const crown={x:p.x,y:p.y-depotLength(tree?105:26)};
 return switchBeds.some(bed=>Math.hypot(crown.x-bed[0].x,crown.y-bed[0].y)<depotLength(1250)
  &&nearestRail(crown,bed).distance<depotLength(tree?182:158));
}
// Vehicle axes follow the local tangent; the artwork looks south with its
// couplers horizontal. Normalize to keep its wheels below its body.
function wagon(path:Point[],u:number,v:number,width:number,id:string,kind:'flatcar'|'shunter'|'rotor-wagon'|'empty-wagon'|'crawler-wagon'){
 const center=nearestRail(yardPoint(u,v),path);
 const angle=Math.atan2(center.dy,center.dx);
 const rotation=(angle>Math.PI/2?angle-Math.PI:angle< -Math.PI/2?angle+Math.PI:angle)*180/Math.PI;
 return {id,kind,center,width,rotation};
}
export const DEPOT_WAGONS=[
 wagon(salvage,158,549,370,'incoming-1','flatcar'),wagon(salvage,232,563,370,'incoming-2','rotor-wagon'),
 wagon(salvage,306,576,370,'incoming-3','crawler-wagon'),wagon(salvage,380,590,370,'incoming-4','empty-wagon'),
 wagon(dispatch,1037,592,386,'dispatch-engine','shunter'),
];
// The north running line leaves the map. Its southern end stops in the meadow.
export const DEPOT_RAIL_STOPS=[{path:salvage,start:false},{path:dispatch,start:true},{path:main,start:true}].map(({path,start})=>{
 const foot=path[start?0:path.length-1],previous=path[start?1:path.length-2];
 const length=Math.hypot(foot.x-previous.x,foot.y-previous.y);
 return {foot,dx:(foot.x-previous.x)/length,dy:(foot.y-previous.y)/length};
});
