import {questReading} from './quest-reading';
import {restoreYardResidents,stepYardResidents} from './yard-residents';
import {clearDepotLanding,depotBlocked,depotEnabled} from './depot-layout';
import {placeRailworks} from './railworks-placement';
import {patchMeetingInput} from './patch-chat';
import {stepPatchAwareness} from './patch-awareness';
import {stepFishing} from './fishing';
import {stepPatchScanner} from './patch-scanner';
import {ensurePatchQuest,stepPatchQuest} from './patch-quest';
import {placePatchMaintenanceStation} from './patch-placement';
import {stepBuildingRepair} from './building-repair';
import {stepLootChest} from './loot-chest';
import {startExpedition} from './run-progression';
import {stepCampSiege} from './camp-siege';
import {seedScrapSalvage} from './scrap-salvage';
import {stockFoodChest} from './food-chest-stock';
import {stepWaypoint} from './waypoint';
import {seedWildlife,stepWildlife} from './wildlife-population';
import {startSurvivalCycle,stepSurvivalCycle} from './survival-cycle';
import {canCarryCount,ITEM_RULES} from './expedition-inventory';
import {seedCampChickens,stepCampChickens} from './camp-chickens';
import {seedCampDeer,stepCampDeer} from './camp-deer';
import {seedCampPredators,stepCampPredators} from './camp-predators';
import {seedCampRabbits,stepCampRabbits} from './camp-rabbits';
import {isCookedFood,totalCooked,nextRawFood} from './food-items';
import {stepGates} from './camp-gates';
import {stepDepotAccess} from './depot-access';
import type {CoopPeer} from './coop-protocol';
import {stepPuddles} from './puddle-motion';
import {stepOnAnimations} from './step-on-animation';
import {stepYardScan} from './yard-scan';
import {stepYardResponse} from './yard-response';
import {stepCombatEnemies} from './studio-combat';
import {emptyCombatStats} from './combat-model';
import {stepFoliage} from './foliage-motion';
import {createWorld,movePlayer,STEP,attack,stepAxe,stepSpear,stepSword,stepBow,stepPlayerSurvival,stepBonfireCooking,campAction,doAction,pickupTarget,fireLabel,type World} from './survival-engine';
import {layoutBlocked,validateLayout,type WorldLayout} from './world-layout';

/** A play session owns a snapshot. Runtime changes must never reach the draft. */
export function createCampPlaySession(draft:WorldLayout,from?:{x:number;y:number},mode:'sandbox'|'survival'='sandbox'):World {
 const checked=validateLayout(draft);
 if(!checked.layout||checked.errors.length)throw Error(checked.errors.join(' ')||'This world cannot be played yet.');
 const snapshot=placeRailworks(placePatchMaintenanceStation(JSON.parse(JSON.stringify(draft)) as WorldLayout));
 const requested=from||snapshot.spawn;
 const spawn=depotEnabled(snapshot)&&depotBlocked(requested.x,requested.y,19)
  ?clearDepotLanding(requested,19,(x,y)=>depotBlocked(x,y,19)||layoutBlocked(snapshot,x,y,19))
  :requested;
 if(!spawn||layoutBlocked(snapshot,spawn.x,spawn.y,19))throw Error('The player start is blocked. Use Set spawn to choose clear ground, then press Play.');
 snapshot.spawn={...spawn};
 const world=createWorld(snapshot);
 world.player.x=spawn.x;world.player.y=spawn.y;
 // Play the authored camp without the retired factory generator/shift loop.
 // Survival progression adds its own raids; the sandbox remains available.
 world.editorPreview=true;
 world.combatTest=true;
 world.survivalEnabled=true;
 world.combatStats=emptyCombatStats();
 world.notice='';world.noticeUntil=0;
 world.hunger=100;world.thirst=100;
 stockFoodChest(world);
 // Axes and knives start in the headquarters chest; spears and new swords are carried for testing.
 if(!seedWildlife(world)){seedCampChickens(world);
 seedCampRabbits(world);
 seedCampDeer(world);
 seedCampPredators(world); }
 restoreYardResidents(world);
 seedScrapSalvage(world);
 startSurvivalCycle(world);
 if(mode==='survival'){startExpedition(world);ensurePatchQuest(world)}
 return world;
}

/** Optional recording-only CPU timings. These contiguous phases are children
 * of the caller's simulation total; they are not GPU or presentation timings. */
export type SimulationPhase='simMovementMs'|'simProgressionMs'|'simCombatMs'|'simWildlifeMs'|'simEnvironmentMs'|'simSurvivalMs';
export type SimulationProfiler=(phase:SimulationPhase,ms:number)=>void;
export function stepCampPlaySession(world:World,input:{x:number;y:number},sprint:boolean,swing:boolean,profile?:SimulationProfiler,peers?:readonly CoopPeer[]){
 if(world.phase==='over'||questReading.has(world))return;
 let phaseStart=profile?performance.now():0;
 const finishPhase=profile?(phase:SimulationPhase)=>{const now=performance.now();profile(phase,now-phaseStart);phaseStart=performance.now()}:undefined;
 stepGates(world,STEP);
 stepDepotAccess(world,STEP,peers);
 const movement=patchMeetingInput(world,input);
 movePlayer(world,movement,movement===input&&sprint);stepWaypoint(world);
 finishPhase?.('simMovementMs');
 world.tick++;
 stepLootChest(world);
 stepSurvivalCycle(world,STEP);
 if(!world.scene)stepCampSiege(world);
 stepOnAnimations(world,STEP);
 finishPhase?.('simProgressionMs');
 const tapped=(world.attackQueuedUntil??0)>=world.tick*STEP;
 if(swing||tapped){if(attack(world,!tapped))world.attackQueuedUntil=undefined}
 if(world.attackQueuedUntil&&world.attackQueuedUntil<world.tick*STEP)world.attackQueuedUntil=undefined;
 stepAxe(world);stepSpear(world);stepSword(world);stepBow(world);
 if(!world.scene)stepYardResponse(world,stepYardScan(world));
 stepCombatEnemies(world);
 finishPhase?.('simCombatMs');
 stepWildlife(world);stepCampChickens(world,STEP);stepCampRabbits(world,STEP);stepCampDeer(world,STEP);stepCampPredators(world,STEP);
 finishPhase?.('simWildlifeMs');
 stepYardResidents(world);
 stepBonfireCooking(world);stepFoliage(world,STEP);stepPuddles(world,STEP);
 finishPhase?.('simEnvironmentMs');
 stepBuildingRepair(world,input);
 world.effects=world.effects.filter(e=>world.tick*STEP-e.born<(e.type==='kill'&&e.enemyKind==='iron-brute'?1.7:1.2));
 if(world.survivalEnabled){stepPlayerSurvival(world);if(world.player.hp<=0){world.phase='over';world.cause||='THE CREW WENT DOWN'}}
 stepPatchQuest(world,input);
 stepPatchScanner(world);
 stepPatchAwareness(world);
 stepFishing(world,STEP);
 finishPhase?.('simSurvivalMs');
}

export function campInteraction(world:World):{label:string;action:'pickup'|'cook'|'drink'|'deposit';disabled:boolean}|null{
 const pickup=pickupTarget(world);
 if(pickup){const fits=canCarryCount(world,pickup.kind,pickup.amount);if(fits)return{label:`Collect ${fits} ${ITEM_RULES[pickup.kind].name.toLowerCase()}`,action:'pickup',disabled:false}}
 const action=campAction(world);
 if(action==='cook')return{label:'Manage cooking and firewood',action,disabled:false};
 if(action==='deposit')return{label:'Open camp storage',action,disabled:false};
 if(action==='drink')return{label:'Drink from the well · Restore water',action,disabled:world.thirst>99||world.tick*STEP<world.drinkReady};
 return pickup?{label:'Backpack full · Drop or store supplies',action:'pickup',disabled:true}:null;
}
export function performCampInteraction(world:World){if(world.bruteGrab)return false;
 const interaction=campInteraction(world);if(!interaction||interaction.disabled)return false;
 if(interaction.action==='cook'||interaction.action==='deposit'){world.stationPanel=interaction.action==='cook'?'fire':'storage';return true}
 return doAction(world,interaction.action);
}
