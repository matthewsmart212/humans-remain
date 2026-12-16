import {PATCH_ROBOT_CELL,PATCH_ROBOT_FRAMES,PATCH_WALK_CYCLE_DISTANCE,PATCH_WALK_PHASES} from './patch-art';
import atlas from './patch-rescue-frames.json';
import walkLamps from './patch-rescue-walk-v3.json';
import runLamps from './patch-rescue-run-v3.json';
import {ease,type Pose} from './mechanical-pose';
import type {Direction} from './survival-engine';

export type PatchSpriteMode='damaged'|'idle'|'walk'|'run';
export type PatchSpriteFrame={
 readonly image:'patchDamaged'|'patchRobot'|'patchWalk'|'patchRun';
 readonly source:readonly [number,number,number,number];
 /** Rectangle in the original 256px foot-registered canvas. */
 readonly destination:readonly [number,number,number,number];
 readonly lamp:readonly [number,number];
 readonly row:number;
 readonly phase:number;
};
const cell=PATCH_ROBOT_CELL;
const full=[0,0,cell,cell] as const;
const damaged:PatchSpriteFrame={image:'patchDamaged',source:full,destination:full,lamp:[atlas.damaged[0],atlas.damaged[1]],row:0,phase:0};
const idle:PatchSpriteFrame[]=atlas.idle.map(([x,y],row)=>({image:'patchRobot',source:[row%4*cell,Math.floor(row/4)*cell,cell,cell],destination:full,lamp:[x,y],row,phase:0}));
// Two strips of twelve per direction. Trim clear gutters and store the moving
// artwork at ¾ resolution while retaining the original pivot and lamp coordinates.
const motionRect=[24,12,208,224] as const;
function gaitFrames(image:'patchWalk'|'patchRun',lights:number[][][]){
 return lights.map((lamps,row)=>lamps.map<PatchSpriteFrame>(([x,y],phase)=>({
  image,source:[phase%12*156,(row*2+Math.floor(phase/12))*168,156,168],
  destination:motionRect,lamp:[x,y],row,phase,
 })));
}
const strides={walk:gaitFrames('patchWalk',walkLamps),run:gaitFrames('patchRun',runLamps)};

/** Ground distance, not elapsed time, drives the essential leg movement.
 * Reduced motion keeps these steps; it only suppresses decorative effects.
 */
export function patchWalkPhase(distance:number){
 const travelled=Number.isFinite(distance)?Math.max(0,distance):0;
 return Math.floor((travelled%PATCH_WALK_CYCLE_DISTANCE)/PATCH_WALK_CYCLE_DISTANCE*PATCH_WALK_PHASES);
}
/** Idle immediately uses planted feet while preserving the run's gait phase. */
export function patchSpriteFrame(mode:PatchSpriteMode,direction:Direction,distance=0):PatchSpriteFrame{
 if(mode==='damaged')return damaged;
 const row=PATCH_ROBOT_FRAMES[direction];
 return mode==='idle'?idle[row]:strides[mode][row][patchWalkPhase(distance)];
}

// Two short movements, separated by a hold. A rigid helmet turns about the
// neck. The breastplate follows partway and the planted legs stay untouched.
// The damaged chassis also keeps the supporting hand and exposed knee fixed.
export function patchRestPose(frame:PatchSpriteFrame,seconds:number,speaking:boolean,repair:number):Pose|undefined{
 const seated=frame.image==='patchDamaged';
 if(!seated&&frame.image!=='patchRobot')return;
 const pulse=(t:number,start:number,peak:number,end:number)=>ease((t-start)/(peak-start))*ease((end-t)/(end-peak));
 let tilt=0,lift=0;
 if(seated){
  // His damaged servo tries to engage on each of the three beacon calls.
  // Fitting the new part gradually lets him sit up again.
  const t=seconds%5.4,attempt=t<2.7?pulse(t%.9,0,.16,.65):0;
  lift=1.75*attempt+4*ease(repair);
  tilt=.036*attempt+.065*ease(repair);
 }else{
  const t=seconds%5;
  const listen=pulse(t,.36,.95,2.1),turn=pulse(t,2.75,3.58,4.86);
  tilt=.086*listen-.053*turn;
  lift=2.1*listen+1.55*turn;
  if(frame.row>=5)tilt=-tilt;
 }
 if(speaking){
  // A small double nod on spoken lines, even during the rescue conversation.
  const t=seconds%1.5;
  lift-=3.35*pulse(t,0,.17,.44)+2.1*pulse(t,.44,.58,.93);
 }
 if(!tilt&&!lift)return;
 const neck=seated?138:114,cx=seated?141:128;
 const c=Math.cos(tilt)-1,s=Math.sin(tilt);
 return (x,y)=>{
  const weight=1-ease((y-neck)/(seated?32:56));
  return {x:x+weight*((x-cx)*c-(y-neck)*s),y:y+weight*((x-cx)*s+(y-neck)*c-lift)};
 };
}
