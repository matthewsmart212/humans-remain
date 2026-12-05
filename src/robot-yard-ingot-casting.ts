import {yardPoint,yardUnit as U} from './depot-space';
import {furnaceU,referenceFoundry} from './robot-yard-reference';
import {robotYardFixtures} from './robot-yard-fixtures';
import type {YardWorksPose} from './robot-yard-works-cycle';
import {yardOverlaps,type YardBox} from './yard-shell-art';

type Pin=readonly [number,number];
type Point={x:number;y:number};
type Images=Record<string,HTMLImageElement>;
type Draw={y:number;bounds:YardBox;draw:()=>void};

const artRoot='/survival/reclamation-robot-yard/';
const ingotKey='robot-yard:works-ingot',crucibleKey='robot-yard:works-casting-crucible';
const fallbackLadle='robot-yard:works-ladle';
export const yardIngotCastingSources={
 [ingotKey]:artRoot+'works-ingot.webp',
 [crucibleKey]:artRoot+'works-casting-crucible.webp',
 [fallbackLadle]:artRoot+'works-ladle.webp',
};
export const yardIngotCastRelease=31;
export const yardIngotCastPins=[[furnaceU(861),398],[furnaceU(886),398]] as const;
export const yardIngotDimensions={width:10.4,height:5.6};
export const yardIngotCastingBounds={...yardPoint(furnaceU(831),343),width:88*U,height:71*U};
type Pocket={pin:Pin;surface:Pin;fill:number;hot:number;solid:number};
type Stream={from:Pin;to:Pin;rate:number};
export type YardIngotCastingPose={axis:Pin;spout:Pin;tilt:number;pockets:readonly [Pocket,Pocket];stream?:Stream;thermal:number};

const clamp=(x:number)=>Math.min(1,Math.max(0,x));
const ease=(t:number,a:number,b:number)=>{const v=clamp((t-a)/(b-a));return v*v*(3-2*v)};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const between=(a:Pin,b:Pin,t:number):Pin=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
const cycles=[
 {open:28.15,close:29.08,set:29.59},
 {open:29.43,close:30.28,set:30.75},
] as const;
const parked=[furnaceU(873),368.2] as const;
const pocketDepth=Math.max(yardPoint(0,referenceFoundry.stageDepth).y,robotYardFixtures.find(f=>f.id==='foundry-casting-molds')?.depth??0)+.16*U;
// Physical center on the front of the foundry mouth, from the artwork. The
// spout is the low visible lip of the detachable casting cradle cutout.
const cradle={width:26.5,height:24.6,pivotX:.51,pivotY:.53,spoutX:.51,spoutY:.64};

function pocket(index:0|1,time:number):Pocket {
 const pin=yardIngotCastPins[index],{open,close,set}=cycles[index];
 const surface:Pin=[pin[0],pin[1]-.65];
 if(time<open||time>=yardIngotCastRelease)return {pin,surface,fill:0,hot:0,solid:0};
 return {pin,surface,fill:ease(time,open+.055,close-.075),solid:ease(time,close-.06,set),
  hot:.18+.82*(1-ease(time,close-.03,31.05))};
}

export function yardIngotCastingAt(shift:Pick<YardWorksPose,'time'>,reduced=false):YardIngotCastingPose {
 const time=reduced?0:shift.time;
 const pockets:[Pocket,Pocket]=[pocket(0,time),pocket(1,time)];
 // Roll side-to-side only while the outlet is shut; the head doesn't
 // teleport between pockets and finishes on its initial furnace seat.
 const deployment=ease(time,27.72,28.20)*(1-ease(time,30.36,31.18));
 const traverse=ease(time,29.10,29.44);
 const workAxis:Pin=between([furnaceU(862.6),373.1],[furnaceU(883),373.1],traverse);
 const axis=between(parked,workAxis,deployment);
 const f=flowAt(time,0),g=flowAt(time,1);
 const tilt=.065*deployment+.16*Math.max(f,g);
 const dx=(cradle.spoutX-cradle.pivotX)*cradle.width,dy=(cradle.spoutY-cradle.pivotY)*cradle.height;
 const spout:Pin=[axis[0]+dx*Math.cos(tilt)-dy*Math.sin(tilt),axis[1]+dx*Math.sin(tilt)+dy*Math.cos(tilt)];
 const stream=f>0?{from:spout,to:pockets[0].surface,rate:f}:g>0?{from:spout,to:pockets[1].surface,rate:g}:undefined;
 const thermal=.17+.83*ease(time,21,28)*(1-ease(time,30.8,33.5));
 return {axis,spout,tilt,pockets,stream,thermal};
}

function flowAt(time:number,index:0|1){
 const {open,close}=cycles[index];
 return ease(time,open,open+.14)*(1-ease(time,close-.14,close));
}

function shape(ctx:CanvasRenderingContext2D,points:readonly (readonly [number,number])[]){
 ctx.beginPath();points.forEach(([x,y],index)=>index?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
}
function pool(ctx:CanvasRenderingContext2D,p:Point,rx:number,ry:number,opacity:number,warm=true){
 if(opacity<=.003)return;
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(rx*U,ry*U);
 const g=ctx.createRadialGradient(0,0,.02,0,0,1);
 g.addColorStop(0,warm?'#ff9b3d':'#ffd09d');
 g.addColorStop(.45,warm?'#e26c214d':'#d5884d40');
 g.addColorStop(1,'#e26c2100');
 ctx.globalAlpha*=opacity;ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
}

function cradleTrack(ctx:CanvasRenderingContext2D,images:Images){
 const art=images['robot-yard:ref-foundry'];
 const p=yardPoint(furnaceU(849),369.5);
 ctx.save();ctx.translate(p.x,p.y);
 // Register the toothed guide to the furnace doorstep. Both cast-lug
 // positions stay inside it throughout the traverse.
 ctx.fillStyle='#271e16a8';ctx.fillRect(-.5*U,.55*U,48*U,2.8*U);
 if(art)ctx.drawImage(art,363,454,175,16,0,-.5*U,47*U,3.9*U);
 else{
  ctx.fillStyle='#70503a';ctx.fillRect(0,0,47*U,2.3*U);
  ctx.fillStyle='#9b7754';ctx.fillRect(0,-.25*U,47*U,.53*U);
 }
 for(const off of [1.5,45.2]){
  ctx.fillStyle='#382c21';ctx.fillRect(off*U,-1.25*U,.8*U,3.8*U);
  ctx.fillStyle='#aa7745';ctx.fillRect(off*U,-1.05*U,.34*U,3.3*U);
 }
 ctx.restore();
}

function crucible(ctx:CanvasRenderingContext2D,images:Images,p:YardIngotCastingPose){
 const image=images[crucibleKey],old=images[fallbackLadle];
 if(!image&&!old)return;
 const at=yardPoint(...p.axis);
 cradleTrack(ctx,images);
 ctx.save();ctx.translate(at.x,at.y);ctx.rotate(p.tilt);
 if(image){
  ctx.drawImage(image,-cradle.width*cradle.pivotX*U,-cradle.height*cradle.pivotY*U,cradle.width*U,cradle.height*U);
  // Contain the heat attenuation in the original painted molten interior;
  // a cold phase does not appear to be casting while the head is parked.
  const cx=-.25*U,cy=-.45*U;
  const shade=ctx.createRadialGradient(cx,cy,0,cx,cy,7.8*U);
  shade.addColorStop(0,'#342319');shade.addColorStop(.75,'#36271e9a');shade.addColorStop(1,'#513b2b00');
  ctx.save();ctx.globalAlpha*=.81*(1-p.thermal);ctx.fillStyle=shade;
  ctx.beginPath();ctx.ellipse(cx,cy,7.9*U,4.2*U,0,0,Math.PI*2);ctx.fill();ctx.restore();
 }else ctx.drawImage(old,-10.6*U,-4.3*U,20.8*U,15*U);
 ctx.restore();
 // A warm halo lives at the metal lip itself and never fills the apron.
 if(p.stream)pool(ctx,yardPoint(...p.spout),6.2,4.8,p.stream.rate*.38);
}
function stockIngot(ctx:CanvasRenderingContext2D,images:Images,at:Point){
 const w=yardIngotDimensions.width*U,h=yardIngotDimensions.height*U,image=images[ingotKey];
 if(image)ctx.drawImage(image,at.x-w/2,at.y-h/2,w,h);
 else{
  ctx.save();ctx.translate(at.x,at.y);ctx.scale(w,h);
  shape(ctx,[[-.5,.27],[-.41,-.26],[.36,-.48],[.50,.08],[.43,.43],[-.44,.45]]);
  ctx.fillStyle='#756156';ctx.fill();
  shape(ctx,[[-.5,.27],[-.41,-.26],[.36,-.48],[.43,.10],[-.47,.35]]);
  const tone=ctx.createLinearGradient(0,-.45,0,.38);
  tone.addColorStop(0,'#c0947b');tone.addColorStop(.4,'#b29383');tone.addColorStop(1,'#78655d');
  ctx.fillStyle=tone;ctx.fill();
  ctx.strokeStyle='#d7b094';ctx.lineWidth=.045;ctx.stroke();
  ctx.restore();
 }
}
function castPocket(ctx:CanvasRenderingContext2D,images:Images,state:Pocket,seconds:number){
 if(!state.fill)return;
 const at=yardPoint(...state.surface),f=state.fill,hot=state.hot;
 const left=mix(-3.0,-7.0,f),right=mix(3.1,7.25,f);
 pool(ctx,at,10.3,5.5,hot*.33);
 // Liquid stretches toward the four walls, and is strictly confined to the
 // open pocket: it is not a free-floating light on top of the table.
 ctx.save();ctx.translate(at.x,at.y);ctx.scale(U,U);
 const liquid=[[left,-1.3],[right-1.2,-1.3],[right,1.6],[left-.45,1.6]] as const;
 shape(ctx,liquid);ctx.clip();
 const melt=ctx.createLinearGradient(0,-1.3,0,1.65);
 melt.addColorStop(0,'#a32c0a');melt.addColorStop(.28,'#f24009');melt.addColorStop(.57,'#ffa326');melt.addColorStop(1,'#e65713');
 ctx.globalAlpha*=1-state.solid;
 ctx.fillStyle=melt;ctx.fillRect(left-.5,-1.4,right-left+.55,3.2);
 for(let i=0;i<4;i++){
  const ripple=(Math.cos(seconds*13+i*2)+1)/2;
  const x=mix(left+.1,right-1.6,(i+.15)/4);
  ctx.fillStyle='#ffd36bab';ctx.fillRect(x,-.56+ripple*.94,.75+.55*ripple,.19+ripple*.16);
 }
 ctx.restore();
 if(state.solid>0){
  const pin=yardPoint(...state.pin);
  ctx.save();ctx.globalAlpha*=state.solid;stockIngot(ctx,images,pin);ctx.restore();
  pool(ctx,{x:pin.x,y:pin.y-.1*U},5.8,2.6,hot*.28,false);
 }
}

function sampleStream(stream:Stream,t:number,seconds:number){
 const q=t*t,xy=between(stream.from,stream.to,t);
 // A stream falls nearly straight at its head; acceleration shifts the
 // centre near the lip and the base splashes at the same painted pocket.
 const travelX=stream.from[0]+(stream.to[0]-stream.from[0])*(.35*t+.65*q);
 const flutter=Math.sin(seconds*19+t*8)*.35*Math.sin(Math.PI*t);
 return yardPoint(travelX+flutter,xy[1]);
}
function castStream(ctx:CanvasRenderingContext2D,state:Stream,seconds:number){
 const points=Array.from({length:12},(_,i)=>sampleStream(state,i/11,seconds));
 const stroke=(color:string|CanvasGradient,width:number)=>{
  ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
  ctx.strokeStyle=color;ctx.lineWidth=width*U;ctx.stroke();
 };
 ctx.save();ctx.globalAlpha*=state.rate;
 const head=points[0],tail=points.at(-1)!;
 const energy=ctx.createLinearGradient(head.x,head.y,tail.x,tail.y);
 energy.addColorStop(0,'#ff7b1b');energy.addColorStop(.31,'#ffcf65');energy.addColorStop(.66,'#fff6a1');energy.addColorStop(1,'#ffac37');
 stroke('#e8641b41',4.8);
 stroke('#e2390d',2.9);
 stroke(energy,1.64);
 for(let i=0;i<3;i++){
  const t=(seconds*(2.23+i*.33)+i*.319)%1,travel=Math.sin(t*Math.PI);
  const x=tail.x+(i-1)*3.5*t*U,y=tail.y-travel*(2.7+i*.33)*U;
  ctx.fillStyle=i===1?'#ffc153d8':'#ef8032b0';
  ctx.beginPath();ctx.ellipse(x,y,(.18+.31*(1-t))*U,(.17+.18*(1-t))*U,0,0,Math.PI*2);ctx.fill();
 }
 ctx.restore();pool(ctx,tail,6.2,3.9,state.rate*.52);
}

export function yardIngotCastingDrawables(ctx:CanvasRenderingContext2D,images:Images,view:YardBox,
 shift:Pick<YardWorksPose,'time'>,seconds:number,reduced:boolean):Draw[]{
 if(!yardOverlaps(view,yardIngotCastingBounds))return [];
 const p=yardIngotCastingAt(shift,reduced),clock=reduced?0:Number.isFinite(seconds)?Math.max(0,seconds):0;
 const draws:Draw[]=[{y:yardPoint(0,390.9).y,bounds:yardIngotCastingBounds,draw:()=>crucible(ctx,images,p)}];
 if(p.pockets.some(m=>m.fill>0)||p.stream){
  draws.push({y:pocketDepth,bounds:yardIngotCastingBounds,draw:()=>{
   for(const f of p.pockets)castPocket(ctx,images,f,clock);
   if(p.stream)castStream(ctx,p.stream,clock);
  }});
 }
 return draws;
}
