import {WOODEN_LOOT_POSTER,WOODEN_LOOT_SHEET} from './wooden-loot-art';
import {EVACUATION_VAN_IMAGE} from './evacuation-van-art';
import {PATCH_IMAGES,PATCH_ROUTE_ART,PATCH_SCENERY_IMAGE,PATCH_STATION_IMAGE} from './patch-art';

const directory='/survival/reclamation-depot-v1/';
const repaint='/survival/reclamation-depot-v2/';
export const DEPOT_IMAGES={
 depotCachePoster:WOODEN_LOOT_POSTER,
 depotCacheSheet:WOODEN_LOOT_SHEET,
 depotRack:directory+'salvage-rack.webp',
 depotConcrete:repaint+'weathered-pavement.webp',
 depotApronSlabs:directory+'apron-concrete.webp',
 depotBallast:repaint+'rail-ballast.webp',
 depotSwitch:directory+'bay-switch.webp',
 depotEmptyCabinet:directory+'w6-cabinet-open.webp',
 depotSubstation:directory+'substation.webp',
 depotTrack:directory+'track.webp',
 depotStore:'/survival/warehouse-storage-v1/half.webp',
 depotSurface:repaint+'service-road-gravel.webp',
 depotVerge:repaint+'autumn-verge.webp',
 depotGroundDetails:repaint+'ground-details.webp',
 depotGroundScatter:repaint+'ground-scatter.webp',
 depotAutumnCanopy:repaint+'autumn-canopy.webp',
 depotAutumnUnderstory:repaint+'autumn-understory.webp',
 depotWorksFixtures:repaint+'rail-works-fixtures.webp',
 depotPress:repaint+'salvage-press.webp',
 depotIdleUnit:repaint+'charger-unit.webp',
 depotServiceCart:repaint+'field-cart.webp',
 depotYardDetails:repaint+'service-furniture.webp',
 depotYardkeeper:repaint+'yardkeeper.webp',
 depotWorkshop:repaint+'workshop.webp',
 depotWorkshopSigns:repaint+'workshop-signs.webp',
 depotInterior:repaint+'workshop-interior.webp',
 depotInteriorOpen:repaint+'workshop-interior-open.webp',
 depotWorkshopWings:repaint+'workshop-wings.webp',
 depotReceivers:repaint+'receiver-bank.webp',
 depotCabinet:directory+'w6-cabinet.webp',
 depotPier:repaint+'gate-pier.webp',
 depotPierEast:repaint+'gate-pier-east.webp',
 depotFence:repaint+'fence.webp',
 depotCharger:directory+'charging-pylon.webp',
 depotTower:repaint+'searchlight.webp',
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
