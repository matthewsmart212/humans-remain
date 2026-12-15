import type {World} from './survival-engine';

type Item = NonNullable<World['player']['equipped']> | null;
type Change = {item:Item; tick:number; scene?:string; role?:World['survivorRole']};
// The interpolated player is a new object on each draw, but its inventory is
// shared. A restored save has a fresh inventory, so it never replays a gesture.
const changes = new WeakMap<NonNullable<World['gear']>, Change>();

/** Call only after checking availability. Switching poses never gates input. */
export function setEquippedItem(w:World,item:Item){
 if((w.player.equipped??null)===item)return;
 w.player.equipped=item;
 if(w.gear)changes.set(w.gear,{item,tick:w.tick,scene:w.scene?.id,role:w.survivorRole});
}

/** Simulation seconds since equipping or stowing, or Infinity if unchanged. */
export function secondsSinceEquip(w:World){
 const change=w.gear&&changes.get(w.gear);
 if(!change||change.item!==w.player.equipped||change.scene!==w.scene?.id||change.role!==w.survivorRole||w.tick<change.tick)return Infinity;
 return (w.tick-change.tick)/60;
}
