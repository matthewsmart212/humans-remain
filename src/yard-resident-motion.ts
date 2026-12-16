import {bruteEyes} from './brute-sprites';
import {filings} from './mechanical-effects';
import {ease,onPose,type Pose} from './mechanical-pose';
import {skitterEyes} from './skitter-sprites';
import {walkerAttackFistOffset,walkerEyes,WALKER_ATTACK_CONTACT_FRAME} from './walker-sprites';
import type {YardResident} from './yard-residents';

const TAU=2*Math.PI;

// The machinist always faces north at his two hammer benches. Use the whole
// arm extension, allowing a longer wind-up and a soft wrist rebound instead
// of playing back a combat strike at the bench.
export function machinistStroke(age:number){
 const t=age%2.2;
 const frame=Math.round(t<.74?11*t/.74:
  t<1?11+(WALKER_ATTACK_CONTACT_FRAME-11)*(t-.74)/.26:
  t<1.46?WALKER_ATTACK_CONTACT_FRAME+(25-WALKER_ATTACK_CONTACT_FRAME)*(t-1)/.46:
  25+6*ease((t-1.46)/.55));
 const angle=-.42-.65*ease(t/.74)+1.97*ease((t-.74)/.26)-.25*ease((t-1)/.13)-1.07*ease((t-1.35)/.65);
 return {frame,angle,fist:walkerAttackFistOffset('up',frame),impact:(t-1)/.34};
}

// Measure the striking face relative to the same pivot used by drawRepairHammer.
// The chips stay at contact as the tool rebounds.
const contact=machinistStroke(1);
const c=Math.cos(contact.angle),s=Math.sin(contact.angle);
export function drawBenchChips(ctx:CanvasRenderingContext2D,stroke:ReturnType<typeof machinistStroke>,age:number){
 filings(ctx,contact.fist.x-14*c+37.5*s,contact.fist.y-14*s-37.5*c,-.94,Math.floor(age/2.2),stroke.impact,26);
}

// Each sentry checks the tension on its claw at a different point in the
// watch. For every other resident, keep using the clock of the actual job.
function watchTime(r:YardResident,seconds:number){
 return ((r.id==='gate-east'?3.6:0)+seconds)%7.2;
}

function sentryPose(t:number):Pose{
 const squeeze=ease((t-.38)/.66)-ease((t-1.4)/.49);
 const scan=ease((t-2.3)/.76)-2*ease((t-3.72)/1.38)+ease((t-5.6)/.83);
 const load=2*Math.sin(t*TAU/3.6)+3*squeeze;
 return (x,y)=>{
  // Original 384px cell, feet at 330. The outer pistons move independently
  // of the hip and knee mounts, with a small counterweight on the block fist.
  const socket=(1-ease((Math.abs(x-200)-8)/33))*(1-ease((y-192)/32));
  const claw=ease((x-256)/32)*ease((y-166)/61);
  const fingers=claw*ease((y-248)/57);
  const fist=ease((128-x)/32)*ease((y-166)/64);
  const shoulders=1-ease((y-202)/54);
  return {x:x+5*socket*scan+(claw*6+fingers*7*(x>296?-1:1)-fist*3)*squeeze,
   y:y-shoulders*load-11*claw*squeeze+fist*load*.7};
 };
}

/** A low-amplitude optical scan pivots on the neck. Outer leg and toe vertices
 * are pinned. Porters, lever pulls and welders retain their measured grips. */
export function residentRestPose(r:YardResident,cell:number,frame:number,seconds:number):Pose|undefined{
 if(r.moving)return;
 if(r.kind==='iron-brute')return sentryPose(watchTime(r,seconds));
 const skitter=r.kind==='skitter';
 if(!skitter&&(r.duty!=='lookout'||frame!==0))return;
 const k=cell/384;
 const t=r.activityTime+(r.id.length%7)*.44;
 const scan=Math.sin(t*(skitter?2.15:1.35)),rise=Math.sin(t*(skitter?3.3:1.96));
 const width=skitter?86:76,bottom=skitter?228:196;
 return (x,y)=>{
  const u=x/k,v=y/k;
  const weight=(1-ease((Math.abs(u-192)-width*.4)/width))*(1-ease((v-bottom)/46));
  return {x:x+k*weight*scan*(skitter?7:5),y:y+k*weight*(rise*3+scan*(u-192)*.032)};
 };
}

// The pose and these attachments share source-cell coordinates even on the
// smaller streamed resident pages. Looking away naturally hides the optics.
export function drawResidentDetails(ctx:CanvasRenderingContext2D,r:YardResident,frame:number,cell:number,motion:Pose,seconds:number){
 const guard=r.kind==='iron-brute',k=cell/384;
 const lenses=guard?bruteEyes(r.direction,frame):r.kind==='skitter'?skitterEyes(r.direction,frame):walkerEyes(r.direction,frame);
 const t=guard?watchTime(r,seconds):r.activityTime;
 ctx.save();
 for(const [x,y,radius] of lenses){
  const a=onPose(motion,x*k,y*k,cell);
  const pulse=.5+.5*Math.cos(t*(guard?TAU/3.6:3.7));
  ctx.fillStyle='#ff912e42';ctx.beginPath();ctx.arc(a.x,a.y,radius*k*(1.35+pulse),0,TAU);ctx.fill();
  ctx.fillStyle='#ffefb6';ctx.beginPath();ctx.arc(a.x,a.y,radius*k*(.46+.27*pulse),0,TAU);ctx.fill();
 }
 if(guard&&t>=1.45&&t<2.45){
  const nozzle=onPose(motion,292,219,cell),opacity=ctx.globalAlpha;
  for(let i=0;i<4;i++){
   const p=(t-1.45-i*.08)/.76;
   if(p<=0||p>=1)continue;
   const x=nozzle.x+(33+i*7)*p,y=nozzle.y-49*p*p-i*2,r=6+p*15;
   ctx.globalAlpha=opacity*.38*Math.sin(Math.PI*p)*(1-p*.5);
   const steam=ctx.createRadialGradient(x,y,0,x,y,r);
   steam.addColorStop(0,'#ede7d2');steam.addColorStop(1,'#e3ddc900');
   ctx.fillStyle=steam;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
  }
 }
 ctx.restore();
}
