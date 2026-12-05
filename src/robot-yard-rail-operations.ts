import {drawActorGroundShadow} from './actor-ground-shadow';
import {yardPoint, yardUnit} from './depot-space';
import {yardRailSurvey} from './robot-yard-track';
import {yardOverlaps, type YardBox} from './yard-shell-art';

type Point = {x:number;y:number};
type SurveyPoint = readonly [number,number];
type Sample = Point & {tx:number;ty:number};
export const yardRailCycleSeconds = 58;
const transferU = 920;
const outerDockU = 1498;
// Matches the projected gauge used by the ballast/rail mesh. Curves are
// sampled in track-plane distance, so speed does not change with screen angle.
const perspective = .60;
const flatbedKey = 'robot-yard:rail-flatbed';
const motorKey = 'robot-yard:traction-hood';
export const yardRailOperationSources = {
 [flatbedKey]:'/survival/reclamation-robot-yard/flatbed.webp',
 [motorKey]:'/survival/reclamation-robot-yard/shunter.webp',
};
const main = yardRailSurvey[0], siding = yardRailSurvey[1];
const eastToe = siding[siding.length-1];
const route:SurveyPoint[] = [...siding,...main.filter(p=>p[0]>eastToe[0]+.001)];
const distances = [0];
for(let i=1;i<route.length;i++) distances.push(distances[i-1]+Math.hypot(route[i][0]-route[i-1][0],(route[i][1]-route[i-1][1])/perspective));
const totalDistance = distances[distances.length-1];
function stationAtU(u:number) {
 const i=route.findIndex(p=>p[0]>=u);
 if(i<=0)return i===0?0:totalDistance;
 const [a,b]=[route[i-1],route[i]];
 return distances[i-1]+(distances[i]-distances[i-1])*(u-a[0])/(b[0]-a[0]);
}
const loadingDistance = stationAtU(transferU), outsideDistance = stationAtU(outerDockU);
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const clamp=(t:number)=>Math.max(0,Math.min(1,t));
function positionAt(distance:number):Point {
 const target=Math.max(0,Math.min(totalDistance,distance));
 let l=1,r=distances.length-1;
 while(l<r){const m=(l+r)>>1;if(distances[m]<target)l=m+1;else r=m}
 const a=route[l-1],b=route[l],t=(target-distances[l-1])/(distances[l]-distances[l-1]||1);
 return {x:mix(a[0],b[0],t),y:mix(a[1],b[1],t)};
}
function sampleWheelbase(distance:number,halfLength:number):Sample{
 const a=positionAt(distance-halfLength),b=positionAt(distance+halfLength);
 const d=Math.hypot(b.x-a.x,(b.y-a.y)/perspective)||1;
 return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,tx:(b.x-a.x)/d,ty:(b.y-a.y)/d};
}
// A trapezoidal velocity curve gives a soft departure and braking, then a
// steady haul past the gate. Both values and derivatives meet at the stops.
function travel(t:number){
 const a=.17, v=clamp(t);
 if(v<a)return v*v/(2*a*(1-a));
 if(v>1-a)return 1-(1-v)*(1-v)/(2*a*(1-a));
 return (v-a/2)/(1-a);
}
const worldAt=(p:Point)=>yardPoint(p.x,p.y);
export function yardRailOperationAt(timeSeconds:number) {
 const seconds=Number.isFinite(timeSeconds)?timeSeconds:0;
 const t=((seconds%yardRailCycleSeconds)+yardRailCycleSeconds)%yardRailCycleSeconds;
 const phase=t<13?'load':t<29?'depart':t<40?'outside':'return';
 const start=phase==='load'?0:phase==='depart'?13:phase==='outside'?29:40;
 const phaseTime=t-start;
 const distance=phase==='load'?loadingDistance:phase==='outside'?outsideDistance:
  phase==='depart'?mix(loadingDistance,outsideDistance,travel(phaseTime/16)):
  mix(outsideDistance,loadingDistance,travel(phaseTime/18));
 const wagon=sampleWheelbase(distance,20);
 // Low coupled power car remains on its own axle spacing, even around the turn.
 const tractor=sampleWheelbase(distance-63,12);
 const wheel=worldAt(wagon);
 return {phase,phaseTime,distance,atGantry:phase==='load',wagon,tractor,
  cargoAnchor:{x:wheel.x,y:wheel.y-10.2*yardUnit},cargoDepth:wheel.y+.15*yardUnit};
}
const first=yardPoint(710,560),last=yardPoint(1538,1210);
const railOperationsBounds={...first,width:last.x-first.x,height:last.y-first.y};
export function visibleYardRailOperationSources(view:YardBox):Record<string,string>{
 return yardOverlaps(view,railOperationsBounds,160)?yardRailOperationSources:{};
}

function local(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,s:string){
 ctx.fillStyle=s;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
}
const body=(p:Sample)=>({ground:worldAt(p),tangent:{x:p.tx,y:p.ty},
 normal:{x:-p.ty/perspective,y:p.tx*perspective}});
function trackFlatbed(ctx:CanvasRenderingContext2D,image:HTMLImageElement,p:Sample,length:number,motor:HTMLImageElement|undefined,tract:boolean,reverse:boolean,reduced:boolean){
 const {ground,tangent,normal}=body(p);
 const u=yardUnit;
 ctx.save();
 drawActorGroundShadow(ctx,ground.x,ground.y+2*u,length*.35*u,6.5*u);
 // The painted visible wheel line sits 11 units to the near side of the
 // centerline. Align its axle chord; retain vertical structure without a
 // whole-image rotation that tips the wheels upward off the rails.
 ctx.translate(ground.x+normal.x*11*u,ground.y+normal.y*11*u);
 const xScale=length/743;
 const sy=.117;
 // Project source slope -0.175 back out of its axle line.
 ctx.transform(tangent.x*xScale*u,(tangent.y*xScale+.175*sy)*u,0,sy*u,0,0);
 // Keep the runner gear upright, then project only the wooden deck onto
 // the full width of the gauge. Shearing the whole cutout squeezed the deck
 // into one wheel line at the steep east curve.
 ctx.beginPath();
 const cut=[[98,147],[118,148],[692,59],[702,55],[702,244],[98,244]];
 cut.forEach(([x,y],i)=>i?ctx.lineTo(x-410,y-190):ctx.moveTo(x-410,y-190));
 ctx.closePath();ctx.clip();
 ctx.drawImage(image,-410,-190,743,240);
 ctx.restore();
 const alongX=tangent.x*(length*.817)*u,alongY=tangent.y*(length*.817)*u;
 const acrossX=-normal.x*26*u,acrossY=-normal.y*26*u;
 // Measured source decking edge (115,151)->(722,55), far edge at (32,97).
 // The two target vectors are derived from the actual axle chord.
 const det=607*-54-(-83)*-96;
 const A=(alongX*-54+96*acrossX)/det,C=(607*acrossX+83*alongX)/det;
 const B=(alongY*-54+96*acrossY)/det,D=(607*acrossY+83*alongY)/det;
 const x=ground.x+normal.x*13*u-alongX*.5;
 const y=ground.y+normal.y*13*u-alongY*.5-10.2*u;
 ctx.save();
 // Paint the exposed iron lip under the source top plane so the chassis and
 // deck meet even at the oblique view.
 ctx.fillStyle='#45372d';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+alongX,y+alongY);
 ctx.lineTo(x+alongX,y+alongY+3.5*u);ctx.lineTo(x,y+3.5*u);ctx.closePath();ctx.fill();
 // Remap the naturally weathered near sill independently of the deck
 // surface; its vertical dimension stays upright instead of leaning.
 ctx.save();
 const beamX=alongX/607,beamY=(alongY+96*3.5*u/23)/607,beamZ=3.5*u/23;
 ctx.transform(beamX,beamY,0,beamZ,x-115*beamX,y-115*beamY-151*beamZ);
 ctx.beginPath();ctx.moveTo(115,151);ctx.lineTo(722,55);ctx.lineTo(722,78);ctx.lineTo(115,174);ctx.closePath();ctx.clip();
 ctx.drawImage(image,0,0,743,240);
 ctx.restore();
 ctx.transform(A,B,C,D,x-115*A-151*C,y-115*B-151*D);
 ctx.beginPath();ctx.moveTo(115,151);ctx.lineTo(722,55);ctx.lineTo(639,1);ctx.lineTo(32,97);ctx.closePath();ctx.clip();
 ctx.drawImage(image,0,0,743,240);
 ctx.restore();
 if(!tract)return;
 ctx.save();
 // A squat motor and protected marker lights distinguish the powered
 // inspection carrier from the open payload deck. Draw as an object in the
 // rail plane, so its vertical faces remain upright around the curve.
 const project=(along:number,across:number,height:number):Point=>({
  x:ground.x+(along*tangent.x+across*normal.x)*u,
  y:ground.y+(along*tangent.y+across*normal.y-height)*u,
 });
 const poly=(points:Point[],color:string)=>{ctx.fillStyle=color;ctx.beginPath();points.forEach(({x,y},i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill()};
 const a=project(-9,-7,10),b=project(9,-7,10),c=project(9,7,10),d=project(-9,7,10);
 const f=project(9,7,23),g=project(-9,7,23),h=project(-9,-7,23),j=project(9,-7,23);
 const patch=(ul:Point,ur:Point,ll:Point,crop:readonly [number,number,number,number],grade:string)=>{
  if(!motor)return;
  ctx.save();
  ctx.transform(ur.x-ul.x,ur.y-ul.y,ll.x-ul.x,ll.y-ul.y,ul.x,ul.y);
  const [sx,sy,sw,sh]=crop;
  ctx.drawImage(motor,sx,sy,sw,sh,0,0,1,1);
  ctx.fillStyle=grade;ctx.fillRect(0,0,1,1);
  ctx.restore();
 };
 const grill=[151,513,254,186] as const;
 if(tangent.y>=0){poly([b,c,f,j],'#524137');patch(j,f,b,grill,'#120e1335')}
 else{poly([a,d,g,h],'#524137');patch(h,g,a,grill,'#120e1335')}
 poly([d,c,f,g],'#675440');patch(g,f,d,[541,516,114,105],'#38251b36');
 poly([g,f,j,h],'#89754f');patch(h,j,g,[265,402,218,56],'#4a301018');
 const nose=tangent.y>=0?10:-10;
 for(const across of [-4.6,4.6]){
  const edge=project(nose,across,16.2);
  const head=(nose<0)===reverse;
  if(!reduced)local(ctx,edge.x,edge.y,2.5*u,head?'#ffd2703a':'#ce542433');
  local(ctx,edge.x,edge.y,1.15*u,head?'#ffd297':'#da6d45');
 }
 ctx.restore();
}
function vehicleBounds(p:Sample,length:number){
 const {x,y}=worldAt(p),u=yardUnit;
 return {x:x-length*.65*u,y:y-length*.38*u-37*u,width:length*1.30*u,height:length*.76*u+55*u};
}
export function yardRailOperationDrawables(ctx:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,view:YardBox,timeSeconds:number,reducedMotion=false){
 const art=images[flatbedKey];
 if(!art||!yardOverlaps(view,railOperationsBounds,100))return [];
 const state=yardRailOperationAt(timeSeconds);
 const reverse=state.phase==='return';
 const coupler=(p:Sample,offset:number)=>yardPoint(p.x+p.tx*offset,p.y+p.ty*offset-6);
 return ([[state.wagon,72,false],[state.tractor,45,true]] as const).flatMap(([p,length,isTractor])=>{
  const bounds=vehicleBounds(p,length);
  if(!yardOverlaps(view,bounds))return [];
  return [{y:worldAt(p).y,bounds,draw:()=>{
   if(isTractor){
    const a=coupler(state.tractor,20),b=coupler(state.wagon,-39);
    ctx.save();ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
    ctx.lineCap='round';ctx.lineWidth=2.3*yardUnit;ctx.strokeStyle='#3c3429';ctx.stroke();
    ctx.restore();
   }
   trackFlatbed(ctx,art,p,length,images[motorKey],isTractor,reverse,reducedMotion);
  }}];
 });
}
