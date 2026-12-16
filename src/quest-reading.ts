import type {World} from './survival-engine';

// Only visible readers hold a pause. A save, an inactive map or an old
// stationPanel value cannot carry a pause into another expedition.
export const questReading=new WeakSet<World>();

export function beginQuestReading(world:World){
 // Co-op keeps sending poses while the local simulation is paused.
 const p=world.player;
 p.moving=false;p.sprinting=false;p.walkBlend=0;p.runBlend=0;
 questReading.add(world);
 return ()=>{questReading.delete(world)};
}
