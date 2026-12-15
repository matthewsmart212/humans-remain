import {timeOf,type World} from './survival-engine';
import {wavePlan} from './camp-siege';
import {FIRST_CAMP_RAID_NIGHT,isCampRaidNight} from './survival-cycle';
import {CAMP_BUILDING_IDS,CAMP_REPAIRS,buildingEstablished,buildingHp,buildingMaxHp,type CampBuildingId} from './camp-restoration';

export type CampThreat={compact:boolean;title:string;detail:string;critical:boolean;approaching:boolean};
const HIT_VISIBILITY=4;
const campSources=new WeakMap<World,World>();
/** Interior HUDs observe the live outdoor raid without copying local entities. */
export function setCampThreatSource(world:World,camp:World){campSources.set(world,camp)}
// The map and sheltered interiors keep ticking. Show the warning there too,
// without taking over the player's own compass destination.
export function campRaidNotice(world:World){
 const w=campSources.get(world)??world;
 if(!w.progression||w.phase==='over'||w.round<FIRST_CAMP_RAID_NIGHT||w.playTestTools?.freezeDayNight)return;
 if(w.phase==='day'){
  // A clear walk back from East Relay takes about 70 s. Warn travellers
  // early on expedition days without extending the alert around camp.
  const at=w.progression.camp;
  const away=w.cycle?.longDay&&Math.hypot(w.player.x-at.x,w.player.y-at.y)>3200;
  if(w.phaseLeft<=(away?120:60))return `Raid at dusk · ${Math.max(1,Math.ceil(w.phaseLeft-1e-7))}s`;
  return;
 }
 const siege=w.progression.siege;
 if(w.enemies.some(e=>e.hp>0&&e.siegeNight===w.round))return 'Camp under attack';
 if(siege.night!==w.round||siege.spawned===0)return 'Defend camp';
 if(siege.spawned<wavePlan(w.round).length)return 'More robots incoming';
}
/** Damage and live enemies take priority over the scheduled warning. */
export class CampThreatTracker{
 private started:number|undefined;
 private attackedAt:number|undefined;
 sample(w:World):CampThreat|null{
  const camp=campSources.get(w)??w,t=timeOf(w),hits=CAMP_BUILDING_IDS.filter(id=>{const age=t-(camp.buildingHits?.[id]??-Infinity);return age>=0&&age<HIT_VISIBILITY});
  const raiders=isCampRaidNight(camp)&&camp.enemies.some(e=>e.hp>0&&e.siegeNight===camp.round);
  if(!w.progression||w.phase==='over'||(!raiders&&!hits.length)){this.started=undefined;this.attackedAt=undefined;
   const title=campRaidNotice(w);
   return title?{compact:true,title,detail:'Return to camp to defend headquarters',critical:false,approaching:true}:null;
  }
  if(this.started===undefined||t<this.started){this.started=t;this.attackedAt=undefined}
  // A raider can switch to its survivor target before it hits a building.
  // Do not call it approaching once the player is already in melee.
  if(this.attackedAt===undefined&&(hits.length||camp.enemies.some(e=>
   e.hp>0&&e.siegeNight===camp.round&&(e.hp<e.maxHp||Math.hypot(e.x-camp.player.x,e.y-camp.player.y)<260)
  )))this.attackedAt=t;
  const destroyed=hits.filter(id=>buildingHp(camp,id)<=0&&t-(camp.buildingHits?.[id]??0)<3).sort((a,b)=>(camp.buildingHits?.[b]??0)-(camp.buildingHits?.[a]??0))[0];
  const approaching=this.attackedAt===undefined;
  const names=hits.map(id=>CAMP_REPAIRS[id].name);
  const critical=hits.some(id=>buildingHp(camp,id)/buildingMaxHp(camp,id)<=.25);
  const title=destroyed?CAMP_REPAIRS[destroyed].name+' destroyed':approaching?'Robots approaching':hits.length===1?names[0]+(critical?' critical':' under attack'):'Camp under attack';
  return {compact:true,title,detail:names.slice(0,2).join(' · ')+(names.length>2?` +${names.length-2}`:''),critical,approaching};
 }
}

/** A recent hit briefly exposes health. Nearby condition and repair progress live by the action button. */
export function buildingHudState(w:World,id:CampBuildingId){
 if(!w.progression||w.scene||w.stationPanel||w.phase==='over'||!buildingEstablished(w,id)||w.buildingRepair?.id===id)return;
 const hitAge=timeOf(w)-(w.buildingHits?.[id]??-Infinity);
 if(hitAge<0||hitAge>=HIT_VISIBILITY)return;
 const alpha=Math.min(1,HIT_VISIBILITY-hitAge);
 const health=Math.max(0,Math.min(1,buildingHp(w,id)/buildingMaxHp(w,id)));
 const defence=id==='headquarters'?Math.max(0,Math.min(1,w.progression.defence/Math.max(1,w.progression.defenceMax))):undefined;
 if(!alpha||health<=0||health===1&&(defence===undefined||defence===1))return;
 const shield=defence!==undefined&&defence>0&&health===1,fraction=shield?defence!:health;
 return {alpha,fraction,percent:Math.ceil(fraction*100),label:shield?'HQ defences':CAMP_REPAIRS[id].name,shield,hit:hitAge>=0&&hitAge<.55,hitAge,critical:fraction<=.25};
}
