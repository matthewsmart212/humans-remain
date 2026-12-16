import {HALL_GUARD} from './creature-art';
import {fieldBite} from './field-meal';
import type {World} from './survival-engine';
import {LOOT_CHEST_IMAGES} from './loot-chest';
import type {SurvivorRoleId} from './survivor-roles';
import {requiredImages} from './world-assets';
import {visiblePlacements} from './layout-views';
import type {TerrainView} from './outdoor-terrain';
import {wavePlan} from './camp-siege';
import {spawnImages,type SpawnKind} from './play-spawns';
import {WALKER_IMAGE_SOURCES} from './walker-sprites';
import {FIELD_MOTION_IMAGES} from './field-art';
import {FIELD_GEAR_IMAGES} from './field-gear';
import {STONE_IMAGE} from './pickaxes';
import {FURNACE_FIRE_IMAGES} from './ironworks-data';
import {furnaceWorking} from './camp-furnace';
import {PROVISION_IMAGES,provisionImageKey} from './food-provisions-art';
import {isProvision,PROVISION_IDS} from './food-provisions-data';
import {BONFIRE_FOOD_IMAGES} from './bonfire-food-art';
import {RABBIT_FOOD_IMAGES,VENISON_FOOD_IMAGES,FISH_FOOD_IMAGES} from './food-items';
import {FISHING_ART} from './fishing-art';
import {PATCH_IMAGES} from './patch-art';
import {PATCH_SCENERY_IMAGE,patchScenerySprites} from './patch-scenery';
import {RESTORATION_HALL_ID} from './robot-yard-rooms';

// The pinned food sprites serve the spit, thrown food and ground pickups in every role.
const campfireFoodImages={...BONFIRE_FOOD_IMAGES,...RABBIT_FOOD_IMAGES,...VENISON_FOOD_IMAGES,...FISH_FOOD_IMAGES};
/** Gear layers are independent of the character. Old full-body weapon
 * animations belong to the reference renderer, outside the warm set. */
const {repairHammer,torch,bowCarry,bowArrow,...carriedTools}=FIELD_GEAR_IMAGES;
export const CARRIED_BOW_IMAGES={bowCarry,bowArrow};
export const PLAYER_MOVEMENT_IMAGES:Record<string,string>={
 ...FIELD_MOTION_IMAGES,repairHammer,torch,...LOOT_CHEST_IMAGES,...campfireFoodImages,
 stone:STONE_IMAGE,
 // First-frame fruit and scrap drops are pinned, so streaming skips them.
 provision_apple:PROVISION_IMAGES.provision_apple,provision_berries:PROVISION_IMAGES.provision_berries,
 bagScrap:'/survival/ui-backpack-v1/scrap.png',bagFuel:'/survival/ui-backpack-v1/fuel.png'
};
/** One pair of sheets covers local play, saved roles and every visual peer. */
export function playerMovementImagesForRole(_role:SurvivorRoleId):Record<string,string>{
 return {...PLAYER_MOVEMENT_IMAGES};
}
/** One local prop atlas serves the landmarks and the borrowed scanner on both platforms. */
export function patchGameplayImages(w:World):Record<string,string>{
 const out:Record<string,string>={};
 // Keep the scanner sprite while it is still in hand on the return trip.
 if(w.player.equipped==='scanner'||(w.scene?.id===RESTORATION_HALL_ID&&!w.patchQuest?.servoClaimed))out.patchScenery=PATCH_SCENERY_IMAGE;
 // Stream the Hall press during the fade, and keep it through the final
 // collapse even if the player immediately collects the W-6.
 if(w.scene?.id===RESTORATION_HALL_ID&&(w.patchQuest?.scannerLoaned&&!w.patchQuest.servoClaimed||
    w.enemies.some(e=>e.depot==='yardkeeper')||w.effects.some(f=>f.yardkeeper)))Object.assign(out,HALL_GUARD);
 if(w.scene||!w.layout)return out;
 // Native keeps the raid Walkers resident. The yard Skitter uses its own
 // combat pages once mobilised, separate from its compact inspector sheet.
 if(w.enemies.some(e=>e.yardPatrol&&e.kind==='skitter')||w.effects.some(fx=>fx.enemyKind==='skitter'))
  Object.assign(out,spawnImages('skitter'));
 const q=w.patchQuest,p=w.player;
 if(q&&Math.hypot(q.position.x-p.x,q.position.y-p.y)<2100){
  // Warm both gaits for the hand-off. A first visit to his shelter just
  // needs the injured pose, not the two full motion textures.
  if(q.servoClaimed||q.servoInstalled)Object.assign(out,PATCH_IMAGES);
  else out.patchDamaged=PATCH_IMAGES.patchDamaged;
 }
 if(q?.scannerLoaned&&!q.servoClaimed||patchScenerySprites(w,{x:p.x-1500,y:p.y-1500,width:3000,height:3000}).length)
  out.patchScenery=PATCH_SCENERY_IMAGE;
 return out;
}

/** A spawned Brute or its last hit effect still needs the shared enemy artwork. */
export function activeBruteImages(w:World):Record<string,string>{
 const active=w.enemies.some(e=>e.kind==='iron-brute')||w.effects.some(fx=>fx.enemyKind==='iron-brute');
 return active?spawnImages('iron-brute'):{};
}

const equipment:Record<string,string>={...carriedTools,stone:STONE_IMAGE};
const patrolBase=Object.fromEntries(Object.entries(WALKER_IMAGE_SOURCES).filter(([key])=>key.startsWith('walker3-')));
const patrolWalk=Object.fromEntries(Object.entries(WALKER_IMAGE_SOURCES).filter(([key])=>key.startsWith('walker4-walk-')));

// Off-duty robots have their own compact resident art. Warm the combat
// fallback, walk and strike pages in stages on approach. This keeps all 15
// pages from loading outside the gate, then loading again after the tunnel.
function warmYardPatrol(w:World,out:Record<string,string>){
 if(w.scene||!w.yardResidents)return;
 let nearest=Infinity;
 for(const r of w.yardResidents){
  if((r.id!=='signal-patrol'&&r.id!=='salvage-fitter')||r.disabledRound===w.round||r.responding)continue;
  nearest=Math.min(nearest,Math.hypot(r.x-w.player.x,r.y-w.player.y));
 }
 if(nearest<250)Object.assign(out,WALKER_IMAGE_SOURCES);
 else{
  if(nearest<700)Object.assign(out,patrolBase);
  if(nearest<480)Object.assign(out,patrolWalk);
 }
}

/** Prefetch the field layers for carried tools and nearby creatures. */
export function gameplayImageSources(w:World):Record<string,string>{
 const out:Record<string,string>=w.layout&&!w.scene?{...LOOT_CHEST_IMAGES}:{},gear=new Set(Object.entries(w.gear?.bag??{}).filter(([,count])=>!!count).map(([id])=>id));
 if(w.fishing?.claimed)out.fishingScoutDrone=FISHING_ART.scoutDrone;
 Object.assign(out,patchGameplayImages(w));
 if(w.player.equipped)gear.add(w.player.equipped);
 const bite=fieldBite(w);
 if(bite&&isProvision(bite.food))gear.add(bite.food);
 for(const drop of w.loot)gear.add(drop.kind);
 // Only the two fruit layers are pinned at entry. Other provisions can be
 // equipped or dropped, including directly after resuming a saved game.
 for(const id of PROVISION_IDS)if(w.kit?.provisions?.bag?.[id])gear.add(id);
 for(const id of gear){
  const toolKey=id==='axe'?'campAxe':id;
  if(equipment[toolKey])out[toolKey]=equipment[toolKey];
  if(isProvision(id)){const key=provisionImageKey(id);out[key]=PROVISION_IMAGES[key]}
  if(id==='bow')Object.assign(out,CARRIED_BOW_IMAGES);
 }
 if(w.bowArrows?.length)Object.assign(out,CARRIED_BOW_IMAGES);
 const kinds=new Set<SpawnKind>();
 // Load the approaching wave before it spawns, never every future night.
 if(w.progression&&!w.scene&&w.phase!=='over')for(const kind of wavePlan(w.round))kinds.add(kind as SpawnKind);
 for(const e of w.enemies)if(e.kind)kinds.add(e.kind as SpawnKind);
 for(const effect of w.effects)if(effect.enemyKind)kinds.add(effect.enemyKind as SpawnKind);
 // Active alarms, raid waves and hit effects always request every heading.
 if(!kinds.has('scrap-walker'))warmYardPatrol(w,out);
 for(const a of w.animals){
  if(Math.hypot(a.x-w.player.x,a.y-w.player.y)>2200)continue;
  const kind=a.chicken?'chicken':a.rabbit?'rabbit':a.deer?.kind??a.predator?.kind;
  if(kind)kinds.add(kind);
 }
 for(const kind of kinds)Object.assign(out,spawnImages(kind));
 if(w.stationPanel==='furnace'||Object.values(w.ironworks?.stations??{}).some(furnaceWorking))Object.assign(out,FURNACE_FIRE_IMAGES);
 return out;
}

/** Keep just over a second of sprinting space beyond the mobile camera. Bound
 * the lookahead by the normal play radius when zoomed out or between scenes. */
export function nearbyPlacedArtwork(w:World,animationFrames=false,view?:TerrainView):Record<string,string>{
 const layout=w.layout;
 if(!layout||w.scene)return {};
 const {x,y}=w.player;
 const rx=view?Math.min(1650,Math.max(x-view.x,view.x+view.width-x)+500):1650;
 const ry=view?Math.min(1650,Math.max(y-view.y,view.y+view.height-y)+500):1650;
 const ids=visiblePlacements(layout,{x:x-rx,y:y-ry,width:2*rx,height:2*ry}).map(p=>p.assetId);
 return requiredImages(ids,layout.terrainImage,{animationFrames});
}

// Optional second chance for recently seen scenery. The normal grace period
// and live view always take precedence over this offscreen byte allowance.
type RecentArtwork={maxBytes:number;keepMs:number;bytes:(key:string)=>number|undefined};

/** Retire unused families; late loads never resurrect abandoned artwork. */
export class GameplayArtwork{
 private wanted:Record<string,string>={};
 private resident=new Set<string>();
 private touched=new Map<string,number>();
 private pending=new Map<string,Promise<void>>();
 private failedUntil=new Map<string,number>();
 private closed=false;
 constructor(private load:(sources:Record<string,string>)=>Promise<void>,private release:(keys:string[])=>void,private pinned:ReadonlySet<string>=new Set(),private graceMs=8000,private recent?:RecentArtwork){}
 /** Transfer already displayed scenery to the stream without queuing a second warm-up. */
 adopt(keys:string[]){
  if(this.closed)return;
  for(const key of keys)if(!this.pinned.has(key))this.resident.add(key);
 }
 update(sources:Record<string,string>,now=performance.now(),retry=false){
  if(this.closed)return Promise.resolve();
  this.wanted={};
  for(const key of Object.keys(sources))if(!this.pinned.has(key))this.wanted[key]=sources[key];
  const retired:string[]=[],candidates:{key:string;age:number;bytes:number}[]=[];
  for(const key of this.resident){
   if(key in this.wanted)continue;
   const age=now-(this.touched.get(key)??0);
   if(age<this.graceMs)continue;
   const bytes=this.recent&&age<this.recent.keepMs?this.recent.bytes(key):undefined;
   if(bytes&&bytes>0)candidates.push({key,age,bytes});
   else retired.push(key);
  }
  if(this.recent&&candidates.length){
   let remaining=this.recent.maxBytes;
   for(const item of candidates.sort((a,b)=>a.age-b.age)){
    if(item.bytes<=remaining)remaining-=item.bytes;
    else retired.push(item.key);
   }
  }
  for(const key of retired){this.resident.delete(key);this.touched.delete(key)}
  if(retired.length)this.release(retired);
  const jobs:Promise<void>[]=[];
  for(const key of Object.keys(this.wanted)){
   this.touched.set(key,now);
   if(this.resident.has(key))continue;
   const pending=this.pending.get(key);
   if(pending){jobs.push(pending);continue}
   if(!retry&&(this.failedUntil.get(key)??0)>now)continue;
   const url=this.wanted[key];
   const task=this.load({[key]:url}).then(()=>{
    this.failedUntil.delete(key);
    if(this.closed||!(key in this.wanted)){this.release([key]);this.touched.delete(key)}else this.resident.add(key);
   }).catch(error=>{this.failedUntil.set(key,performance.now()+5000);throw error}).finally(()=>this.pending.delete(key));
   this.pending.set(key,task);jobs.push(task);
  }
  for(const key of this.failedUntil.keys())if(!(key in this.wanted))this.failedUntil.delete(key);
  return jobs.length?Promise.all(jobs).then(()=>{}):Promise.resolve();
 }
 clear(){this.wanted={};this.release([...this.resident]);this.resident.clear();this.touched.clear();this.failedUntil.clear()}
 stats(){return{resident:this.resident.size,pending:this.pending.size,wanted:Object.keys(this.wanted).length}}
 dispose(){if(this.closed)return;this.closed=true;this.clear()}
}
