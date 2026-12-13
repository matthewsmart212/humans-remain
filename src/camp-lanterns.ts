import {buildingRestored,campBuildingPlacements,type CampBuildingId} from './camp-restoration';
import {BUNKER_IMAGE} from './camp-fixture-collision';
import {WAREHOUSE_ARTWORK} from './camp-worksites-art';
import {HQ_SOUTH_INTERIOR} from './headquarters-south-art';
import {TREATMENT_IDLE_FRAMES} from './treatment-animation-art';
import {WORKSHOP_IDLE_FRAMES} from './workshop-animation-art';
import type {CampLight} from './lighting-model';
import type {World} from './survival-engine';
import {ASSET_BY_ID} from './world-assets';
import {placementBounds,placementPoint,type WorldLayout} from './world-layout';

// Positions on the complete paintings, including their transparent margins.
// One registration drives both the little moving flame and its static lightmap.
type Lamp=readonly [u:number,v:number,radius:number,strength:number];
type House={id:CampBuildingId;lamps:readonly Lamp[]};
export const campLanterns=new Map<string,House>([
 [HQ_SOUTH_INTERIOR,{id:'headquarters',lamps:[
  [.361,.802,.307,.91],[.642,.802,.307,.91],[.431,.481,.375,.72],
  [.267,.31,.269,.19],[.793,.361,.27,.24],
 ]}],
 [WORKSHOP_IDLE_FRAMES[0],{id:'workshop',lamps:[[.465,.607,.38,.84],[.928,.462,.272,.73]]}],
 [TREATMENT_IDLE_FRAMES[0],{id:'treatment',lamps:[[.277,.429,.293,.72],[.563,.54,.326,.83]]}],
 [WAREHOUSE_ARTWORK.full,{id:'warehouse',lamps:[[.108,.529,.394,.84]]}],
 [BUNKER_IMAGE,{id:'bunker',lamps:[[.247,.584,.455,.84],[.748,.55,.287,.51]]}],
]);

const mapped=new WeakMap<WorldLayout,{id:CampBuildingId;lights:CampLight[]}[]>();
/** Re-evaluate damage/unlocks every frame. Never animate coordinates or
 * intensities here, which would regenerate the entire Skia night texture. */
export function withLanterns(w:World,ordinary:CampLight[]){
 const layout=w.layout;
 if(!layout||w.scene)return ordinary;
 let houses=mapped.get(layout);
 if(!houses){
  houses=[];
  for(const {placement:p,id} of campBuildingPlacements(layout)){
   const house=campLanterns.get(ASSET_BY_ID.get(p.assetId)?.image??'');
   if(!house||house.id!==id)continue;
   const b=placementBounds(p);
   const lights=house.lamps.map(([u,v,r,strength])=>{
    const [x,y]=placementPoint(p,b.x+u*b.width,b.y+v*b.height);
    return {x,y,radius:r*b.width,strength};
   });
   houses.push({id:house.id,lights});
  }
  mapped.set(layout,houses);
 }
 let lights=ordinary;
 for(const house of houses)if(buildingRestored(w,house.id)){
  if(lights===ordinary)lights=ordinary.slice();
  lights.push(...house.lights);
 }
 return lights;
}
