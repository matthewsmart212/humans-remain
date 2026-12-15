import type {Direction} from './survival-engine';
import {runnerFacing,type RunnerSprite} from './runner-cycles';
import frames from './field-stride-frames.json';

export type FieldGait='idle'|'walk'|'run';
const {views,width,height,cols,anchor,scale}=frames;

/** Local coordinates, before the shared westward mirror. The canonical right
 * foot leads at phase zero. Apply the interpolated motion to the torso alone. */
export function fieldStride(direction:Direction,distance:number,gait:FieldGait){
 const {view}=runnerFacing(direction);
 const {start,motion}=views[view as keyof typeof views][gait];
 const phase=gait==='idle'||!Number.isFinite(distance)?0:((distance%112)+112)%112/112;
 const position=phase*motion.length,index=Math.floor(position),frame=start+index;
 const fraction=position-index,a=motion[index],b=motion[(index+1)%motion.length];
 const lift=a[0]+(b[0]-a[0])*fraction,sway=a[1]+(b[1]-a[1])*fraction;
 const sprite:RunnerSprite={sheet:'fieldStride',crop:[frame%cols*width,Math.floor(frame/cols)*height,width,height],anchor,scale};
 return {sprite,phase,lift,sway};
}
