import {DIRECTION_ANGLES,type World} from './survival-engine';
import {fieldAnimationAvailable,fieldPose,type FieldPose} from './field-pose';
import {workerAnimation} from './worker-animation';
import {runnerCycle,runnerFacing} from './runner-cycles';
import {hunterCycle} from './hunter-sprites';
import {axeAttachment} from './axe-renderer';
import {brutePlayerCarried} from './brute-control';
export type TorchBeam={x:number;y:number;dx:number;dy:number;range:number};
/** The old sheets draw bob on the canvas. The field rig includes it in the palm. */
export function lightGrip(w:World,images?:Readonly<Record<string,unknown>>,pose?:FieldPose){
 if(pose||fieldAnimationAvailable(w,images)){
  const {hand,direction,mirror,behind}=pose??fieldPose(w);
  return {hand,direction,mirror,behind,bob:0};
 }
 const p=w.player,animation=workerAnimation(w),facing=runnerFacing(animation.direction);
 const moving=animation.pose==='walk'||animation.pose==='run';
 const running=(p.runBlend??0)>.45;
 const cycle=moving?(w.survivorRole==='hunter'
  ?hunterCycle(animation.direction,p.walkDistance,running,images)
  :runnerCycle(animation.direction,p.walkDistance,running)):undefined;
 const carry=axeAttachment(w,cycle?animation.direction:facing.view,animation.pose,cycle);
 if(cycle?.sprite.hand)carry.hand=cycle.sprite.hand;
 // The original Engineer has painted western views instead of a canvas flip.
 const mirror=facing.mirror&&w.survivorRole!=='engineer';
 if(facing.mirror&&!mirror)carry.hand=[-carry.hand[0],carry.hand[1]];
 return {hand:carry.hand,mirror,direction:animation.direction,behind:carry.behind,bob:(cycle?.bob??0)*(p.walkBlend??1)};
}

/** Project the lens into the same world space used by night lighting. */
export function torchPose(w:World,images?:Readonly<Record<string,unknown>>,pose?:FieldPose){
 const p=w.player;if(p.equipped!=='torch'||!w.tools.torch||p.downedUntil||p.hp<=0||w.phase==='over'||brutePlayerCarried(w))return;
 const {hand,direction,mirror,behind,bob}=lightGrip(w,images,pose);
 const angle=DIRECTION_ANGLES[direction],dx=Math.cos(angle),dy=Math.sin(angle),sign=mirror?-1:1;
 const beam={x:p.x+hand[0]*sign+dx*25,y:p.y-(w.bruteGrab?.lift??0)+hand[1]+bob+dy*25,dx,dy,range:560};
 return {hand,behind,angle:Math.atan2(dy,dx*sign),beam};
}
export function torchBeam(w:World,images?:Readonly<Record<string,unknown>>):TorchBeam|undefined{return w.torchOn?torchPose(w,images)?.beam:undefined}
export function drawTorch(ctx:CanvasRenderingContext2D,image:HTMLImageElement,pose:NonNullable<ReturnType<typeof torchPose>>,on:boolean){
 ctx.save();ctx.translate(...pose.hand);ctx.rotate(pose.angle);
 ctx.drawImage(image,-11,-5.625,36,11.25);
 if(on){
  // Warm local spill exactly at the end of the world-space light cone.
  // Keep the gradient local and constant so Skia can reuse its shader.
  const glow=ctx.createRadialGradient(25,0,0,25,0,14);
  glow.addColorStop(0,'#fffbded9');glow.addColorStop(.35,'#ffd8846b');glow.addColorStop(1,'#ffb84e00');
  ctx.fillStyle=glow;ctx.fillRect(11,-14,28,28);
  ctx.fillStyle='#fff6cf';ctx.beginPath();ctx.ellipse(24,0,1.4,3.3,0,0,Math.PI*2);ctx.fill();
 }
 ctx.restore();
}
