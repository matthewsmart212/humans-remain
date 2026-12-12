import {yardPoint,yardUnit} from './depot-space';
import {yardOverlaps,type YardBox} from './yard-shell-art';
import {watchFoot} from './robot-yard-fixtures';
import {vergeGrades} from './yard-approach';
import type {YardCover} from './railworks-cover';
import type {World} from './survival-engine';

type Context=CanvasRenderingContext2D;
type Art=Record<string,HTMLImageElement>;
type Draw={y:number;draw:()=>void};
export const watchSources={terraceWatch:'/survival/reclamation-robot-yard/ref-signal-tower.webp'};
const {u,v}=watchFoot,origin=yardPoint(u,v);
const box=(x:number,y:number,w:number,h:number)=>({...yardPoint(u+x,v+y),width:w*yardUnit,height:h*yardUnit});
export const watchBounds=box(-57,-175,462,205);
const housing=box(-35,-151,72,153);
const pivotX=1,mastHeight=114;

// A full pass from the wagon buffer to the curve and back takes 14 seconds.
// The small elevation change puts the far end of the sweep on the rails.
// Return survey coordinates so the floor reflection and night shader track
// the same moving target, including when reduced motion parks the lamp.
export function watchBeam(w:World){
 const t=w.weather?.reducedMotion?3.5:(w.tick??0)/60;
 const angle=t*Math.PI/7;
 const sweep=-Math.cos(angle-.16*Math.sin(2*angle));
 const x=u+201+129*sweep,y=v-60-31*sweep+7*Math.sin(2*angle);
 const length=Math.hypot(x-u-pivotX,y-v+mastHeight),reach=length/325;
 return {x,y,radius:44+27*reach,strength:.95-.12*reach,length,t};
}

function local(ctx:Context){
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

export function drawWatchGround(ctx:Context,images:Art,w:World,view:YardBox,night:number){
 if(!yardOverlaps(view,watchBounds)||!images.terraceWatch)return;
 local(ctx);
 if(yardOverlaps(view,housing,65)){
  wash(ctx,1,-8,42,15,shadow,.78);
  for(const x of [-14,15])wash(ctx,x,-1,13,4,shadow,.98);
  wash(ctx,0,-21,40,21,'#ffad4b',.06+night*.18);
 }
 const target=watchBeam(w),r=target.radius;
 // The projection broadens with distance, with a denser inner pool.
 wash(ctx,target.x-u,target.y-v,r,r*.54,'#ffe7a7',.17+.20*night);
 wash(ctx,target.x-u,target.y-v,r*.70,r*.34,'#ffefb5',.12+.22*night);
 ctx.restore();
}

function ellipse(ctx:Context,x:number,y:number,rx:number,ry:number,paint:string|CanvasGradient){
 ctx.fillStyle=paint;ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fill();
}

// The old signal-room roof provides the rotating bearing. Draw the barrel
// along the projected axis. Its front lens narrows as the lamp turns away.
function projector(ctx:Context,slope:number,night:number){
 ctx.translate(pivotX,-mastHeight);
 ellipse(ctx,0,10,7,1.9,'#202023');ellipse(ctx,0,9,6.6,1.6,'#aa895b');
 ctx.fillStyle='#39363a';ctx.fillRect(-4,-1,8,10);
 ctx.fillStyle='#867864';ctx.fillRect(-3,-1,2,10);
 ctx.rotate(slope);
 const metal=ctx.createLinearGradient(0,-7,0,7);
 metal.addColorStop(0,'#242126');metal.addColorStop(.12,'#c9b285');
 metal.addColorStop(.26,'#807d70');metal.addColorStop(.42,'#424854');
 metal.addColorStop(.65,'#1d232a');metal.addColorStop(.84,'#474342');metal.addColorStop(1,'#0b0c10');
 ellipse(ctx,-6.7,0,5.2,6.7,'#16151a');ellipse(ctx,-6.5,0,4.9,6,metal);
 ctx.fillStyle='#17161a';ctx.fillRect(-7,-7,16,14);
 ctx.fillStyle=metal;ctx.fillRect(-7,-6.6,16,13.2);
 const rx=2.5+Math.sin(slope)*3.8;
 for(const x of [-6,2,9]){
  ellipse(ctx,x,0,rx,7.8,'#17171c');ellipse(ctx,x+.45,0,rx-.3,7.1,metal);
 }
 ellipse(ctx,-1,0,3.5,3.5,'#24242a');ellipse(ctx,-1,-.45,2.8,2.8,'#89765b');
 ellipse(ctx,-1,-.45,1.9,1.9,'#363331');ellipse(ctx,-1,-.55,.93,.93,'#d3b175');
 ellipse(ctx,10.7,0,rx,7.8,'#cea364');ellipse(ctx,11.1,0,rx,7.2,'#493526');
 ellipse(ctx,11.2,0,rx*.85,6.4,'#ffbe53');ellipse(ctx,11.5,0,rx*.74,5.6,'#fffbe4');
 wash(ctx,12,0,20,18,'#ffcf68',.50+.38*night);
}

// Nested translucent cones give a soft penumbra without a blur, a separate
// surface or a new gradient for each heading. The light ends at the apron.
function shaft(ctx:Context,target:ReturnType<typeof watchBeam>,slope:number,night:number){
 ctx.translate(pivotX,-mastHeight);ctx.rotate(slope);ctx.translate(12,0);
 const d=target.length-12,r=target.radius*.41;
 const g=ctx.createLinearGradient(0,0,1,0);
 g.addColorStop(0,'#ffe5a5');g.addColorStop(.11,'#ffe0afcd');g.addColorStop(.67,'#ffedbf85');
 g.addColorStop(.87,'#fff5da70');g.addColorStop(1,'#fff9d600');
 ctx.globalCompositeOperation='screen';ctx.fillStyle=g;
 ctx.save();ctx.scale(d+19,1);
 ctx.globalAlpha*=.041+.102*night;
 for(let i=0;i<7;i++){
  const k=1.26-i*.14;
  ctx.beginPath();ctx.moveTo(0,-4.7*k);ctx.lineTo(1,-r*k);
  ctx.lineTo(1,r*k);ctx.lineTo(0,4.7*k);ctx.closePath();ctx.fill();
 }
 ctx.restore();
 ctx.fillStyle='#ffefbf';
 const alpha=ctx.globalAlpha;
 for(let i=0;i<9;i++){
  const phase=(target.t*.14+i*.618)%1;
  const x=(.1+.8*((i*.707)%1))*d+phase*8;
  ctx.globalAlpha=alpha*(.25+.42*night)*Math.sin(Math.PI*phase);
  ctx.fillRect(x,(.5-phase)*(.1*x+5),.72,.72);
 }
}

export function addWatchTower(ctx:Context,images:Art,w:World,view:YardBox,draws:Draw[],night:number,cover?:YardCover){
 if(!yardOverlaps(view,watchBounds))return;
 const image=images.terraceWatch;
 if(!image)return;
 const target=watchBeam(w);
 const slope=Math.atan2(target.y-v+mastHeight,target.x-u-pivotX);
 const depth=origin.y-4*yardUnit;
 if(yardOverlaps(view,housing,26)){
  const body={y:depth,draw:()=>{
   local(ctx);
   // Crop off the semaphore and shorten only the lower lattice to clear
   // the press. Keep the original geometry of the roof, glass and balcony.
   ctx.save();ctx.scale(.19,.19);ctx.translate(-143,-664);
   ctx.filter=vergeGrades[12].filter;
   ctx.drawImage(image,0,119,311,272,0,119,311,272);
   ctx.drawImage(image,0,391,311,373,0,391,311,273);
   // Bring the original amber glazing back through the slate finish.
   ctx.filter='none';ctx.globalAlpha*=.4+night*.27;
   ctx.drawImage(image,50,236,155,47,50,236,155,47);ctx.restore();
   wash(ctx,-2,-75,24,15,'#ffb537',.08+.39*night);
   projector(ctx,slope,night);
   ctx.restore();
  }};
  draws.push(body);cover?.(body,housing);
 }
 // Only the solid tower masks an actor behind it. A passerby can be lit
 // through the beam but the light cannot trigger an occlusion outline.
 draws.push({y:depth,draw:()=>{local(ctx);shaft(ctx,target,slope,night);ctx.restore()}});
}
