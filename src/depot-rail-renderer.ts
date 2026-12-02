import {DEPOT_RAIL,DEPOT_RAIL_STOPS,DEPOT_TURNOUTS,nearestRail} from './depot-rail-plan';
import {depotLength,yardPoint} from './depot-space';
import {depotOverlaps,type DepotGroundMesh} from './depot-ground';
import type {FoliageViewport} from './foliage-renderer';

type Point={x:number;y:number};
type Row=Point&{nx:number;ny:number;station:number;ties:number};
type Context=CanvasRenderingContext2D&{drawDepotMaterial?:(image:HTMLImageElement,mesh:DepotGroundMesh)=>void};
type Detail={bounds:FoliageViewport;mesh:DepotGroundMesh};
const width=depotLength(122),pitch=depotLength(182);
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const fresh=():DepotGroundMesh=>({positions:[],uv:[],indices:[],alpha:[]});
function meshBounds(mesh:DepotGroundMesh){
 const xs=mesh.positions.map(p=>p.x),ys=mesh.positions.map(p=>p.y);
 const x=Math.min(...xs),y=Math.min(...ys);
 return {x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y};
}
const rowPos=(p:Row,u:number)=>({x:p.x+p.nx*(u-.5)*width,y:p.y+p.ny*(u-.5)*width});
function ribbon(rows:Row[],u:number,v:number,full:boolean){
 const mesh=fresh();
 for(const r of rows){
  const i=mesh.positions.length;
  mesh.positions.push(rowPos(r,u),rowPos(r,v));mesh.uv.push({x:u,y:r.station/pitch},{x:v,y:r.station/pitch});
  mesh.alpha.push(full?r.ties:1,full?r.ties:1);
  if(i)mesh.indices.push(i-2,i-1,i,i-1,i+1,i);
 }
 return mesh;
}
const rowsByLine=DEPOT_RAIL.map(path=>{
 const switches=DEPOT_TURNOUTS.filter(t=>t.branch===path);
 let station=0;
 return path.map((p,i)=>{
  const back=path[Math.max(0,i-1)],front=path[Math.min(path.length-1,i+1)];
  const dx=front.x-back.x,dy=front.y-back.y,len=Math.hypot(dx,dy);
  if(i)station+=Math.hypot(p.x-back.x,p.y-back.y);
  let ties=1;
  for(const turnout of switches){
   if(Math.hypot(p.x-turnout.toe.x,p.y-turnout.toe.y)>depotLength(1100))continue;
   const distance=nearestRail(p,turnout.through).distance;
   ties=Math.min(ties,clamp((distance-depotLength(69))/depotLength(39)));
  }
  return {...p,nx:dy/len,ny:-dx/len,station,ties};
 });
});
function quad(mesh:DepotGroundMesh,a:Point,b:Point,c:Point,d:Point,x0:number,y0:number,x1:number,y1:number){
 const i=mesh.positions.length;
 mesh.positions.push(a,b,c,d);
 mesh.uv.push({x:x0/224,y:y0/398},{x:x1/224,y:y0/398},{x:x0/224,y:y1/398},{x:x1/224,y:y1/398});
 mesh.alpha.push(1,1,1,1);mesh.indices.push(i,i+1,i+2,i+1,i+3,i+2);
}
// Use the existing painting for every sleeper, fishplate and steel head. UVs
// follow continuous travel distance; neighboring chunks share both vertices.
const sections:{bounds:FoliageViewport;mesh:DepotGroundMesh;rows:Row[]}[]=[];
const blades:Detail[]=[];
for(const rows of rowsByLine)for(let i=0;i<rows.length-1;i+=12){
 const slice=rows.slice(i,i+13),mesh=ribbon(slice,0,1,true);
 sections.push({rows:slice,mesh,bounds:meshBounds(mesh)});
 // Only the rails diverge at the toe; never lay a second complete set of
 // crossing timbers on top of the through track. The two heads form the frog.
 if(slice.some(r=>r.ties<1)){
  for(const [left,right] of [[46,64],[160,177]]){
   const steel=ribbon(slice,left/224,right/224,false);
   blades.push({mesh:steel,bounds:meshBounds(steel)});
  }
 }
}
const longSleepers:Detail[]=[];
const stands:{foot:Point;toe:Point}[]=[];
for(const turnout of DEPOT_TURNOUTS){
 const through=rowsByLine[DEPOT_RAIL.indexOf(turnout.through)];
 const start=through.findIndex(r=>Math.hypot(r.x-turnout.toe.x,r.y-turnout.toe.y)<.01);
 const toe=through[start],direction=turnout.reverse?-1:1;
 const branch=turnout.branch[turnout.reverse?turnout.branch.length-6:5];
 const side=Math.sign((branch.x-toe.x)*toe.nx+(branch.y-toe.y)*toe.ny)||1;
 stands.push({toe,foot:rowPos(toe,.5-side*.66)});
 const mesh=fresh();
 // The outer ends of the common switch timbers lengthen with the divergence.
 for(let index=start;index>=0&&index<through.length-1;index+=direction){
  const a=through[index],b=through[index+1];
  if(Math.abs(a.station-toe.station)>depotLength(1000))break;
  const period=Math.floor(a.station/pitch);
  for(const cycle of [period,period+1])for(const phase of [84,177,271,365]){
   const station=(cycle+phase/398)*pitch;
   if(station<a.station||station>=b.station)continue;
   const t=(station-a.station)/(b.station-a.station);
   const p={x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};
   const mate=nearestRail(p,turnout.branch);
   const offset=(mate.x-p.x)*a.nx+(mate.y-p.y)*a.ny;
   if(Math.abs(offset)<depotLength(8)||Math.abs(offset)>depotLength(103))continue;
   const dir=Math.sign(offset),near=dir*width*.36,far=offset+dir*width*.47,half=depotLength(8);
   const end=(l:number,h:number)=>({x:p.x+a.nx*l-a.ny*h,y:p.y+a.ny*l+a.nx*h});
   quad(mesh,end(near,-half),end(far,-half),end(near,half),end(far,half),79,phase-23,145,phase+23);
  }
 }
 if(mesh.positions.length)longSleepers.push({mesh,bounds:meshBounds(mesh)});
}
function stroke(ctx:Context,a:Point,b:Point,width:number,color:string){
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
}
const inView=(view:FoliageViewport,p:Point,r:number)=>depotOverlaps(view,{x:p.x-r,y:p.y-r,width:r*2,height:r*2});
function operatingStand(ctx:Context,{toe,foot}:{toe:Point;foot:Point}){
 const lx=foot.x,ly=foot.y,px=depotLength(1);
 stroke(ctx,foot,toe,3*px,'#392f24');
 stroke(ctx,{x:lx-9*px,y:ly+2*px},{x:lx+11*px,y:ly-2*px},8*px,'#44382c');
 stroke(ctx,foot,{x:lx,y:ly-24*px},6*px,'#372f26');
 stroke(ctx,{x:lx+px,y:ly-6*px},{x:lx+px,y:ly-25*px},2*px,'#9d815f');
 stroke(ctx,{x:lx,y:ly-19*px},{x:lx+12*px,y:ly-11*px},4*px,'#302822');
 ctx.fillStyle='#683b30';ctx.beginPath();ctx.ellipse(lx,ly-26*px,8*px,6*px,-.12,0,Math.PI*2);ctx.fill();
 stroke(ctx,{x:lx-5*px,y:ly-26*px},{x:lx+5*px,y:ly-27*px},2.3*px,'#e2c9a2');
}
// Each siding ends against a weathered A-frame. The long diagonals sit on
// the last sleepers and the raised timber crossbeam spans the two bumpers.
function buffer(ctx:Context,track:HTMLImageElement|undefined,{foot,dx,dy}:typeof DEPOT_RAIL_STOPS[number]){
 const unit=depotLength(1),nx=dy,ny=-dx;
 const at=(lateral:number,along:number,rise=0)=>({x:foot.x+(nx*lateral+dx*along)*unit,y:foot.y+(ny*lateral+dy*along-rise)*unit});
 for(const side of [-32,32]){
  const top=at(side,-2,38);
  const back=at(side,-60),front=at(side,7);
  stroke(ctx,back,front,12*unit,'#4f4032');
  for(const from of [back,front]){
   stroke(ctx,from,top,9*unit,'#382e29');
   stroke(ctx,{x:from.x,y:from.y-unit},{x:top.x,y:top.y-unit},4*unit,'#9b7655');
  }
 }
 const left=at(-60,-2,38),right=at(60,-2,38);
 ctx.save();ctx.translate(left.x,left.y);ctx.rotate(Math.atan2(right.y-left.y,right.x-left.x));
 const beam=120*unit;
 ctx.fillStyle='#473426';ctx.fillRect(0,-9*unit,beam,21*unit);
 if(track)ctx.drawImage(track,76,155,75,46,0,-8.5*unit,beam,17*unit);
 else{ctx.fillStyle='#825b40';ctx.fillRect(0,-8*unit,beam,17*unit)}
 for(const t of [.175,.825]){
  const x=t*beam;
  ctx.fillStyle='#513930';ctx.fillRect(x-9*unit,-9*unit,18*unit,17.5*unit);
  ctx.fillStyle='#9d5039';ctx.fillRect(x-8*unit,-7*unit,16*unit,12*unit);
  ctx.fillStyle='#d4b58a';ctx.fillRect(x-6*unit,-3*unit,12*unit,3*unit);
 }
 ctx.restore();
}
// Crossing boards run parallel to the rail. Leave a flangeway on each side
// of each railhead and use the same timber painting as the switch sleepers.
const hallCrossing=nearestRail(yardPoint(666,625),DEPOT_RAIL[1]);
function drawHallCrossing(ctx:Context,track:HTMLImageElement,view:FoliageViewport){
 const p=hallCrossing,unit=depotLength(1);
 if(!inView(view,p,unit*178))return;
 ctx.save();ctx.translate(p.x,p.y);ctx.rotate(Math.atan2(p.dy,p.dx));ctx.scale(unit,unit);
 for(const [y,h] of [[-66,30],[-24,48],[36,30]]){
  for(let row=0;row<3;row++){
   const py=y+row*h/3;
   ctx.drawImage(track,80+row*9,159,52,20,-142,py,284,h/3-.9);
   ctx.fillStyle='#443a2c';ctx.fillRect((row%2?40:-54),py,1.6,h/3);
  }
 }
 ctx.restore();
}
export function drawDepotRails(ctx:Context,track:HTMLImageElement|undefined,view:FoliageViewport,overviewTrack?:HTMLImageElement){
 // Filter the sleepers to survey scale before sampling along the curved ribbons.
 const material=overviewTrack??track;
 if(material&&ctx.drawDepotMaterial){
  for(const s of longSleepers)if(depotOverlaps(view,s.bounds))ctx.drawDepotMaterial(material,s.mesh);
  for(const s of sections)if(depotOverlaps(view,s.bounds))ctx.drawDepotMaterial(material,s.mesh);
  for(const s of blades)if(depotOverlaps(view,s.bounds))ctx.drawDepotMaterial(material,s.mesh);
 }else{
  // Keep alignment on simplified canvases, including a cold first paint.
  for(const {bounds,rows} of sections)if(depotOverlaps(view,bounds))for(let i=1;i<rows.length;i++){
   const a=rows[i-1],b=rows[i];
   if(a.ties>.5)stroke(ctx,rowPos(a,.03),rowPos(a,.97),depotLength(9),'#725a42');
   for(const u of [.247,.752])stroke(ctx,rowPos(a,u),rowPos(b,u),depotLength(5),'#938875');
  }
 }
 if(track)drawHallCrossing(ctx,track,view);
 for(const stop of DEPOT_RAIL_STOPS)if(inView(view,stop.foot,depotLength(100)))buffer(ctx,track,stop);
 for(const stand of stands)if(inView(view,stand.toe,depotLength(125)))operatingStand(ctx,stand);
}
