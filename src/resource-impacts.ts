import type {Direction,Vec,World} from './survival-engine';

type Material='wood'|'stone'|'iron'|'potato'|'carrot'|'repair';
export type ResourceImpact=Vec&{
 material:Material; final:boolean; tick:number; direction:Direction; scene?:string; swing?:Vec&{angle:number};
};

// The minimum time between two tool contacts exceeds a spray's lifetime.
// Keep only the last local contact. Interpolated worlds share their inventory,
// while a restored run gets a fresh one. Never consume a loot ID or RNG roll.
const impacts=new WeakMap<NonNullable<World['gear']>,ResourceImpact>();
export function recordResourceImpact(w:World,material:Material,point:Vec,final=false){
 if(!w.gear||w.weather?.reducedMotion)return;
 const swing=w.axeSwing&&{x:w.player.x,y:w.player.y,angle:w.axeSwing.angle};
 impacts.set(w.gear,{x:point.x,y:point.y,material,final,tick:w.tick,direction:w.player.direction,scene:w.scene?.id,swing});
}
export function recentResourceImpact(w:World){
 const event=w.gear&&impacts.get(w.gear);
 if(event&&event.scene===w.scene?.id&&w.tick>=event.tick&&w.tick-event.tick<27&&!w.weather?.reducedMotion)return event;
}
