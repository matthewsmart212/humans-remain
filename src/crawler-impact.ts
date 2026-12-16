import {drawActorGroundShadow} from './actor-ground-shadow';
import type {Enemy} from './survival-engine';

const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const TAU=Math.PI*2;

/** An impulse on the machine only. Keep its glass on the physical plate, the
 * shadow on the ground and any committed attack at its simulation position. */
export function crawlerImpact(ctx:CanvasRenderingContext2D,e:Enemy,t:number,reduced:boolean){
 const m=e.motion;if(!m||reduced||e.bomber)return;
 const age=t-m.hitAt;if(!(age>=0&&age<.22)||!Number.isFinite(m.hitAngle))return;
 const kick=Math.sin(Math.PI*age/.22),dx=Math.cos(m.hitAngle),dy=Math.sin(m.hitAngle);
 ctx.translate(kick*dx*3,kick*dy*2-1.2*kick);
 ctx.translate(0,-42);ctx.rotate(kick*.066*dx);ctx.translate(0,42);
}

/** A cut fuse and a destroyed Skitter fall inert. No fireball or lingering
 * attack glow. Plate 10 is airborne; 11 lands and makes one short rebound. */
export function crawlerWreck(ctx:CanvasRenderingContext2D,age:number,bomber:boolean,angle:number,reduced:boolean,paint:(frame:number)=>void){
 const drop=bomber?.15:.13,after=age-drop,life=1-clamp((age-(bomber?.35:.25))/(bomber?.75:.65));
 ctx.save();ctx.globalAlpha*=life;
 drawActorGroundShadow(ctx,0,-4,44,10);
 if(!reduced&&after>=0&&after<.24){
  ctx.save();ctx.globalAlpha*=.45*(1-after/.24);
  ctx.fillStyle='#d9b785';ctx.beginPath();
  for(let i=0;i<6;i++){
   const a=i*TAU/6+.55,r=5+after*12;
   const x=Math.cos(a)*(28+after*100),y=-6+Math.sin(a)*8-after*22;
   ctx.moveTo(x+r,y);ctx.ellipse(x,y,r,r*.52,0,0,TAU);
  }
  ctx.fill();ctx.restore();
 }
 if(!reduced){
  const lean=Math.cos(angle),fall=clamp(age/drop),settle=clamp(after/.16);
  const rise=after<0?(bomber?12:16)*(1-fall*fall):3*Math.sin(Math.PI*settle);
  ctx.translate(lean*5*fall,-rise+Math.sin(angle)*2*fall-26);
  ctx.rotate((1-settle)*lean*(fall*.26-.18));ctx.translate(0,26);
 }
 paint(after<0?10:11);ctx.restore();
}
