import {type World,timeOf} from './survival-engine';
import type {LightViewport} from './lighting-model';
import {type Footfall,FOOTFALL_LIFE} from './footfall';
import {windSnowCover} from './terrain-colour-field';
import {liquidRain,onWindRidge} from './wind-weather';

type Ctx=CanvasRenderingContext2D&{strokeRounded?():void};
const ease=(v:number)=>v<=0?0:v>=1?1:v*v*(3-2*v);

// Use the simulation's boot contacts, including their original facing and side.
// Hang on to the imprints a little longer than the spray, outside save / co-op
// state. A replaced movement state (travel, loading a run) gets a clean slate.
type Print={mark:Footfall;at:number;cover:number};
const prints=new WeakMap<NonNullable<World['puddleMotion']>,Print[]>();
const life=3.4;

/** Returns true if snow replaces the usual dirt kick on this step. */
export function drawWindSnowTracks(ctx:Ctx,w:World){
 if(!onWindRidge(w)||w.weather?.reducedMotion||!w.puddleMotion||w.phase==='over'||w.player.downedUntil||w.bruteGrab)return false;
 const motion=w.puddleMotion,t=timeOf(w);
 let steps=prints.get(motion);
 if(!steps&&!motion.trail?.length)return false;
 if(!steps)prints.set(motion,steps=[]);
 if(steps.length&&steps[steps.length-1].at>t)steps.length=0;
 while(steps.length&&steps[0].at<t-life)steps.shift();
 if(motion.trail)for(const m of motion.trail){
  if(m.wet||steps.some(s=>s.mark===m))continue;
  steps.push({mark:m,at:t-m.age,cover:windSnowCover(m.x,m.y)});
 }
 const covered=(steps.at(-1)?.cover??0)>.33&&!motion.trail?.some(m=>m.wet);
 const rain=liquidRain(w);
 const alpha=ctx.globalAlpha*(1-rain);
 if(!steps.length||alpha<.01)return false;
 ctx.save();
 // Two paths for the whole trail. A pale lip on the downhill side of
 // each dark impression, with the toe and heel closing up as it fills.
 for(let lip=1;lip>=0;lip--){
  ctx.beginPath();
  let visible=false;
  for(const {mark:m,at,cover} of steps){
   const depth=ease(cover*2)*(1-ease((t-at-1.4)/2));
   if(depth<.1)continue;
   const dx=m.dx*depth,dy=m.dy*depth*.77,y=m.y+lip*2.8;
   ctx.moveTo(m.x+dx*9,y+dy*9);ctx.lineTo(m.x+dx,y+dy);
   ctx.moveTo(m.x-dx*2,y-dy*2);ctx.lineTo(m.x-dx*7,y-dy*7);
   visible=true;
  }
  if(!visible)break;
  ctx.lineWidth=lip?10:9;
  ctx.strokeStyle=lip?'#f8fdff':'#283647';
  ctx.globalAlpha=alpha*(lip?.41:.47);
  ctx.stroke();
 }
 if(covered&&motion.trail?.length){
  ctx.beginPath();
  for(const m of motion.trail){
   if(m.wet)continue;
   const f=m.age/FOOTFALL_LIFE,d=4*f*(1-f)*(.35+.65*m.power);
   for(let i=0;i<5;i++){
    const across=m.side*(i%2?-1:1)*(i*6+10)*f,behind=(15+7*i)*f;
    const x=m.x+13*f-m.dx*behind-m.dy*across;
    const y=m.y+(m.dx*across-m.dy*behind)*.64-(19-i*2)*d;
    ctx.moveTo(x,y);ctx.lineTo(x+(1-f)*(4+i),y-1+f);
   }
  }
  ctx.lineWidth=3.6;ctx.strokeStyle='#fcffff';ctx.globalAlpha=alpha*.8;ctx.stroke();
 }
 ctx.restore();
 return covered&&rain<.5;
}

type Flake={x:number;y:number;speed:number;fall:number;phase:number};
const tileWidth=1940,tileHeight=1120;
let snow:Flake[]|undefined;
function seedSnow(){
 let seed=193;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 return Array.from({length:320},()=>({
  x:random()*tileWidth,y:random()*tileHeight,speed:65+random()*55,fall:39+random()*41,phase:random()*Math.PI*2,
 }));
}

// One gust crosses several depth planes. Each is a single Skia path, with
// world-anchored wrap so camera follows, zoom changes and pauses are continuous.
function flakes(ctx:Ctx,v:LightViewport,t:number,alpha:number,first:number,end:number,depth:number,width:number){
 if(alpha<.012)return;
 const left=v.x-18,top=v.y-18,right=v.x+v.width+18,bottom=v.y+v.height+18;
 const wind=56*Math.sin(.86*t)+22*Math.sin(1.7*t);
 const dx=depth*wind-(v.x+v.width*.5)*(depth-1)*.29;
 const dy=-(v.y+v.height*.5)*(depth-1)*.29;
 const field=snow??=seedSnow();
 const near=depth>1.5,length=near?depth*.4:depth;
 ctx.beginPath();
 for(let i=first;i<end;i++){
  const f=field[i],swing=t*1.8+f.phase;
  const x=f.x+dx+depth*(t*f.speed+11*Math.sin(swing));
  const y=f.y+dy+depth*(t*f.fall+15*Math.cos(swing*.74));
  const x0=x-tileWidth*Math.floor((x-left)/tileWidth);
  const y0=y-tileHeight*Math.floor((y-top)/tileHeight);
  for(let u=x0;u<right;u+=tileWidth)for(let h=y0;h<bottom;h+=tileHeight){
   ctx.moveTo(u,h);ctx.lineTo(u+length*(f.speed*.042+wind*.02),h+length*f.fall*.039);
  }
 }
 ctx.globalAlpha=alpha;ctx.strokeStyle='#eefbff';ctx.lineWidth=width;
 if(near&&ctx.strokeRounded)ctx.strokeRounded();else ctx.stroke();
}

// Loose snow lifting off cross-slopes. Translate and stretch one unit
// gradient so every gust reuses the same cached paint on mobile.
function plumes(ctx:Ctx,v:LightViewport,t:number,alpha:number){
 if(alpha<.04)return;
 let haze:CanvasGradient|undefined;
 for(let i=0;i<9;i++){
  const row=-9330-i*482;
  if(row<v.y-190||row>v.y+v.height+190)continue;
  const phase=(t/(10+i*.47)+i*.618)%1;
  const x=-4200+phase*3370;
  if(x<v.x-180||x>v.x+v.width+330)continue;
  const lift=Math.sin(phase*Math.PI);
  const y=row+70*Math.sin(i*8+t*.8)-52*lift;
  if(!haze){
   haze=ctx.createRadialGradient(0,0,0,0,0,1);
   haze.addColorStop(0,'#e2f5ff');haze.addColorStop(.55,'#e2f5ff68');haze.addColorStop(1,'#e2f5ff00');
  }
  for(let j=0;j<2;j++){
   ctx.save();
   ctx.globalAlpha=alpha*lift*lift*(.22-.07*j);
   ctx.translate(x-j*91,y+j*11+5*Math.cos(t*1.5+i+j));
   ctx.rotate(-.119+.06*Math.sin(t+i+j));
   ctx.scale(94+27*j,5+j*4);ctx.fillStyle=haze;ctx.fillRect(-1,-1,2,2);
   ctx.restore();
  }
  // A few grains overtake the cloud and then settle back onto the slope.
  ctx.beginPath();
  for(let j=0;j<20;j++){
   const s=(t*.33+j*.612)%1,arc=s*(1-s)*4;
   const u=x-236+394*s,h=y+38*(.67-s)+arc*17*Math.sin(t*3+j*7);
   ctx.moveTo(u,h);ctx.lineTo(u+arc*(3+j%7),h-arc);
  }
  ctx.lineWidth=2;ctx.strokeStyle='#f4fcff';ctx.globalAlpha=alpha*lift*lift*.6;ctx.stroke();
 }
}

export function drawWindSpindrift(ctx:Ctx,w:World,v:LightViewport&{scale:number},density:number,night:number){
 if(!onWindRidge(w)||w.weather?.reducedMotion)return;
 const altitude=-w.player.y-8300;
 const height=.32*ease(altitude/1450)+.68*ease(altitude/4560);
 const rain=liquidRain(w),snowfall=(w.weather?.rain??0)-rain;
 const storm=snowfall*(.67+.33*(w.weather?.heavy??0));
 const weather=(1-rain)*(1-.64*(w.weather?.fog??0));
 const detail=ease((v.scale/density-.16)/.18)*ease((3410-v.width)/760)*ease((1740-v.height)/430);
 const alpha=ctx.globalAlpha*weather*(height+(1-height)*storm)*(1-(.53-.11*storm)*night)*detail;
 if(alpha<.025)return;
 const t=timeOf(w);
 ctx.save();
 plumes(ctx,v,t,alpha*ease((altitude-900)/1800));
 flakes(ctx,v,t,alpha*(.46+.16*storm),0,104,.76,2.1+.7*storm);
 flakes(ctx,v,t,alpha*(.81+.13*storm),104,166,1.08,3.6+.6*storm);
 flakes(ctx,v,t,alpha*(.56+.22*storm),166,184,1.72,5.4+1.6*storm);
 // Storms add one closer curtain. Keep the clear-weather flakes in phase
 // through sleet and back so the whole field never pops or changes speed.
 if(storm)flakes(ctx,v,t,alpha*storm*.96,184,320,1.56,5.1);
 ctx.restore();
}
