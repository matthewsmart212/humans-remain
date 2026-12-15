import type {FoodSpecies} from './food-items';
import type {ProvisionId} from './food-provisions-data';
import type {World} from './survival-engine';

type Food=FoodSpecies|ProvisionId;
type Bite={
 food:Food;tick:number;scene?:string;role:World['survivorRole'];slot:World['player']['equipped'];
};
// The pack survives presentation interpolation, but is replaced on restore.
// A bite never reserves an item, locks a hand or enters a save.
const bites=new WeakMap<NonNullable<World['kit']>,Bite>();
export function startBite(w:World,food:Food){
 if(!w.kit||w.weather?.reducedMotion)return;
 bites.set(w.kit,{food,tick:w.tick,scene:w.scene?.id,role:w.survivorRole,slot:w.player.equipped});
}
export function cancelBite(w:World){
 if(w.kit)bites.delete(w.kit);
}
function ease(t:number){
 const u=Math.max(0,Math.min(1,t));
 return u*u*(3-2*u);
}
export function fieldBite(w:World){
 const bite=w.kit&&bites.get(w.kit);
 if(!bite)return;
 const p=w.player,age=(w.tick-bite.tick)/60;
 if(age<0||age>=.62||bite.slot!==p.equipped||bite.scene!==w.scene?.id||bite.role!==w.survivorRole||
    w.weather?.reducedMotion||w.dodge||w.bruteGrab||w.phase==='over'||p.hp<=0||p.downedUntil||
    p.hurtUntil>bite.tick/60||w.attackUntil>bite.tick/60)return;
 const lift=ease(age/.235)*(1-ease((age-.32)/.3));
 const nod=ease((age-.1)/.16)*(1-ease((age-.29)/.16));
 // A fresh portion comes back into view by the belt only if some remains.
 const scale=1-ease((age-.215)/.105)+(bite.slot?ease((age-.46)/.16):0);
 return {food:bite.food,age,lift,nod,scale,lower:ease((age-.28)/.34)};
}
