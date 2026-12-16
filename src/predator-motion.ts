import type {PredatorMotion} from './camp-predators';
import type {Vec} from './survival-engine';

/** Presentation markers only. The hunt is authoritative for movement,
 * commitment, collision and recovery. All marker positions are world space. */
type Mark=Vec&{at:number;angle:number};
export type PredatorBeats={
 stride?:number;
 footfall?:Mark&{heavy:boolean};
 strike?:Mark;
};

export function predatorRuns(m:PredatorMotion){
 return m.state==='pursue'||(m.state==='attack'&&m.boar?.attack==='charge');
}
function length(m:PredatorMotion){
 if(m.state==='attack')return 176;
 if(predatorRuns(m))return m.kind==='wolf'?134:126;
 return m.kind==='wolf'?68:62;
}
export function predatorStride(m:PredatorMotion){return m.stride??m.distance/length(m)}

/** Preserve phase when changing gait. Landing dust stays where the paws
 * touched down even if the actor has already travelled another body length. */
export function advancePredatorStride(m:PredatorMotion,from:Vec,to:Vec,moved:number,t:number){
 const start=predatorStride(m),end=start+moved/length(m);
 m.distance+=moved;
 m.stride=end;
 if(!predatorRuns(m)||Math.floor(start+.25)===Math.floor(end+.25))return;
 m.footfall={x:to.x,y:to.y,at:t,angle:Math.atan2(to.y-from.y,to.x-from.x),heavy:m.state==='attack'};
}
export function predatorLaunch(m:PredatorMotion,at:Vec,t:number){
 m.stride=.18;
 m.footfall={x:at.x,y:at.y,at:t,angle:m.angle,heavy:true};
}

/** The original frame is always a valid fallback while the extra sheet loads. */
export function predatorTravelFrame(m:PredatorMotion){
 return (predatorRuns(m)?4:0)+Math.floor(predatorStride(m)*4)%4;
}
function restCycle(m:PredatorMotion,t:number){
 return (t+m.seed*.739)%(m.kind==='wolf'?3.25:2.85);
}
export function predatorRestFrame(m:PredatorMotion,t:number){
 if(m.engaged)return 17;
 return restCycle(m,t)<.115?9:8;
}
export function predatorExtraFrame(m:PredatorMotion,t:number,frame:number){
 if(frame<8&&(Math.floor(predatorStride(m)*8)&1))return frame;
 if(frame===8){
  const age=restCycle(m,t);
  if(age>.92&&age<1.18)return 8;
 }
 return -1;
}
