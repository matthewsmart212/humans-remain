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
// spout is the low visible lip of the riveted cast-iron pouring crucible.
const cradle={width:21.315,height:18.705,pivotX:.50,pivotY:.50,spoutX:.828,spoutY:.845};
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
   ctx.fillStyle='#19110cd6';ctx.fillRect(x-4.2,-5.6,8.9,12.2);
  }
  if(ctx.drawTexturedMesh)ctx.drawTexturedMesh(image,rigShoesMesh);
  else for(const x of [1,length-1])steel(ctx,image,shoeCrop,x-3.5,-5.7,7,11.4);
  for(const x of [1,length-1]){
   ctx.strokeStyle='#1c130e';ctx.lineWidth=.58;ctx.strokeRect(x-3.55,-5.7,7.1,11.4);
   ctx.fillStyle='#9e7d5748';ctx.fillRect(x-3.1,-5.25,6.2,.65);
   pinHead(ctx,x,-4.1,.74);pinHead(ctx,x,4.05,.74);
  }
  // Drop shadow & dark riveted steel I-beam rail with recessed slide track
  ctx.fillStyle='#19110cc8';ctx.fillRect(0,-1.8,length,6.2);
  if(ctx.drawTexturedMesh)ctx.drawTexturedMesh(image,rigBeamMesh);
  else for(let i=0;i<3;i++)steel(ctx,image,beamCrop,i*length/3,-2.35,length/3+.08,4.6);
  // Darken & unify rail flanges so the cropped beam reads as one cohesive forged I-beam
  const flange=ctx.createLinearGradient(0,-2.45,0,2.45);
  flange.addColorStop(0,'rgba(44,31,22,.68)');flange.addColorStop(.18,'rgba(128,96,65,.32)');
  flange.addColorStop(.5,'rgba(24,17,13,.82)');flange.addColorStop(.82,'rgba(98,71,48,.38)');
  flange.addColorStop(1,'rgba(28,19,14,.85)');
  ctx.fillStyle=flange;ctx.fillRect(0,-2.4,length,4.85);
  ctx.strokeStyle='#1b120d';ctx.lineWidth=.48;ctx.strokeRect(0,-2.4,length,4.85);
  ctx.fillStyle='#c49c6e58';ctx.fillRect(.4,-2.15,length-.8,.36);
  ctx.fillStyle='#19120e';ctx.fillRect(.4,-.52,length-.8,1.12);
  for(let i=1;i<3;i++){
   const l=i*length/3;
   ctx.fillStyle='#241913';ctx.fillRect(l-.25,-2.35,.50,4.7);
   pinHead(ctx,l+.85,-1.65,.38);pinHead(ctx,l+.85,1.65,.38);
  }
  // Both arms share the sliding shoe; the clevis terminates at the painted
  // journals and follows them as the body tilts. Each link is dark riveted iron.
  const strut=(x:number,y:number,to:{x:number;y:number},w:number)=>{
   const dx=to.x-x,dy=to.y-y,span=Math.hypot(dx,dy);
   ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(dy,dx));
   ctx.fillStyle='#1c1410';ctx.fillRect(-.6,-w/2-.2,span+1.65,w+.4);
   ctx.save();ctx.rotate(Math.PI/2);
   steel(ctx,image,[560,225,10,45],-w/2+.31,-span-.56,w-.60,span+.8);
   ctx.restore();
   ctx.fillStyle='rgba(40,28,20,.46)';ctx.fillRect(-.3,-w/2+.2,span+1.0,w-.4);
   ctx.fillStyle='rgba(198,162,118,.34)';ctx.fillRect(0,-w/2+.32,span,.34);
   ctx.restore();
  };
  strut(shoe.x+3.15,1.45,far,2.6);
  strut(shoe.x-2.65,2.2,near,3.1);
  // Travelling roller carriage block with bolted cap plates
  ctx.fillStyle='#1b120dd9';ctx.fillRect(shoe.x-5.85,-3.65,11.7,7.9);
  steel(ctx,image,shoeCrop,shoe.x-5.55,-3.8,11.1,7.4);
  steel(ctx,image,[597,188,28,12],shoe.x-3.9,-1.8,7.8,5.3);
  ctx.fillStyle='rgba(36,24,17,.45)';ctx.fillRect(shoe.x-5.55,-3.8,11.1,7.4);
  ctx.strokeStyle='#1a120d';ctx.lineWidth=.55;ctx.strokeRect(shoe.x-5.55,-3.8,11.1,7.4);
  ctx.fillStyle='#c49c6e60';ctx.fillRect(shoe.x-5.1,-3.45,10.2,.45);
  pinHead(ctx,shoe.x-3.55,-1.05,.82);pinHead(ctx,shoe.x+3.56,-1.05,.82);
  pinHead(ctx,far.x,far.y,1);
 }
 ctx.restore();
}

function crucible(ctx:CanvasRenderingContext2D,images:Images,p:YardIngotCastingPose){
 const image=images[crucibleKey];
 // Delay the head until the attachment's painted texture is available.
 if(!image||!images[shellKey])return;
 const at=yardPoint(...p.axis);

 ctx.save();ctx.translate(at.x,at.y);ctx.rotate(p.tilt);
 {
  ctx.drawImage(image,-cradle.width*cradle.pivotX*U,-cradle.height*cradle.pivotY*U,cradle.width*U,cradle.height*U);
  // Smoothly dim the painted molten interior when parked cold between batches,
  // keeping the attenuation strictly inside the open cast-iron mouth.
  const shadeAlpha=.78*(1-p.thermal);
  if(shadeAlpha>.002){
   const cx=2.15*U,cy=1.15*U;
   ctx.save();ctx.translate(cx,cy);ctx.rotate(-.24);ctx.scale(5.4*U,4.6*U);
   const shade=ctx.createRadialGradient(0,0,0,0,0,1);
   shade.addColorStop(0,'#2a1b13');shade.addColorStop(.70,'#301e15bf');shade.addColorStop(1,'#3a251a00');
   ctx.globalAlpha*=shadeAlpha;ctx.fillStyle=shade;
   ctx.beginPath();ctx.ellipse(0,0,1,1,0,0,Math.PI*2);ctx.fill();ctx.restore();
  }
  // When pouring, brighten the glowing liquid lip right at the spout exit
  const pourRate=p.stream?.rate??0;
  if(pourRate>.01){
   const sx=(cradle.spoutX-cradle.pivotX)*cradle.width*U;
   const sy=(cradle.spoutY-cradle.pivotY)*cradle.height*U;
   ctx.save();ctx.translate(sx,sy-.6*U);ctx.scale(2.8*U,2.4*U);
   ctx.globalAlpha*=pourRate*.88;
   const lip=ctx.createRadialGradient(0,0,0,0,0,1);
   lip.addColorStop(0,'#fff5b8');lip.addColorStop(.45,'#ff9b2e');lip.addColorStop(1,'#e64c0d00');
   ctx.fillStyle=lip;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
 }
 ctx.restore();
 // A warm halo lives at the metal lip itself and never fills the apron.
 if(p.stream)pool(ctx,yardPoint(...p.spout),7.4,5.6,p.stream.rate*.52);
}
function stockIngot(ctx:CanvasRenderingContext2D,images:Images,at:Point){
 const w=yardIngotDimensions.width*U,h=yardIngotDimensions.height*U,image=images[ingotKey];
 if(image)ctx.drawImage(image,at.x-w/2,at.y-h/2,w,h);

}
function castPocket(ctx:CanvasRenderingContext2D,images:Images,state:Pocket,seconds:number){
 if(!state.fill)return;
 const at=yardPoint(...state.surface),f=state.fill,hot=state.hot;
 const left=mix(-1.4,-4.15,f),right=mix(1.4,4.15,f);
 // Fiery orange glow reflecting off the mold trolley walls & hearth floor
 pool(ctx,at,12.2,6.4,hot*.46);
 // Liquid stretches toward the four iron trough walls, strictly confined to
 // the recessed mold cavity without spilling onto the front iron rim.
 if(1-state.solid>.002){
  ctx.save();ctx.translate(at.x,at.y);ctx.scale(U,U);
  const liquid=[[left,-1.55],[right,-1.55],[right,.62],[left,.62]] as const;
  shape(ctx,liquid);ctx.clip();
  const melt=ctx.createLinearGradient(0,-1.55,0,.70);
  melt.addColorStop(0,'#b83008');melt.addColorStop(.26,'#ff540f');melt.addColorStop(.58,'#ffbe38');melt.addColorStop(.86,'#ff8c1e');melt.addColorStop(1,'#d9480d');
  ctx.globalAlpha*=1-state.solid;
  ctx.fillStyle=melt;ctx.fillRect(left-.3,-1.6,right-left+.6,2.4);
  for(let i=0;i<5;i++){
   const ripple=(Math.cos(seconds*15+i*2.1)+1)/2;
   const x=mix(left+.15,right-1.35,(i+.1)/5);
   ctx.fillStyle='#fff0a6cc';ctx.fillRect(x,-1.05+ripple*1.12,.68+.58*ripple,.22+ripple*.15);
  }
  ctx.restore();
 }
 if(state.solid>0){
  const pin=yardPoint(...state.pin);
  ctx.save();ctx.globalAlpha*=state.solid;stockIngot(ctx,images,pin);ctx.restore();
  pool(ctx,{x:pin.x,y:pin.y-.2*U},6.8,3.2,hot*.38,false);
  // Subtle hot cooling vapor rising off freshly solidified cast iron before release
  if(hot>.12&&seconds>0){
   for(let i=0;i<2;i++){
    const w=((seconds*1.65+i*.48)%1);
    const wx=pin.x+(i-.5)*3.0*U+Math.sin(seconds*5+i*2.4)*1.1*U;
    const wy=pin.y-(1.4+w*6.2)*U;
    ctx.save();ctx.translate(wx,wy);ctx.scale((1.2+w*2.2)*U,(1.0+w*1.6)*U);
    ctx.globalAlpha*=state.solid*hot*(1-w)*.28;
    const g=ctx.createRadialGradient(0,0,0,0,0,1);
    g.addColorStop(0,'rgba(240,226,205,1)');g.addColorStop(1,'rgba(240,226,205,0)');
    ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
   }
  }
 }
}

function sampleStream(stream:Stream,t:number,seconds:number){
 const q=t*t,xy=between(stream.from,stream.to,t);
 // A stream falls nearly straight at its head; acceleration shifts the
 // centre near the lip and the base splashes at the same painted pocket.
 const travelX=stream.from[0]+(stream.to[0]-stream.from[0])*(.35*t+.65*q);
 const flutter=Math.sin(seconds*21+t*8.5)*.28*Math.sin(Math.PI*t);
 return yardPoint(travelX+flutter,xy[1]);
}
function castStream(ctx:CanvasRenderingContext2D,state:Stream,seconds:number){
 const points=Array.from({length:14},(_,i)=>sampleStream(state,i/13,seconds));
 const stroke=(color:string|CanvasGradient,width:number)=>{
  ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));
  ctx.lineCap='round';ctx.lineJoin='round';
  ctx.strokeStyle=color;ctx.lineWidth=width*U;ctx.stroke();
 };
 ctx.save();ctx.globalAlpha*=state.rate;
 const head=points[0],tail=points.at(-1)!;
 const energy=ctx.createLinearGradient(head.x,head.y,tail.x,tail.y);
 energy.addColorStop(0,'#ff962a');energy.addColorStop(.28,'#ffe07d');energy.addColorStop(.62,'#fff9c2');energy.addColorStop(1,'#ffb83c');
 stroke('#f0641848',5.8);
 stroke('#e23b0d',3.0);
 stroke(energy,1.72);
 stroke('#fffde0d8',.72);
 // Lively incandescent molten droplets & sparks bursting out of the mold cavity on impact
 for(let i=0;i<7;i++){
  const t=(seconds*(2.45+i*.27)+i*.143)%1,travel=Math.sin(t*Math.PI);
  const spread=((i%2===0?1:-1)*(1.6+(i%4)*1.35));
  const x=tail.x+spread*t*U,y=tail.y-travel*(2.4+(i%3)*1.35)*U;
  ctx.fillStyle=i%2===0?'#ffe588e8':'#ff8a2bc8';
  ctx.beginPath();ctx.ellipse(x,y,(.20+.32*(1-t))*U,(.18+.22*(1-t))*U,0,0,Math.PI*2);ctx.fill();
 }
 ctx.restore();pool(ctx,tail,8.2,4.8,state.rate*.68);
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
