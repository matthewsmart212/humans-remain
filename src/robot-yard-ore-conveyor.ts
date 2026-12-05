import {yardPoint,yardUnit as U} from './depot-space';
import {mineSkipContact,yardMineLiftAt} from './robot-yard-mine-lift';
import {yardWorksCadenceSeconds,yardWorksPhaseOffsetSeconds,type YardWorksPose} from './robot-yard-works-cycle';
import {mineLiftDepth} from './robot-yard-mine-lift';
import {oreConveyorSupportFeet,refPin,refBounds,refU,refV,factoryReferenceScale} from './robot-yard-reference';
import {yardOverlaps,type YardBox} from './yard-shell-art';

type Pin=readonly [number,number];
type Quad=readonly [Pin,Pin,Pin,Pin];
type Draw={y:number;bounds:YardBox;draw:()=>void;occludes?:(bounds:YardBox)=>boolean};
const names=['ore','belt-intake','belt-trestle','belt-slats','belt-pan-a','belt-pan-b','belt-pan-c'] as const;
const key=(name:string)=>'robot-yard:works-'+name;
export const yardOreConveyorImageSources=Object.fromEntries(names.map(k=>[key(k),'/survival/reclamation-robot-yard/works-'+k+'.webp']));
export const oreConveyorIntake=refPin(548,299);
export const oreConveyorDischarge=refPin(863,163);
export const oreChargeMouth=refPin(890,154);
export const oreConveyorFeet=oreConveyorSupportFeet;
const box=(x:number,y:number,w:number,h:number):YardBox=>({...yardPoint(x,y),width:w*U,height:h*U});
const sourceBox=(l:number,t:number,r:number,b:number)=>{
 const q=refBounds(l,t,r,b);return box(q.x,q.y,q.width,q.height);
};
const full=sourceBox(306,110,936,530);
const frame=sourceBox(526.17,125.14,920.28,363.72);
const hopper=sourceBox(439.5,276.4,555.74,521.18);
const run=oreConveyorDischarge[0]-oreConveyorIntake[0],rise=oreConveyorDischarge[1]-oreConveyorIntake[1];
export const oreConveyorLength=Math.hypot(run,rise);
const clamp=(t:number)=>Math.min(1,Math.max(0,t));
const mix=(a:Pin,b:Pin,t:number):Pin=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
export function visibleYardOreConveyorSources(view:YardBox){
 return yardOverlaps(view,full,150)?yardOreConveyorImageSources:{};
}
export function oreConveyorPoint(distance:number,across=0,height=0):Pin{
 return [oreConveyorIntake[0]+run*distance/oreConveyorLength+across*.81,
   oreConveyorIntake[1]+rise*distance/oreConveyorLength+across*.59-height];
}
type OrePose={pin:Pin;stage:'fall'|'slats'|'feed';beltDistance?:number;scale:number};
export function yardOreConveyorAt(shift:YardWorksPose,reduced=false):{travel:number;ore?:OrePose}{
 if(reduced)return {travel:0};
 const time=shift.time;
 const travel=clamp((time-13.19)/5.81)*oreConveyorLength;
 if(time>=12&&time<13.19){
  const t=(time-12)/1.19,lip=mineSkipContact(yardMineLiftAt(shift),9,-15);
  const throat=refPin(493,310);
  const p=t<.67?mix(lip,throat,t/.67):mix(throat,oreConveyorIntake,(t-.67)/.33);
  return {travel,ore:{pin:[p[0],p[1]-3*Math.sin(Math.PI*Math.min(1,t/.67))],stage:'fall',scale:1}};
 }
 if(time>=13.19&&time<19)return {travel,ore:{pin:oreConveyorPoint(travel),stage:'slats',beltDistance:travel,scale:1}};
 if(time>=19&&time<22)return {travel:oreConveyorLength+(time-19)*5,ore:{pin:mix(oreConveyorDischarge,oreChargeMouth,clamp((time-19)/3)),stage:'feed',scale:1}};
 return {travel:time>=22?oreConveyorLength+15:0};
}
// One furnace charge occupies three separate painted pans. At a fixed pitch
// all visible pans move with the slat clock, including under the steel hood.
const panPitch=40;
export function yardOrePansAt(time:number){
 const speed=(oreConveyorLength+2*panPitch+12)/8.78;
 const advance=(time-13.18)*speed;
 return [0,1,2].map(index=>({index,distance:advance-index*panPitch})).filter(p=>p.distance>=0&&p.distance<=oreConveyorLength+12);
}
function trace(ctx:CanvasRenderingContext2D,q:readonly Pin[]){
 ctx.beginPath();
 q.forEach((pin,i)=>{const p=yardPoint(...pin);if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y)});
 ctx.closePath();
}
function span(a:number,b:number):Quad{
 return [oreConveyorPoint(a,-6.5),oreConveyorPoint(b,-6.5),oreConveyorPoint(b,6.5),oreConveyorPoint(a,6.5)];
}
type DeckPoint=ReturnType<typeof yardPoint>;
type Slat={corners:DeckPoint[];sourceX:number;sourceWidth:number};
type BeltMesh={positions:DeckPoint[];uv:DeckPoint[];indices:number[];readonly immutable?:boolean};
type MeshSurface=CanvasRenderingContext2D&{
 drawTexturedMesh?(image:HTMLImageElement,mesh:BeltMesh):void;
 clipStaticPolygon?(points:readonly DeckPoint[]):void;
};
const beltOutline=span(0,oreConveyorLength).map(pin=>yardPoint(...pin));
const hoodClip=([refPin(490,108),refPin(841,108),refPin(883,168),refPin(832,319),refPin(485,418)] as const).map(pin=>yardPoint(...pin));
const fallClip=([[refU(290),refV(220)],[refU(558),refV(225)],[refU(562),refV(305)],[refU(290),refV(352)]] as const).map(pin=>yardPoint(...pin));
function clipPoly(ctx:MeshSurface,points:readonly DeckPoint[]){
 if(ctx.clipStaticPolygon)ctx.clipStaticPolygon(points);
 else{
  ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
  for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);
  ctx.closePath();ctx.clip();
 }
}
function deckPath(ctx:CanvasRenderingContext2D,[a,b,c,d]:readonly DeckPoint[]){
 ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.lineTo(d.x,d.y);ctx.closePath();
}
// The ore lift only advances while a charge is passing. The resting phase
// carries across batches, so key these world coordinates by the exact phase.
let previousShift=NaN;
let previousSlats:Slat[];
let previousMeshShift=NaN;
let previousMesh:BeltMesh;
function deckSlats(motion:number){
 const pitch=13,shift=((motion%pitch)+pitch)%pitch;
 if(shift===previousShift)return previousSlats;
 const slats:Slat[]=[];
 for(let k=shift-pitch;k<oreConveyorLength;k+=pitch){
  const l=Math.max(0,k),r=Math.min(oreConveyorLength,k+pitch);
  if(l>=r)continue;
  slats.push({corners:span(l,r).map(pin=>yardPoint(...pin)),sourceX:226*(l-k)/pitch,sourceWidth:226*(r-l)/pitch});
 }
 previousShift=shift;
 previousSlats=slats;
 return slats;
}
function deckMesh(motion:number,parked:boolean){
 const pitch=13,shift=((motion%pitch)+pitch)%pitch;
 if(shift===previousMeshShift&&(!parked||previousMesh.immutable))return previousMesh;
 const positions:DeckPoint[]=[],uv:DeckPoint[]=[],indices:number[]=[];
 for(const {corners,sourceX,sourceWidth} of deckSlats(motion)){
  const j=positions.length;
  const [a,b,c,d]=corners;
  positions.push(a,b,c,d);
  uv.push({x:sourceX,y:0},{x:sourceX+sourceWidth,y:0},{x:sourceX+sourceWidth,y:146},{x:sourceX,y:146});
  indices.push(j,j+1,j+2,j,j+2,j+3);
 }
 previousMeshShift=shift;
 return previousMesh={positions,uv,indices,immutable:parked};
}
function driveDrum(ctx:CanvasRenderingContext2D,pin:Pin,radius:number,angle:number){
 const c=yardPoint(...pin),r=radius*U;
 ctx.save();ctx.translate(c.x,c.y);
 // Riveted dark cast-iron drive roller hub turning in exact sync with slat travel
 ctx.fillStyle='#1d1510';
 ctx.beginPath();ctx.ellipse(0,0,r*1.08,r*1.04,0,0,Math.PI*2);ctx.fill();
 const rim=ctx.createRadialGradient(-r*.28,-r*.28,r*.08,0,0,r);
 rim.addColorStop(0,'#9d7b54');rim.addColorStop(.55,'#573d28');rim.addColorStop(1,'#291c13');
 ctx.fillStyle=rim;
 ctx.beginPath();ctx.ellipse(0,0,r*.92,r*.88,0,0,Math.PI*2);ctx.fill();
 // Rotating flange ribs & bolt pins so drum motion reads unmistakably on every frame
 ctx.strokeStyle='#241911';ctx.lineWidth=.58*U;
 for(let i=0;i<3;i++){
  const a=angle+i*Math.PI/3;
  ctx.beginPath();ctx.moveTo(Math.cos(a)*r*.78,Math.sin(a)*r*.74);
  ctx.lineTo(-Math.cos(a)*r*.78,-Math.sin(a)*r*.74);ctx.stroke();
 }
 ctx.fillStyle='#c9a374';
 for(let i=0;i<4;i++){
  const a=angle+i*Math.PI/2;
  ctx.beginPath();ctx.ellipse(Math.cos(a)*r*.58,Math.sin(a)*r*.54,.44*U,.42*U,0,0,Math.PI*2);ctx.fill();
 }
 ctx.fillStyle='#2a1d14';ctx.beginPath();ctx.ellipse(0,0,r*.30,r*.28,0,0,Math.PI*2);ctx.fill();
 ctx.fillStyle='#b89060';ctx.beginPath();ctx.ellipse(-r*.08,-r*.08,r*.14,r*.13,0,0,Math.PI*2);ctx.fill();
 ctx.restore();
}
function deck(ctx:MeshSurface,im:HTMLImageElement|undefined,motion:number,parked:boolean){
 deckPath(ctx,beltOutline);ctx.fillStyle='#25201b';ctx.fill();
 if(!im)return;
 if(ctx.drawTexturedMesh){ctx.drawTexturedMesh(im,deckMesh(motion,parked));return}
 for(const {corners,sourceX,sourceWidth} of deckSlats(motion)){
  const [a,b,,d]=corners;
  ctx.save();deckPath(ctx,corners);ctx.clip();ctx.transform(b.x-a.x,b.y-a.y,d.x-a.x,d.y-a.y,a.x,a.y);
  ctx.drawImage(im,sourceX,0,sourceWidth,146,0,0,1,1);ctx.restore();
 }
}
const panMetrics=[[68.78,46.75,32,42],[64.65,46.06,30,41],[68.09,46.76,31,42]] as const;
const oreStart=yardPoint(...oreConveyorIntake),oreEnd=yardPoint(...oreConveyorDischarge);
function occludesOreBelt(b:YardBox){
 const lo=Math.min(oreStart.x,oreEnd.x),hi=Math.max(oreStart.x,oreEnd.x),dx=oreEnd.x-oreStart.x||1;
 const x0=Math.max(lo,Math.min(hi,b.x)),x1=Math.max(lo,Math.min(hi,b.x+b.width));
 const y0=oreStart.y+(oreEnd.y-oreStart.y)*(x0-oreStart.x)/dx;
 const y1=oreStart.y+(oreEnd.y-oreStart.y)*(x1-oreStart.x)/dx;
 return b.y+b.height>=Math.min(y0,y1)-26*U&&b.y<=Math.max(y0,y1)+48*U;
}
export function yardOreConveyorDrawables(ctx:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,view:YardBox,
 shift:YardWorksPose,seconds:number,reduced=false):Draw[]{
 if(!yardOverlaps(view,full))return [];
 const p=yardOreConveyorAt(shift,reduced), get=(name:string)=>images[key(name)];
 const rounds=reduced?0:Math.floor(((Number.isFinite(seconds)?seconds:0)+yardWorksPhaseOffsetSeconds)/yardWorksCadenceSeconds);
 const speed=(oreConveyorLength+2*panPitch+12)/8.78;
 const movement=reduced?0:clamp((shift.time-13.18)/8.78)*8.78*speed+rounds*(oreConveyorLength+2*panPitch+12);
 const parked=reduced||shift.time<13.18||shift.time>=21.96;
 const drawings:Draw[]=[];
 const add=(bounds:YardBox,y:number,draw:()=>void,occludes?:(bounds:YardBox)=>boolean)=>{
  if(yardOverlaps(view,bounds))drawings.push({bounds,y:yardPoint(0,y).y,draw,occludes});
 };
 const paint=(name:string,b:YardBox,y:number,occludes?:(bounds:YardBox)=>boolean)=>{
  const im=get(name);if(im)add(b,y,()=>ctx.drawImage(im,b.x,b.y,b.width,b.height),occludes);
 };
 const depth=refV(523);
 const drumAngle=reduced?0:movement/4.2;
 const lowerDrumPin=refPin(557.1,318.4);
 add(frame,depth-.2,()=>deck(ctx,get('belt-slats'),movement,parked),occludesOreBelt);
 const trestleIm=get('belt-trestle');
 if(trestleIm)add(frame,depth,()=>{
  ctx.drawImage(trestleIm,frame.x,frame.y,frame.width,frame.height);
  driveDrum(ctx,lowerDrumPin,4.1,drumAngle);
 },occludesOreBelt);
 paint('belt-intake',hopper,depth-.05);
 if(!reduced&&shift.time>=13.18&&shift.time<22)for(const pan of yardOrePansAt(shift.time)){
  const asset=2-pan.index,[w,h,ox,oy]=panMetrics[asset], i=['belt-pan-a','belt-pan-b','belt-pan-c'][asset],im=get(i);
  const [u,v]=oreConveyorPoint(pan.distance), b=box(u-ox*factoryReferenceScale,v-oy*factoryReferenceScale,w*factoryReferenceScale,h*factoryReferenceScale);
  if(!im)continue;
  add(b,depth+.02,()=>{
   ctx.save();
   // The far edge of the steel intake hood is in front of the pans.
   clipPoly(ctx,hoodClip);ctx.drawImage(im,b.x,b.y,b.width,b.height);ctx.restore();
  });
 }
 if(p.ore?.stage==='fall'){
  const [u,v]=p.ore.pin,im=get('ore'),b=box(u-11,v-12,22,18);
  const fallT=clamp((shift.time-12)/1.19);
  if(im)add(b,mineLiftDepth+.1,()=>{
   ctx.save();
   clipPoly(ctx,fallClip);
   // Multi-chunk tumbling ore cascade dropping out of the tilted skip into the hopper throat
   for(const [dx,dy,sc,spin] of [[-4.4,-2.6,.68,-1.8],[3.6,1.2,.62,2.1],[0,0,1,1.05]] as const){
    const c=yardPoint(u+dx*(.6+.4*fallT),v+dy*(.5+.5*fallT));
    ctx.save();ctx.translate(c.x,c.y);ctx.rotate(fallT*spin*2.4);
    ctx.drawImage(im,-7*sc*U,-4.5*sc*U,14*sc*U,9*sc*U);
    ctx.restore();
   }
   // Loose falling ore pebbles & grit streaking behind the main rocks
   ctx.fillStyle='#5c4534cc';
   for(let i=0;i<5;i++){
    const px=u-5+i*2.6+Math.sin(fallT*9+i*1.7)*1.4;
    const py=v-5.5+((fallT*2.2+i*.23)%1)*8.5;
    const pt=yardPoint(px,py);
    ctx.beginPath();ctx.ellipse(pt.x,pt.y,(.7+.25*(i%2))*U,.55*U,i,0,Math.PI*2);ctx.fill();
   }
   ctx.restore();
  });
 }
 return drawings;
}
