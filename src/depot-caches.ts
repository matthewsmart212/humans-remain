import {depotPoint} from './depot-layout';
import {WOODEN_LOOT_ID} from './wooden-loot-art';
import type {Placement} from './world-layout';

export const DEPOT_SCRAP_CACHE='reclamation-breakers-toolbox';
export const DEPOT_DOCK_CACHE='reclamation-dispatch-cache';
export const DEPOT_CACHES:Placement[]=[
 {id:DEPOT_SCRAP_CACHE,...depotPoint(8870,-2300)},
 {id:DEPOT_DOCK_CACHE,...depotPoint(11085,-2400)},
].map(p=>({...p,assetId:WOODEN_LOOT_ID,scale:.87,solid:true,locked:true,role:'prop',roof:'auto'}));
