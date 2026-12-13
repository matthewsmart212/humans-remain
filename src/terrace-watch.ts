import {yardPoint,yardUnit} from './depot-space';
import {yardOverlaps,type YardBox} from './yard-shell-art';
import {watchFoot} from './robot-yard-fixtures';
import {yardStructureFilter} from './robot-yard-world-style';
import type {YardCover} from './railworks-cover';
import type {World} from './survival-engine';

type Context=CanvasRenderingContext2D;
type Art=Record<string,HTMLImageElement>;
type Draw={y:number;draw:()=>void};
export const watchSources={terraceWatch:'/survival/reclamation-robot-yard/terrace-scanner.webp'};
const {u,v}=watchFoot,origin=yardPoint(u,v);
const box=(x:number,y:number,w:number,h:number)=>({...yardPoint(u+x,v+y),width:w*yardUnit,height:h*yardUnit});
export const watchBounds=box(-50,-190,435,250);
const housing=box(-40,-165,80,168);

// The 492 × 1152 sprite is split at the rotary collar. Both the moving
// optical head and the projected sheet pivot around that same bearing.
const scale=1/7.2,collar=-822*scale;
const lensX=152*scale,lensY=-150*scale;
export function watchBeam(w:World){
 const t=w.weather?.reducedMotion?3.5:(w.tick??0)/60;
 const phase=t*Math.PI/7;
 const sweep=-Math.cos(phase-.16*Math.sin(2*phase));
 const x=u+203+105*sweep,y=v-61-49*sweep+7*Math.sin(2*phase);
 const tilt=-.105*sweep;
 const ex=lensX*Math.cos(tilt)-lensY*Math.sin(tilt);
 const ey=collar+lensX*Math.sin(tilt)+lensY*Math.cos(tilt);
 // The outer rays meet the ends of the line on the paving. Foreshorten
 // the cross-section as it turns towards the approach to the stairs.
 return {x,y,ex,ey,tilt,skew:.45*sweep,half:50+7*sweep,
  radius:78+9*sweep,strength:.93,pulse:.5+.5*Math.cos(t*Math.PI*2),t};
}
type Scan=ReturnType<typeof watchBeam>;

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

function scanGrid(ctx:Context,s:Scan,night:number){
 // The middle column is the line of contact. A dimmer lattice falls
 // away on either side, with one travelling pulse between the rails.
 ctx.save();
 ctx.transform(1,-.28,s.skew,.62,s.x-u,s.y-v);
 const h=s.half;
 ctx.globalCompositeOperation='screen';
 const band=ctx.createLinearGradient(-43,0,43,0);
 band.addColorStop(0,'#008dff00');band.addColorStop(.38,'#00beff36');
 band.addColorStop(.5,'#20efffbd');band.addColorStop(.62,'#00beff36');band.addColorStop(1,'#008dff00');
 ctx.fillStyle=band;ctx.fillRect(-43,-h,86,h*2);
 const grid=ctx.createLinearGradient(-37,0,37,0);
 grid.addColorStop(0,'#00aaff00');grid.addColorStop(.5,'#7bfaff');grid.addColorStop(1,'#00aaff00');
 ctx.strokeStyle=grid;ctx.lineWidth=.56;
 const alpha=ctx.globalAlpha;
 ctx.globalAlpha=alpha*(.51+.24*night);
 ctx.beginPath();
 for(let k=-4;k<=4;k++){
  ctx.moveTo(9*k,-h);ctx.lineTo(9*k,h);
  ctx.moveTo(-36,k*h/4);ctx.lineTo(36,k*h/4);
 }
 ctx.stroke();
 const travel=(s.t*5/7)%1;
 ctx.globalAlpha=alpha*.76*Math.sin(travel*Math.PI);
 ctx.fillStyle='#7cffff';ctx.fillRect(72*travel-36,-h,1,h*2);
 ctx.globalAlpha=alpha;
 ctx.fillStyle='#b7ffff';ctx.fillRect(-.62,-h,1.24,2*h);
 for(const side of [-1,1]){
  ctx.fillRect(-5,h*side-1,10,2);
  wash(ctx,0,h*side,8,9,'#30eeff',.8);
 }
 ctx.restore();
}

export function drawWatchGround(ctx:Context,images:Art,w:World,view:YardBox,night:number){
 if(!yardOverlaps(view,watchBounds)||!images.terraceWatch)return;
 local(ctx);
 if(yardOverlaps(view,housing,65)){
  wash(ctx,0,-8,45,18,shadow,.78);
  for(const [x,y] of [[-26,-11],[10,-11],[-18,-2],[17,-2],[26,-9]]){
   wash(ctx,x,y,13,5,shadow,.96);
  }
 }
 scanGrid(ctx,watchBeam(w),night);
 ctx.restore();
}

function scanSheet(ctx:Context,s:Scan,night:number){
 const dx=s.x-u-s.ex,dy=s.y-v-s.ey;
 ctx.save();
 // A unit triangle keeps the gradient reusable in Skia at every angle.
 ctx.transform(dx,dy,s.skew*s.half,.62*s.half,s.ex,s.ey);
 ctx.globalCompositeOperation='screen';
 const light=ctx.createLinearGradient(0,0,1,0);
 light.addColorStop(0,'#b6ffffdc');light.addColorStop(.12,'#40efff70');
 light.addColorStop(.58,'#00caff52');light.addColorStop(.94,'#00dbff64');light.addColorStop(1,'#5bffffbb');
 ctx.fillStyle=light;
 ctx.globalAlpha*=.51+.49*night;
 ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(1,-1);ctx.lineTo(1,1);ctx.closePath();ctx.fill();
 ctx.restore();

 ctx.save();ctx.strokeStyle='#5debff';ctx.lineWidth=.6;
 ctx.globalAlpha*=.36+.64*night;
 ctx.beginPath();
 for(let i=-4;i<=4;i+=2){
  const h=i*s.half/4;
  ctx.moveTo(s.ex,s.ey);ctx.lineTo(s.x-u+h*s.skew,s.y-v+h*.62);
 }
 ctx.stroke();ctx.restore();
 wash(ctx,s.ex,s.ey,22,22,'#00cdff',.35+.13*s.pulse+.22*night);
 wash(ctx,s.ex,s.ey,15,2,'#a3ffff',.74);
}

export function addWatchTower(ctx:Context,images:Art,w:World,view:YardBox,draws:Draw[],night:number,cover?:YardCover){
 if(!yardOverlaps(view,watchBounds))return;
 const image=images.terraceWatch;
 if(!image)return;
 const s=watchBeam(w),depth=origin.y-5*yardUnit;
 if(yardOverlaps(view,housing,26)){
  const body={y:depth,draw:()=>{
   local(ctx);
   ctx.filter=yardStructureFilter;
   ctx.translate(0,collar);ctx.scale(scale,scale);
   ctx.drawImage(image,0,327,492,825,-246,-3,492,825);
   ctx.rotate(s.tilt);
   ctx.drawImage(image,0,0,492,336,-246,-330,492,336);
   ctx.restore();
  }};
  draws.push(body);cover?.(body,housing);
 }
 // The light may pass across an actor without triggering their cover outline.
 draws.push({y:depth,draw:()=>{local(ctx);scanSheet(ctx,s,night);ctx.restore()}});
}
