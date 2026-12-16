import {isAxe} from './player-gear';
import {nearbyWindSite} from './wind-pass-quest';
import {relayLead} from './east-relay';
import {campAccessLevel,buildingRestored,CAMP_REPAIRS} from './camp-restoration';
import {materialTotal} from './camp-materials';
import {campLootChest,lootChestOpened,lootChestRemaining} from './loot-chest';
import {timeOf,type World} from './survival-engine';
import {EXPEDITION_DAY_SECONDS,FIRST_CAMP_RAID_NIGHT,RUN_DAY_SECONDS,RUN_NIGHT_SECONDS} from './survival-cycle';

const findTools='Open the chest by the firepit for your tools.';
export function guidanceForInput(message:string|undefined,touch:boolean){
 return touch&&message===findTools?'Drag on the left to move. Open the chest by the firepit.':message;
}

function nextCampStep(w:World){
 if(w.scene||!w.progression||w.creativeMode||w.round>FIRST_CAMP_RAID_NIGHT)return;
 // At expedition distance the camp tutorial can wait for the return.
 const camp=w.progression.camp;
 if(Math.hypot(w.player.x-camp.x,w.player.y-camp.y)>3200)return;
 const level=campAccessLevel(w);
 if(level===0){
  if(!campLootChest(w))return;
  if(!lootChestOpened(w))return findTools;
  if(lootChestRemaining(w))return 'Take all three tools from the camp chest.';
  const cost=CAMP_REPAIRS.headquarters.cost.pallets!;
  if(materialTotal(w,'pallets')<cost&&isAxe(w.player.equipped))
   return `Face a tree and hold Cut. Collect ${cost} logs for headquarters.`;
  return materialTotal(w,'pallets')<cost?
   `Select the wood axe below. Cut a tree and collect ${cost} logs.`:
   'Head north from the chest. Repair headquarters at the table.';
 }
 if(level===1){
  if(!buildingRestored(w,'fire')||!buildingRestored(w,'well'))return 'Mine stone with the wood pick. Repair the well and campfire.';
  return w.phase==='night'?'Expand to Camp 2 at headquarters at dawn.':'Return to headquarters to expand to Camp 2.';
 }
 if(level===2){
  if(!buildingRestored(w,'warehouse')||!buildingRestored(w,'garden'))return 'Repair the warehouse and garden. Stored supplies count toward upgrades.';
  return w.phase==='night'?'Expand to Camp 3 at dawn to unlock workshop repairs.':'Expand to Camp 3 at headquarters to unlock workshop repairs.';
 }
 if(level===3&&!buildingRestored(w,'workshop'))return 'Repair the workshop to craft equipment.';
}

/** Brief prompts follow actual milestones. No quest flags, pinned waypoints or
 * timeouts survive the player controller. A station cannot eat the next cue. */
export class SoloGuidance {
 private seen=new Set<string>();
 private current='';
 private until=0;
 sample(w:World,tracker:string|undefined,occupied:boolean){
  if(!w.progression||w.phase==='over'||occupied||w.stationPanel||w.buildingRepair||w.patchRepair)return '';
  const t=timeOf(w),q=w.patchQuest;
  let next:string|undefined;
  if(w.round===FIRST_CAMP_RAID_NIGHT-1&&w.phase==='night'&&w.phaseLeft<RUN_NIGHT_SECONDS-2&&w.phaseLeft>RUN_NIGHT_SECONDS-17)
   next='No raid tonight. Prepare for the second night.';
  else if(w.round===FIRST_CAMP_RAID_NIGHT&&w.phase==='day'&&w.phaseLeft>RUN_DAY_SECONDS-20)
   next=buildingRestored(w,'workshop')?'Raid tonight. Craft at the workshop and return before dark.':
    'Raid tonight. Finish camp repairs and return before dark.';
  else if(w.round===FIRST_CAMP_RAID_NIGHT&&w.phase==='day'&&w.phaseLeft<=90&&w.phaseLeft>60&&!w.scene)
   next='Face the robots and hold Attack. Dodge out of orange arcs.';
  else if(w.cycle?.longDay&&w.phase==='day'&&w.phaseLeft>EXPEDITION_DAY_SECONDS-20)
   next='Long day · Drink at the well and pack food for the road.';
  // A side trip should still surface day/night and raid messages above.
  else if((q?.discovered&&!q.suppliesDelivered)||relayLead(w))next=nearbyWindSite(w,1800)?undefined:tracker;
  else next=nextCampStep(w);
  if(next&&!this.seen.has(next)){
   this.seen.add(next);this.current=next;this.until=t+8;
  }
  return next===this.current&&t<this.until?next:'';
 }
}
