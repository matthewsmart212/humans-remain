import type {World} from './survival-engine';

// The bell is an instrument, not a quest lock. A ring is local to this
// excursion and should never play again when the save is opened.
const strikes=new WeakMap<World['fire'],number>();
export function windBellStrike(w:World){return strikes.get(w.fire)}
export function ringWindBell(w:World){
 const at=windBellStrike(w);
 if(at!==undefined&&w.tick-at<150)return false;
 strikes.set(w.fire,w.tick);
 return true;
}
