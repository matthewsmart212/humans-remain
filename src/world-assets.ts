import {windCrag} from './wind-peaks';
import {WIND_MASSIF,WIND_SPUR,WIND_DIVIDE,WIND_CUTS,WIND_WALL,WIND_VERGE,windAssets,windTrees,WIND_ROTOR,WIND_LAMP,WIND_HARNESS,WIND_ACCENTS,WIND_GORGE,WIND_SLAB} from './wind-art';
import {YARD_FIXTURE_ART,yardFixtureAtlasSize,yardFixtureAssets} from './railworks-yard-fixture-art';
import {SURVEY_FOLIAGE_IMAGE,surveyPlants,surveyPlantByAsset,surveyAtlasSize} from './railworks-foliage';
import {railworksSprite,railworksArtScale} from './railworks-terrain';
import railworksPaintings from './railworks-paintings.json';
import {yardUnit} from './depot-space';
import railworksArt from './railworks-sprites.json';
import {PATCH_ROUTE_ART,PATCH_ROUTE_SIZE,PATCH_ROUTE_COLLISIONS,PATCH_STATION_ID,PATCH_LOCKER_ID,PATCH_STATION_IMAGE,PATCH_LOCKER_IMAGE,PATCH_STATION_SIZE,PATCH_LOCKER_SIZE,PATCH_STATION_ANCHOR,PATCH_LOCKER_ANCHOR,PATCH_STATION_COLLISION,PATCH_LOCKER_COLLISION} from './patch-art';
import {SMALLHOLDING_YARD_ASSETS,YARD_IMAGE,YARD_IMAGE_SIZE,YARD_PROPS_IMAGE,YARD_PROPS_IMAGE_SIZE} from './smallholding-yard';
import {FISHING_PIER_ID,FISHING_REEDS_ID,FISHING_PIER_IMAGE,FISHING_REEDS_IMAGE,FISHING_PIER_SIZE,FISHING_REEDS_SIZE,FISHING_PIER_ANCHOR,FISHING_REEDS_ANCHOR,FISHING_PIER_COLLISION} from './fishing-site-art';
import {EVACUATION_VAN_ID,EVACUATION_BACKPACK_ID,EVACUATION_VAN_IMAGE,EVACUATION_BACKPACK_IMAGE,EVACUATION_VAN_SIZE,EVACUATION_BACKPACK_SIZE,EVACUATION_VAN_ANCHOR,EVACUATION_BACKPACK_ANCHOR,EVACUATION_VAN_COLLISION,EVACUATION_BACKPACK_COLLISION} from './evacuation-van-art';
import {FENCE_SHEET,FENCE_SHEET_SIZE,SMALLHOLDING_FENCE_ASSETS} from './smallholding-fences';
import {IRON_MINE_ENTRANCE_ID,IRON_MINE_ENTRANCE_IMAGE,IRON_MINE_ENTRANCE_SIZE,IRON_MINE_ENTRANCE_ANCHOR,IRON_MINE_ENTRANCE_COLLISION} from './iron-mine-entrance';
import {configureSmallholdingCottage,SMALLHOLDING_COTTAGE_ID,COTTAGE_SIZE,COTTAGE_EXTERIOR,COTTAGE_INTERIOR} from './smallholding-cottage';
import {WOODEN_LOOT_ID,WOODEN_LOOT_ANCHOR,WOODEN_LOOT_POSTER,WOODEN_LOOT_SHEET,WOODEN_LOOT_SPRITE} from './wooden-loot-art';
import {ABANDONED_CAMP_ID,CAMP_POSTER,CAMP_SCENERY,ABANDONED_CAMP_SIZE,ABANDONED_CAMP_COLLISION} from './abandoned-camp-art';
import {IRON_ROCK_FOOT,HEARTH_FOOT,WELL_IMAGE,WELL_FOOT} from './camp-fixture-collision';
import {FURNACE_COLLISION,WAREHOUSE_ARTWORK,WAREHOUSE_ASSET_ID} from './camp-worksites-art';
import {restorationImages} from './camp-restoration';
import {hasPaintedHearthAnimation,HEARTH_ANIMATION_IMAGES} from './hearth-animation-art';
import {withSouthHeadquartersGeometry,HQ_SOUTH_INTERIOR,HQ_FOUNDATION_DRESSING} from './headquarters-south-art';
import {IRONWORKS_WORLD_ART,FURNACE_ID} from './ironworks-data';
import {GARDEN_ART,GARDEN_ANCHOR,GARDEN_COLLISION} from './camp-garden-art';
import {CROP_IMAGES,cropPickedUrl} from './crop-art';
import {smallholdingPath} from './smallholding-path';
import {smallholdingBed} from './smallholding-crops';
import {POTATO_PATCH_IMAGES} from './potato-patch-art';
import {MINEABLE_ROCKS} from './mining-rocks';
import {FORAGE_ART,FORAGE_BY_ID,FORAGE_FRUIT_ART} from './forage-art';
import {TREE_SHADE_IMAGE,treeShadeFrames} from './tree-shade';
import {ironMineDoor} from './iron-mine-door';
import perimeterArt from './camp-perimeter-art.json';
import circularWallArt from './camp-circular-wall-art.json';
import type {AnimationMode,AnimationArea} from './asset-animation';
import {usesPaintedHomeTerrain} from './terrain-art';
import type {AssetCollision} from './asset-collision';
import {entries,type CatalogueEntry} from './catalogue-model';
import metadata from './world-image-metadata.json';
import {CAMP_ART,HEARTH_ART,HEARTH_FRAME_SIZE} from './camp-art';
import {addCampGround} from './camp-ground-art';
import hqFurniture from './hq-furniture-art.json';
import hqSupport from './hq-support-art.json';
import workshopArt from './workshop-art.json';
import treatmentArt from './treatment-art.json';
import campFoliageArt from './foliage-art.json';
import worldSceneryArt from './world-scenery-art.json';
import rockArt from './world-rock-art.json';
import sceneryCollisions from './scenery-collisions.json';
import rockCollisions from './rock-collisions.json';
import puddleArt from './puddle-art.json';
import treeArt from './tree-art.json';
const sceneryArt=[...worldSceneryArt,...rockArt];
export const sceneryLockedByDefault=new Set([
 'prop_tree', ...treeArt.map(a=>a.id), ...campFoliageArt.map(a=>a.id),
 ...sceneryArt.map(a=>a.id), ...FORAGE_ART.map(a=>a.id), ...MINEABLE_ROCKS.keys(),
]);
const sceneryBlockers={...sceneryCollisions,...rockCollisions} as unknown as Record<string,AssetCollision>;
const foliageArt=[...campFoliageArt,...sceneryArt.filter(s=>s.kind==='foliage')];

export type WorldRole='prop'|'generator'|'hearth'|'well'|'storage'|'lamp'|'scrap'|'fuel'|'pallets'|'crate'|'search'|'animal'|'enemySpawn'|'crusher'|'shutter';
export type LocalRect={x:number;y:number;hw:number;hh:number};
/** Ground artwork is normalized to the original sprite canvas, independently of selection/collision bounds. */
export type GroundArtwork={image:string;rect:[number,number,number,number];size:[number,number]};
export type WorldAsset={perimeterCurve?:number[][];perimeterDrawOrder?:number;perimeterRise?:number;gate?:import('./camp-gates').GateArt;perimeter?:'wall'|'post'|'gate';id:string;name:string;group:string;image:string;crop:number[];anchor:number[];sortPoint?:[number,number];width:number;height:number;solid:boolean;allowTransparency?:boolean;foliage?:boolean;groundDetail?:boolean;puddle?:{water:number[][];islands?:number[][][]};role:WorldRole;body:LocalRect[];collision?:AssetCollision;segments?:{x:number;y:number;ex:number;ey:number;r:number}[];interior?:{x:number;y:number;width:number;height:number;outline?:[number,number][]};roof?:string;roofRect?:number[];foreground?:number[][];ground?:GroundArtwork;openFrames?:string[];frames?:string[];animationMode?:AnimationMode;animationArea?:AnimationArea;fps?:number;unlitSize?:number[];unlit?:string;unlitAnchor?:number[];catalogueId?:string;note?:string};
export const imageDimensions=metadata as Record<string,number[]>;
const sizes=imageDimensions;
for(const f of [...foliageArt,...puddleArt,...treeArt,...sceneryArt,...FORAGE_ART,...IRONWORKS_WORLD_ART,...GARDEN_ART])sizes[f.image]=f.size;
sizes[IRON_MINE_ENTRANCE_IMAGE]=[...IRON_MINE_ENTRANCE_SIZE];
sizes[EVACUATION_VAN_IMAGE]=[...EVACUATION_VAN_SIZE];
sizes[EVACUATION_BACKPACK_IMAGE]=[...EVACUATION_BACKPACK_SIZE];
sizes[PATCH_STATION_IMAGE]=[...PATCH_STATION_SIZE];
sizes[PATCH_LOCKER_IMAGE]=[...PATCH_LOCKER_SIZE];
for(const asset of Object.values(PATCH_ROUTE_ART))sizes[asset.image]=[...PATCH_ROUTE_SIZE];
sizes[FISHING_PIER_IMAGE]=[...FISHING_PIER_SIZE];
sizes[FISHING_REEDS_IMAGE]=[...FISHING_REEDS_SIZE];
sizes[COTTAGE_EXTERIOR]=sizes[COTTAGE_INTERIOR]=[...COTTAGE_SIZE];
sizes[CAMP_POSTER]=sizes[CAMP_SCENERY]=[...ABANDONED_CAMP_SIZE];
sizes[WOODEN_LOOT_POSTER]=[WOODEN_LOOT_SPRITE.width,WOODEN_LOOT_SPRITE.height];
sizes[SURVEY_FOLIAGE_IMAGE]=surveyAtlasSize;
sizes[YARD_FIXTURE_ART]=yardFixtureAtlasSize;
const assets:WorldAsset[]=surveyPlants.map(p=>({
 id:p.assetId,name:p.tree?'Yard birch':'Yard woodland fronds',group:'Reclamation railworks',
 image:SURVEY_FOLIAGE_IMAGE,crop:p.crop,anchor:p.anchor,width:p.width,height:p.height,
 solid:p.tree,foliage:!p.tree,role:'prop',body:p.tree?[{x:0,y:-8,hw:18,hh:11}]:[],
}));
assets.push(...yardFixtureAssets);
// Pixel sizes are measured after alpha-trimming. World widths use the
// survivor's 112-unit standing height, independently of the yard footprint.
const railworksProps:Record<string,[string,number,number]>={
 'engine-shed':['Locomotive shed',1280,175], 'signal-house':['Railway signal house',623,83],
 'dispatch-platform':['Dispatch platform',1100,65], 'parts-store':['Railworks parts store',535,75],
 transformer:['Traction substation',355,55],'test-bench':['Servo test bench',143,28],shear:['Salvage shear',240,36],spares:['Railway spares counter',270,43],
 'boiler-house':['Restoration Hall chimney and boiler room',505,92],
 'sorting-sheds':['Salvage sorting sheds',1130,100],'pressure-bank':['Boiler and pressure bank',522,95],
 'control-house':['Terrace control house',840,128],'service-jib':['Cable works service crane',510,78],
 'crawler-wagon':['Crawler recovery wagon',365,32],'rotor-wagon':['Armature wagon',365,32],'empty-wagon':['Return flatcar',365,32],
 gantry:['Wreck gantry',780,45], flatcar:['Wreck flatcar',350,32], shunter:['Yard shunter',365,38],
};
for(const {kind,size,image:existingImage} of railworksArt){
 const config=railworksProps[kind];if(!config)continue;
 const [name,width,depth]=config,height=width*size[1]/size[0],image=existingImage??('/survival/reclamation-depot-v5/'+kind+'.webp');
 sizes[image]=size;
 const body=kind==='gantry'?[-.41,.41].map(x=>({x:x*width,y:-16,hw:58,hh:30})):
  [{x:0,y:-depth*.45,hw:width*.47,hh:depth*.55}];
 assets.push({id:'railworks-'+kind,name,group:'Reclamation railworks',role:'prop',image,crop:[0,0,...size],
  anchor:[size[0]/2,size[1]*.97],width,height,body,solid:true});
}
// The position of each painted object is surveyed in the same coordinates as
// its track, doorway and stairs. A saved editor transform still acts on its pivot.
for(const part of railworksPaintings){
 if(!part.body.length)continue;
 const [x,y,w,h]=part.rect,image=railworksSprite(part.id);
 const sw=w*railworksArtScale,sh=h*railworksArtScale;
 sizes[image]=[sw,sh];
 assets.push({id:'railworks-painted-'+part.id,name:part.id.split('-').join(' '),group:'Reclamation railworks',role:'prop',
  image,crop:[0,0,sw,sh],anchor:part.pivot.map(n=>n*railworksArtScale),width:w*yardUnit/part.scale,height:h*yardUnit/part.scale,solid:true,body:[],
  sortPoint:[(part.foot[0]-x)/w,(part.foot[1]-y)/h],
  collision:{lineWidth:.012,paths:part.body.map(vertices=>({closed:true,points:vertices.map(([x,y]):[number,number]=>[x,y])}))}});
}
const sourceKey=(image:string,crop:number[])=>image+':'+crop.join(',');
const seen=new Map<string,WorldAsset>();
function add(a:WorldAsset,deduplicate=true){const key=sourceKey(a.image,a.crop);if(deduplicate&&seen.has(key))return seen.get(key)!;assets.push(a);seen.set(key,a);return a}
const body=(width:number,height:number):LocalRect[]=>[{x:0,y:-Math.min(40,height*.13),hw:width*.3,hh:Math.min(45,height*.2)}];
for(const e of entries.filter(e=>e.image&&!e.canonicalArt&&!e.id.startsWith('map_')&&!perimeterArt.some(a=>a.id===e.id)&&!circularWallArt.some(a=>a.id===e.id))){
 const image=e.image!,dim=sizes[image]||[1254,1254],crop=e.crop||[0,0,...dim];
 const width=e.artPreview?.worldWidth||(e.id.startsWith('base_hearth')?HEARTH_ART[e.tier as 1|2|3].width:e.id==='base_well_t1'?138:e.id==='base_lighting_t4'?72:e.id==='exp_generation_t1'?142:e.id==='prop_tree'?340:e.id==='base_water_store_t4'?180:e.id==='prop_flame'?65:e.id.startsWith('base_water_store')?150+(e.tier!-1)*70:e.id.includes('bed')||e.id.includes('cot')?160:130);
 let role:WorldRole=e.id==='exp_generation_t1'?'generator':e.id.startsWith('base_hearth')?'hearth':e.id.startsWith('base_well')?'well':e.id==='base_shared_store_t1'?'storage':e.id==='base_lighting_t4'?'lamp':e.id==='prop_scrap'?'scrap':e.id==='prop_planks'?'pallets':e.id==='existing_fuel_can'?'fuel':e.id==='existing_smashable_crate'?'crate':e.id==='existing_searchable_locker'?'search':'prop';
 let anchor=[crop[2]/2,crop[3]*.94];
 if(e.id==='art-scrapling-scrapling')anchor=[crop[2]/2,crop[3]*.96];
 if(e.id.startsWith('base_hearth'))anchor=[...HEARTH_ART[e.tier as 1|2|3].litAnchor];
 if(e.id==='base_well_t1'){if(image==='/survival/camp-well-t1.png')Object.assign(crop,[...CAMP_ART.campWell.crop]);anchor=[...CAMP_ART.campWell.anchor]}
 if(e.id==='base_lighting_t4'){Object.assign(crop,[263,7,600,1470]);anchor=[160,1441]}
 if(role==='generator')anchor=[crop[2]/2,crop[3]*.75];
 const height=width*crop[3]/crop[2],solid=!['effect','interface asset'].includes(e.recordType)&&!['scrap','fuel','pallets'].includes(role);
 const a:WorldAsset={id:e.id,name:e.name,group:e.family||e.category,image,crop,anchor,width,height,solid,role,body:solid?body(width,height):[],openFrames:e.artPreview?.openFrames,frames:e.artPreview?.frames,fps:e.artPreview?.fps,unlit:e.artPreview?.unlit,unlitSize:e.id.startsWith('base_hearth')?[HEARTH_FRAME_SIZE,HEARTH_FRAME_SIZE]:undefined,unlitAnchor:e.id.startsWith('base_hearth')?[...HEARTH_ART[e.tier as 1|2|3].unlitAnchor]:undefined,roof:e.artPreview?.roof,roofRect:e.artPreview?.roofRect,catalogueId:e.id,note:e.implemented?'Existing prototype interaction':role==='prop'?'Visual prop · gameplay not implemented':'Uses the existing starter interaction'};
 if(e.id===IRON_MINE_ENTRANCE_ID){
  a.anchor=IRON_MINE_ENTRANCE_ANCHOR.map((fraction,i)=>crop[i+2]*fraction);
  a.body=[];a.collision=IRON_MINE_ENTRANCE_COLLISION;
  a.note='Walk along the rails and into the timber doorway to enter the iron mine.';
 }
 if(e.id===SMALLHOLDING_COTTAGE_ID)configureSmallholdingCottage(a);
 if(e.id===PATCH_STATION_ID||e.id===PATCH_LOCKER_ID){
  const station=e.id===PATCH_STATION_ID;
  a.anchor=(station?PATCH_STATION_ANCHOR:PATCH_LOCKER_ANCHOR).map((fraction,i)=>crop[i+2]*fraction);
  a.body=[];a.collision=station?PATCH_STATION_COLLISION:PATCH_LOCKER_COLLISION;a.allowTransparency=false;
  a.note=station?'Find the rescue unit beside the abandoned service bay.':'An empty service locker left at the rescue shelter.';
 }
 for(const kind of ['shelter','dispatch','hauler'] as const){
  const art=PATCH_ROUTE_ART[kind];
  if(e.id!==art.id)continue;
  a.anchor=[crop[2]*.5,crop[3]*.88];a.body=[];a.collision=PATCH_ROUTE_COLLISIONS[kind];
  a.allowTransparency=true;a.note=art.purpose;
 }
 if(e.id===FISHING_PIER_ID){
  a.anchor=FISHING_PIER_ANCHOR.map((fraction,i)=>crop[i+2]*fraction);
  a.body=[];a.collision=FISHING_PIER_COLLISION;a.groundDetail=true;a.allowTransparency=false;
  a.note='Walk along the jetty and watch the fish beneath the surface.';
 }
 if(e.id===FISHING_REEDS_ID){
  a.anchor=FISHING_REEDS_ANCHOR.map((fraction,i)=>crop[i+2]*fraction);
  a.body=[];a.collision={lineWidth:.008,paths:[]};a.solid=false;a.foliage=true;a.allowTransparency=false;
  a.note='Walkable reeds and smooth stones along the lakeshore.';
 }
 if(e.id===EVACUATION_VAN_ID){
  a.anchor=EVACUATION_VAN_ANCHOR.map((fraction,i)=>crop[i+2]*fraction);
  a.body=[];a.collision=EVACUATION_VAN_COLLISION;a.allowTransparency=true;
  a.note='Search the open rear cargo for food, basic tools and scrap. Supplies stay taken in this run.';
 }
 if(e.id===EVACUATION_BACKPACK_ID){
  a.anchor=EVACUATION_BACKPACK_ANCHOR.map((fraction,i)=>crop[i+2]*fraction);
  a.body=[];a.collision=EVACUATION_BACKPACK_COLLISION;a.solid=false;a.allowTransparency=false;
  a.note='A dropped, walkable backpack with its own saved supply cache.';
 }
 if(e.id===ABANDONED_CAMP_ID){
  a.anchor=[crop[2]/2,crop[3]/2];
  a.body=[];a.collision=ABANDONED_CAMP_COLLISION;
  a.note='Approach the wooden chest beneath the larger shelter to open it and take supplies.';
 }
 if(e.id===WOODEN_LOOT_ID){
  a.anchor=[crop[2]*WOODEN_LOOT_ANCHOR[0],crop[3]*WOODEN_LOOT_ANCHOR[1]];
  a.body=[];
  a.collision={lineWidth:.012,paths:[{closed:true,points:[[.035,.824],[.24,.755],[.96,.832],[.83,.978],[.56,.98]]}]};
  a.note='An independent loot chest. Approach the latch to open it.';
 }
 if(e.id.startsWith('base_shelter')){
  // Ground-contact wall traces use the source floor line, not the elevated wall top.
  const traces=e.tier===1?[[195,305,1210,305],[195,305,100,968],[1210,305,1300,968],[100,968,488,968],[925,968,1300,968]]:e.tier===2?[[175,270,1090,270],[175,270,65,1050],[1090,270,1188,1050],[65,1050,480,1050],[778,1050,1188,1050]]:[[175,325,1090,325],[175,325,67,1057],[1090,325,1187,1057],[67,1057,479,1057],[779,1057,1187,1057]];
  const k=width/crop[2],local=(x:number,y:number)=>({x:(x-anchor[0])*k,y:(y-anchor[1])*k});
  a.body=[];a.segments=traces.map(([x,y,ex,ey])=>({...local(x,y),ex:local(ex,ey).x,ey:local(ex,ey).y,r:13*k}));
  const top=local(traces[0][0],traces[0][1]),bottom=local(traces[1][2],traces[1][3]);a.interior={x:bottom.x,y:top.y,width:(traces[2][2]-traces[1][2])*k,height:bottom.y-top.y};
  a.foreground=e.tier===1?[[56,754,436,275],[914,750,436,278]]:[[24,830,465,246],[770,826,460,255]];
  a.note='Walkable interior · roof fades inside · wall footprints can be inspected';
 }
 if(role==='hearth')a.body=[{x:0,y:-23,hw:43*width/112,hh:23*width/112}];
 if(a.image==='/survival/camp-hearth-v4/flame-0.webp'){a.body=[];a.collision=HEARTH_FOOT;}
 if(role==='well')a.body=[{x:0,y:-30,hw:46,hh:30}];
 if(a.image===WELL_IMAGE){a.body=[];a.collision=WELL_FOOT;}
 if(role==='storage')a.body=[{x:0,y:-26,hw:46,hh:26}];
 if(role==='lamp')a.body=[{x:0,y:0,hw:10,hh:9}];
 // Keep the open-front workshop's blockers on the ground, below the roof overhang.
 if(e.id===workshopArt.id){a.anchor=[workshopArt.anchor[0]*crop[2],workshopArt.anchor[1]*crop[3]];a.collision=workshopArt.collision as AssetCollision;a.body=[];a.note='Workshop · craft tools, weapons, bows and arrows using logs and smelted iron.';}
 if(e.id===treatmentArt.id){a.anchor=[treatmentArt.anchor[0]*crop[2],treatmentArt.anchor[1]*crop[3]];a.collision=treatmentArt.collision as AssetCollision;a.body=[];a.note='Treatment centre with beds, supplies and a washbasin · use a restored bed to recover health.';}
 const furniture=hqFurniture.find(f=>f.id===e.id);
 if(furniture){a.anchor=[furniture.anchor[0]*crop[2],furniture.anchor[1]*crop[3]];a.collision=furniture.collision as AssetCollision;a.body=[];a.note=a.openFrames?.length?'Storage station · open or close the chest in Edit or nearby in Walk. Inventory is not connected yet.':'Headquarters furniture · artwork ready; exploration menus are not implemented.';}
 const support=hqSupport.find(f=>f.id===e.id);
 if(support){a.anchor=[support.anchor[0]*crop[2],support.anchor[1]*crop[3]];a.solid=false;a.body=[];a.collision={lineWidth:.008,paths:[]};a.allowTransparency=false;a.note=support.floorDecal?'Walkable floor decoration · keep on the headquarters base layer.':'Non-blocking headquarters decoration · unlock to reposition.';}
 const plant=foliageArt.find(f=>f.id===e.id);
 if(plant){a.anchor=[plant.anchor[0]*crop[2],plant.anchor[1]*crop[3]];a.foliage=true;a.solid=false;a.body=[];a.collision={lineWidth:.008,paths:[]};a.allowTransparency=false;a.note='Walk-through foliage · bends around feet, pushes further when sprinting and settles back. Automatic depth; no movement blocker.';}
 const scenery=sceneryArt.find(s=>s.id===e.id);
 if(scenery&&scenery.kind!=='foliage'){
  a.anchor=[scenery.anchor[0]*crop[2],scenery.anchor[1]*crop[3]];
  const walkable='walkable' in scenery&&scenery.walkable===true;
  a.collision=walkable?{lineWidth:.008,paths:[]}:sceneryBlockers[scenery.image.split('/').pop()!.replace('.webp','')];
  a.body=a.collision?[]:scenery.body;a.solid=!walkable;
  if(walkable){a.groundDetail=true;a.allowTransparency=false;}
  a.note=MINEABLE_ROCKS.has(e.id)?'Mineable boulder · requires a wooden or metal pickaxe; cracks, breaks into rubble and drops stone in Play.':walkable?'Loose stones · walkable ground decoration; no resource drops.':'Natural scenery · traced ground-level collision; no resource drops or harvesting behaviour.';
 }
 const puddle=puddleArt.find(f=>f.id===e.id);
 if(puddle){a.anchor=[crop[2]/2,crop[3]/2];a.puddle={water:puddle.water};a.solid=false;a.body=[];a.collision={lineWidth:.008,paths:[]};a.allowTransparency=false;a.note='Walkable rainwater · footsteps create ripples and sprinting produces small splashes.';}
 if(e.id==='prop_tree')a.body=[{x:0,y:-12,hw:24,hh:20}];
 const tree=treeArt.find(t=>t.id===e.id);
 if(tree){a.anchor=[...tree.frames[0].anchor];a.body=[{x:-2,y:tree.id.includes('deadwood')?-24:-17,hw:23,hh:12}];a.note='Choppable tree · axe-notched trunk, then a stump. Drops collectible logs into the existing wood supply slot.';}
 const forage=FORAGE_ART.find(f=>f.id===e.id);
 if(forage&&(forage.kind==='potato'||forage.kind==='carrot')){a.width=forage.worldWidth;a.height=a.width*forage.size[1]/forage.size[0];}
 if(forage){a.anchor=forage.anchor.map((v,i)=>v*forage.size[i]);a.solid=forage.kind==='apple';a.body=a.solid?[{x:0,y:-17,hw:20,hh:12}]:[];a.foliage=forage.kind!=='apple';a.allowTransparency=a.solid;a.note=forage.kind==='potato'||forage.kind==='carrot'?`Pick a wild ${forage.kind}, then eat it or plant it in a camp bed. The picked soil remains.`:`Pick ${forage.kind==='berries'?'berries':'apples'} nearby with the action button. Fruit regrows after ${forage.regrowDays} dawns.`;}
 const ironworks=IRONWORKS_WORLD_ART.find(f=>f.id===e.id);
 if(ironworks){a.anchor=ironworks.anchor.map((v,i)=>v*ironworks.size[i]);a.width=ironworks.worldWidth;a.height=a.width*ironworks.size[1]/ironworks.size[0];a.body=[];a.collision=e.id===FURNACE_ID?FURNACE_COLLISION:IRON_ROCK_FOOT;a.solid=true;a.allowTransparency=false;a.note=e.id===FURNACE_ID?'Smelt ore or recycle scrap with log fuel. Collect ingots for crafting at the workshop.':'Iron-veined boulder · metal pickaxe required · guaranteed iron ore and stone.';}
 if(GARDEN_ART.some(g=>g.id===e.id)){a.anchor=GARDEN_ANCHOR.map((v,i)=>v*crop[i+2]);a.body=[];a.collision=GARDEN_COLLISION;a.allowTransparency=false;a.note='Repair the vegetable patch, then plant potatoes or carrots independently in its four soil beds.';}
 if(role==='generator')a.body=[{x:0,y:-10,hw:48,hh:35}];
 add(withSouthHeadquartersGeometry(a),['crate','search'].includes(role)||e.id==='art_forage_wild_potato'?false:true);
}
for(const f of perimeterArt){sizes[f.image]=f.size;assets.push({id:f.id,name:f.name,group:'Camp perimeter',image:f.image,crop:[0,0,...f.size],anchor:[f.anchor[0]*f.size[0],f.anchor[1]*f.size[1]],width:f.width,height:f.height,solid:f.kind!=='post',role:'prop',body:[],segments:f.segments,perimeter:f.kind as 'wall'|'post'|'gate',perimeterRise:f.rise,gate:f.gate,note:f.kind==='gate'?'Painted open/closed gate · tap Close once; it waits for a clear doorway.':'Continuous worn stockade · traced ground collision.'});if(f.gate){sizes[f.gate.leaf]=f.gate.leafSize;sizes[f.gate.post]=f.gate.postSize;}}
for(const f of circularWallArt){sizes[f.image]=f.size;assets.push({id:f.id,catalogueId:f.id,name:f.name,group:'Camp perimeter',image:f.image,crop:[0,0,...f.size],anchor:[f.anchor[0]*f.size[0],f.anchor[1]*f.size[1]],width:f.width,height:f.height,solid:true,allowTransparency:true,role:'prop',body:[],collision:f.collision as AssetCollision,segments:f.segments,perimeter:'wall',perimeterRise:f.rise,perimeterCurve:f.curve,perimeterDrawOrder:f.drawOrder,note:'Curved mossy timber wall · fixed orientation · keep the six camp roads clear.'});}
const catalogueIds=new Set(entries.map(e=>e.id));
// Saved custom placements can still use the prior NE shapes, although the
// editor catalogue offers only the corrected sixteen pieces.
export const WORLD_ASSETS=assets.filter(a=>catalogueIds.has(a.id)||a.id.startsWith('railworks-')||circularWallArt.some(piece=>piece.id===a.id)).map(addCampGround);
WORLD_ASSETS.push(ironMineDoor,...windAssets);
for(const a of windAssets)imageDimensions[a.image]=a.crop.slice(2);
for(const t of windTrees)imageDimensions[t.image]=t.size;
imageDimensions[WIND_HARNESS]=[256,268];
imageDimensions[WIND_VERGE]=[1024,160];
imageDimensions[WIND_MASSIF]=[520,780];
imageDimensions[WIND_SPUR]=[456,684];
imageDimensions[WIND_DIVIDE]=[768,256];
imageDimensions[WIND_CUTS]=[832,516];
imageDimensions[WIND_WALL]=[224,648];
imageDimensions[WIND_ACCENTS]=[480,170];
imageDimensions[WIND_GORGE]=[516,344];
imageDimensions[WIND_LAMP]=[86,98];
imageDimensions[WIND_ROTOR]=[534,550];
imageDimensions[ironMineDoor.image]=ironMineDoor.crop.slice(2);
for(const a of WORLD_ASSETS)if(a.ground)imageDimensions[a.ground.image]=a.ground.size;
WORLD_ASSETS.push(smallholdingBed,smallholdingPath,...SMALLHOLDING_YARD_ASSETS);
imageDimensions[YARD_IMAGE]=YARD_IMAGE_SIZE;
imageDimensions[YARD_PROPS_IMAGE]=YARD_PROPS_IMAGE_SIZE;
imageDimensions[smallholdingPath.image]=smallholdingPath.crop.slice(2);
imageDimensions[smallholdingBed.image]=smallholdingBed.crop.slice(2);
WORLD_ASSETS.push(...SMALLHOLDING_FENCE_ASSETS);
imageDimensions[FENCE_SHEET]=FENCE_SHEET_SIZE;
export const ASSET_BY_ID=new Map(WORLD_ASSETS.map(a=>[a.id,a]));
export const streamSceneryUrls=new Set([...sceneryLockedByDefault].map(id=>ASSET_BY_ID.get(id)?.image).concat(windAssets.map(a=>a.image),WIND_ROTOR,WIND_LAMP,WIND_HARNESS,WIND_ACCENTS,WIND_GORGE,WIND_MASSIF,WIND_SPUR,WIND_DIVIDE,WIND_CUTS,WIND_WALL,WIND_VERGE,WOODEN_LOOT_POSTER,WOODEN_LOOT_SHEET));
// Keep old world snapshots readable without presenting a Tier 2 choice in the editor.
const legacyGarden=ASSET_BY_ID.get('art_camp_garden_t1');
if(legacyGarden)ASSET_BY_ID.set('art_camp_garden_t2',{...legacyGarden,id:'art_camp_garden_t2'});
export const TREE_LOG_IMAGE='/survival/woodland-deadwood-v1/hollow-birch-log.webp';
export const assetImageKey=(url:string)=>'placed:'+url;
export function requiredImages(assetIds:string[],terrain?:{url:string},options:{animationFrames?:boolean}={}){
 const out:Record<string,string>=terrain&&!usesPaintedHomeTerrain(terrain)?{[assetImageKey(terrain.url)]:terrain.url}:{};
 for(const id of new Set(assetIds)){
  const a=ASSET_BY_ID.get(id);if(!a)continue;
  const hearth=hasPaintedHearthAnimation(a);
  // Poster frames remain available to the asset inspector. In the world, only the two
  // cropped motion sheets and charcoal base are needed once optional animation warms.
  const frames=options.animationFrames===false||hearth?[a.frames?.[0],a.openFrames?.[0]]:[...(a.frames||[]),...(a.openFrames||[])];
  for(const url of [...restorationImages(id),a.image,a.roof,a.unlit,a.ground?.image,...(a.image===HQ_SOUTH_INTERIOR?HQ_FOUNDATION_DRESSING.map(d=>d.image):[]),a.gate?.leaf,a.gate?.post,a.gate?.states?.closed,a.gate?.states?.open,...frames])if(url)out[assetImageKey(url)]=url;
  if(windCrag(id)||id==='wind-steps'||id==='wind-tent'||id==='wind-spring'||id==='wind-bell'||id==='wind-pools'||
     id==='wind-pipe'||id==='wind-post'||id==='wind-bench'||id==='wind-tank'||id==='wind-cairn')out[assetImageKey(WIND_VERGE)]=WIND_VERGE;
  if(id==='wind-steps')out[assetImageKey(WIND_CUTS)]=WIND_CUTS;
  if(id==='wind-steps'||id==='wind-cart'||id==='wind-post'||id==='wind-cairn')out[assetImageKey(WIND_SLAB)]=WIND_SLAB;
  if(id==='wind-bench'||id==='wind-bell')out[assetImageKey(WIND_DIVIDE)]=WIND_DIVIDE;
  const high=id==='wind-buttress'||id==='wind-rampart'||id==='wind-crown';
  if(high)out[assetImageKey(WIND_MASSIF)]=WIND_MASSIF;
  if(high||id==='wind-scarp')out[assetImageKey(WIND_SPUR)]=WIND_SPUR;
  if(windCrag(id))out[assetImageKey(WIND_WALL)]=WIND_WALL;
  if(windCrag(id)||id==='wind-bell')out[assetImageKey(WIND_GORGE)]=WIND_GORGE;
  if(id==='wind-steps'||id==='wind-pipe'||id==='wind-post'||id==='wind-tent'||id==='wind-spring'||id==='wind-bell'||id==='wind-bench'||
     id==='wind-cairn'||id==='wind-cart'||id==='wind-tank'||id==='wind-pump')out[assetImageKey(WIND_ACCENTS)]=WIND_ACCENTS;
  if(id==='wind-bench'||id==='wind-bell')out[assetImageKey(WIND_HARNESS)]=WIND_HARNESS;
  if(id==='wind-pump'||id==='wind-tent'||id==='wind-tank')out[assetImageKey(WIND_LAMP)]=WIND_LAMP;
  if(id==='wind-pump')out[assetImageKey(WIND_ROTOR)]=WIND_ROTOR;
  if(id===ABANDONED_CAMP_ID)out[assetImageKey(CAMP_SCENERY)]=CAMP_SCENERY;
  if(id===ABANDONED_CAMP_ID||id===WOODEN_LOOT_ID)out[assetImageKey(WOODEN_LOOT_SHEET)]=WOODEN_LOOT_SHEET;
  if(hearth&&options.animationFrames!==false)Object.assign(out,HEARTH_ANIMATION_IMAGES);
  if(treeShadeFrames.has(a.image))out.treeCanopyShade=TREE_SHADE_IMAGE;
  if(surveyPlantByAsset.get(id)?.tree||id==='wind-spruce'||id==='wind-fir'||treeArt.some(t=>t.id===id))out[assetImageKey(TREE_LOG_IMAGE)]=TREE_LOG_IMAGE;
  // Warehouse stock states are independent textures, not placed: URL keys.
  // The warehouse renderer needs all four to change wood, stone and scrap on demand.
  if(id===WAREHOUSE_ASSET_ID)Object.assign(out,{warehouseEmpty:WAREHOUSE_ARTWORK.empty,warehouseLight:WAREHOUSE_ARTWORK.light,warehouseHalf:WAREHOUSE_ARTWORK.half,warehouseFull:WAREHOUSE_ARTWORK.full});
  // Runtime-selected potato states must be preloaded on web and packaged on iOS.
  if(GARDEN_ART.some(g=>g.id===id)||id==='art_camp_garden_t2')for(const url of [...POTATO_PATCH_IMAGES,...CROP_IMAGES])out[assetImageKey(url)]=url;
  const forage=FORAGE_BY_ID.get(id);
  if(forage){
   const urls=forage.kind==='berries'||forage.kind==='apple'?FORAGE_FRUIT_ART[forage.kind].images:[cropPickedUrl(forage.kind)];
   for(const url of urls)out[assetImageKey(url)]=url;
  }
 }return out}
export const ROLE_LABELS:Record<WorldRole,string>={prop:'Visual prop',generator:'Generator / workshop',hearth:'Cooking hearth',well:'Drinking well',storage:'Shared supplies',lamp:'Powered lamp',scrap:'Scrap pickup',fuel:'Fuel pickup',pallets:'Pallet pickup',crate:'Smashable crate',search:'Searchable locker',animal:'Animal spawn',enemySpawn:'Enemy entrance',crusher:'Crusher',shutter:'Security shutter'};
