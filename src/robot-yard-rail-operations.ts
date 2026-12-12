import {drawActorGroundShadow} from './actor-ground-shadow';
import {yardPoint, yardUnit} from './depot-space';
import {yardRailPerspective,legacyRailSurvey as yardRailSurvey} from './robot-yard-track';
import {yardOverlaps, type YardBox} from './yard-shell-art';

type Point = {x:number;y:number};
type SurveyPoint = readonly [number,number];
type Sample = Point & {tx:number;ty:number};
export const yardRailCycleSeconds = 58;
const transferU = 920;
const outerDockU = 1498;
// Matches the projected gauge used by the ballast/rail mesh. Curves are
// sampled in track-plane distance, so speed does not change with screen angle.
const perspective = yardRailPerspective;
const flatbedKey = 'robot-yard:rail-flatbed';
const motorKey = 'robot-yard:traction-hood';
const paintedHoods={
 oblique:'robot-yard:rail-tug-oblique',
 side:'robot-yard:rail-tug-side',
 rear:'robot-yard:rail-tug-rear',
} as const;
export const yardRailOperationSources = {
 [flatbedKey]:'/survival/reclamation-robot-yard/flatbed.webp',
 [motorKey]:'/survival/reclamation-robot-yard/shunter.webp',
 [paintedHoods.oblique]:'/survival/reclamation-robot-yard/works-traction-angle.webp',
 [paintedHoods.side]:'/survival/reclamation-robot-yard/works-traction-side.webp',
 [paintedHoods.rear]:'/survival/reclamation-robot-yard/works-traction-rear.webp',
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
let cachedRailTime=NaN;
let cachedRailOp:{phase:'load'|'depart'|'outside'|'return';phaseTime:number;distance:number;atGantry:boolean;wagon:Sample;tractor:Sample;cargoAnchor:Point;cargoDepth:number};
export function yardRailOperationAt(timeSeconds:number) {
 const seconds=Number.isFinite(timeSeconds)?timeSeconds:0;
 if(seconds===cachedRailTime)return cachedRailOp;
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
 cachedRailTime=seconds;
 return cachedRailOp={phase,phaseTime,distance,atGantry:phase==='load',wagon,tractor,
  cargoAnchor:{x:wheel.x,y:wheel.y-10.2*yardUnit},cargoDepth:wheel.y+.15*yardUnit};
}
const first=yardPoint(710,560),last=yardPoint(1538,1210);
const railOperationsBounds={...first,width:last.x-first.x,height:last.y-first.y};
export function visibleYardRailOperationSources(view:YardBox):Record<string,string>{
 return yardOverlaps(view,railOperationsBounds,160)?yardRailOperationSources:{};
}

function local(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,s:string|CanvasGradient){
 ctx.fillStyle=s;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
}
const body=(p:Sample)=>({ground:worldAt(p),tangent:{x:p.tx,y:p.ty},
 normal:{x:-p.ty/perspective,y:p.tx*perspective}});
type Marker = {end:-1|1;head:boolean;parked:boolean};
function railMarkersFor({phase,phaseTime}:ReturnType<typeof yardRailOperationAt>):{tractor:Marker;wagon:Marker}{
 const inbound=phase==='return'||phase==='outside'&&phaseTime>=9.5;
 const parked=phase==='load'||phase==='outside'&&phaseTime<9.5;
 return {tractor:{end:-1,head:inbound,parked},wagon:{end:1,head:!inbound,parked}};
}
export const yardRailMarkersAt=(seconds:number)=>railMarkersFor(yardRailOperationAt(seconds));
function plotInTrack(p:Sample,along:number,across:number,height:number){
 const {ground,tangent,normal}=body(p);
 return {x:ground.x+(along*tangent.x+across*normal.x)*yardUnit,
  y:ground.y+(along*tangent.y+across*normal.y-height)*yardUnit};
}
function railMarkers(ctx:CanvasRenderingContext2D,p:Sample,marker:Marker,length:number,reduced:boolean,metal:HTMLImageElement|undefined){
 if(!metal)return;
 const lamp=length*.4085;
 const lampHeight=8.35;
 const beam=(across:number,height:number)=>plotInTrack(p,marker.end*lamp,across,height);
 // Original oily steel buffer plate and real brass lens rings from the
 // hand-painted locomotive. Orient only the endplate; the small protective
 // rings remain upright like the wheels rather than rotating into the floor.
 const [a,b,c]=[beam(-11.9,10),beam(11.9,10),beam(-11.9,6.8)];
 ctx.save();ctx.transform(b.x-a.x,b.y-a.y,c.x-a.x,c.y-a.y,a.x,a.y);
 ctx.drawImage(metal,118,722,242,75,0,0,1,1);
 ctx.restore();
 const tint=marker.parked?'#ffb55e':marker.head?'#f0f6ff':'#f84d35';
 const haze=marker.parked?'#ffb55e3d':marker.head?'#d8ecff48':'#e93e2842';
 const u=yardUnit;
 // Subtle warm directional headlamp beam projecting ahead onto the ballast when moving
 if(!reduced&&marker.head&&!marker.parked){
  const aim=plotInTrack(p,marker.end*(lamp+21),0,2.5);
  ctx.save();ctx.translate(aim.x,aim.y);ctx.scale(14*u,8.5*u);
  ctx.globalAlpha*=.24;
  const cone=ctx.createRadialGradient(0,0,0,0,0,1);
  cone.addColorStop(0,'rgba(245,232,196,1)');cone.addColorStop(.55,'rgba(235,204,142,.42)');cone.addColorStop(1,'rgba(235,204,142,0)');
  ctx.fillStyle=cone;ctx.fillRect(-1,-1,2,2);ctx.restore();
 }
 for(const across of [-8,8]){
  const edge=beam(across,lampHeight);
  const sw=2.45*u,sh=2.70*u;
  ctx.save();ctx.beginPath();ctx.ellipse(edge.x,edge.y,sw*.5,sh*.5,0,0,Math.PI*2);ctx.clip();
  ctx.drawImage(metal,21,693,105,111,edge.x-sw*.5,edge.y-sh*.5,sw,sh);
  ctx.fillStyle=tint+(marker.head?'25':'4c');ctx.fillRect(edge.x-sw*.5,edge.y-sh*.5,sw,sh);
  ctx.restore();
  if(!reduced){
   ctx.save();ctx.translate(edge.x,edge.y);ctx.scale(3.1*u,3.1*u);
   const glow=ctx.createRadialGradient(0,0,0,0,0,1);
   glow.addColorStop(0,haze);glow.addColorStop(1,haze.slice(0,7)+'00');
   ctx.fillStyle=glow;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  local(ctx,edge.x,edge.y,.55*u,tint);
 }
}
function trackFlatbed(ctx:CanvasRenderingContext2D,image:HTMLImageElement,p:Sample,length:number){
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
}
// The source is full painted art (rivets, split-metal casing, exhaust and
// directional highlights intact), not reconstructed solid-color panels.
// The footing remains at the same survey plane as the original traction deck.
function drawTractionHood(ctx:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,state:ReturnType<typeof yardRailOperationAt>){
 const p=state.tractor;
 const slope=p.ty/perspective;
 // The bidirectional module does not rotate on an unpowered stop. Its
 // end view only changes when reversing through the covered dock or when
 // wheel angle changes along the adjoining bends. Use the painted side on
 // straight sections. Footing is the center of the lower mounting plate,
 // slightly above the lowest nontransparent source pixel.
 const returning=state.phase==='return'||state.phase==='outside'&&state.phaseTime>=9.5||state.phase==='load'&&state.phaseTime<12.75;
 const intended=Math.abs(slope)<.39?paintedHoods.side:returning?paintedHoods.rear:paintedHoods.oblique;
 const ready=[intended,paintedHoods.oblique,paintedHoods.rear,paintedHoods.side].find(key=>images[key]);
 if(!ready)return;
 const center=plotInTrack(p,0,0,10.2);
 const artW=ready===paintedHoods.side?28:21;
 const artH=artW*(ready===paintedHoods.side?399/490:ready===paintedHoods.rear?490/391:490/385);
 const base=ready===paintedHoods.side?.90:.82;
 ctx.drawImage(images[ready],center.x-artW*yardUnit*.5,center.y-artH*yardUnit*base,artW*yardUnit,artH*yardUnit);
}

function drawTractionExhaust(ctx:CanvasRenderingContext2D,state:ReturnType<typeof yardRailOperationAt>,seconds:number){
 const moving=state.phase==='depart'||state.phase==='return';
 const stack=plotInTrack(state.tractor,-3,0,28.5);
 const u=yardUnit,rate=moving?1.65:.72,count=moving?4:2;
 const driftX=-state.tractor.tx*(moving?10:3.5);
 for(let i=0;i<count;i++){
  const age=((seconds*rate+i/count)%1);
  const px=stack.x+(driftX*age+Math.sin(seconds*2.8+i*2.1)*1.4*age)*u;
  const py=stack.y-(1.2+age*(moving?16:10))*u;
  const r=(1.4+age*(moving?4.8:3.1))*u;
  const alpha=(moving?.30:.16)*Math.sin(Math.PI*age)*(1-age*.35);
  ctx.save();ctx.translate(px,py);ctx.scale(r,r*.82);
  ctx.globalAlpha*=alpha;
  const g=ctx.createRadialGradient(0,0,0,0,0,1);
  g.addColorStop(0,'rgba(116,105,94,1)');g.addColorStop(.55,'rgba(148,138,126,.45)');g.addColorStop(1,'rgba(148,138,126,0)');
  ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
 }
}

function vehicleBounds(p:Sample,length:number){
 const {x,y}=worldAt(p),u=yardUnit;
 return {x:x-length*.65*u,y:y-length*.38*u-37*u,width:length*1.30*u,height:length*.76*u+55*u};
}
export function yardRailOperationDrawables(ctx:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,view:YardBox,timeSeconds:number,reducedMotion=false){
 const art=images[flatbedKey];
 if(!art||!yardOverlaps(view,railOperationsBounds,100))return [];
 const state=yardRailOperationAt(timeSeconds);
 const markers=railMarkersFor(state);
 const coupler=(p:Sample,offset:number)=>yardPoint(p.x+p.tx*offset,p.y+p.ty*offset-6);
 const clock=Number.isFinite(timeSeconds)?Math.max(0,timeSeconds):0;
 return ([[state.wagon,72,false],[state.tractor,45,true]] as const).flatMap(([p,length,isTractor])=>{
  const bounds=vehicleBounds(p,length);
  if(!yardOverlaps(view,bounds))return [];
  return [{y:worldAt(p).y,bounds,draw:()=>{
   if(isTractor){
    const a=coupler(state.tractor,20),b=coupler(state.wagon,-39);
    ctx.save();ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);
    ctx.lineWidth=3.2*yardUnit;ctx.strokeStyle='#1d1510';ctx.stroke();
    ctx.lineWidth=1.8*yardUnit;ctx.strokeStyle='#5a4b3d';ctx.stroke();
    local(ctx,a.x,a.y,1.15*yardUnit,'#9c7e58');
    local(ctx,b.x,b.y,1.15*yardUnit,'#9c7e58');
    ctx.restore();
   }
   trackFlatbed(ctx,art,p,length);
   const marker=isTractor?markers.tractor:markers.wagon;
   // Draw the tractor's rear buffer beam BEFORE the upright yellow engine hood whenever
   // that end sits behind the hood in screen Y so the bumper never slices across the cab!
   const markerBehindHood=isTractor&&marker.end*p.ty<=.05;
   if(markerBehindHood){
    ctx.save();railMarkers(ctx,p,marker,length,reducedMotion,images[motorKey]);ctx.restore();
   }
   if(isTractor){
    drawTractionHood(ctx,images,state);
    if(!reducedMotion)drawTractionExhaust(ctx,state,clock);
   }
   if(!markerBehindHood){
    ctx.save();railMarkers(ctx,p,marker,length,reducedMotion,images[motorKey]);ctx.restore();
   }
  }}];
 });
}
