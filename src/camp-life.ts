import {campBreeze} from './camp-cloth';
import {campLanterns} from './camp-lanterns';
import {furnaceWorking} from './camp-furnace';
import {FURNACE_COLD_IMAGE} from './furnace-animation-art';
import {hasMetalworking} from './run-progression';
import {drawWellLife,drawMeadowButterfly} from './camp-garden-life';
import {WELL_IMAGE} from './camp-fixture-collision';
import {hearthFirelight} from './hearth-animation-art';
import {nightStrength,placedFireLit} from './camp-lighting';
import {timeOf,type World} from './survival-engine';
import type {Placement} from './world-layout';
import type {LightViewport} from './lighting-model';

type Ctx=CanvasRenderingContext2D;
const turn=2*Math.PI;
const flame='#ff8c23',gold='#ffd068';

// Keep moving positions, radii and opacity out of the Skia shader cache key.
function soft(ctx:Ctx,x:number,y:number,rx:number,ry:number,color:string,alpha:number,smoke=false){
 if(alpha<.004)return;
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);ctx.globalAlpha*=alpha;
 if(!smoke)ctx.globalCompositeOperation='screen';
 const g=ctx.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,color);g.addColorStop(.32,color+(smoke?'ca':'85'));
 g.addColorStop(.7,color+'27');g.addColorStop(1,color+'00');
 ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
}

// Each wisp carries the breeze it encountered on leaving the chimney.
// The shared wind changes direction gradually along the rising plume.
function plume(ctx:Ctx,x:number,y:number,t:number,size:number,alpha:number){
 for(let i=0;i<10;i++){
  const age=(t*.236+i*.1)%1,wind=campBreeze(t-age*2.6);
  const curl=age*(17*Math.sin(7*age-1.3*t)+11*Math.cos(i*2.3));
  const r=size*(15+55*age);
  const left=x+size*(age*(13+age*105*wind)+curl);
  const up=y-size*(age*196+6*Math.sin(i*3)*age);
  soft(ctx,left,up,r,r*1.26,i%2?'#cdc7b4':'#f3e6cd',alpha*Math.min(1,age*14)*(1-age)**1.45,true);
 }
}

function hearth(ctx:Ctx,b:LightViewport,t:number,night:number,still:boolean,rain:number){
 ctx.save();ctx.translate(b.x+b.width*.5,b.y+b.height*.64);ctx.scale(b.width/300,b.height/300);
 const flicker=hearthFirelight(t);
 soft(ctx,0,63,268,106,flame,(.091+.19*night)*flicker);
 soft(ctx,0,-22,135,137,flame,.16*flicker);
 if(!still){
  plume(ctx,0,-65,t,.94,.14*(1-.65*rain));
  // The hottest fragments accelerate away from the logs and cool to red.
  for(let i=0;i<11;i++){
   const u=(t*(.32+.07*(i%4))+i*.618)%1;
   const x=Math.sin(i*13)*52*(1-.63*u)+u*(14*Math.sin(6*u+t*2+i)+u*65*campBreeze(t-u));
   const y=-9-u*(134+77*(i%3));
   const opacity=Math.min(1,u*8,3*(1-u))*(.76+.21*Math.sin(14*t+i))*(1-.62*rain);
   soft(ctx,x,y,5,9,flame,opacity*.69);
   ctx.save();ctx.globalAlpha*=opacity;ctx.translate(x,y);ctx.rotate(.27+.48*Math.sin(t*2+i));
   ctx.fillStyle=u<.56?'#fff0a0':'#ff982a';
   ctx.beginPath();ctx.ellipse(0,0,1.15,2.65-u,0,0,turn);ctx.fill();ctx.restore();
  }
 }
 ctx.restore();
}

export function drawChimney(ctx:Ctx,b:LightViewport,w:World,cutaway:number){
 if(w.weather?.reducedMotion||cutaway>=.5)return;
 // Match the roof's two-stage fade above the cutaway walls.
 const f=2*cutaway;
 plume(ctx,b.x+b.width*.221,b.y+b.height*.041,timeOf(w),b.width/970,.49*(1-f*f*(3-2*f)));
}

/** Runs once per visible restored painting, independently of clipped depth replays. */
export function drawCampLife(ctx:Ctx,w:World,p:Placement,source:string,b:LightViewport){
 const still=!!w.weather?.reducedMotion,t=still?0:timeOf(w),night=nightStrength(w),rain=w.weather?.rain??0;
 if(source===WELL_IMAGE){
  if(!still)drawWellLife(ctx,w,p,night);
  return;
 }
 if(p.role==='hearth'){
  if(placedFireLit(w,p))hearth(ctx,b,t,night,still,rain);
  return;
 }
 const x=(u:number)=>b.x+b.width*u,y=(v:number)=>b.y+b.height*v;
 if(source===FURNACE_COLD_IMAGE){
  if(!hasMetalworking(w)||!furnaceWorking(w.ironworks?.stations[p.id]))return;
  soft(ctx,x(.48),y(.62),b.width*.17,b.height*.125,flame,.23+.052*Math.sin(7*t));
  if(!still)plume(ctx,x(.41),y(.268),t+2,b.width/674,.39);
  return;
 }
 const house=campLanterns.get(source);
 if(!house)return;
 const size=b.width/740;
 for(const [u,v] of house.lamps){
  const phase=t+u*17+v*8;
  const light=.88+.079*Math.sin(phase*4)+.048*Math.cos(phase*7.5)+.04*Math.sin(phase*12.1);
  const r=size*(house.id==='headquarters'?59:83);
  soft(ctx,x(u),y(v),r*1.28,r,flame,light*(.155+.31*night));
  soft(ctx,x(u),y(v),r*.29,r*.36,gold,light*(.38+.24*night));
 }
 if(house.id==='workshop'){
  soft(ctx,x(.584),y(.535),size*102,size*63,flame,(.14+.22*night)*hearthFirelight(t+.6));
  if(!still)plume(ctx,x(.628),y(.096),t+.42,size*.83,.32);
 }else if(house.id==='bunker'){
  const pulse=still?.4:Math.pow(.5+.5*Math.cos(t*2.1),6);
  soft(ctx,x(.759),y(.086),size*55,size*65,flame,.12+.78*pulse);
  soft(ctx,x(.759),y(.086),size*17,size*21,gold,.18+.68*pulse);
 }else if(house.id==='headquarters'){
  soft(ctx,x(.267),y(.314),size*91,size*78,flame,.34*hearthFirelight(t+.13));
 }
}

// Little pockets of grass along the inside of the ring road, relative to the
// home hearth. Keep them alive even on the first morning in the ruined camp.
const meadow=[[-518,-406],[276,-516],[596,-152],[-379,425],[271,645],[-658,69],[594,328],[-122,-763]] as const;
function nearHome(w:World,v:LightViewport){
 if(!w.layout||w.scene||w.weather?.reducedMotion)return false;
 const {x,y}=w.camp.hearth;
 return x>=0&&y>=0&&x+1200>v.x&&x-1200<v.x+v.width&&y+1100>v.y&&y-1100<v.y+v.height;
}

export function drawCampLeaves(ctx:Ctx,w:World,v:LightViewport){
 if(!nearHome(w,v))return;
 const home=w.camp.hearth,t=timeOf(w),rain=w.weather?.rain??0;
 const wind=campBreeze(t);
 if(home.x-95>v.x&&home.x-417<v.x+v.width&&home.y-255>v.y&&home.y-560<v.y+v.height)
  drawMeadowButterfly(ctx,w,nightStrength(w));
 for(let i=0;i<meadow.length;i++){
  const [dx,dy]=meadow[i],a=home.x+dx,b=home.y+dy;
  if(a+386<v.x||a-326>v.x+v.width||b+170<v.y||b-180>v.y+v.height)continue;
  for(let k=0;k<3;k++){
   const u=(t/(10.2+i*.83)+i*.395-k*.065+1)%1;
   if(u>.64)continue;
   const f=u/.64,spin=f*(13+k*2.5)+i*7;
   const arc=Math.sin(Math.PI*f),hop=arc*Math.max(0,Math.sin(8*f+.84*k));
   const x=a+560*(f-.5)+26*Math.sin(spin)+42*wind+13*k;
   const y=b+145*(f-.5)+48*Math.cos(spin*.63)+21*k;
   const lift=hop*(19+35*wind)*(1-.65*rain);
   ctx.save();ctx.globalAlpha*=Math.min(1,arc*3)*(.84-.41*rain);
   ctx.fillStyle='#2c180969';ctx.beginPath();ctx.ellipse(x+3,y+1,9,3,0,0,turn);ctx.fill();
   ctx.translate(x,y-lift);ctx.rotate(spin*.62+hop);
   ctx.scale(1,.2+.8*Math.abs(Math.cos(spin*1.26)));
   ctx.fillStyle=(i+k)%2?'#aa571d':'#ba772d';
   ctx.beginPath();ctx.moveTo(-9,0);ctx.lineTo(-5,-5);ctx.lineTo(-1,-4);ctx.lineTo(1,-7);
   ctx.lineTo(4,-4);ctx.lineTo(10,-3);ctx.lineTo(7,1);ctx.lineTo(5,4);
   ctx.lineTo(-2,6);ctx.closePath();ctx.fill();
   ctx.fillStyle='#edac4f';ctx.beginPath();ctx.moveTo(-12,1);ctx.lineTo(2,-2);ctx.lineTo(7,-2);
   ctx.lineTo(0,2);ctx.closePath();ctx.fill();ctx.restore();
  }
 }
}

export function drawCampFireflies(ctx:Ctx,w:World,v:LightViewport){
 if(!nearHome(w,v))return;
 const dusk=nightStrength(w)*(1-(w.weather?.rain??0));
 if(dusk<.02)return;
 const t=timeOf(w),home=w.camp.hearth;
 for(let i=0;i<meadow.length;i++){
  const [dx,dy]=meadow[i],a=home.x+dx,b=home.y+dy;
  if(a+188<v.x||a-188>v.x+v.width||b+128<v.y||b-128>v.y+v.height)continue;
  for(let k=0;k<3;k++){
   const seed=i*7.83+k*4.1;
   const glow=dusk*Math.max(0,Math.sin(t*(1.1+.07*k)+seed+.4*Math.sin(t+seed)));
   if(glow<.04)continue;
   const x=a+121*Math.sin(seed+t*.39)+24*Math.sin(1.47*t+i);
   const y=b+66*Math.cos(1.7*seed+t*.61)+17*Math.sin(2.32*t+seed);
   // Angle the wing pair along its looping flight, with a soft lantern
   // that swells independently of the wing beat.
   const vx=47.19*Math.cos(seed+t*.39)+35.28*Math.cos(1.47*t+i);
   const vy=-40.26*Math.sin(1.7*seed+t*.61)+39.44*Math.cos(2.32*t+seed);
   const spread=2.2+Math.sin(35*t+seed),r=1.35+.85*glow;
   soft(ctx,x,y,12+6*glow,12+6*glow,'#d9db55',glow*.52);
   ctx.save();ctx.globalAlpha*=glow;ctx.translate(x,y);ctx.rotate(Math.atan2(vy,vx));
   ctx.fillStyle='#dcf6b678';ctx.beginPath();
   ctx.ellipse(.6,spread,1.05,1.95,0,0,turn);
   ctx.moveTo(1.65,-spread);ctx.ellipse(.6,-spread,1.05,1.95,0,0,turn);ctx.fill();
   ctx.fillStyle='#51452a';ctx.beginPath();ctx.ellipse(2,0,1.7,1.29,0,0,turn);ctx.fill();
   ctx.fillStyle='#fff5a3';ctx.beginPath();ctx.ellipse(-.45,0,r,r*.86,0,0,turn);ctx.fill();ctx.restore();
  }
 }
}
