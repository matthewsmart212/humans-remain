import {cancelFieldWork} from './field-work';
import type {World} from './survival-engine';
import {cancelBite,fieldBite} from './field-meal';

type Item = NonNullable<World['player']['equipped']> | null;
type Grip=Item|'serving'|'chin';
type Change = {item:Item; tick:number; scene?:string; role?:World['survivorRole']; from:ReadonlyMap<Grip,number>};
// The interpolated player is a new object on each draw, but its inventory is
// shared. A restored save has a fresh inventory, so it never replays a gesture.
const changes = new WeakMap<NonNullable<World['gear']>, Change>();

/** Call only after checking availability. Switching poses never gates input. */
export function setEquippedItem(w:World,item:Item){
 const previous=w.player.equipped??null;
 if(previous===item)return;
 cancelFieldWork(w);
 captureGrip(w,item,fieldBite(w));
 w.player.equipped=item;
}

/** The last served item clears its slot immediately. An empty-hand action
 * can interrupt the bite before the hand has come down again. */
export function lowerServing(w:World){
 const bite=fieldBite(w);
 if(bite)captureGrip(w,w.player.equipped??null,bite);
}

function captureGrip(w:World,item:Item,bite:ReturnType<typeof fieldBite>){
 cancelBite(w);
 if(!w.gear)return;
 // Store weights in grip space, never stale world coordinates. Repeated
 // taps stay bounded by the number of poses, including during a bite.
 const lift=equipmentLift(w),from=new Map<Grip,number>();
 const add=(id:Grip,share:number)=>{
  if(share>0)from.set(id,(from.get(id)??0)+share);
 };
 const mouth=bite?.lift??0;
 const serving=bite&&!w.player.equipped?1-bite.lower:0;
 const progress=lift?.progress??1;
 if(lift)for(const [id,share] of lift.from)add(id,share*(1-progress)*(1-mouth));
 add(w.player.equipped??null,(1-serving)*progress*(1-mouth));
 add('serving',serving*progress*(1-mouth));
 add('chin',mouth);
 changes.set(w.gear,{item,tick:w.tick,scene:w.scene?.id,role:w.survivorRole,from});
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
