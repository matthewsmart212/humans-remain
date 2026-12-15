import type {World} from './survival-engine';

type Drop=World['loot'][number];

/** Sort by the position on the ground directly under the item. Only
 * the artwork rises, never its depth or contact shadow. */
export function resourceFlight(w:World,drop:Drop,height:number){
 const {flight}=drop,t=w.tick/60;
 if(!flight||w.weather?.reducedMotion||t>=flight.lands||flight.lands<=flight.born)
  return {x:drop.x,y:drop.y,rise:0};
 const u=Math.max(0,(t-flight.born)/(flight.lands-flight.born));
 // Shed most of the horizontal speed at first contact. A second, small
 // bounce ends exactly when the object can be collected.
 const airborne=u<.78,phase=airborne?u/.78:(u-.78)/.22;
 const travel=airborne?phase*.9:.9+.1*phase;
 return {
  x:flight.from.x+(drop.x-flight.from.x)*travel,
  y:flight.from.y+(drop.y-flight.from.y)*travel,
  rise:4*phase*(1-phase)*height*(airborne?1:.079),
 };
}
