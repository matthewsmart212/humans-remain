import {yardPoint,yardUnit as U} from './depot-space';
import {yardCampIngotWorldImage} from './robot-yard-ingot-art';
import {refPin,referenceFoundry} from './robot-yard-reference';
import {robotYardFixtures} from './robot-yard-fixtures';
import type {YardWorksPose} from './robot-yard-works-cycle';
import {yardOverlaps,type YardBox} from './yard-shell-art';

type Pin=readonly [number,number];
type Point={x:number;y:number};
type Images=Record<string,HTMLImageElement>;
type Draw={y:number;bounds:YardBox;draw:()=>void};

const artRoot='/survival/reclamation-robot-yard/';
const ingotKey='robot-yard:works-ingot',crucibleKey='robot-yard:works-casting-crucible';
const shellKey='robot-yard:ref-foundry';
export const yardIngotCastingSources={
 [ingotKey]:yardCampIngotWorldImage,
 [crucibleKey]:artRoot+'works-casting-crucible.webp',
 [shellKey]:artRoot+'ref-foundry.webp',
};
export const yardIngotCastRelease=31;
export const yardIngotCastPins=[refPin(1009,211),refPin(1033,211)] as const;
export const yardIngotDimensions={width:10.4,height:5.6};
export const yardIngotCastingBounds={...yardPoint(...refPin(934,109)),width:70*U,height:68*U};
type Pocket={pin:Pin;surface:Pin;fill:number;hot:number;solid:number};
type Stream={from:Pin;to:Pin;rate:number};
export type YardIngotCastingPose={axis:Pin;spout:Pin;tilt:number;pockets:readonly [Pocket,Pocket];stream?:Stream;thermal:number;carriage:Pin;journals:readonly [Pin,Pin]};

const clamp=(x:number)=>Math.min(1,Math.max(0,x));
const ease=(t:number,a:number,b:number)=>{const v=clamp((t-a)/(b-a));return v*v*(3-2*v)};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const between=(a:Pin,b:Pin,t:number):Pin=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
const cycles=[
 {open:28.15,close:29.08,set:29.59},
 {open:29.43,close:30.28,set:30.75},
] as const;
const parked=refPin(993,165);
const pocketDepth=Math.max(yardPoint(0,referenceFoundry.stageDepth).y,robotYardFixtures.find(f=>f.id==='foundry-casting-molds')?.depth??0)+.16*U;
// Physical center on the front of the foundry mouth, from the artwork. The
// spout is the low visible lip of the detachable casting cradle cutout.
const cradle={width:21.315,height:18.705,pivotX:.50,pivotY:.50,spoutX:.802,spoutY:.953};
export const yardCastingGuide={left:refPin(944,127),right:refPin(1066,127)} as const;
function onVessel(axis:Pin,tilt:number,x:number,y:number):Pin {
 const dx=(x-cradle.pivotX)*cradle.width,dy=(y-cradle.pivotY)*cradle.height;
 return [axis[0]+dx*Math.cos(tilt)-dy*Math.sin(tilt),axis[1]+dx*Math.sin(tilt)+dy*Math.cos(tilt)];
}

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
 const workAxis:Pin=between(refPin(997,171),refPin(1021,171),traverse);
 const axis=between(parked,workAxis,deployment);
 const f=flowAt(time,0),g=flowAt(time,1);
 const tilt=-.073+.045*deployment+.224*Math.max(f,g);
 const spout=onVessel(axis,tilt,cradle.spoutX,cradle.spoutY);
 const carriage:Pin=[axis[0]-1.5,yardCastingGuide.left[1]];
 const journals=[onVessel(axis,tilt,.263,.564),onVessel(axis,tilt,.84,.374)] as const;
 const stream=f>0?{from:spout,to:pockets[0].surface,rate:f}:g>0?{from:spout,to:pockets[1].surface,rate:g}:undefined;
 const thermal=.17+.83*ease(time,21,28)*(1-ease(time,30.8,33.5));
 return {axis,spout,tilt,pockets,stream,thermal,carriage,journals};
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

// Crop existing weathered steel: a riveted I-beam from the right facade and a
// clamp flange from a vertical member. Integer sampling preserves the paint.
const beamCrop=[591,188,72,15] as const,shoeCrop=[641,181,12,24] as const;
function steel(ctx:CanvasRenderingContext2D,image:HTMLImageElement,crop:readonly[number,number,number,number],x:number,y:number,w:number,h:number){
 ctx.drawImage(image,...crop,x,y,w,h);
}
function pinHead(ctx:CanvasRenderingContext2D,x:number,y:number,r:number){
 ctx.fillStyle='#2b211ccd';ctx.beginPath();ctx.ellipse(x+.26,y+.34,r+.30,r+.25,0,0,Math.PI*2);ctx.fill();
 ctx.save();ctx.translate(x,y);ctx.scale(r,r);
 const g=ctx.createLinearGradient(-1,-1,1,1);
 g.addColorStop(0,'#bca282');g.addColorStop(.37,'#746254');g.addColorStop(1,'#352720');
 ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(0,0,1,.93,0,0,Math.PI*2);ctx.fill();
 ctx.restore();
 ctx.fillStyle='#342923';ctx.fillRect(x-r*.23,y-r*.59,r*.41,r*1.02);
}
type CastMesh={positions:Point[];uv:Point[];indices:number[];readonly immutable?:boolean};
type CastContext=CanvasRenderingContext2D&{drawTexturedMesh?(image:HTMLImageElement,mesh:CastMesh):void};
function buildCastMesh(rects:readonly {crop:readonly [number,number,number,number];x:number;y:number;w:number;h:number}[]):CastMesh{
 const positions:Point[]=[],uv:Point[]=[],indices:number[]=[];
 for(const {crop:[sx,sy,sw,sh],x,y,w,h} of rects){
  const j=positions.length;
  positions.push({x,y},{x:x+w,y},{x:x+w,y:y+h},{x,y:y+h});
  uv.push({x:sx,y:sy},{x:sx+sw,y:sy},{x:sx+sw,y:sy+sh},{x:sx,y:sy+sh});
  indices.push(j,j+1,j+2,j,j+2,j+3);
 }
 return {positions,uv,indices,immutable:true};
}
const rigLength=yardCastingGuide.right[0]-yardCastingGuide.left[0];
const rigShoesMesh=buildCastMesh([
 {crop:shoeCrop,x:1-3.5,y:-5.7,w:7,h:11.4},
 {crop:shoeCrop,x:rigLength-1-3.5,y:-5.7,w:7,h:11.4},
]);
const rigBeamMesh=buildCastMesh([
 {crop:beamCrop,x:0,y:-2.35,w:rigLength/3+.08,h:4.6},
 {crop:beamCrop,x:rigLength/3,y:-2.35,w:rigLength/3+.08,h:4.6},
 {crop:beamCrop,x:2*rigLength/3,y:-2.35,w:rigLength/3+.08,h:4.6},
]);
function castRig(ctx:CastContext,images:Images,p:YardIngotCastingPose,front=false){
 const image=images[shellKey];
 if(!image||!images[crucibleKey])return;
 const {left,right}=yardCastingGuide,base=yardPoint(...left),length=right[0]-left[0];
 const local=(pin:Pin)=>({x:pin[0]-left[0],y:pin[1]-left[1]});
 const shoe=local(p.carriage),near=local(p.journals[0]),far=local(p.journals[1]);
 ctx.save();ctx.translate(base.x,base.y);ctx.scale(U,U);
 if(front){
  pinHead(ctx,near.x,near.y,1.32);
 }else{
  // Surface-mounted end shoes remain on the furnace shell; no new floor posts
  // are imposed on the player route. The slide is captured by two guide lips.
  for(const x of [1,length-1]){
   ctx.fillStyle='#231913bb';ctx.fillRect(x-3.9,-5.5,8.4,11.6);
  }
  if(ctx.drawTexturedMesh)ctx.drawTexturedMesh(image,rigShoesMesh);
  else for(const x of [1,length-1])steel(ctx,image,shoeCrop,x-3.5,-5.7,7,11.4);
  for(const x of [1,length-1]){
   pinHead(ctx,x,-4.1,.74);pinHead(ctx,x,4.05,.74);
  }
  ctx.fillStyle='#291d16d9';ctx.fillRect(0,-2.1,length,5.6);
  if(ctx.drawTexturedMesh)ctx.drawTexturedMesh(image,rigBeamMesh);
  else for(let i=0;i<3;i++)steel(ctx,image,beamCrop,i*length/3,-2.35,length/3+.08,4.6);
  for(let i=1;i<3;i++){
   const l=i*length/3;
   ctx.fillStyle='#31251f';ctx.fillRect(l-.18,-2.27,.30,4.38);pinHead(ctx,l+.78,-1.7,.39);
  }
  ctx.fillStyle='#251d1a';ctx.fillRect(0,-.64,length,1.04);
  steel(ctx,image,[597,188,55,4],0,1.38,length,.92);
  // Both arms share the sliding shoe; the clevis terminates at the painted
  // journals and follows them as the body tilts. Each link is itself painted.
  const strut=(x:number,y:number,to:{x:number;y:number},w:number)=>{
   const dx=to.x-x,dy=to.y-y,span=Math.hypot(dx,dy);
   ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(dy,dx));
   ctx.fillStyle='#271d19';ctx.fillRect(-.55,-w/2,span+1.55,w);
   // Rotate a true vertical strip on the shell into the link's local axis.
   ctx.save();ctx.rotate(Math.PI/2);
   steel(ctx,image,[560,225,10,45],-w/2+.31,-span-.56,w-.60,span+.8);
   ctx.restore();
   ctx.restore();
  };
  strut(shoe.x+3.15,1.45,far,2.6);
  strut(shoe.x-2.65,2.2,near,3.1);
  steel(ctx,image,shoeCrop,shoe.x-5.55,-3.8,11.1,7.4);
  steel(ctx,image,[597,188,28,12],shoe.x-3.9,-1.8,7.8,5.3);
  pinHead(ctx,shoe.x-3.55,-1.05,.82);pinHead(ctx,shoe.x+3.56,-1.05,.82);
  pinHead(ctx,far.x,far.y,1);
 }
 ctx.restore();
}

const hotPixelsWorld=([[.48,.61],[.53,.72],[.64,.79],[.74,.896],[.80,.95],[.867,.902],[.919,.79],[.953,.68],[.884,.62],[.756,.572],[.62,.575]] as const)
 .map(([x,y])=>[(x-cradle.pivotX)*cradle.width*U,(y-cradle.pivotY)*cradle.height*U] as const);

function crucible(ctx:CanvasRenderingContext2D,images:Images,p:YardIngotCastingPose){
 const image=images[crucibleKey];
 // Delay the head until the attachment's painted texture is available.
 if(!image||!images[shellKey])return;
 const at=yardPoint(...p.axis);

 ctx.save();ctx.translate(at.x,at.y);ctx.rotate(p.tilt);
 {
  ctx.drawImage(image,-cradle.width*cradle.pivotX*U,-cradle.height*cradle.pivotY*U,cradle.width*U,cradle.height*U);
  // Contain the heat attenuation in the original painted molten interior;
  // a cold phase does not appear to be casting while the head is parked.
  const shadeAlpha=.81*(1-p.thermal);
  if(shadeAlpha>.002){
   const cx=-.25*U,cy=-.45*U;
   ctx.save();ctx.translate(cx,cy);ctx.scale(7.8*U,7.8*U);
   const shade=ctx.createRadialGradient(0,0,0,0,0,1);
   shade.addColorStop(0,'#342319');shade.addColorStop(.75,'#36271e9a');shade.addColorStop(1,'#513b2b00');
   ctx.globalAlpha*=shadeAlpha;ctx.fillStyle=shade;
   ctx.beginPath();ctx.ellipse(0,0,7.9/7.8,4.2/7.8,0,0,Math.PI*2);ctx.fill();ctx.restore();
  }
  // The PNG includes a hot drop at the tip; close/dim the cast in place while
  // the trunnion resets, so the baked brightness cannot suggest a phantom pour.
  const dimAlpha=1-(p.stream?.rate??0);
  if(dimAlpha>.002){
   ctx.save();
   shape(ctx,hotPixelsWorld);
   const tone=ctx.createLinearGradient(0,1.75*U,0,8.25*U);
   tone.addColorStop(0,'#2a181600');tone.addColorStop(.54,'#3a1b0d9e');tone.addColorStop(1,'#1c120def');
   ctx.globalAlpha*=dimAlpha;ctx.fillStyle=tone;ctx.fill();ctx.restore();
  }
 }
 ctx.restore();
 // A warm halo lives at the metal lip itself and never fills the apron.
 if(p.stream)pool(ctx,yardPoint(...p.spout),6.2,4.8,p.stream.rate*.38);
}
function stockIngot(ctx:CanvasRenderingContext2D,images:Images,at:Point){
 const w=yardIngotDimensions.width*U,h=yardIngotDimensions.height*U,image=images[ingotKey];
 if(image)ctx.drawImage(image,at.x-w/2,at.y-h/2,w,h);

}
function castPocket(ctx:CanvasRenderingContext2D,images:Images,state:Pocket,seconds:number){
 if(!state.fill)return;
 const at=yardPoint(...state.surface),f=state.fill,hot=state.hot;
 const left=mix(-1.5,-4.25,f),right=mix(1.6,4.3,f);
 pool(ctx,at,10.3,5.5,hot*.33);
 // Liquid stretches toward the four walls, and is strictly confined to the
 // open pocket: it is not a free-floating light on top of the table.
 if(1-state.solid>.002){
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
 }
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
 const draws:Draw[]=[{
  y:pocketDepth-.09*U,bounds:yardIngotCastingBounds,draw:()=>castRig(ctx,images,p)
 },{y:pocketDepth+.035*U,bounds:yardIngotCastingBounds,draw:()=>{
  crucible(ctx,images,p);castRig(ctx,images,p,true);
 }}];
 if(p.pockets.some(m=>m.fill>0)||p.stream){
  draws.push({y:pocketDepth,bounds:yardIngotCastingBounds,draw:()=>{
   for(const f of p.pockets)castPocket(ctx,images,f,clock);
   if(p.stream&&images[shellKey]&&images[crucibleKey])castStream(ctx,p.stream,clock);
  }});
 }
 return draws;
}
