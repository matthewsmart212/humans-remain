import {yardPoint} from './depot-space';
import {WOODEN_LOOT_ID} from './wooden-loot-art';
import type {Placement} from './world-layout';

export const DEPOT_SCRAP_CACHE='reclamation-breakers-toolbox';
export const DEPOT_DOCK_CACHE='reclamation-dispatch-cache';
export const DEPOT_CACHES:Placement[]=[
 {id:DEPOT_SCRAP_CACHE,...yardPoint(298,694)},
 {id:DEPOT_DOCK_CACHE,...yardPoint(1308,559)},
].map(p=>({...p,assetId:WOODEN_LOOT_ID,scale:.87,solid:true,locked:true,role:'prop',roof:'auto'}));
