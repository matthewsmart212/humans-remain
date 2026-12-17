import type {World} from './survival-engine';

// The world renderer interpolates shallow copies. Keep the performance on the
// shared session, independent of the saved fact that someone answered.
type Strike={at:number;delivery?:number};
const strikes=new WeakMap<World['fire'],Strike>();
export function windBellStrike(w:World){return strikes.get(w.fire)?.at}
export function answerAge(w:World){
 const at=strikes.get(w.fire)?.delivery;
 return at===undefined?Infinity:(w.tick-at)/60;
}
export const LINE_SECONDS=5;
export function ringWindBell(w:World,signal=false){
 const prior=strikes.get(w.fire);
 if(prior&&w.tick-prior.at<(prior.delivery===prior.at?390:150))return false;
 strikes.set(w.fire,{at:w.tick,delivery:signal?w.tick:prior?.delivery});
 return true;
}
