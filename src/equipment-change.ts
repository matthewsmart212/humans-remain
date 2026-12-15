import type {World} from './survival-engine';
import {cancelBite} from './field-meal';

type Item = NonNullable<World['player']['equipped']> | null;
type Change = {item:Item; tick:number; scene?:string; role?:World['survivorRole']; from:ReadonlyMap<Item,number>};
// The interpolated player is a new object on each draw, but its inventory is
// shared. A restored save has a fresh inventory, so it never replays a gesture.
const changes = new WeakMap<NonNullable<World['gear']>, Change>();

/** Call only after checking availability. Switching poses never gates input. */
export function setEquippedItem(w:World,item:Item){
 const previous=w.player.equipped??null;
 if(previous===item)return;
 cancelBite(w);
 if(w.gear){
  // Keep the current mix of grips if another tap interrupts a lift. This
  // stays bounded by the number of items, even on many taps in one tick.
  const lift=equipmentLift(w),from=new Map<Item,number>();
  const weight=lift?.progress??1;
  if(lift)for(const [id,share] of lift.from)from.set(id,share*(1-weight));
  if(weight)from.set(previous,(from.get(previous)??0)+weight);
  changes.set(w.gear,{item,tick:w.tick,scene:w.scene?.id,role:w.survivorRole,from});
 }
 w.player.equipped=item;
}

/** Simulation seconds since equipping or stowing, or Infinity if unchanged. */
export function secondsSinceEquip(w:World){
 const change=w.gear&&changes.get(w.gear);
 if(!change||change.item!==w.player.equipped||change.scene!==w.scene?.id||change.role!==w.survivorRole||w.tick<change.tick)return Infinity;
 return (w.tick-change.tick)/60;
}

/** Blend in local grip space so turning or taking a step still moves the wrist. */
export function equipmentLift(w:World,age=secondsSinceEquip(w)){
 if(age>=.18||w.weather?.reducedMotion)return;
 const change=w.gear&&changes.get(w.gear);
 if(!change)return;
 const t=age/.18;
 return {from:change.from,progress:t*t*(3-2*t)};
}
