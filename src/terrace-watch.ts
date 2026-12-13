import {yardPoint,yardUnit} from './depot-space';
import {yardOverlaps,type YardBox} from './yard-shell-art';
import {watchPosts} from './robot-yard-fixtures';
import {worksMetalFilter} from './robot-yard-world-style';
import {sweepDistance,scanDistance,scanHalfAngle,scanHeading,scanReach} from './yard-scan';
import type {YardCover} from './railworks-cover';
import {STEP,type World} from './survival-engine';

type Context=CanvasRenderingContext2D;
type Art=Record<string,HTMLImageElement>;
type Draw={y:number;draw:()=>void};
export const watchSources={
 terraceWatch:'/survival/reclamation-robot-yard/terrace-scanner.webp',
 terraceOptics:'/survival/reclamation-robot-yard/scanner-optics.webp',
};
const towers=watchPosts.map(({u,v},index)=>{
 const box=(x:number,y:number,w:number,h:number)=>({...yardPoint(u+x,v+y),width:w*yardUnit,height:h*yardUnit});
 const reach=scanReach+26;
 return {index,origin:yardPoint(u,v),housing:box(-40,-165,80,168),bounds:box(-reach,-reach,reach*2,reach*2)};
});
export const watchBounds=towers.map(t=>t.bounds);
const pi=Math.PI;
const idle={glow:'#00c9ff',edge:'#38f5ff',core:'#d2ffff'};
const alarm={glow:'#ff2422',edge:'#ff4834',core:'#fff0b3'};

// Both the night mask and the painted light use this position. Keep the
// bearing live in reduced motion, but stop flashes and travelling accents.
export function watchBeam(w:World,index=0){
 const {u,v,key}=watchPosts[index],state=w[key];
 const angle=scanHeading(w,index),t=w.weather?.reducedMotion?0:(w.tick??0)*STEP;
 const locked=!!state?.locked;
 const distance=locked?Math.max(1,state!.distance):sweepDistance(angle,index);
 const dx=Math.cos(angle),dy=Math.sin(angle);
 const frame=Math.round((Math.asin(dy)/pi+.5)*63);
 const lens=(frame/63-.5)*pi;
 return {index,u,v,x:u+dx*distance,y:v+dy*distance,angle,distance,frame,mirror:dx<0?-1:1,
  ex:Math.sign(dx)*26.8*Math.cos(lens),ey:-136.5+9.5*Math.sin(lens),
  radius:locked?60:Math.min(85,24+distance*.27),strength:locked?1:.93,
  locked,color:locked?alarm:idle,t,pulse:.5+.5*Math.cos(t*pi*(locked?3:1.4))};
}
type Scan=ReturnType<typeof watchBeam>;

function local(ctx:Context,origin:{x:number;y:number}){
 ctx.save();ctx.translate(origin.x,origin.y);ctx.scale(yardUnit,yardUnit);
}
const shadow='#090d16';
function wash(ctx:Context,x:number,y:number,rx:number,ry:number,tint:string,alpha:number){
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
 if(tint!==shadow)ctx.globalCompositeOperation='screen';
 ctx.globalAlpha*=alpha;
 const g=ctx.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,tint);g.addColorStop(.36,tint+'c0');g.addColorStop(.68,tint+'3d');g.addColorStop(1,tint+'00');
 ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
}

// Sweep a continuous arc. When tracking, clip the narrow red fan at
// cover without shortening the centre ray to the visible target.
function rim(s:Scan){
 const half=s.locked?Math.min(.48,Math.atan2(18,s.distance)):scanHalfAngle;
 const points=[];
 for(let i=-10;i<=10;i++){
  const a=s.angle+half*i/10,r=s.locked?Math.min(scanDistance(a,s.index),s.distance):s.distance;
  points.push({x:r*Math.cos(a),y:r*Math.sin(a)});
 }
 return points;
}
type Rim=ReturnType<typeof rim>;
function trace(ctx:Context,points:Rim,scale=1){
 for(let i=0;i<points.length;i++){
  const p=points[i];
  if(i)ctx.lineTo(p.x*scale,p.y*scale);else ctx.moveTo(p.x*scale,p.y*scale);
 }
}
function pulseRing(ctx:Context,s:Scan){
 const {glow,edge,core}=s.color;
 ctx.save();ctx.translate(s.x-s.u,s.y-s.v);ctx.scale(1,.52);
 wash(ctx,0,0,39,39,glow,.48);
 ctx.strokeStyle=edge;ctx.lineWidth=1.1;
 ctx.beginPath();ctx.arc(0,0,19,0,2*pi);ctx.stroke();
 ctx.rotate(s.t*.65);
 for(let k=0;k<4;k++){
  ctx.rotate(pi/2);
  ctx.strokeStyle=glow;ctx.lineWidth=3.3;
  ctx.beginPath();ctx.arc(0,0,24,-.49,.49);ctx.stroke();
  ctx.strokeStyle=core;ctx.lineWidth=1.25;ctx.stroke();
  ctx.beginPath();ctx.moveTo(30,0);ctx.lineTo(21,0);ctx.stroke();
 }
 ctx.restore();
}

function groundSweep(ctx:Context,s:Scan,night:number){
 const {glow,edge,core}=s.color,points=rim(s);
 ctx.save();ctx.globalCompositeOperation='screen';
 ctx.save();
 ctx.beginPath();trace(ctx,points);ctx.lineTo(0,0);ctx.closePath();ctx.clip();
 ctx.rotate(s.angle);ctx.scale(s.distance,s.distance);
 const floor=ctx.createLinearGradient(0,0,1,0);
 floor.addColorStop(0,glow+'0a');floor.addColorStop(.59,glow+'21');
 floor.addColorStop(.89,glow+'3c');floor.addColorStop(1,edge+'87');
 ctx.fillStyle=floor;ctx.fillRect(0,-.6,1.1,1.2);
 ctx.strokeStyle=edge;ctx.lineWidth=.7/s.distance;
 const alpha=ctx.globalAlpha;
 ctx.globalAlpha=alpha*(.23+.17*night);
 ctx.beginPath();
 for(let i=1;i<=5;i++)ctx.arc(0,0,i/6,-.5,.5);
 ctx.stroke();
 const wave=(s.t*.68)%1;
 ctx.globalAlpha=alpha*.85*Math.sin(wave*pi);
 ctx.strokeStyle=core;ctx.lineWidth=1.1/s.distance;
 ctx.beginPath();ctx.arc(0,0,wave,-.5,.5);ctx.stroke();
 ctx.restore();
 // A luminous leading edge, two fine echo contours and calibrated ticks.
 ctx.beginPath();trace(ctx,points);
 ctx.strokeStyle=glow+'45';ctx.lineWidth=6;ctx.stroke();
 ctx.strokeStyle=edge;ctx.lineWidth=2;ctx.stroke();
 ctx.strokeStyle=core;ctx.lineWidth=.78;ctx.stroke();
 ctx.beginPath();trace(ctx,points,.962);trace(ctx,points,.90);
 ctx.strokeStyle=edge+'a6';ctx.lineWidth=.51;ctx.stroke();
 ctx.beginPath();
 for(let i=0;i<points.length;i++){
  const p=points[i],k=i%5===0?.938:.978;
  ctx.moveTo(p.x,p.y);ctx.lineTo(k*p.x,k*p.y);
 }
 ctx.strokeStyle=core;ctx.lineWidth=.79;ctx.stroke();
 for(const i of [0,10,20]){
  const p=points[i];
  wash(ctx,p.x,p.y,10,7,edge,.67);
  wash(ctx,p.x,p.y,3,2.4,core,.93);
 }
 if(s.locked)pulseRing(ctx,s);
 ctx.restore();
}

function foundation(ctx:Context,s:Scan,art:HTMLImageElement){
 wash(ctx,0,-7,59,28,shadow,.93);
 ctx.save();ctx.translate(0,-9);ctx.scale(1,.48);
 const plate=ctx.createLinearGradient(0,-39,0,42);
 plate.addColorStop(0,'#796f60');plate.addColorStop(.22,'#2b3133');
 plate.addColorStop(.71,'#1b2327');plate.addColorStop(1,'#706a5c');
 ctx.fillStyle=plate;ctx.strokeStyle='#13171c';ctx.lineWidth=2;
 ctx.beginPath();ctx.arc(0,0,41,0,pi*2);ctx.fill();ctx.stroke();
 ctx.save();ctx.clip();ctx.globalAlpha*=.53;
 // Worn chequer plate and brass tie-downs from the matching upper deck.
 ctx.drawImage(art,119,431,248,30,-42,-42,84,84);
 ctx.restore();
 ctx.strokeStyle='#90836e';ctx.lineWidth=.85;
 ctx.beginPath();ctx.arc(0,0,39,0,pi*2);ctx.stroke();
 for(let i=0;i<12;i++){
  ctx.rotate(pi/6);
  ctx.strokeStyle=i%3===0?s.color.edge:'#161a1b';ctx.lineWidth=2.8;
  ctx.beginPath();ctx.arc(0,0,36,-.17,.17);ctx.stroke();
  ctx.fillStyle='#b8a88a';ctx.fillRect(37.6,8,1.3,1.3);
 }
 ctx.restore();
 for(const [x,y] of [[-26,-11],[10,-11],[-18,-2],[17,-2],[26,-9]])wash(ctx,x,y,13,5,shadow,.96);
 wash(ctx,0,8,13,5,s.color.glow,.62);
}

export function drawWatchGround(ctx:Context,images:Art,w:World,view:YardBox,night:number){
 if(!images.terraceWatch)return;
 for(const {bounds,origin,housing,index} of towers){
  if(!yardOverlaps(view,bounds))continue;
  const s=watchBeam(w,index);
  local(ctx,origin);
  groundSweep(ctx,s,night);
  if(yardOverlaps(view,housing,65))foundation(ctx,s,images.terraceWatch);
  ctx.restore();
 }
}

function scanSheet(ctx:Context,s:Scan,night:number){
 const points=rim(s),{edge,glow,core}=s.color;
 ctx.save();ctx.globalCompositeOperation='screen';
 // Draw a curved sheet in projected world space. The far arc is the same
 // polyline used on the ground, even when the lens looks up the stairs.
 ctx.beginPath();trace(ctx,points);ctx.lineTo(s.ex,s.ey);ctx.closePath();
 ctx.fillStyle=glow;ctx.globalAlpha*=s.locked?.25+.09*s.pulse:.12+.12*night;ctx.fill();
 ctx.restore();
 ctx.save();ctx.globalCompositeOperation='screen';
 ctx.strokeStyle=edge;ctx.lineWidth=.57;ctx.globalAlpha*=.38+.34*night;
 ctx.beginPath();
 for(const i of [0,5,10,15,20]){
  ctx.moveTo(s.ex,s.ey);ctx.lineTo(points[i].x,points[i].y);
 }
 ctx.stroke();
 ctx.strokeStyle=core;ctx.lineWidth=.86;
 ctx.beginPath();ctx.moveTo(s.ex,s.ey);ctx.lineTo(points[10].x,points[10].y);ctx.stroke();
 ctx.restore();
 wash(ctx,s.ex,s.ey,24,24,glow,.45+.19*s.pulse+.18*night);
 wash(ctx,s.ex,s.ey,15,2,core,.81);
}

function tower(ctx:Context,image:HTMLImageElement,optics:HTMLImageElement,s:Scan){
 ctx.save();ctx.filter=worksMetalFilter;
 const k=1/7.2;
 ctx.drawImage(image,0,327,492,825,-246*k,-825*k,492*k,825*k);
 ctx.drawImage(image,183,292,126,46,-63*k,-860*k,126*k,46*k);
 // 64 orthographic views from back to front. Mirror the other half-turn.
 if(optics){
  ctx.scale(s.mirror,1);
  const d=k/.4;
  ctx.drawImage(optics,(s.frame%8)*208,Math.floor(s.frame/8)*160,208,160,-104*d,-136-80*d,208*d,160*d);
 }else{
  ctx.drawImage(image,0,0,492,336,-246*k,-1152*k,492*k,336*k);
 }
 ctx.restore();
 if(!s.locked){
  // Running lights on the inspection deck follow the rotating head.
  for(const x of [-23,0,23]){
   const strength=.46+.36*Math.cos(s.angle-x/11);
   wash(ctx,x,x?-102:-99,10,6,idle.glow,strength);
   wash(ctx,x,x?-102:-99,3,1.6,idle.core,.8);
  }
 }
 if(s.locked){
  wash(ctx,0,-102,48,24,alarm.glow,.32+.43*s.pulse);
  for(const x of [-27,27]){
   wash(ctx,x,-104,16,16,alarm.glow,.6+.4*s.pulse);
   wash(ctx,x,-104,4,4,alarm.core,.9);
  }
  if(Math.sin(s.angle)>0){
   ctx.save();ctx.fillStyle='#fd2b19';
   ctx.beginPath();ctx.ellipse(s.ex,s.ey,1+6*Math.sin(s.angle),7.1,0,0,2*pi);ctx.fill();ctx.restore();
  }
 }
}

export function addWatchTower(ctx:Context,images:Art,w:World,view:YardBox,draws:Draw[],night:number,cover?:YardCover){
 const image=images.terraceWatch;
 if(!image)return;
 for(const {bounds,origin,housing,index} of towers){
  if(!yardOverlaps(view,bounds))continue;
  const s=watchBeam(w,index),depth=origin.y-5*yardUnit;
  // Only the solid structure can obscure a character. Disappear behind
  // the turret on the back half-turn, then come forward with the lens.
  const beam={y:depth+(Math.sin(s.angle)<0?-1:1),draw:()=>{local(ctx,origin);scanSheet(ctx,s,night);ctx.restore()}};
  draws.push(beam);
  if(yardOverlaps(view,housing,26)){
   const body={y:depth,draw:()=>{local(ctx,origin);tower(ctx,image,images.terraceOptics,s);ctx.restore()}};
   draws.push(body);cover?.(body,housing);
  }
 }
}
