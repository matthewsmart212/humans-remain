import {placeWindPass} from './wind-pass';
import {placeEastRelay} from './east-relay';
import {plantYardWorldStyle} from './robot-yard-style-planting';
import {placeRailworks} from './railworks-placement';
import {placePatchMaintenanceStation} from './patch-placement';
import {placeStillwaterFishingSite} from './fishing-site-placement';
import {placeEvacuationVan} from './evacuation-van-placement';
import {placeSoutheastSmallholding} from './smallholding-placement';
import {placeNorthwestIronMine} from './iron-mine-placement';
import {placeNorthwestAbandonedCamp} from './abandoned-camp-placement';
import {refineForageScenery} from './foliage-composition';
import {placeCampWorksites} from './camp-worksites-placement';
import {refineCampVegetation} from './camp-vegetation';
import {placeSouthFacingHeadquarters} from './headquarters-south-placement';
import {expandHeadquartersSpace} from './headquarters-space';
import {fitHeadquartersInterior} from './headquarters-interior';
import {replaceHeadquartersFurnitureWithTable} from './headquarters-table-upgrade';
import {addCampIronworks} from './ironworks-planting';
import {addApprovedCampGarden} from './camp-garden-placement';
import {placeFurnaceByWorkshop} from './camp-furnace-placement';
import {addForagingPlants} from './forage-planting';
import {addWildPotatoes,addWildCarrots,addNorthwestTestCrops} from './potato-planting';
import {addApprovedHeadquartersProps} from './headquarters-dressing';
import {addApprovedCampWell} from './camp-centrepiece';
import {addApprovedFoliageTrial,addApprovedFoliageExpansion,addApprovedTerrainFoliage} from './foliage-trial';
import {addApprovedCampFoliage,refineApprovedCampFoliage} from './camp-foliage';
import {addApprovedCampPuddles} from './camp-puddles';
import {addApprovedCampPerimeter} from './camp-perimeter';
import {addApprovedCampOutskirts} from './camp-outskirts';
import {addApprovedCampRiver} from './camp-river';
import {refineApprovedWoodlandZones} from './woodland-zones';
import {addApprovedWorldPlanting} from './world-planting';
import {addApprovedCampFringe} from './camp-fringe';
import {addApprovedTreeVariants} from './tree-variants';
import type {WorldLayout} from './world-layout';

/** Idempotent approved world upgrades, in the same order on web and native. */
const upgrades:[string,(layout:WorldLayout)=>WorldLayout][]=[
 ['Headquarters',addApprovedHeadquartersProps],['Well',addApprovedCampWell],['Foliage trial',addApprovedFoliageTrial],
 ['Foliage expansion',addApprovedFoliageExpansion],['Terrain foliage',addApprovedTerrainFoliage],['Camp foliage',addApprovedCampFoliage],
 ['Refine foliage',refineApprovedCampFoliage],['Puddles',addApprovedCampPuddles],['Perimeter',addApprovedCampPerimeter],
 ['Outskirts',addApprovedCampOutskirts],['River',addApprovedCampRiver],['Woodland',refineApprovedWoodlandZones],
 ['World planting',addApprovedWorldPlanting],['Fringe',addApprovedCampFringe],['Tree variants',addApprovedTreeVariants],['Foraging',addForagingPlants],['Wild potatoes',addWildPotatoes],['Wild carrots',addWildCarrots],['Ironworks',addCampIronworks],['Furnace',placeFurnaceByWorkshop],['Garden',addApprovedCampGarden],['Vegetation',refineCampVegetation],['Worksites',placeCampWorksites],['NW crop samples',addNorthwestTestCrops],['Abandoned woodland camp',placeNorthwestAbandonedCamp],['Northwest iron mine',placeNorthwestIronMine],['Overgrown smallholding',placeSoutheastSmallholding],['Evacuation van',placeEvacuationVan],['Stillwater fishing jetty',placeStillwaterFishingSite],['P-04 maintenance station',placePatchMaintenanceStation],['Reclamation railworks',placeRailworks],['Yard woodland transition',plantYardWorldStyle],['East rail relay',placeEastRelay],['Wind Pass',placeWindPass]];
export function prepareAuthoredWorld(layout:WorldLayout):WorldLayout{
 return refineForageScenery(replaceHeadquartersFurnitureWithTable(expandHeadquartersSpace(fitHeadquartersInterior(placeSouthFacingHeadquarters(upgrades.reduce((world,[name,upgrade])=>{try{return upgrade(world)}catch(e){const error=e instanceof Error?e:Error(String(e));error.message=`${name}: ${error.message}`;throw error}},layout))))));
}
