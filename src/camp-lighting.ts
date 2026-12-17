import {windLights} from './wind-renderer';
import {relayLights} from './east-relay';
import {withLanterns} from './camp-lanterns';
import {depotEnabled} from './depot-layout';
import {yardLights,type YardLights} from './robot-yard-works-lighting';
import type {PatchScanFrame} from './patch-scanner';
import {buildingRestored} from './camp-restoration';
import {patchNightLight} from './patch-renderer';
import {bomberLights} from './bomber-renderer';
import {furnaceLights} from './furnace-renderer';
import {campLootChest,lootChestOpened,lootChestRemaining} from './loot-chest';
import {torchBeam,type TorchBeam} from './torch';
import {timeOf,type World} from './survival-engine';
import {daylightSeconds,RUN_NIGHT_SECONDS} from './survival-cycle';
import {ASSET_BY_ID,type WorldAsset} from './world-assets';
import {placementBounds,placementPoint,type WorldLayout,type Placement} from './world-layout';

import {MAX_NIGHT_LIGHTS,type TimeOfDay,type CampLight,type LightViewport} from './lighting-model';
export {MAX_NIGHT_LIGHTS,type TimeOfDay,type CampLight,type LightViewport} from './lighting-model';
export const NIGHT_FADE_SECONDS=.7;
const NO_LIGHTS:CampLight[]=[],PREFERENCE='camp-studio-time-of-day';
export function readTimeOfDay():TimeOfDay{try{return localStorage.getItem(PREFERENCE)==='night'?'night':'day'}catch{return'day'}}
export function rememberTimeOfDay(value:TimeOfDay){try{localStorage.setItem(PREFERENCE,value)}catch{/* The preview also works with storage disabled. */}}
export function setWorldTimeOfDay(world:World,value:TimeOfDay,immediate=false){
 const previous=world.phase==='night'?1:0;world.phase=value;
 if(world.cycle){world.phaseLeft=value==='night'?RUN_NIGHT_SECONDS:daylightSeconds(world.cycle);world.cycle.warning=false}
 world.nightAmount=immediate?(value==='night'?1:0):world.nightAmount??previous;
}
/** Visual time, separate from simulation: preview fades also work while paused. */
export function stepCampLighting(world:World,dt:number){
 if(world.cycle)return;
 const target=world.phase==='night'?1:0,amount=world.nightAmount??target,step=Math.max(0,Math.min(.1,dt))/NIGHT_FADE_SECONDS;
 world.nightAmount=target>amount?Math.min(target,amount+step):Math.max(target,amount-step);
}
export function nightStrength(world:World){
 if(world.scene?.lighting==='baked')return 0;
 const amount=Math.max(0,Math.min(1,world.nightAmount??(world.phase==='night'?1:0)));
 return amount*amount*(3-2*amount);
}
/** Shared with the sprite renderer, so an unlit fire can never cast light. */
export const placedFireLit=(world:World,placement:Placement)=>buildingRestored(world,'fire')&&placement.role==='hearth'&&world.camp.hearth.fuel>0;
const geometry=new WeakMap<WorldLayout,{sources:{placement:Placement;asset:WorldAsset|undefined}[];lights:CampLight[]}>();
export function campLights(world:World):CampLight[]{
 const layout=world.layout,forge=furnaceLights(world);
 const chest=campLootChest(world),opened=!!chest&&lootChestOpened(world);
 // Keep this field steady between state changes: the chest pulse lives in its
 // own two light passes, so animation never rebuilds the cached night mask.
 const chestLight:CampLight|undefined=chest?{x:chest.x,y:chest.y-48,radius:opened?(lootChestRemaining(world)>0?260:190):210,strength:opened?(lootChestRemaining(world)>0?1:.50):.95}:undefined;
 const extra=chestLight?[...forge,chestLight]:forge;
 if(!layout||!buildingRestored(world,'fire')||world.camp.hearth.fuel<=0)return extra.length?extra:NO_LIGHTS;
 let entry=geometry.get(layout);
 if(!entry||entry.sources.some(s=>ASSET_BY_ID.get(s.placement.assetId)!==s.asset)){
  const sources=layout.items.filter(p=>p.role==='hearth').map(placement=>({placement,asset:ASSET_BY_ID.get(placement.assetId)}));
  const lights=sources.flatMap(({placement:p,asset})=>{
   if(!asset)return[];
   const b=placementBounds(p),[x,y]=placementPoint(p,b.x+b.width*.5,b.y+b.height*.72);
   return[{x,y,radius:Math.max(200,b.width*5),strength:1}];
  });
  entry={sources,lights};geometry.set(layout,entry);
 }
 return extra.length?[...entry.lights,...extra]:entry.lights;
}
/** Cull off-screen lights, then apply a fixed GPU budget to unusually dense maps. */
export function visibleCampLights(lights:CampLight[],view:LightViewport):CampLight[]{
 const visible=lights.filter(l=>l.x+l.radius>=view.x&&l.x-l.radius<=view.x+view.width&&l.y+l.radius>=view.y&&l.y-l.radius<=view.y+view.height);
 if(visible.length<=MAX_NIGHT_LIGHTS)return visible;
 const cx=view.x+view.width/2,cy=view.y+view.height/2;
 return visible.sort((a,b)=>Math.hypot(a.x-cx,a.y-cy)/a.radius-Math.hypot(b.x-cx,b.y-cy)/b.radius).slice(0,MAX_NIGHT_LIGHTS);
}
// Two moving red lights are already reserved in the night shader. An
// armed Bomber always keeps its warning. Reuse free slots for short-lived
// contact spill, without adding a pass or invalidating the camp lightmap.
export function combatLights(world:World,view:LightViewport){
 const lights=bomberLights(world);
 if(lights.length>=2||world.weather?.reducedMotion||!world.effects?.length)return lights;
 const t=timeOf(world);
 for(let i=world.effects.length-1;i>=0&&lights.length<2;i--){
  const e=world.effects[i],age=t-e.born;
  if(age<0||age>=.52)continue;
  const blast=e.type==='bomber-blast',laser=e.type==='skitter-laser';
  const punch=e.type==='enemy-strike'&&e.enemyKind==='scrap-walker'&&(e.amount??0)>0;
  if(!blast&&!laser&&!punch)continue;
  const life=1-age/(blast?.52:laser?.22:.2);
  if(life<=0)continue;
  const x=e.x,y=e.y-(blast?46+age*95:0);
  const radius=blast?166+80*(1-life):laser?110:85;
  if(x+radius<view.x||x-radius>view.x+view.width||y+radius<view.y||y-radius>view.y+view.height)continue;
  lights.push({x,y,radius,strength:(blast?.96:laser?.72:.52)*life*life*(3-2*life)});
 }
 return lights;
}
export type CampLightingContext=CanvasRenderingContext2D&{drawNightLighting:(lights:CampLight[],amount:number,viewport:LightViewport,torch?:TorchBeam,warningLights?:CampLight[],rescueLight?:CampLight,scan?:PatchScanFrame,yard?:YardLights,footing?:CampLight)=>void};
export function drawCampLighting(ctx:CanvasRenderingContext2D,world:World,view:LightViewport,images?:Readonly<Record<string,unknown>>,scan?:PatchScanFrame){
 const amount=nightStrength(world),torch=torchBeam(world,images);if(amount<=0&&!torch)return;
 const ordinary=withLanterns(world,campLights(world));
 const works=!world.scene&&depotEnabled(world.layout)?yardLights(world,view):undefined;
 // Camp and factory are far apart. Do not make the low-resolution cached
 // mask span dead miles just to light the other end of the map.
 const relay=!world.scene&&world.layout?.eastRelayVersion?relayLights(world.layout,view):[];
 if(!world.scene&&world.layout?.windPassVersion)relay.push(...windLights(world.layout,view,world));
 const lights=works||relay.length?visibleCampLights(ordinary,view).concat(relay):ordinary;
 // Ordinary camps retain one world-space lightmap across the entire camera
 // journey. Only unusually dense maps need a smaller visible-light budget.
 // Leave enough moonlight to read a melee telegraph and its target together.
 // Keep this moving falloff separate from the baked camp lights.
 const footing=world.cycle&&amount>0?{x:world.player.x,y:world.player.y-32,radius:240,strength:.48}:undefined;
 (ctx as CampLightingContext).drawNightLighting(lights.length<=MAX_NIGHT_LIGHTS?lights:visibleCampLights(lights,view),amount,view,torch,combatLights(world,view),amount>0?patchNightLight(world,view,images):undefined,scan,works,footing);
}
