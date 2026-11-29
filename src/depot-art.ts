import {WOODEN_LOOT_POSTER,WOODEN_LOOT_SHEET} from './wooden-loot-art';
import {EVACUATION_VAN_IMAGE} from './evacuation-van-art';
import {PATCH_IMAGES,PATCH_ROUTE_ART,PATCH_SCENERY_IMAGE,PATCH_STATION_IMAGE} from './patch-art';

const directory='/survival/reclamation-depot-v1/';
export const DEPOT_IMAGES={
 depotCachePoster:WOODEN_LOOT_POSTER,
 depotCacheSheet:WOODEN_LOOT_SHEET,
 depotRack:directory+'salvage-rack.webp',
 depotConcrete:directory+'apron-concrete.webp',
 depotSwitch:directory+'bay-switch.webp',
 depotEmptyCabinet:directory+'w6-cabinet-open.webp',
 depotSubstation:directory+'substation.webp',
 depotTrack:directory+'track.webp',
 depotStore:'/survival/warehouse-storage-v1/half.webp',
 depotSurface:directory+'yard-surface.webp',
 depotWorkshop:directory+'workshop.webp',
 depotInterior:directory+'workshop-interior.webp',
 depotReceivers:directory+'receiver-bank.webp',
 depotCabinet:directory+'w6-cabinet.webp',
 depotPier:directory+'gate-pier.webp',
 depotFence:directory+'fence.webp',
 depotCharger:directory+'charging-pylon.webp',
 depotTower:directory+'searchlight.webp',
 depotGantry:directory+'gantry.webp',
 depotRailWagon:directory+'rail-wagon.webp',
 depotDock:directory+'loading-dock.webp',
 depotPressShoe:directory+'press-shoe.webp',
 // Independent keys let the camera stream retire these references without
 // releasing active quest, placed-object or inventory artwork.
 depotVan:EVACUATION_VAN_IMAGE,
 depotCrusher:PATCH_ROUTE_ART.hauler.image,
 depotShed:PATCH_STATION_IMAGE,
 depotSalvage:'/survival/scrap-salvage-v1/machine.webp',
 depotPipes:'/survival/scrap-salvage-v1/pipes.webp',
 depotSheets:'/survival/scrap-salvage-v1/sheet.webp',
 depotDormantRobot:PATCH_IMAGES.patchDamaged,
 depotTools:PATCH_SCENERY_IMAGE,
} as const;
export type DepotImage=keyof typeof DEPOT_IMAGES;
