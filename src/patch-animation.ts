import {PATCH_ROBOT_CELL,PATCH_ROBOT_FRAMES,PATCH_WALK_CYCLE_DISTANCE,PATCH_WALK_PHASES} from './patch-art';
import atlas from './patch-rescue-frames.json';
import walkLamps from './patch-rescue-walk-v2.json';
import runLamps from './patch-rescue-run-v2.json';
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
