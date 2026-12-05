import {yardDownhillReleaseAge} from './robot-yard-downhill-line';
/**
 * The material works is a buffered two-product line, independent of the
 * existing bogie gantry and its 58-second rail shift. This module describes
 * ownership of the material, not just independent prop loops. Renderers
 * should draw a payload only where its owner is active and visible.
 */
export const yardWorksCadenceSeconds=70;
export const yardWorksPhaseOffsetSeconds=9;

export type YardWorksStationId='mine'|'ore-intake'|'furnace'|'cooling'|'plates-line'|'actuator-line'|
 'inspection'|'archive'|'dispatch'|'external';
export type YardWorksStationPose={active:boolean;progress:number};
type MinePhase='hidden'|'emerge'|'arrive'|'unload'|'return';
type OreStation='mine'|'ore-intake'|'furnace'|'none';
type FurnacePhase='idle'|'charge'|'smelt'|'pour'|'reset';
type ProductKind='plates'|'actuator';
type ProductStation='hidden'|'cooling'|'plates-line'|'actuator-line'|'inspection'|'archive'|'dispatch'|'external';
type ProductPose={kind:ProductKind;station:ProductStation;progress:number;visible:boolean};
export type YardWorksPose={
 time:number;
 mine:{phase:MinePhase;progress:number;trackProgress:number;loaded:boolean};
 ore:{station:OreStation;progress:number;visible:boolean};
 furnace:{phase:FurnacePhase;progress:number;heat:number};
 products:readonly [ProductPose,ProductPose];
 stations:Record<YardWorksStationId,YardWorksStationPose>;
};
const clamp=(x:number)=>Math.min(1,Math.max(0,x));
const interval=(t:number,a:number,b:number)=>clamp((t-a)/(b-a));
const phase=(t:number,a:number,b:number)=>t>=a&&t<b;
const ease=(p:number)=>p*p*(3-2*p);
const active=(progress:number):YardWorksStationPose=>({active:true,progress});
const inactive=():YardWorksStationPose=>({active:false,progress:0});
function atLocal(time:number):YardWorksPose {
 const t=time;
 const minePhase:MinePhase=t<3||t>=23?'hidden':t<6?'emerge':t<11?'arrive':t<15?'unload':'return';
 const mineProgress=minePhase==='emerge'?interval(t,3,6):minePhase==='arrive'?interval(t,6,11):
  minePhase==='unload'?interval(t,11,15):minePhase==='return'?interval(t,15,23):0;
 const loaded=phase(t,3,12);
 // One unbroken station value along the real mine rail: 0 at the
 // tunnel, 1 at the unloading point with a stop before the empty reverse.
 const trackProgress=phase(t,3,11)?ease(interval(t,3,11)):
  minePhase==='unload'?1:minePhase==='return'?1-ease(mineProgress):0;
 const mine={phase:minePhase,progress:mineProgress,trackProgress,loaded};
 const oreStation:OreStation=loaded?'mine':phase(t,12,19)?'ore-intake':phase(t,19,31)?'furnace':'none';
 const oreProgress=oreStation==='mine'?interval(t,3,12):oreStation==='ore-intake'?interval(t,12,19):
  oreStation==='furnace'?interval(t,19,31):0;
 const ore={station:oreStation,progress:oreProgress,visible:loaded||phase(t,12,22)};
 const furnacePhase:FurnacePhase=t<19||t>=35?'idle':t<22?'charge':t<28?'smelt':t<31?'pour':'reset';
 const furnaceProgress=furnacePhase==='charge'?interval(t,19,22):furnacePhase==='smelt'?interval(t,22,28):
  furnacePhase==='pour'?interval(t,28,31):furnacePhase==='reset'?interval(t,31,35):0;
 const furnace={phase:furnacePhase,progress:furnaceProgress,heat:furnacePhase==='idle'?.18:
  furnacePhase==='charge'?.18+.32*furnaceProgress:furnacePhase==='smelt'?.5+.5*furnaceProgress:
  furnacePhase==='pour'?1-.18*furnaceProgress:.82-.64*furnaceProgress};

 // A small hot-metal batch feeds both molds. The previous batch may still
 // be on its outgoing lane, but it finishes before the next mold releases.
 // This gives the yard an already-running conveyor on entering the scene.
 const productAge=t<31?t+yardWorksCadenceSeconds:t;
 const plateStation:ProductStation=phase(productAge,31,yardDownhillReleaseAge.plates)?'cooling':phase(productAge,yardDownhillReleaseAge.plates,67)?'plates-line':phase(productAge,67,71)?'inspection':
  phase(productAge,71,95)?'dispatch':phase(productAge,95,99)?'external':'hidden';
 const plateProgress=plateStation==='plates-line'?interval(productAge,yardDownhillReleaseAge.plates,67):plateStation==='inspection'?interval(productAge,67,71):
  plateStation==='dispatch'?interval(productAge,71,95):plateStation==='external'?interval(productAge,95,99):0;
 const actuatorStation:ProductStation=phase(productAge,31,yardDownhillReleaseAge.actuator)?'cooling':phase(productAge,yardDownhillReleaseAge.actuator,74)?'actuator-line':phase(productAge,74,79)?'inspection':
  phase(productAge,79,92)?'archive':'hidden';
 const actuatorProgress=actuatorStation==='actuator-line'?interval(productAge,yardDownhillReleaseAge.actuator,74):actuatorStation==='inspection'?interval(productAge,74,79):
  actuatorStation==='archive'?interval(productAge,79,92):0;
 const products:readonly [ProductPose,ProductPose]=[
  {kind:'plates',station:plateStation,progress:plateProgress,visible:plateStation!=='hidden'},
  {kind:'actuator',station:actuatorStation,progress:actuatorProgress,visible:actuatorStation!=='hidden'},
 ];
 const stations:Record<YardWorksStationId,YardWorksStationPose>={
  mine:minePhase==='hidden'?inactive():active(mineProgress),
  'ore-intake':oreStation==='ore-intake'?active(oreProgress):inactive(),
  furnace:furnacePhase==='idle'?inactive():active(furnaceProgress),
  cooling:inactive(),'plates-line':inactive(),'actuator-line':inactive(),inspection:inactive(),archive:inactive(),dispatch:inactive(),external:inactive()
 };
 for(const item of products)if(item.station!=='hidden')stations[item.station]=active(item.progress);
 return {time:t,mine,ore,furnace,products,stations};
}
const settled=atLocal(yardWorksPhaseOffsetSeconds);
export function yardWorksTime(seconds:number,reducedMotion=false){
 if(reducedMotion)return settled.time;
 const sec=Number.isFinite(seconds)?seconds:0,n=yardWorksCadenceSeconds;
 return (((sec+yardWorksPhaseOffsetSeconds)%n)+n)%n;
}
let cachedWorksTime=NaN;
let cachedWorksPose:YardWorksPose=settled;
export function yardWorksAt(seconds:number,reducedMotion=false):YardWorksPose {
 if(reducedMotion)return settled;
 const t=yardWorksTime(seconds);
 if(t===cachedWorksTime)return cachedWorksPose;
 cachedWorksTime=t;
 return cachedWorksPose=atLocal(t);
}
