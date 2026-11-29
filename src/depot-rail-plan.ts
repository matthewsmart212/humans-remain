import {depotLength,depotPoint} from './depot-space';

type Point={x:number;y:number};
type Pin=readonly [number,number];
type Arc=readonly [Pin,Pin,Pin];

// Each pair of routes meets at the same surveyed toe and shares its initial
// tangent. The dock and factory tracks end independently against buffer stops.
const dockToe:Pin=[11420,-3930],yardToe:Pin=[12070,-3170];
const factoryToe:Pin=[11875,-1650],southToe:Pin=[12370,-615];

function rail(start:Pin,arcs:Arc[]){
 const path=[depotPoint(...start)];
 let a=start;
 for(const [b,c,d] of arcs){
  const span=(p:Pin,q:Pin)=>Math.hypot(q[0]-p[0],q[1]-p[1]);
  const steps=Math.ceil((span(a,b)+span(b,c)+span(c,d))/40);
  for(let i=1;i<=steps;i++){
   const t=i/steps,u=1-t;
   path.push(depotPoint(u*u*u*a[0]+3*u*u*t*b[0]+3*u*t*t*c[0]+t*t*t*d[0],
    u*u*u*a[1]+3*u*u*t*b[1]+3*u*t*t*c[1]+t*t*t*d[1]));
  }
  a=d;
 }
 return path;
}
const main=rail([11100,-4300],[
 [[11210,-4175],[11318,-4049],dockToe],
 [[11607,-3712],[11948,-3440],yardToe],
 [[12129,-3039],[12168,-2950],[12200,-2780]],
 [[12315,-2168],[12430,-1300],[12387,-850]],
 [[12379,-766],[12377,-713],southToe],
 [[12330,-55],[12160,1020],[12100,1500]],
]);
const dock=rail(dockToe,[
 [[11584,-3739],[11737,-3530],[11645,-3340]],
 [[11547,-3138],[11198,-3000],[11133,-2800]],
 [[11099,-2695],[11083,-2570],[11056,-2487]],
]);
const storage=rail(yardToe,[
 [[12131,-3035],[12093,-2860],[12085,-2525]],
 [[12081,-2357],[12073,-2208],[12062,-2080]],
 [[12049,-1928],[11883,-1791],factoryToe],
 [[11860,-1385],[12025,-1200],[12153,-1085]],
 [[12300,-953],[12393,-937],southToe],
]);
const factory=rail(factoryToe,[
 [[11864,-1456],[11590,-1205],[11300,-1200]],
 [[11068,-1196],[10720,-1200],[10500,-1200]],
]);
export const DEPOT_RAIL=[main,dock,storage,factory];
export const DEPOT_TURNOUTS=[
 {toe:depotPoint(...dockToe),through:main,branch:dock,reverse:false},
 {toe:depotPoint(...yardToe),through:main,branch:storage,reverse:false},
 {toe:depotPoint(...factoryToe),through:storage,branch:factory,reverse:false},
 {toe:depotPoint(...southToe),through:main,branch:storage,reverse:true},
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
function wagon(path:Point[],near:Pin,width:number,id:string){
 const center=nearestRail(depotPoint(...near),path);
 // The original oblique painting has its couplers at opposite ends of this axis.
 const angle=Math.atan2(center.dy,center.dx)-Math.atan2(884,-192);
 const axleOffset=depotLength(width*900/390*.39);
 return {center,angle,width,id,a:{x:center.x-center.dx*axleOffset,y:center.y-center.dy*axleOffset},
  b:{x:center.x+center.dx*axleOffset,y:center.y+center.dy*axleOffset}};
}
export const DEPOT_WAGONS=[
 wagon(dock,[11126,-2780],174,'depot-dock-wagon'),
 wagon(storage,[12085,-2510],180,'depot-rail-wagon'),
 wagon(storage,[12050,-2040],180,'depot-east-wagon'),
];
export const DEPOT_RAIL_STOPS=[{path:main,start:true},{path:main,start:false},{path:dock,start:false},{path:factory,start:false}].map(({path,start})=>{
 const foot=path[start?0:path.length-1],previous=path[start?1:path.length-2];
 const length=Math.hypot(foot.x-previous.x,foot.y-previous.y);
 return {foot,dx:(foot.x-previous.x)/length,dy:(foot.y-previous.y)/length};
});
