import {setEquippedItem} from './equipment-change';
import {IRONWORKS_MATERIALS} from './ironworks-data';
import {gearWeight} from './player-gear';
import {PROVISION_IDS,PROVISIONS,isProvision,emptyProvisionCounts,type ProvisionId,type ProvisionCounts} from './food-provisions-data';
import type {Resource,World} from './survival-engine';
export const PACK_CAPACITY=24,PACK_COMFORT=18;
export const HARNESS_BONUS_KG=8;
export const HARNESS_CAPACITY=PACK_CAPACITY+HARNESS_BONUS_KG;
// Ownership lives in progression, shared across scenes and restored for older saves.
export const packCapacity=(w:Pick<World,'progression'>)=>w.progression?.windPass?.harness?HARNESS_CAPACITY:PACK_CAPACITY;
export const packComfort=(capacity:number)=>capacity*(PACK_COMFORT/PACK_CAPACITY);
/** Virtual building supplies for Creative Mode; the real inventory stays untouched. */
export const CREATIVE_RESOURCE_COUNT=9999;
export const CREATIVE_RESOURCES=['pallets','stone','scrap','ironOre','ironIngot','fuel'] as const;
export const isCreativeResource=(kind:string):kind is typeof CREATIVE_RESOURCES[number]=>CREATIVE_RESOURCES.some(id=>id===kind);
export type InventoryKind=Resource|'cookedMeat'|'cookedRabbit'|'cookedVenison'|'cookedFish'|'cookedCarp'|'cookedPike'|ProvisionId;
export type ExpeditionKit={mealReadyAt:number;pantry:Record<'cookedMeat'|'cookedRabbit'|'cookedVenison',number>&{cookedFish?:number;cookedCarp?:number;cookedPike?:number};provisions?:{bag:ProvisionCounts;chest:ProvisionCounts}};
export const ITEM_RULES={...IRONWORKS_MATERIALS,stone:{name:'Stone',weight:.75},pallets:{name:'Logs',weight:1.25},scrap:{name:'Metal scrap',weight:.2},fuel:{name:'Fuel',weight:.08},rawMeat:{name:'Raw chicken',weight:.65},rawRabbit:{name:'Raw rabbit',weight:.45},rawVenison:{name:'Raw meat',weight:.9},rawFish:{name:'Raw perch',weight:.55},rawCarp:{name:'Raw carp',weight:.7},rawPike:{name:'Raw pike',weight:.75},cookedMeat:{name:'Cooked chicken',weight:.45},cookedRabbit:{name:'Cooked rabbit',weight:.3},cookedVenison:{name:'Cooked meat',weight:.65},cookedFish:{name:'Cooked perch',weight:.4},cookedCarp:{name:'Cooked carp',weight:.5},cookedPike:{name:'Cooked pike',weight:.55},...PROVISIONS} as const;
export const INVENTORY_KINDS=Object.keys(ITEM_RULES) as InventoryKind[];
const checkedProvisionCounts=new WeakSet<object>();
const normalizedCount=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?Math.min(Number.MAX_SAFE_INTEGER,Math.max(0,Math.floor(value))):0;
/** Repair old/partial snapshots once per counter object, not on each weight sample. */
function normalizeProvisionCounts(value:unknown):ProvisionCounts{
 const counts=value&&typeof value==='object'&&!Array.isArray(value)?value as ProvisionCounts:emptyProvisionCounts();
 if(!checkedProvisionCounts.has(counts)){
  for(const id of PROVISION_IDS)counts[id]=normalizedCount(counts[id]);
  checkedProvisionCounts.add(counts);
 }
 return counts;
}
export function expeditionKit(w:World):ExpeditionKit{
 const kit:ExpeditionKit=w.kit??=( {mealReadyAt:0,pantry:{cookedMeat:0,cookedRabbit:0,cookedVenison:0}} );
 if(!kit.provisions||typeof kit.provisions!=='object'||Array.isArray(kit.provisions))kit.provisions={bag:emptyProvisionCounts(),chest:emptyProvisionCounts()};
 kit.provisions.bag=normalizeProvisionCounts(kit.provisions.bag);kit.provisions.chest=normalizeProvisionCounts(kit.provisions.chest);return kit;
}
export const provisionCounts=(w:World,side:'bag'|'chest'='bag')=>expeditionKit(w).provisions![side];
const cookedKey={cookedMeat:'cooked',cookedRabbit:'cookedRabbit',cookedVenison:'cookedVenison',cookedFish:'cookedFish',cookedCarp:'cookedCarp',cookedPike:'cookedPike'} as const;
function realItemCount(w:World,kind:InventoryKind){return isProvision(kind)?(provisionCounts(w,'bag')[kind]||0):kind in cookedKey?(w[cookedKey[kind as keyof typeof cookedKey]]||0):(w.bag[kind as Resource]||0)}
export function itemCount(w:World,kind:InventoryKind){return w.creativeMode&&isCreativeResource(kind)?CREATIVE_RESOURCE_COUNT:realItemCount(w,kind)}
export function setItemCount(w:World,kind:InventoryKind,count:number){
 if(!Number.isFinite(count))return;
 const n=normalizedCount(count);if(isProvision(kind))provisionCounts(w,'bag')[kind]=n;else if(kind in cookedKey)w[cookedKey[kind as keyof typeof cookedKey]]=n;else w.bag[kind as Resource]=n;
 // Compatibility counter only. Pickup bundles never determine capacity.
 w.loads=INVENTORY_KINDS.filter(k=>itemCount(w,k)>0).length;
 if(!n&&((isProvision(kind)&&w.player.equipped===kind)||(kind==='cookedMeat'&&w.player.equipped==='meal')||(kind==='cookedRabbit'&&w.player.equipped==='rabbitMeal')||(kind==='cookedVenison'&&w.player.equipped==='venisonMeal')||(kind==='cookedFish'&&w.player.equipped==='fishMeal')||(kind==='cookedCarp'&&w.player.equipped==='carpMeal')||(kind==='cookedPike'&&w.player.equipped==='pikeMeal')))setEquippedItem(w,null);
}
export function packWeight(w:World){return gearWeight(w)+INVENTORY_KINDS.reduce((sum,k)=>sum+realItemCount(w,k)*ITEM_RULES[k].weight,0)}
export function packLoad(w:World){
 const weight=packWeight(w),capacity=packCapacity(w),comfort=packComfort(capacity);
 const burden=w.creativeMode?0:Math.max(0,Math.min(1,(weight-comfort)/(capacity-comfort)));
 return{weight,capacity,burden,speed:1-burden*.12,stamina:1+burden*.3,label:w.creativeMode?'Creative':weight>capacity+.001?'Overloaded':burden>0?'Heavy':'Comfortable'};
}
export function canCarryCount(w:World,kind:InventoryKind,requested:number){return Math.max(0,w.creativeMode?Math.floor(requested):Math.min(Math.floor(requested),Math.floor((packCapacity(w)-packWeight(w)+1e-7)/ITEM_RULES[kind].weight)))}
export function addInventory(w:World,kind:InventoryKind,requested:number){const count=canCarryCount(w,kind,requested);if(count)setItemCount(w,kind,realItemCount(w,kind)+count);return count}
export type InventoryReward={kind:InventoryKind;count:number};
/** Reserve the complete reward before changing any stack. Creative quantities stay virtual. */
function inventoryBatch(w:World,rewards:readonly InventoryReward[]){
 if(!rewards.length)return;
 const counts=new Map<InventoryKind,number>();
 for(const reward of rewards){
  if(!Object.hasOwn(ITEM_RULES,reward.kind)||!Number.isSafeInteger(reward.count)||reward.count<=0)return;
  const count=(counts.get(reward.kind)??0)+reward.count;
  if(!Number.isSafeInteger(count)||!Number.isSafeInteger(realItemCount(w,reward.kind)+count))return;
  counts.set(reward.kind,count);
 }
 const weight=[...counts].reduce((sum,[kind,count])=>sum+ITEM_RULES[kind].weight*count,0);
 if(!w.creativeMode&&packWeight(w)+weight>packCapacity(w)+1e-7)return;
 return counts;
}
export function canAddInventoryBatch(w:World,rewards:readonly InventoryReward[]){return!!inventoryBatch(w,rewards)}
export function addInventoryBatch(w:World,rewards:readonly InventoryReward[]){
 const counts=inventoryBatch(w,rewards);if(!counts)return false;
 for(const [kind,count] of counts)setItemCount(w,kind,realItemCount(w,kind)+count);
 return true;
}
export function takeInventory(w:World,kind:InventoryKind,count:number){if(!Number.isInteger(count)||count<=0)return false;if(w.creativeMode&&isCreativeResource(kind))return true;if(itemCount(w,kind)<count)return false;setItemCount(w,kind,itemCount(w,kind)-count);return true}
export function storedCount(w:World,kind:InventoryKind){return isProvision(kind)?(provisionCounts(w,'chest')[kind]||0):kind in cookedKey?(expeditionKit(w).pantry[kind as keyof ExpeditionKit['pantry']]||0):(w.stock[kind as Resource]||0)}
export function setStoredCount(w:World,kind:InventoryKind,count:number){if(!Number.isFinite(count))return;const n=normalizedCount(count);if(isProvision(kind))provisionCounts(w,'chest')[kind]=n;else if(kind in cookedKey)expeditionKit(w).pantry[kind as keyof ExpeditionKit['pantry']]=n;else w.stock[kind as Resource]=n}
export const weightLabel=(kg:number)=>`${kg.toFixed(1)} kg`;
