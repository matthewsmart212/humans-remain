import {CULVERT,YARD_HATCH} from './railworks-survey';
import type {World} from './survival-engine';

// Paired mouths share an id, but never the map's motion object. The same
// reach is used for prompting, cancelling an opening, and boarding the ladder.
export const HATCH_REACH=95;
export const SHAFT_ID='depot-escape-shaft';
export const depotHatches=[
 {id:'depot-hatch-outside',surface:CULVERT,below:{x:155,y:2235},spawn:'outside',portal:'depot-hidden-shaft',exit:'shaft-west-stairs'},
 {id:'depot-hatch-inside',surface:YARD_HATCH,below:{x:4110,y:257},spawn:'inside',portal:'depot-yard-hatch',exit:'shaft-yard-ladder'},
] as const;

export function closeDistantDepotHatches(w:World){
 if(!w.gateMotions||w.scene&&w.scene.id!==SHAFT_ID)return;
 for(const hatch of depotHatches){
  const motion=w.gateMotions[hatch.id];
  if(!motion?.target)continue;
  const p=w.scene?hatch.below:hatch.surface;
  if(Math.hypot(w.player.x-p.x,w.player.y-p.y)>HATCH_REACH)motion.target=0;
 }
}
