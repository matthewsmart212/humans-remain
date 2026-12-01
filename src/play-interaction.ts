import {depotHatchInteractions} from './depot-hatch-interaction';
import {DEPOT_GATE_CONTROL,depotBlocked,depotEnabled} from './depot-layout';
import {PATCH_PORTRAIT} from './patch-art';
import {IRON_MINE_DOOR_ID} from './iron-mine-door';
import {beginBuildingRepair,holdBuildingRepair,repairProgress,repairAnchor} from './building-repair';
import {selectQuickItem} from './quick-items';
import {hasGear} from './player-gear';
import {REPAIR_HAMMER_IMAGE} from './repair-hammer';
import {buildingRepairStatus,buildingRepairCost,costRows,restoreCampBuilding} from './run-progression';
import {buildingRestored,buildingEstablished,buildingNeedsRepair,buildingHp,buildingMaxHp,CAMP_REPAIRS,campBuildingPlacements,type CampBuildingId} from './camp-restoration';
import {nearbyHeadquarters,openHeadquarters,hasMetalworking} from './run-progression';
import {nearbyFurnace,openFurnace,furnaceWorking} from './camp-furnace';
import {nearbySmithy,openSmithy} from './camp-smithy';
import {BAG_IMAGES} from './backpack';
import {ITEM_RULES,type InventoryKind} from './expedition-inventory';
import {headquartersMenuImage} from './headquarters-image-sources';
import {WORKSHOP_IDLE_FRAMES} from './workshop-animation-art';
import {potatoStageUrl} from './potato-patch-art';
import {IRONWORKS_IMAGES} from './ironworks-data';
import {chooseInteractionFocus,type FocusCandidate} from './interaction-focus';
import {getFieldKitTarget,type FieldKitTarget} from './field-kit-target';
import {nearbyForageTargets,pickForage,canForage} from './foraging';
import {FORAGE_BY_ID} from './forage-art';
import {isProvision,PROVISIONS} from './food-provisions-data';
import {timeOf,withinActionReach,pickupTarget,campAction,type World} from './survival-engine';
import {nearbyWarehouse,WAREHOUSE_ART} from './warehouse';
import {layoutViews} from './layout-views';
import {stationFront} from './camp-stations';
import {nearbyChest,chestDock} from './station-access';
export {nearbyChest} from './station-access';
import {nearbyGate,nearbyGateAction,toggleGate,gateActionLabel} from './camp-gates';
import {chestIsOpen,toggleChest} from './chest-animation';
import {nearbyLootChest,openLootChest,lootChestName,lootChestAction,lootChestOpened,lootChestRemaining,LOOT_CHEST_ID} from './loot-chest';
import {campInteraction,performCampInteraction} from './studio-play';
import {startHealthRecovery} from './survival-needs';
import {nearPotatoPatch,potatoPatchAction} from './potato-farming';
import {fishingTackleTargets,claimFishingTackle,fishingBaitTargets,gatherFishingBait,FISHING_BAIT_LIMIT} from './fishing';
import {FISHING_ART} from './fishing-art';
import {patchInteraction,patchRepairProgress,beginPatchRepair,holdPatchRepair,examinePatchSite,inspectPatch,patchSpeakerName} from './patch-quest';

export type PlayInteraction={repairAction?:PlayInteraction;repair?:boolean;patchRepair?:boolean;image?:string;key:string;label:string;shortLabel:string;icon:'gate'|'chest'|'collect'|'cook'|'water';disabled:boolean;available?:boolean;target?:FieldKitTarget;perform:()=>unknown};

// Use the same small painted station portraits shown in the camp plans.
const stationArt={
 plans:headquartersMenuImage('/survival/hq-furniture-v2/exploration-bench.webp'),
 furnace:headquartersMenuImage(IRONWORKS_IMAGES.campFurnace),
 workshop:headquartersMenuImage(WORKSHOP_IDLE_FRAMES[0]),
 warehouse:headquartersMenuImage(WAREHOUSE_ART.empty),
 garden:headquartersMenuImage(potatoStageUrl(1,0)),
};
const patchTargets={
 robot:{label:'P-04',image:PATCH_PORTRAIT,detail:undefined},
 cot:{label:'Dry bedroll',image:undefined,detail:'Someone kept the blanket dry'},
 receivers:{label:'Evacuation robots',image:PATCH_PORTRAIT,detail:'Inspect the line feeding the rescue units'},
 bay:{label:'Repair bay switch',image:'/survival/patch-v5/drive-rubbing.webp',detail:'Restore power to the service bay'},
 cabinet:{label:'Parts cabinet',image:'/survival/patch-v5/drive-rubbing.webp',detail:'W-6 rescue drive'},
} as const;
const pickupItems={
 pallets:'logs',stone:'stone',scrap:'scrap',fuel:'fuel',ironOre:'ironOre',ironIngot:'ironIngot',
 rawMeat:'raw',rawRabbit:'rabbitRaw',rawVenison:'venisonRaw',rawFish:'fishRaw',rawCarp:'carpRaw',rawPike:'pikeRaw',
 cookedMeat:'meal',cookedRabbit:'rabbitMeal',cookedVenison:'venisonMeal',cookedFish:'fishMeal',cookedCarp:'carpMeal',cookedPike:'pikeMeal',
} as const;
function pickupImage(kind:InventoryKind){
 return BAG_IMAGES[isProvision(kind)?kind:pickupItems[kind]];
}

const gateButtonLabels={'Cancel close':'CANCEL','Close gate':'CLOSE','Open gate':'OPEN'} as const;

const materialName=(row:{name:string;needed:number})=>row.needed===1?({Logs:'log','Iron ingots':'iron ingot'}[row.name]??row.name.toLowerCase()):row.name.toLowerCase();
/** Same material/condition presentation before, during and after a hold. */
export function repairTargetInfo(world:World,id:import('./camp-restoration').CampBuildingId):NonNullable<FieldKitTarget['repairInfo']>{
 const status=buildingRepairStatus(world,id),job=world.buildingRepair;
 const health=Math.ceil(buildingHp(world,id)/buildingMaxHp(world,id)*100);
 const condition=!buildingRestored(world,id)?'Broken':id==='headquarters'&&health===100?'Defences damaged':`Damaged · ${health}%`;
 const hint=world.creativeMode?'Tap to repair instantly':id==='headquarters'&&!buildingEstablished(world,id)?'Repair in headquarters menu':job?.id===id?(job.held?'Materials used on completion':job.worked>0?'Released · Progress falling':'Hold to repair'):status==='Ready'?(id==='headquarters'?'Tap to repair':'Hold to repair'):status==='Need repair materials'?'More materials needed':status;
 return {condition,materials:costRows(world,buildingRepairCost(world,id)),hint};
}
/** A repair is its own action, so equipping a hammer never takes away a usable station. */
function repairInteraction(world:World,id:CampBuildingId,placementId:string):PlayInteraction|null{
 const site=repairAnchor(world,id);if(!site||!withinActionReach(world,site))return null;
 const job=world.buildingRepair?.id===id?world.buildingRepair:undefined,status=buildingRepairStatus(world,id);
 if(job){
  const cost=costRows(world,job.cost).map(row=>`${row.needed} ${materialName(row)}`).join(' · ');
  return {key:'repairing:'+id,repair:true,label:'Hold to repair '+CAMP_REPAIRS[id].name.toLowerCase()+' · Release to let progress fall',shortLabel:status!=='Ready'?'INSPECT':job.held?'HOLD':'REPAIR',icon:'chest',image:REPAIR_HAMMER_IMAGE,disabled:status!=='Ready',target:{id:'repairing:'+id,buildingId:id,x:site.x,y:site.y,label:CAMP_REPAIRS[id].name,repairInfo:repairTargetInfo(world,id),detail:job.held?'Cost: '+cost:job.worked>0?'Progress falling':'Cost: '+cost,blocked:status!=='Ready',repairState:job.held?'holding':job.worked>0?'falling':'ready',progress:Math.floor(repairProgress(world)*100)/100,progressLabel:'Repair progress'},perform:()=>world.buildingRepair?.id===id&&buildingRepairStatus(world,id)==='Ready'&&holdBuildingRepair(world,true)};
 }
 const needsHQ=!world.creativeMode&&id!=='headquarters'&&!buildingRestored(world,'headquarters'),equip=status==='Equip repair hammer',instant=id==='headquarters'||!!world.creativeMode;
 const rows=costRows(world,buildingRepairCost(world,id));
 const materials=rows.length===1?`Needs ${rows[0].needed} ${materialName(rows[0])} · Have ${rows[0].have}`:rows.map(row=>`${row.have}/${row.needed} ${row.name.toLowerCase()}`).join(' · ');
 const detail=needsHQ?'Requires Camp level 1':status.startsWith('Requires Camp level ')?status:materials+(status==='Repair hammer needed'?' · Hammer needed':'');
 const blocked=needsHQ||!equip&&status!=='Ready';
 const verb=blocked?'Inspect':equip?'Equip hammer to repair':instant?'Tap to repair':'Hold to repair';
 return {key:'broken:'+placementId+':'+status,repair:!instant&&!blocked&&!equip,
  label:`${verb} ${CAMP_REPAIRS[id].name.toLowerCase()} · ${detail}`,shortLabel:blocked?'INSPECT':equip?'EQUIP':'REPAIR',
  icon:'chest',image:REPAIR_HAMMER_IMAGE,disabled:blocked,target:{id:'broken:'+placementId,buildingId:id,x:site.x,y:site.y,label:CAMP_REPAIRS[id].name,repairInfo:repairTargetInfo(world,id),detail,blocked},perform:()=>{
  const current=repairAnchor(world,id);
  if(needsHQ||!current||!withinActionReach(world,current))return false;
  if(equip)return hasGear(world,'repairHammer')&&selectQuickItem(world,'repairHammer');
  return instant?restoreCampBuilding(world,id):beginBuildingRepair(world,id);
 }};
}
export function playInteraction(world:World):PlayInteraction|null{
 if(world.phase==='over'||world.player.hp<=0||world.player.downedUntil||world.stationPanel)return null;
 if(world.buildingRepair&&!buildingRestored(world,world.buildingRepair.id))return repairInteraction(world,world.buildingRepair.id,world.buildingRepair.id);
 const hammer=world.player.equipped==='repairHammer';
 const candidates:FocusCandidate<PlayInteraction>[]=[],add=(value:PlayInteraction)=>{
  const target=value.target!,available=value.available??!value.disabled;candidates.push({id:target.id!,x:target.x,y:target.y,available,value:{...value,available}});
 };
 for(const action of depotHatchInteractions(world))add(action);
 const companion=patchInteraction(world);
 if(companion){
  const kind=companion.target;
  const info=patchTargets[kind];
  const label=kind==='robot'?patchSpeakerName(world.patchQuest):info.label;
  const target={id:companion.key,x:companion.x,y:companion.y,label};
  const action:PlayInteraction={key:companion.key,label:companion.label,shortLabel:companion.shortLabel,
   icon:kind==='robot'?'chest':'collect',image:info.image,
   disabled:companion.disabled,target:{...target,detail:info.detail},
   perform:()=>{
    if(kind==='robot')return inspectPatch(world);
    return examinePatchSite(world,kind);
   }};
  if(companion.canRepair){
   const progress=patchRepairProgress(world),holding=!!world.patchRepair?.held;
   const stage=progress<1/3?'Opening the drive housing':progress<2/3?'Seating the servo':'Calibrating the joint';
   action.repairAction={key:'patch:repair',label:'Hold to fit drive servo',shortLabel:holding?'HOLD':'REPAIR',
    icon:'chest',image:REPAIR_HAMMER_IMAGE,disabled:companion.disabled,repair:true,patchRepair:true,
    target:{...target,detail:holding?stage:'Drive servo secured · Hold for 6 seconds',
     repairState:holding?'holding':'ready',progress:Math.floor(progress*100)/100,progressLabel:'Servo installation'},
    perform:()=>world.patchRepair?holdPatchRepair(world,true):beginPatchRepair(world)};
  }
  add(action);
 }
 if(!world.fishing?.claimed)for(const target of fishingTackleTargets(world))if(withinActionReach(world,target)){
  add({key:'fishing-tackle:'+target.id,label:'Take salvaged fishing rod and 10 worms',shortLabel:'TACKLE',icon:'chest',image:FISHING_ART.rod,disabled:false,
   target:{...target,id:'fishing-tackle:'+target.id,label:'Old tackle box',detail:'Fishing rod · 10 worms'},
   perform:()=>withinActionReach(world,target)&&claimFishingTackle(world,target.id)});
 }
 if(world.fishing&&world.fishing.bait<FISHING_BAIT_LIMIT)for(const target of fishingBaitTargets(world))if(withinActionReach(world,target)){
  const wait=Math.max(0,Math.ceil(world.fishing.baitReadyAt-timeOf(world)));
  add({key:'fishing-bait:'+target.id+':'+wait,label:wait?`Worms returning in ${wait}s`:'Gather worms in the damp reeds',shortLabel:wait?'WAIT':'BAIT',icon:'collect',image:FISHING_ART.worms,disabled:wait>0,
   target:{...target,id:'fishing-bait:'+target.id,label:'Damp reed bed',detail:wait?`Search again in ${wait}s`:`Gather up to 4 worms · ${world.fishing.bait}/${FISHING_BAIT_LIMIT} bait`,blocked:wait>0},
   perform:()=>withinActionReach(world,target)&&gatherFishingBait(world,target.id)});
 }
 const headquarters=nearbyHeadquarters(world);
 if(headquarters){
  const restored=buildingRestored(world,'headquarters');
  add({key:'headquarters',label:restored?'Open headquarters':'Repair headquarters',shortLabel:restored?'PLANS':'REPAIR',
   icon:'chest',image:restored?stationArt.plans:REPAIR_HAMMER_IMAGE,disabled:false,
   target:{id:'headquarters',buildingId:'headquarters',x:headquarters.x,y:headquarters.y,label:'Headquarters',detail:restored?'Camp upgrades':'Repair to establish camp'},perform:()=>openHeadquarters(world)});
 }
 const furnace=nearbyFurnace(world);
 const rareCache=nearbyLootChest(world);if(rareCache){const opened=lootChestOpened(world,rareCache.id),remaining=lootChestRemaining(world,rareCache.id);add({key:'rare-chest:'+rareCache.id,...lootChestAction(rareCache.id,opened),icon:'chest',disabled:false,target:{id:'rare-chest:'+rareCache.id,x:rareCache.x,y:rareCache.y,label:lootChestName(rareCache.id),detail:opened?(remaining?remaining+' supplies':rareCache.id===LOOT_CHEST_ID&&world.progression?'Folded note':'Empty'):undefined},perform:()=>openLootChest(world,rareCache.id)});}
 if(!world.scene&&depotEnabled(world.layout)&&withinActionReach(world,DEPOT_GATE_CONTROL,85)){
  const open=world.gateMotions?.['depot-main']?.target===1;
  add({key:'depot-main:'+open,label:open?'Close depot entrance doors':'Open depot entrance doors',shortLabel:open?'CLOSE':'OPEN',icon:'gate',disabled:false,
   target:{id:'depot-main',...DEPOT_GATE_CONTROL,label:'Interior gate control',detail:'Mechanical security latch'},
   perform:()=>{
    if(world.scene||!withinActionReach(world,DEPOT_GATE_CONTROL,85)||(world.gateMotions?.['depot-main']?.target===1)!==open)return false;
    // Refuse to close on a person or robot in the threshold.
    if(open&&[world.player,...(world.patchQuest?.servoInstalled?[world.patchQuest.position]:[]),...world.enemies.filter(e=>e.hp>0),...world.animals.filter(e=>e.hp>0)].some(p=>depotBlocked(p.x,p.y,24,false)&&!depotBlocked(p.x,p.y,24,true))){world.notice='Gate threshold occupied';world.noticeUntil=world.tick/60+2;return false}
    (world.gateMotions??={})['depot-main']={amount:world.gateMotions?.['depot-main']?.amount??0,target:open?0:1};
    for(const e of world.enemies){e.path=[];e.repathAt=0}
    world.notice=open?'Entrance doors closing':'Entrance doors opening from inside';world.noticeUntil=world.tick/60+3;world.repairCheckpoint=true;return true;
   }});
 }
 const gatePoint=nearbyGateAction(world);
 if(gatePoint){
  const gate=gatePoint.placement,action=gateActionLabel(world,gate.id),mine=gate.assetId===IRON_MINE_DOOR_ID;
  add({key:`gate:${gate.id}:${action}`,label:mine?action.replace('gate','mine doors'):action,
   shortLabel:gateButtonLabels[action],icon:'gate',disabled:false,
   target:{id:`gate:${gate.id}`,x:gatePoint.x,y:gatePoint.y,label:mine?'Mine doors':'Camp gate'},
   perform:()=>nearbyGate(world)?.id===gate.id&&gateActionLabel(world,gate.id)===action&&toggleGate(world,gate.id)});
 }
 if(furnace&&hasMetalworking(world)){const f=world.ironworks?.stations[furnace.placement.id];add({key:`furnace:${furnace.placement.id}`,label:'Open furnace to smelt iron',shortLabel:'SMELT',icon:'cook',image:stationArt.furnace,disabled:false,target:{id:`furnace:${furnace.placement.id}`,buildingId:'furnace',x:furnace.x,y:furnace.y,label:'Camp furnace',detail:f?.ready?`${f.ready} ingots ready`:furnaceWorking(f)?'Smelting':f?.queue.length&&!f.fuel?'Add wood':'Iron ingots'},perform:()=>openFurnace(world,furnace.placement.id)})}
 const smithy=nearbySmithy(world);if(smithy&&buildingRestored(world,'workshop'))add({key:`smithy:${smithy.placement.id}`,label:'Craft tools and weapons',shortLabel:'CRAFT',icon:'chest',image:stationArt.workshop,disabled:false,target:{id:`smithy:${smithy.placement.id}`,buildingId:'workshop',x:smithy.x,y:smithy.y,label:'Workshop',detail:'Tools & weapons'},perform:()=>openSmithy(world,smithy.placement.id)});
 const warehouse=nearbyWarehouse(world);if(warehouse&&buildingRestored(world,'warehouse'))add({key:`warehouse:${warehouse.placement.id}`,label:'Open warehouse',shortLabel:'STORE',icon:'chest',image:stationArt.warehouse,disabled:false,target:{id:`warehouse:${warehouse.placement.id}`,buildingId:'warehouse',x:warehouse.x,y:warehouse.y,label:'Warehouse',detail:'Wood, stone & scrap'},perform:()=>{if(nearbyWarehouse(world)?.placement.id!==warehouse.placement.id)return false;world.stationPanel='warehouse';return true}});
 const chest=nearbyChest(world);if(chest){const open=chestIsOpen(world,chest),p=layoutViews(world.layout).chests.find(p=>p.id===chest)!;add({key:`chest:${chest}:${open}`,label:'Open camp storage',shortLabel:'STORAGE',icon:'chest',disabled:false,target:{id:`chest:${chest}`,...chestDock(p),label:'Supply chest',detail:'Equipment & supplies'},perform:()=>{if(nearbyChest(world)!==chest||chestIsOpen(world,chest)!==open)return false;if(!open)toggleChest(world,chest);world.stationPanel='storage';return true}})}
 const medic=buildingRestored(world,'treatment')?repairAnchor(world,'treatment'):undefined;
 if(medic&&withinActionReach(world,medic)){
  const canTreat=()=>world.player.hp>0&&world.player.hp<100&&!world.player.downedUntil&&!world.survival?.mealRecovery&&world.phase!=='over';
  const detail=world.player.hp>=100?'Full health':world.survival?.mealRecovery?'Recovery in progress':'Recover up to 20 health over 20 seconds';
  add({key:'treatment',label:'Use treatment bed',shortLabel:'TREAT',icon:'chest',disabled:!canTreat(),
   target:{id:'treatment',buildingId:'treatment',x:medic.x,y:medic.y,label:'Treatment centre',detail,blocked:!canTreat()},
   perform:()=>{
    const current=repairAnchor(world,'treatment');
    if(!canTreat()||!current||!buildingRestored(world,'treatment')||!withinActionReach(world,current))return false;
    startHealthRecovery(world,20,20);
    world.notice='Treatment started · Recovering health';world.noticeUntil=timeOf(world)+3;return true;
   }});
 }
 const action=campInteraction(world),pickup=action?.action==='pickup'?pickupTarget(world):null;
 if(action){
  const station=stationFront(world.camp,action.action==='drink'?'well':action.action==='deposit'?'storage':'hearth',world.layout,world.player);
  const name=pickup?(pickup.appearance==='logs'||pickup.kind==='pallets'?'Fallen logs':ITEM_RULES[pickup.kind].name):action.action==='drink'?'Camp well':action.action==='deposit'?'Supply chest':'Campfire';
  const detail=pickup?(action.disabled?'Backpack full':`×${pickup.amount}`):action.action==='drink'?(world.thirst>99?'Fully hydrated':action.disabled?'Drink again shortly':'Restore water'):action.action==='deposit'?'Equipment & supplies':world.camp.hearth.fuel<=0?'Add wood':world.fire.rack?.length?`${world.fire.rack.length} meals ready`:`Fuel ${Math.floor(world.camp.hearth.fuel/60)}:${String(Math.floor(world.camp.hearth.fuel)%60).padStart(2,'0')}`;
  add({...action,image:pickup?pickupImage(pickup.kind):undefined,key:pickup?`pickup:${pickup.id}`:`camp:${action.action}`,shortLabel:action.action==='pickup'?(action.disabled?'PACK FULL':'COLLECT'):action.action==='drink'?'DRINK':action.action==='deposit'?'STORAGE':'COOK',icon:action.action==='pickup'?'collect':action.action==='drink'?'water':action.action==='deposit'?'chest':'cook',target:{id:pickup?`pickup:${pickup.id}`:`camp:${action.action}`,buildingId:action.action==='drink'?'well':action.action==='cook'?'fire':undefined,x:pickup?.x??station.x,y:pickup?.y??station.y,label:name,detail,blocked:action.disabled,...(pickup?{pickupId:pickup.id}:{})},perform:()=>{if(pickup?pickupTarget(world)?.id!==pickup.id:campAction(world)!==action.action)return false;return performCampInteraction(world)}});
 }
 for(const forage of nearbyForageTargets(world)){
  const {placement:p,remaining,fits,contact}=forage;if(!remaining)continue;
  const art=FORAGE_BY_ID.get(p.assetId)!,noun=art.kind==='berries'?'berry portion':art.kind,cooling=timeOf(world)<(world.forageReadyAt??0);
  add({key:`forage:${p.id}:${remaining}`,label:!fits?'Backpack full · Drop or store supplies':`Pick 1 ${noun} · ${remaining} left`,shortLabel:!fits?'PACK FULL':'PICK 1',icon:'collect',image:PROVISIONS[art.kind].image,available:!!fits,disabled:!fits||cooling||!canForage(world),target:{id:`forage:${p.id}`,...contact,forageId:p.id,label:art.kind==='berries'?'Wild berries':art.kind==='apple'?'Apple tree':`Wild ${art.kind} plant`,detail:fits?`${remaining} left`:'Backpack full',blocked:!fits},perform:()=>pickForage(world,p.id)});
 }
 const patch=buildingRestored(world,'garden')?nearPotatoPatch(world):null,patchAction=patch?potatoPatchAction(world,patch):null;
 if(patch&&patchAction)add({
  key:`garden:${patchAction.kind}:${patchAction.crop??'none'}:${patchAction.bed}:${world.potatoPatch?.plantedAt.length??0}`,
  label:patchAction.label,shortLabel:patchAction.shortLabel,icon:patchAction.kind==='harvest'?'collect':'chest',
  image:patchAction.crop?PROVISIONS[patchAction.crop].image:stationArt.garden,
  disabled:patchAction.disabled,
  target:{id:'potato-patch',buildingId:'garden',x:patch.x,y:patch.y,label:'Vegetable patch',detail:patchAction.detail,blocked:patchAction.disabled},
  perform:patchAction.perform,
 });
 // Usable buildings keep their normal action. An in-progress companion keeps
 // its job even if a pickup temporarily becomes the primary interaction.
 let activeRepair:PlayInteraction|undefined;
 for(const {placement:p,id} of campBuildingPlacements(world.layout)){
  if(!buildingNeedsRepair(world,id)||id==='headquarters'&&!buildingEstablished(world,id)||buildingRestored(world,id)&&!hammer)continue;
  const repair=repairInteraction(world,id,p.id);if(!repair)continue;
  const normal=buildingRestored(world,id)?candidates.find(c=>c.value.target?.buildingId===id):undefined;
  if(normal){
   const available=normal.available||!repair.disabled;
   normal.available=available;
   normal.value={...normal.value,available,repairAction:{...repair,target:{...repair.target!,id:normal.value.target!.id}}};
  }else add(repair);
  if(world.buildingRepair?.id===id&&buildingRestored(world,id))activeRepair=normal?.value.repairAction??repair;
 }
 // A usable station's active repair must not jump into the primary hex when
 // its normal action is temporarily masked by nearby loot. Keep other primary
 // choices, and retain the captured repair target identity beside them.
 const primaryCandidates=activeRepair?candidates.filter(c=>c.value.key!==activeRepair.key):candidates;
 const focused=chooseInteractionFocus(world,primaryCandidates.length?primaryCandidates:candidates);
 if(focused&&activeRepair&&focused.key!==activeRepair.key){
  const previous=getFieldKitTarget(world),target=activeRepair.target!;
  focused.repairAction={...activeRepair,target:{...target,id:previous?.buildingId===target.buildingId?(previous?.id??target.id):target.id}};
 }
 const id=focused?.target?.buildingId;
 if(focused?.target&&id&&buildingNeedsRepair(world,id))focused.target={...focused.target,repairInfo:repairTargetInfo(world,id)};
 return focused;
}
