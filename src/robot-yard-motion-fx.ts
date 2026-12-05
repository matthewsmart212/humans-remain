import {yardPoint,yardUnit as U} from './depot-space';
import {sampleYardDownhillBelt,yardDownhillBeltLength} from './robot-yard-downhill-line';
import {mineLiftDepth} from './robot-yard-mine-lift';
import {lowerActuatorBed,lowerPlateBed,refPin} from './robot-yard-reference';
import type {YardWorksPose} from './robot-yard-works-cycle';
import {yardOverlaps,type YardBox} from './yard-shell-art';

type Pin=readonly [number,number];
type Kind='press-impact'|'press-vent'|'lathe-cut'|'ore-impact'|'ingot-impact';
type Pulse={kind:Kind;age:number;strength:number;seed:number;pin:Pin;depth:number;bounds:YardBox};
type Draw={y:number;bounds:YardBox;draw:()=>void};

// The die, chuck and their workpieces use these same authored machine pins.
// Sort just in front of the respective beds; actors crossing the aisle stay in front.
const press:Pin=[lowerPlateBed[0],lowerPlateBed[1]-.70];
const vent:Pin=[lowerPlateBed[0]-21.1,lowerPlateBed[1]+1.5];
const lathe:Pin=[lowerActuatorBed[0]+1.1,lowerActuatorBed[1]-.85];
const hopper:Pin=refPin(494,309);
const receiver=sampleYardDownhillBelt(yardDownhillBeltLength).pin;
const pressDepth=586.6,latheDepth=596;
const catchDepth=refPin(0,556)[1];

const specs={} as Record<Kind,{pin:Pin;depth:number;bounds:YardBox;life:number}>;
function spec(kind:Kind,pin:Pin,depth:number,left:number,top:number,width:number,height:number,life:number){
 const [u,v]=pin;
 specs[kind]={pin,depth,bounds:{...yardPoint(u+left,v+top),width:width*U,height:height*U},life};
}
spec('press-impact',press,pressDepth,-16,-14,32,29,.44);
spec('press-vent',vent,pressDepth,-22,-32,30,39,1.02);
spec('lathe-cut',lathe,latheDepth,-23,-23,46,36,.54);
spec('ore-impact',hopper,mineLiftDepth+1.1,-22,-24,47,38,.81);
spec('ingot-impact',receiver,catchDepth,-16,-11,33,18,.30);

// Scale the machine's normalized stage back to seconds. Only the real
// fabrication interval may mark the work. Ore and ingot impacts use transfer
// windows, not a generic ambient spark loop.
export function yardWorksMotionFxAt(shift:YardWorksPose,reduced:boolean,materialContact=.337):Pulse[]{
 if(reduced)return [];
 const pulses:Pulse[]=[];
 const emit=(kind:Kind,t:number,when:number,strength:number,seed:number)=>{
  const age=t-when,s=specs[kind];
  if(age>=0&&age<s.life)pulses.push({kind,age,strength,seed,pin:s.pin,depth:s.depth,bounds:s.bounds});
 };
 const p=shift.stations['plates-line'],a=shift.stations['actuator-line'];
 if(p.active){
  const pressElapsed=p.progress*22;
  emit('press-impact',pressElapsed,materialContact*22,1,31);
  emit('press-vent',pressElapsed,.365*22,.93,43);
 }
 if(a.active){
  const latheElapsed=a.progress*27.1;
  for(const [i,delay] of [0,.28,.67,1.03,1.31].entries())
   emit('lathe-cut',latheElapsed,materialContact*27.1-.09+delay,i===1||i===3?1:.78,70+i*13);
 }
 for(const [i,t] of [12.8,35.11,57.11].entries())
  emit('ore-impact',shift.time,t,i===0?1:.70,120+i*13);
 for(const [i,t] of [42.5,44.1].entries())
  emit('ingot-impact',shift.time,t,.78,150+i*13);
 return pulses;
}

const rand=(i:number)=>((Math.imul(i+8423,1597334677)>>>8)&1023)/1023;
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const eased=(x:number)=>1-(1-x)*(1-x);

function soft(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,aspect:number,color:string,alpha:number){
 if(alpha<=.006||r<=0)return;
 ctx.save();ctx.translate(x,y);ctx.scale(r,r*aspect);
 ctx.globalAlpha*=alpha;
 const light=ctx.createRadialGradient(0,0,0,0,0,1);
 light.addColorStop(0,`rgba(${color},1)`);
 light.addColorStop(.42,`rgba(${color},.55)`);
 light.addColorStop(1,`rgba(${color},0)`);
 ctx.fillStyle=light;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
function chips(ctx:CanvasRenderingContext2D,x:number,y:number,p:Pulse){
 const cut=p.kind==='lathe-cut',life=specs[p.kind].life,time=p.age;
 const flash=Math.sin(Math.PI*Math.min(1,time/.15));
 soft(ctx,x,y,(cut?9.2:7.2)*U,.62,cut?'255,164,72':'255,186,96',flash*p.strength*(cut?.56:.48));
 soft(ctx,x,y,(cut?4.2:3.6)*U,.55,'255,246,204',flash*p.strength*(cut?.68:.62));
 const count=cut?13:9;
 for(let i=0;i<count;i++){
  const seed=p.seed+i*11,age=(time-i*(cut?.012:.008))/life;
  if(age<=0||age>=.85)continue;
  const direction=cut?(i%3===0?-1:1):i%2===0?-1:1;
  const dx=direction*lerp(5.5,cut?21.5:14.2,rand(seed)),dy=lerp(5,cut?20.5:13.2,rand(seed+1));
  const point=(t:number)=>[x+dx*t*U,y+(-dy*t+(cut?17:22)*t*t)*U] as const;
  const head=point(age),tail=point(Math.max(0,age-lerp(.065,.155,rand(seed+2))));
  const alpha=Math.min(1,age*18)*((1-age/.86)**1.35)*p.strength;
  ctx.strokeStyle=`rgba(255,${Math.round(lerp(138,214,rand(seed+3)))},78,${alpha*.92})`;
  ctx.lineWidth=lerp(.32,.58,rand(seed+4))*U;
  ctx.beginPath();ctx.moveTo(...tail);ctx.lineTo(...head);ctx.stroke();
  ctx.fillStyle=`rgba(255,244,196,${alpha*.96})`;
  ctx.beginPath();ctx.ellipse(...head,.42*U,.30*U,0,0,Math.PI*2);ctx.fill();
 }
}
function plume(ctx:CanvasRenderingContext2D,x:number,y:number,p:Pulse){
 const steam=p.kind==='press-vent',iron=p.kind==='ingot-impact',life=specs[p.kind].life;
 if(steam){
  // Dense high-pressure steam burst at the side fitting, billowing upward
  // as hydraulic pressure bleeds off without obstructing the operator.
  const thrust=Math.sin(Math.PI*Math.min(1,p.age/.56));
  soft(ctx,x-2.6*U,y-.60*U,4.6*U,.52,'224,232,228',thrust*.42*p.strength);
 }else if(iron){
  const glint=Math.sin(Math.PI*Math.min(1,p.age/.16));
  soft(ctx,x,y-.6*U,3.6*U,.46,'255,214,142',glint*.28*p.strength);
 }
 const count=steam?6:iron?3:5;
 for(let i=0;i<count;i++){
  const seed=p.seed+i*13,age=(p.age-i*(steam?.062:.028))/life;
  if(age<=0||age>=1)continue;
  const t=eased(age),alpha=Math.sin(Math.PI*age)*(1-age)**.68*p.strength;
  const drift=steam?-lerp(2.8,10.8,rand(seed)):lerp(-8.5,12.5,rand(seed));
  const lift=steam?lerp(9,20.5,rand(seed+1)):iron?lerp(1.5,4.2,rand(seed+1)):lerp(5,12.5,rand(seed+1));
  const r=(lerp(1.2,steam?7.4:iron?3.9:6.8,t)*(1+rand(seed+2)*.26))*U;
  const px=x+drift*t*U,py=y-lift*t*U;
  soft(ctx,px,py,r,steam?.84:.63,steam?'216,224,218':iron?'192,174,146':'164,132,96',alpha*(steam?.66:iron?.24:.48));
  if(!steam&&!iron){
   const q=age**.85;
   const gx=x+drift*q*1.25*U,gy=y+(-lift*q+13.5*q*q)*U;
   ctx.fillStyle=i%2===0?`rgba(255,196,118,${alpha*.72})`:`rgba(148,116,84,${alpha*.78})`;
   ctx.beginPath();ctx.ellipse(gx,gy,.48*U,.36*U,0,0,Math.PI*2);ctx.fill();
  }
 }
}

export function yardWorksMotionFxDrawables(ctx:CanvasRenderingContext2D,view:YardBox,shift:YardWorksPose,
 reduced:boolean,materialContact=.337):Draw[]{
 return yardWorksMotionFxAt(shift,reduced,materialContact).filter(p=>yardOverlaps(view,p.bounds)).map(p=>{
  const {x,y}=yardPoint(...p.pin);
  return {bounds:p.bounds,y:yardPoint(0,p.depth).y,draw:()=>{
   ctx.save();
   if(p.kind==='lathe-cut'||p.kind==='press-impact')chips(ctx,x,y,p);
   else plume(ctx,x,y,p);
   ctx.restore();
  }};
 });
}
