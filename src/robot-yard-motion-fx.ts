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
 const flash=Math.sin(Math.PI*Math.min(1,time/.14));
 soft(ctx,x,y, (cut?8:6)*U,.60,cut?'255,169,88':'255,191,111',flash*p.strength*(cut?.42:.31));
 for(let i=0;i<(cut?9:5);i++){
  const seed=p.seed+i*11,age=(time-i*(cut?.014:.009))/life;
  if(age<=0||age>=.85)continue;
  const direction=cut?(i===0?-1:1):i%2===0?-1:1;
  const dx=direction*lerp(6,cut?24:15,rand(seed)),dy=lerp(5,cut?23:14,rand(seed+1));
  const point=(t:number)=>[x+dx*t*U,y+(-dy*t+(cut?18:24)*t*t)*U] as const;
  const head=point(age),tail=point(Math.max(0,age-lerp(.055,.145,rand(seed+2))));
  const alpha=Math.min(1,age*17)*((1-age/.86)**1.4)*p.strength;
  ctx.strokeStyle=`rgba(255,${Math.round(lerp(142,206,rand(seed+3)))},83,${alpha*.85})`;
  ctx.lineWidth=lerp(.28,.52,rand(seed+4))*U;
  ctx.beginPath();ctx.moveTo(...tail);ctx.lineTo(...head);ctx.stroke();
  ctx.fillStyle=`rgba(255,233,174,${alpha*.91})`;
  ctx.beginPath();ctx.ellipse(...head,.38*U,.27*U,0,0,Math.PI*2);ctx.fill();
 }
}
function plume(ctx:CanvasRenderingContext2D,x:number,y:number,p:Pulse){
 const steam=p.kind==='press-vent',iron=p.kind==='ingot-impact',life=specs[p.kind].life;
 if(steam){
  // Dense start at the side fitting, then the plume loosens and curls up
  // as pressure bleeds off. Leave the operator and the bed unobstructed.
  const thrust=Math.sin(Math.PI*Math.min(1,p.age/.60));
  soft(ctx,x-2.4*U,y-.60*U,3.9*U,.48,'205,215,211',thrust*.29*p.strength);
 }
 for(let i=0;i<(iron?3:4);i++){
  const seed=p.seed+i*13,age=(p.age-i*(steam?.085:.03))/life;
  if(age<=0||age>=1)continue;
  const t=eased(age),alpha=Math.sin(Math.PI*age)*(1-age)**.7*p.strength;
  const drift=steam?-lerp(3,11,rand(seed)):lerp(-8,12,rand(seed));
  const lift=steam?lerp(10,21,rand(seed+1)):iron?lerp(1.5,4,rand(seed+1)):lerp(5,12,rand(seed+1));
  const r=(lerp(1.1,steam?7.1:iron?3.6:6.5,t)*(1+rand(seed+2)*.3))*U;
  const px=x+drift*t*U,py=y-lift*t*U;
  soft(ctx,px,py,r,steam?.84:.63,steam?'203,211,205':iron?'183,164,136':'163,134,100',alpha*(steam?.60:iron?.17:.39));
  if(!steam&&!iron&&i!==2){
   const q=age**.85;
   ctx.fillStyle=`rgba(170,137,99,${alpha*.69})`;
   ctx.beginPath();ctx.ellipse(x+drift*q*1.3*U,y+(-lift*q+14*q*q)*U,.46*U,.34*U,0,0,Math.PI*2);ctx.fill();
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
