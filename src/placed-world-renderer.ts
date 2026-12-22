import {drawWindRange,windTreadOffset} from './wind-range';
import {drawWindAscent,windLookAhead} from './wind-ascent';
import {windContacts} from './wind-contacts';
import {drawWindValley,windFooting,windCover} from './wind-landscape';
import {drawBuckleFlash} from './wind-line';
import {windReveal} from './wind-moment';
import {drawWindFixture} from './wind-renderer';
import {drawWindSnowTracks,drawWindSpindrift} from './wind-spindrift';
import {liquidRain} from './wind-weather';
import {drawFootfalls} from './footfall';
import {fieldAnimationAvailable} from './field-pose';
import {yardBounds,yardOverlaps} from './yard-shell-art';
import {alpineVergeGrade,yardVergeGrade} from './yard-approach';
import {EAST_TERRAIN_SCALE} from './east-approach';
import {HOME_TERRAIN} from './terrain-art';
import {drawDepotHatches} from './depot-shaft';
import {drawDepotShaftLife} from './depot-shaft-renderer';
import {depotEnabled} from './depot-layout';
import {yardPlayerCover} from './railworks-cover';
import {landmarkFrame} from './railworks-landmarks';
import {railworksSprite} from './railworks-terrain';
import {addDepotDrawables,depotOpaqueAreas,drawDepotGround} from './depot-renderer';
import {patchChat} from './patch-chat';
import {drawActorGroundShadow} from './actor-ground-shadow';
import {patchMeetingCamera,drawPatchMeeting} from './patch-meeting';
import {patchDrawables,drawPatchFeedback,drawPatchGroundContacts,drawPatchScenery} from './patch-renderer';
import {drawHeldPatchScanner,drawPatchScanner,heldPatchScanner} from './patch-scanner-renderer';
import {samplePatchScan} from './patch-scanner';
import {drawBurningHearth,hasPaintedHearthAnimation} from './hearth-animation-art';
import {drawFishingSignals} from './fishing-renderer';
import {FISHING_PIER_ID} from './fishing-site-art';
import {drawFishingSiteGround,fishingPierForegroundDrawables} from './fishing-site-renderer';
import {drawBuildingCondition} from './building-condition-renderer';
import {lootChestDrawables,drawLootChestGround} from './loot-chest-renderer';
import {SURVEY_CACHE_ID,placedLootChestVisible} from './loot-chest';
import {headquartersCutawayAmount,clipHeadquartersDoorway,drawHeadquartersExterior} from './headquarters-cutaway';
import {portraitYardCamera} from './smallholding-yard';
import {SOUTHEAST_SMALLHOLDING,SMALLHOLDING_COTTAGE_ID} from './smallholding-cottage';
import {HQ_SOUTH_INTERIOR,HQ_SOUTH_ROOF} from './headquarters-south-art';
import {headquartersRoofBottom,withinRoofApproach,headquartersRaidVisible} from './headquarters-roof';
import {campBuildingArt,campBuildingId} from './camp-restoration';
import {drawChimney,drawCampLife,drawCampLeaves,drawCampFireflies} from './camp-life';
import {paintCampCloth} from './camp-cloth';
import {drawGardenLife} from './camp-garden-life';
import {POTATO_PATCH_BROKEN} from './potato-patch-art';
import {campBuildingLayers} from './camp-building-depth';
import {drawBomberGround,drawBomberEmissives} from './bomber-renderer';
import {drawCampFurnace} from './furnace-renderer';
import {drawRockGround} from './rock-ground';
import {drawRockFace,rockMaterials,type RockMaterial} from './rock-surface';
import {drawMineableRock} from './rock-mining';
import {stoneDrawables} from './mining-renderer';
import {drawForagePlant} from './forage-renderer';
import {potatoPatchDrawables,potatoPatchImageForWorld} from './potato-patch-renderer';
import {drawBowLock} from './bow-lock-renderer';
import {scrapDrawables} from './scrap-salvage';
import {drawWarehouse} from './warehouse-renderer';
import {drawWorldWaypoint} from './waypoint-renderer';
import {drawDoorwaySign} from './doorway-sign';
import {drawAnimalHealth,drawAnimalHitFeedback} from './animal-combat-renderer';
import {chickenDrawables} from './chicken-renderer';
import {deerDrawables} from './deer-renderer';
import {predatorDrawables} from './predator-renderer';
import {rabbitDrawables} from './rabbit-renderer';
import {visiblePickupCues,drawPickupGlints} from './pickup-visibility';
import {drawResourceImpact} from './resource-impact-renderer';
import {drawResourceOutlines} from './resource-outlines';
import {treeLogDrawables} from './tree-log-renderer';
import {clampPlayZoom,FULL_PLAY_ZOOM,MIN_PLAY_ZOOM} from './play-zoom';
import {drawFieldKitTarget,getFieldKitTarget} from './field-kit-target';
import {gateDrawables} from './camp-gate-renderer';
import {drawTree} from './tree-chopping';
import {drawTreeShade,treeShadeFrames} from './tree-shade';
import {WIND_PASS_GROUND_BOUNDS,WIND_RIDGE_GROUND_BOUNDS,WORLD_GROUND_OVERLAP,YARD_GROUND_BOUNDS} from './world-ground';
import {worldBounds} from './world-bounds';
import {drawCampContact,drawCampGroundContact,hasCampGroundContact} from './camp-contact-renderer';
import {drawPuddle} from './puddle-renderer';
import {layoutViews,visibleGroundPlacements,visiblePlacements} from './layout-views';
import {groundLightning,type GroundStrike} from './ground-lightning';
import {combatDrawables,drawCombatGround,drawCombatFeedback,drawCombatScreenFeedback,drawWalkerEmissives} from './combat-renderer';
import {weatherShelters} from './weather-shelters';
import type {ShelterOutline} from './weather-silhouette';
import type {WeatherState} from './weather-model';
import type {WeatherView} from './weather-skia';
import {drawCampLighting,placedFireLit,nightStrength} from './camp-lighting';
import {bonfireFoodDrawables,drawCampfireHud} from './bonfire-food-renderer';
import {stationMenuPan,menuClock} from './station-menu-layout';
import {ABANDONED_CAMP_ID,ABANDONED_CAMP_SIZE,CAMP_SCENERY,CAMP_CHEST_RECT} from './abandoned-camp-art';
import {WOODEN_LOOT_ID,WOODEN_LOOT_SHEET,WOODEN_LOOT_ANCHOR} from './wooden-loot-art';
import {drawWoodenLootChest} from './wooden-loot-renderer';
import {chestFrame,placedLootChestId} from './chest-animation';
import {ASSET_BY_ID,assetImageKey,type WorldAsset} from './world-assets';
import {placedAnimationFrame} from './step-on-animation';
import {buildingInteriorExposed,compareWorldDrawables,placementGeometryAsset,placementBounds,placementPoint,placementArtPoint,placementBodies,type Placement,type WorldLayout} from './world-layout';
import {timeOf,type World} from './survival-engine';
import {MAP_WIDTH,MAP_HEIGHT} from './factory-map';
import {drawWorker} from './worker-renderer';
import {brutePlayerCarried} from './brute-control';
import {bowArrowDrawables} from './bow-art';
import {playerOutlinePass} from './foliage-visibility';
import {isFoliageAsset} from './foliage-display';
import type {Atlas} from './packaging-renderer';
import {clearTerrainViewport,drawHomeTerrain} from './terrain-renderer';
import {drawFoliage,foliageVisible,type FoliageViewport} from './foliage-renderer';
import {drawMineSightlines,MINE_CHAMBER_MASK} from './iron-mine-sightlines';
import {drawSceneTerrain} from './scene-terrain';
import {circularWallDepth,circularWallGroup,orderCircularWallDraws,type CircularWallDraw} from './circular-wall-depth';

/** A separate terrain pass keeps ground below every asset and the player, even on negative layers. */
export function drawPlacedGround(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,layout?:WorldLayout,hideFoliage=false,viewport?:FoliageViewport){
 if(!layout)return;
 for(const p of visibleGroundPlacements(layout,viewport)){const asset=ASSET_BY_ID.get(p.assetId);if(hideFoliage&&isFoliageAsset(asset))continue;const ground=asset?.ground,im=ground&&imgs[assetImageKey(ground.image)];if(!ground||!im)continue;
  const b=placementBounds(p),[x,y,width,height]=ground.rect,transformed=p.rotation||p.flipX||p.flipY;
  if(transformed){ctx.save();rotatePlacement(ctx,p)}
  ctx.drawImage(im,b.x+x*b.width,b.y+y*b.height,width*b.width,height*b.height);
  if(transformed)ctx.restore();
 }
}
type CampGroundContact={placement:Placement;asset:WorldAsset;source:string;canopy?:number;rock?:RockMaterial};
function drawCampGroundContacts(ctx:CanvasRenderingContext2D,contacts:readonly CampGroundContact[],w:World,shade?:HTMLImageElement,hideFoliage=false){
 const overcast=Math.max(w.weather?.rain??0,w.weather?.fog??0);
 const daylight=(1-nightStrength(w))*(1-.65*overcast);
 for(const {placement:p,asset,source,canopy,rock} of contacts){
  if(canopy!==undefined){
   if(shade)drawTreeShade(ctx,shade,w,p,canopy,daylight);
   continue;
  }
  ctx.save();
  if(p.rotation||p.flipX||p.flipY)rotatePlacement(ctx,p);
  if(rock)drawRockGround(ctx,p,asset,placementBounds(p),rock,hideFoliage);
  else drawCampGroundContact(ctx,p,asset,source);
  ctx.restore();
 }
}
type WorldDraw={roof?:boolean;layer?:number;y:number;draw:()=>void;paintingBase?:Placement;bakedInto?:Placement};
export function placedDrawables(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,w:World,editor=false,viewport?:FoliageViewport,hideFoliage=false,contacts?:CampGroundContact[],outline?:ReturnType<typeof playerOutlinePass>){
 const out:WorldDraw[]=[];if(!w.layout)return out;
 const circular:CircularWallDraw[]=[];
 const placements=visiblePlacements(w.layout,viewport);
 const openCottage=placements.find(p=>p.id===SOUTHEAST_SMALLHOLDING&&buildingInteriorExposed(p,w.player));
 for(const p of placements){const a=ASSET_BY_ID.get(p.assetId);if(!a)continue;if(!editor&&['animal','enemySpawn'].includes(p.role))continue;if(!editor&&['scrap','fuel','pallets'].includes(p.role)&&!w.loot.some(l=>l.placementId===p.id))continue;if(!editor&&p.role==='crate'&&!w.breakables.some(b=>b.placementId===p.id&&b.hp>0))continue;
  if(hideFoliage&&isFoliageAsset(a)||a.foliage&&!foliageVisible(p,viewport))continue;
  if(a.id===WOODEN_LOOT_ID&&!placedLootChestVisible(w,p))continue;
  // Keep the rear boundary on the far side of the cutaway. The floor still
  // sorts below the survivor and furnishings, and front rails keep their depth.
  const behindRoom=openCottage&&p.y<openCottage.y&&
   (p.assetId.startsWith('smallholding-yard-rail-')||p.id==='smallholding-rear-birch');
  const add=(d:typeof out[number],ground=false)=>{
   if(behindRoom)d.layer=Math.min(d.layer??p.layer??0,(openCottage.layer??0)-1);
   out.push(d);
   if(!ground&&outline?.placements.has(p)){
    outline.covers.push(d);if(a.foliage)outline.leaves.add(d);
   }
  };
  if(a.gate&&viewport&&!p.rotation&&!p.flipX&&!p.flipY){
   const b=placementBounds(p);
   if(b.x+b.width<viewport.x||b.x>viewport.x+viewport.width||b.y+b.height<viewport.y||b.y>viewport.y+viewport.height)continue;
  }
  const parts=a.gate?gateDrawables(ctx,imgs,w,p,a):potatoPatchDrawables(ctx,imgs,w,p);
  if(parts){
   for(const part of parts){
    const ground='ground' in part&&part.ground===true;
    add({y:part.y,layer:ground?Math.min(0,p.layer??0):p.layer??0,draw:()=>{
     ctx.save();rotatePlacement(ctx,p);part.draw();ctx.restore();
    }},ground);
   }
   if(!a.gate&&parts.length&&viewport&&!w.scene&&!w.weather?.reducedMotion&&potatoPatchImageForWorld(w,p.assetId)!==POTATO_PATCH_BROKEN){
    out.push({y:placementPoint(p,p.x,p.y)[1],layer:p.layer,draw:()=>{
     ctx.save();rotatePlacement(ctx,p);drawGardenLife(ctx,w,p,nightStrength(w));ctx.restore();
    }});
   }
   continue;
  }
  const first=out.length,restoration=campBuildingArt(w,p.assetId);
  // Hold the approved first pose until the complete cycle arrives. A delayed
  // animation frame must never make an object disappear or flicker in Build.
  const frames=restoration?undefined:a.openFrames?.length?a.openFrames:a.frames;
  const animationReady=frames?.every(url=>!!imgs[assetImageKey(url)]);
  const frame=animationReady?(a.openFrames?.length?chestFrame(w,p.id,frames!.length):placedAnimationFrame(w,p,a)):0;
  const requestedSource=restoration?.image||frames?.[frame]||a.image;
  const landmarkId=a.id.startsWith('railworks-painted-')?a.id.slice('railworks-painted-'.length):undefined;
  const landmark=landmarkId&&requestedSource===railworksSprite(landmarkId)
   ?landmarkFrame(landmarkId,imgs,assetImageKey(requestedSource),viewport):undefined;
  const requestedImage=landmark?.image??imgs[assetImageKey(requestedSource)];
  const b=placementBounds(p),im=requestedImage||imgs[assetImageKey(a.image)]||(a.id===WOODEN_LOOT_ID?imgs.depotCachePoster:undefined);if(!im)continue;
  if(a.id===FISHING_PIER_ID){
   for(const part of fishingPierForegroundDrawables(ctx,im,p))add(part);
   continue;
  }
  const animate=viewport&&!w.scene&&!restoration&&!w.weather?.reducedMotion;
  if(p.id.startsWith('wind-')){
   const contact=windContacts(ctx,p,imgs,b,w,animate?timeOf(w):0);
   if(contact)add({layer:a.id==='wind-pipe'||a.id==='wind-slab'?-6.5:-5.5,y:p.y,draw:contact},true);
  }
  if(a.id.startsWith('wind-')||p.id.startsWith('wind-')&&(a.id==='art_scenery_hollow_birch_log'||a.id==='smallholding-kindling')){
   const support=windFooting(ctx,p,imgs,b);
   if(support)add({layer:-7,y:p.y,draw:support},true);
  }
  const rock=rockMaterials.get(a.id);
  if(contacts){
   const canopy=treeShadeFrames.get(a.image);
   if(canopy!==undefined||hasCampGroundContact(a)||(rock&&!a.groundDetail&&w.rockMining?.[p.id]?.hp!==0))contacts.push({placement:p,asset:a,source:restoration&&requestedImage?restoration.image:a.image,canopy,rock});
  }
  const southHQ=a.image===HQ_SOUTH_INTERIOR&&!!a.interior;
  const cutaway=southHQ?headquartersCutawayAmount(p,w):0;
  // The full HQ facade is a background layer when the survivor's feet are
  // outside its south entrance. It only occludes a survivor behind the facade.
  const [,playerLocalY]=southHQ?placementPoint(p,w.player.x,w.player.y,true):[0,0];
  const playerInFrontOfHQ=southHQ&&p.roof==='auto'&&playerLocalY>=b.y+b.height*.79;
  const revealRoof=!!(restoration?.roof||a.roof)&&(p.allowTransparency??placementGeometryAsset(p)?.allowTransparency)!==false&&p.roof==='auto'&&(withinRoofApproach(p,w.player.x,w.player.y)||headquartersRaidVisible(p,w));
  const roofImage=(restoration?.roof||a.roof)&&imgs[assetImageKey(restoration?.roof||a.roof!)];
  if(a.id===SMALLHOLDING_COTTAGE_ID){
   // Both paintings include their complete facade. Draw only the exposed
   // plate so the roof disappears indoors and the room stays hidden outside.
   const outside=roofImage&&p.roof!=='hidden'&&!revealRoof;
   add({layer:p.layer??0,y:outside?p.y:-10000,draw:()=>{
    ctx.save();rotatePlacement(ctx,p);
    ctx.drawImage(outside?roofImage:im,b.x,b.y,b.width,b.height);
    ctx.restore();
   }});
   continue;
  }
  const segment=a.perimeter==='wall'?a.segments?.[0]:undefined;
  const curve=a.perimeterCurve??(segment?[[segment.x,segment.y],[segment.ex,segment.ey]]:undefined);
  if(curve?.length){
   const transformed=!!(p.rotation||p.flipX||p.flipY);
   if(viewport&&!transformed&&(b.x+b.width<viewport.x||b.x>viewport.x+viewport.width||b.y+b.height<viewport.y||b.y>viewport.y+viewport.height))continue;
   // Sort the complete painted bay at its ground line in the survivor's column.
   // Rotated and mirrored wall placements use the same world-space comparison.
   // A resized garden carries framed foreground rails. Their collision feet
   // follow the painted frame, which can differ from the asset's native size.
   const framedRail=p.frame&&a.id.startsWith('smallholding-yard-rail-')
    ?placementBodies(p).find(body=>body.shape==='segment'):undefined;
   const ground=framedRail?.shape==='segment'?[
    [(framedRail.x-p.x)/p.scale,(framedRail.y-p.y)/p.scale],
    [(framedRail.ex-p.x)/p.scale,(framedRail.ey-p.y)/p.scale],
   ]:transformed?curve.map(([x,y])=>{
    const [wx,wy]=placementPoint(p,p.x+x*p.scale,p.y+y*p.scale);
    return [(wx-p.x)/p.scale,(wy-p.y)/p.scale];
   }):curve;
   const rise=(a.perimeterRise??(a.perimeterCurve?180:235))*(framedRail?p.frame!.height/a.height:1);
   const depth=circularWallDepth(ground,{x:(w.player.x-p.x)/p.scale,y:(w.player.y-p.y)/p.scale},rise);
   const distant=a.perimeterCurve?0:(ground[0][1]+ground[1][1])*.5;
   // These two stockade bays were sent to the background to clear the old HQ.
   // The hall now sorts at its back wall, so their original feet can sort with
   // the survivor again. Other placed walls keep their editor layer.
   const rearBay=p.id==='camp-circular-wall-v1-01'&&a.id==='camp_circular_wall_01'&&p.layer===-9
    ||p.id==='camp-circular-wall-v1-16'&&a.id==='camp_circular_wall_16'&&p.layer===-10;
   const layer=rearBay?0:p.layer??0;
   const drawable={layer,y:p.y+(depth.near?depth.depth:distant)*p.scale,draw:()=>{
    if(transformed){ctx.save();rotatePlacement(ctx,p)}
    ctx.drawImage(im,...a.crop as [number,number,number,number],b.x,b.y,b.width,b.height);
    if(transformed)ctx.restore();
   }};
   add(drawable);
   if(a.perimeterCurve&&!transformed)circular.push({drawable,order:a.perimeterDrawOrder??0,priority:depth.near?1000:1,group:circularWallGroup(curve,rearBay?{...p,layer}:p)});
   continue;
  }
  // Only contacted/recovering plants need deformed geometry. All idle plants
  // retain their original pixels through the ordinary image path.
  const animatePlant=!!a.foliage&&(viewport?.scale??1)>=.42&&!!w.foliageMotions?.[p.id];
  const sheet=imgs[assetImageKey(WOODEN_LOOT_SHEET)]||(a.id===WOODEN_LOOT_ID?imgs.depotCacheSheet:undefined);
  const scenery=imgs[assetImageKey(CAMP_SCENERY)];
  const drawBase=()=>{
   if(a.id==='wind-pools')return drawPuddle(ctx,im,w,p,a);
   if(a.id.startsWith('wind-'))return drawWindFixture(ctx,w,p,b,im,imgs,animate?timeOf(w):0);
   if(landmark){
    ctx.drawImage(landmark.image,...landmark.crop,b.x,b.y,b.width,b.height);
    if(landmarkId!=='hall-stack')return;
    const smoke=imgs.depotStackSmoke;
    if(smoke){
     // The plume shares the stack's survey origin. Only its top 92 survey
     // pixels animate, leaving the brick flue fixed to its editable footing.
     const frame=w.weather?.reducedMotion?0:Math.floor(timeOf(w)*6)%12;
     ctx.drawImage(smoke,(frame%4)*156,Math.floor(frame/4)*184,156,184,
      b.x,b.y,b.width,b.height*92/173);
    }
    return;
   }
   if(a.id===ABANDONED_CAMP_ID){
    ctx.drawImage(sheet&&scenery?scenery:im,b.x,b.y,b.width,b.height);
    return;
   }
   if(a.id===WOODEN_LOOT_ID&&placedLootChestId(p.id)===SURVEY_CACHE_ID&&imgs.surveyLockbox){
    const frame=chestFrame(w,p.id,10);
    // Each 440 × 390 cell has a shared ground line at row 326.
    const scale=b.width/385;
    ctx.drawImage(imgs.surveyLockbox,(frame%5)*440,Math.floor(frame/5)*390,440,390,
     p.x-220*scale,p.y-326*scale,440*scale,390*scale);
    return;
   }
   if(a.id===WOODEN_LOOT_ID&&sheet){
    drawWoodenLootChest(ctx,sheet,w,p.id,b);
    return;
   }
   if(southHQ){
   // All four HQ sprites use the same canvas, footprint, table and stairs.
   // Draw one complete interior below actors; never splice mismatched upper/lower
   // image regions (the former hard seam left a square cut out of the façade).
   drawCampContact(ctx,p,a);
   ctx.drawImage(im,b.x,b.y,b.width,b.height);
   return;
  }if(restoration){const ruin=imgs[assetImageKey(restoration.image)];if(ruin){ctx.drawImage(ruin,b.x,b.y,b.width,b.height);return}}if(drawCampFurnace(ctx,imgs,w,p))return;if(drawWarehouse(ctx,imgs,w,p))return;if(drawForagePlant(ctx,imgs,w,p,animatePlant))return;if(drawTree(ctx,im,w,p))return;if(drawMineableRock(ctx,im,w,p,a.crop))return;if(a.puddle){drawPuddle(ctx,im,w,p,a);return}if(a.foliage){drawFoliage(ctx,im,w,p,a,animatePlant);return}drawCampContact(ctx,p,a);ctx.save();
   if(p.role==='hearth'&&!placedFireLit(w,p)&&a.unlit){const off=imgs[assetImageKey(a.unlit)];if(off){const anchor=a.unlitAnchor||[627,1190],size=a.unlitSize||[1254,1254];ctx.drawImage(off,p.frame?b.x:p.x-anchor[0]/size[0]*b.width,p.frame?b.y:p.y-anchor[1]/size[1]*b.height,b.width,b.height)}else ctx.drawImage(im,...a.crop as [number,number,number,number],b.x,b.y,b.width,b.height)}
   else if(rock)drawRockFace(ctx,im,a.crop,b,rock,!!a.groundDetail);
   else if(hasPaintedHearthAnimation(a))drawBurningHearth(ctx,imgs,imgs[assetImageKey(a.image)]||im,b,timeOf(w),!!w.weather?.reducedMotion);
   else if(!animate||!paintCampCloth(ctx,p,im,a.image,b,timeOf(w)))ctx.drawImage(im,...a.crop as [number,number,number,number],b.x,b.y,b.width,b.height);
   ctx.restore();
  };
  const painting=campBuildingLayers(ctx,p,restoration&&requestedImage?restoration.image:a.image,drawBase,viewport);
  if(painting){
   // The shipped bunker has a legacy layer of 2, which put even its steps
   // above actors. Keep authored depth on other editor-assigned layers.
   const originalBunker=p.id==='8cde8ee6-163e-4426-b328-f011b092f148'&&p.layer===2;
   const layer=southHQ||originalBunker?0:p.layer;
   for(const part of painting)add({...part,layer});
   // Emit once, outside all clipped panel replays and the player outline mask.
   if(viewport&&!w.scene&&!restoration&&campBuildingId(p.assetId)){
    const y=southHQ?b.y+b.height*.78:placementPoint(p,p.x,p.y)[1];
    out.push({layer,y,draw:()=>drawCampLife(ctx,w,p,a.image,b)});
   }
  }else{
   // Railworks survey pivots retain old editor transforms. Their visible feet can be several metres away.
   const depth=a.sortPoint&&!p.frame?placementArtPoint(p,...a.sortPoint).y:placementPoint(p,p.x,p.y)[1];
   add({y:a.interior?-10000:a.id==='art_hq_woven_rug'?-9999:depth,draw:drawBase});
  }
  if(a.id===ABANDONED_CAMP_ID&&sheet&&scenery){
   const sx=b.width/ABANDONED_CAMP_SIZE[0],sy=b.height/ABANDONED_CAMP_SIZE[1];
   const rect=CAMP_CHEST_RECT;
   const chest={x:b.x+rect.x*sx,y:b.y+rect.y*sy,width:rect.width*sx,height:rect.height*sy};
   const [,depth]=placementPoint(p,chest.x+WOODEN_LOOT_ANCHOR[0]*chest.width,chest.y+WOODEN_LOOT_ANCHOR[1]*chest.height);
   add({y:depth,draw:()=>drawWoodenLootChest(ctx,sheet,w,p.id,chest)});
  }
  for(const f of southHQ||restoration?[]:a.foreground||[])add({y:placementPoint(p,b.x+(f[0]+f[2]/2)/a.crop[2]*b.width,b.y+(f[1]+f[3])/a.crop[3]*b.height)[1],draw:()=>ctx.drawImage(im,a.crop[0]+f[0],a.crop[1]+f[1],f[2],f[3],b.x+f[0]/a.crop[2]*b.width,b.y+f[1]/a.crop[3]*b.height,f[2]/a.crop[2]*b.width,f[3]/a.crop[3]*b.height)});
  // The fixed foundation remains below actors; roof and front panels fade
  // continuously over the revealed room and disappear completely indoors.
  if(roofImage&&p.roof!=='hidden'&&!(southHQ&&cutaway===1)){
   const rect=a.roofRect||[0,0,a.crop[2],a.crop[3]];
   add({roof:!playerInFrontOfHQ,layer:playerInFrontOfHQ?0:undefined,y:playerInFrontOfHQ?b.y+b.height*.79:100000,draw:()=>{
    ctx.save();
    if(southHQ){
     ctx.save();
     ctx.globalAlpha*=1-cutaway;
     clipHeadquartersDoorway(ctx,b,!!restoration?.roof);
     ctx.fillStyle='rgba(0,0,0,0.16)';
     ctx.fillRect(b.x,b.y,b.width,b.height);
     ctx.restore();
     if(animate&&a.roof===HQ_SOUTH_ROOF){
      drawHeadquartersExterior(ctx,roofImage,b,cutaway,()=>{
       if(!paintCampCloth(ctx,p,roofImage,HQ_SOUTH_ROOF,b,timeOf(w)))ctx.drawImage(roofImage,b.x,b.y,b.width,b.height);
      });
      drawChimney(ctx,b,w,cutaway);
     }else drawHeadquartersExterior(ctx,roofImage,b,cutaway);
     ctx.restore();
     return;
    }
    ctx.globalAlpha=revealRoof?.08:1;
    const bottom=headquartersRoofBottom(p);
    if(bottom!==undefined){ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x+b.width,b.y);ctx.lineTo(b.x+b.width,bottom);ctx.lineTo(b.x,bottom);ctx.closePath();ctx.clip()}
    ctx.drawImage(roofImage,b.x+rect[0]/a.crop[2]*b.width,b.y+rect[1]/a.crop[3]*b.height,rect[2]/a.crop[2]*b.width,rect[3]/a.crop[3]*b.height);ctx.restore();
   }});
  }
  for(let i=first;i<out.length;i++){
   out[i].layer??=p.layer??0;
  }
  const grade=!w.scene&&!a.id.startsWith('wind-')&&
   (rock||isFoliageAsset(a)||a.id==='art_puddle_lobed'&&p.y< -9400&&p.id.startsWith('wind-'))
   ?(w.layout?.windPassVersion&&p.y< -5370&&p.x< -310?alpineVergeGrade(p.x,p.y,!!rock):
    depotEnabled(w.layout)?yardVergeGrade(p,p.x/EAST_TERRAIN_SCALE+HOME_TERRAIN.border,p.y/EAST_TERRAIN_SCALE+HOME_TERRAIN.border,!!rock):undefined)
   :undefined;
  const opacity=!w.scene&&w.layout?.windPassVersion&&p.y< -4100&&p.id.startsWith('wind-')&&
   (a.id==='wind-pump'||a.id==='wind-post'||a.id.startsWith('art_tree_')||a.id==='art_forage_apple_tree')?windCover(p,b,w.player):1;
  if(grade||opacity<1||p.rotation||p.flipX||p.flipY)for(let i=first;i<out.length;i++){
   const draw=out[i].draw;
   out[i].draw=()=>{
    ctx.save();
    if(p.rotation||p.flipX||p.flipY)rotatePlacement(ctx,p);
    if(grade)ctx.filter=grade.filter;
    if(opacity<1)ctx.globalAlpha*=opacity;
    draw();ctx.restore();
   };
  }
 }
 orderCircularWallDraws(circular);
 return out;
}
function rotatePlacement(ctx:CanvasRenderingContext2D,p:Placement){if(p.rotation){ctx.translate(p.x,p.y);ctx.rotate(p.rotation*Math.PI/180);ctx.translate(-p.x,-p.y)}if(p.flipX||p.flipY){const b=placementBounds(p),cx=b.x+b.width/2,cy=b.y+b.height/2;ctx.translate(cx,cy);ctx.scale(p.flipX?-1:1,p.flipY?-1:1);ctx.translate(-cx,-cy)}}
export type EditorView={x:number;y:number;zoom:number;follow:boolean;grid:boolean;collision:boolean;selected:string|null;ghost:Placement|null;placingSpawn:boolean;playing?:boolean;fullZoom?:boolean;hideFoliage?:boolean};
export function editorCameraFraming(width:number,height:number,w:World,zoom:number,followPlay:boolean){
 const baseScale=Math.max(width/1800,height/900)*zoom;
 if(width<height&&followPlay&&!w.scene&&w.layout){
  const yard=portraitYardCamera(w.layout,w.player,width,baseScale,zoom);
  if(yard)return yard;
 }
 return {scale:baseScale,focusX:w.player.x};
}
export function editorCamera(width:number,height:number,w:World,view:EditorView,pixelRatio=Math.min(2,globalThis.devicePixelRatio||1),now=menuClock(),meetingEnabled=true){
 const lw=width/pixelRatio,lh=height/pixelRatio;
 const zoom=view.playing?clampPlayZoom(view.zoom,view.fullZoom?FULL_PLAY_ZOOM:MIN_PLAY_ZOOM):view.zoom;
 const followPlay=!!(view.playing&&view.follow);
 const {scale,focusX}=editorCameraFraming(width,height,w,zoom,followPlay);
 const vw=width/scale,vh=height/scale;
 let x=view.follow?focusX-vw/2:view.x-vw/2,y=view.follow?w.player.y-vh*.53:view.y-vh/2;
 if(followPlay&&!w.scene&&w.layout?.windPassVersion&&w.player.y< -4180&&w.player.x<0&&!w.weather?.reducedMotion){
  const altitude=Math.min(1,(-w.player.y-4180)/4400);
  const fade=Math.min(1,Math.max(0,(w.player.y+12770)/620));
  const side=Math.min(1,Math.max(0,Math.min(w.player.x+3850,-w.player.x-440)/560));
  x+=windLookAhead(w.player.x,w.player.y);
  y-=Math.min(68,vh*.069)*altitude*fade*side;
 }
 // Clamp the ordinary camera first. Menu framing may reveal the map's faded
 // edge behind the panel so the player is still visible at world boundaries.
 if(view.follow){const b=worldBounds(w);x=vw>b.width?b.left+(b.width-vw)/2:Math.max(b.left,Math.min(b.right-vw,x));y=vh>b.height?b.top+(b.height-vh)/2:Math.max(b.top,Math.min(b.bottom-vh,y))}
 // Keep the Yard's old northern limit. In Wind Pass, ease the camera in as
 // the shoulder narrows and let it look north only inside the ridge opening.
 if(followPlay&&!w.scene&&w.layout?.windPassVersion&&w.player.y< -5900){
  const pass=WIND_PASS_GROUND_BOUNDS,ridge=WIND_RIDGE_GROUND_BOUNDS,s=EAST_TERRAIN_SCALE;
  if(w.player.x>1000)y=Math.max(y,(YARD_GROUND_BOUNDS.y-HOME_TERRAIN.border)*s);
  else{
   const left=(pass.x-HOME_TERRAIN.border)*s,top=(pass.y-HOME_TERRAIN.border)*s;
   const right=left+pass.width*s,join=top+(pass.height-WORLD_GROUND_OVERLAP)*s;
   const ease=(v:number)=>v<=0?0:v>=1?1:v*v*(3-2*v);
   const narrow=left+ridge.width*s;
   const shoulder=ease((w.player.x-narrow+400)/400)*ease(1+(w.player.y-top)/320);
   const turn=ease((top-y+900)/900)*(1-shoulder);
   const edge=right+(narrow-right)*turn;
   const pinned=vw>edge-left?(left+edge-vw)/2:Math.min(edge-vw,Math.max(left,x));
   const margin=Math.min(90,vw/4);
   const shift=Math.max(margin-vw/2,Math.min(vw/2-margin,pinned-x));
   const side=ease(1+Math.min(w.player.x-left,right-w.player.x)/240);
   x+=shift*ease((join-w.player.y+360)/480)*side;
   if(y<top)y+=(top-y)*shoulder;
   // Let the skyline rise into view on the last flight without passing
   // the painted northern boundary or hiding the walk back to the bench.
   const summit=ease((-w.player.y-12400)/430)*ease((820-Math.abs(w.player.x+2770))/450);
   if(summit)y=Math.max((ridge.y-HOME_TERRAIN.border)*s,y-summit*vh*.157);
  }
 }
 const pan=stationMenuPan(w,lw,lh,{x,y,scale:scale/pixelRatio},followPlay,now);
 const base={x:x+pan.x,y:y+pan.y,scale:scale/pixelRatio};
 const shot=followPlay&&meetingEnabled?patchMeetingCamera(w,w.layout?.windPassVersion?windReveal(w,base,lw,lh):base,lw,lh,now):{...base,meeting:0};
 return {...shot,scale:shot.scale*pixelRatio};
}
function drawGroundedWorker(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,w:World,atlas:Atlas,snowTracks=false){
 const rise=!w.scene&&w.layout?.windPassVersion&&!w.weather?.reducedMotion&&w.player.y< -5050
  ?windTreadOffset(layoutViews(w.layout).windSteps,imgs,w.player):0;
 if(rise){ctx.save();ctx.translate(0,rise)}
 if(!snowTracks)drawFootfalls(ctx,w);
 // Keep the footprint at the ground point, outside gait, held-sprite and outline transforms.
 const yard=!w.scene&&depotEnabled(w.layout)&&yardOverlaps({x:w.player.x,y:w.player.y,width:1,height:1},yardBounds,650);
 if(fieldAnimationAvailable(w,imgs)||w.survivorRole==='hunter'||yard)drawActorGroundShadow(ctx,w.player.x,w.player.y+2,26,7.5);
 drawWorker(ctx,imgs,w,atlas);
 if(rise)ctx.restore();
}
/** Peers send movement and role only. Share the scene and its clock but
 * never the local player's injuries, gestures or transient inventory effects. */
export function peerRenderWorld(w:World,peer:import('./coop-protocol').CoopPeer):World{
 return {...w,survivorRole:peer.role,phase:w.phase==='over'?'day':w.phase,
  player:{...w.player,x:peer.x,y:peer.y,direction:peer.direction,moving:peer.moving,sprinting:peer.sprinting,
   walkDistance:peer.walkDistance,walkBlend:peer.moving?1:0,runBlend:peer.sprinting?1:0,
   equipped:null,hp:100,downedUntil:0,hurtUntil:0,revive:0},
  gear:undefined,kit:undefined,puddleMotion:undefined,fishing:undefined,fishingSession:undefined,
  patchRepair:undefined,buildingRepair:undefined,repairHammerUntil:undefined,bruteGrab:undefined,
  dodge:undefined,attackUntil:0,attackReady:0,axeSwing:undefined,spearThrust:undefined,swordThrust:undefined,bowShot:undefined};
}
export function drawWorldEditor(ctx:CanvasRenderingContext2D,atlas:Atlas,imgs:Record<string,HTMLImageElement>,w:World,view:EditorView,fade=0,peers:readonly import('./coop-protocol').CoopPeer[]=[]){
 const density=Math.min(2,(ctx as CanvasRenderingContext2D&{pixelRatio?:number}).pixelRatio||globalThis.devicePixelRatio||1);
 const c=editorCamera(ctx.canvas.width,ctx.canvas.height,w,view,density);
 const viewport={x:c.x,y:c.y,width:ctx.canvas.width/c.scale,height:ctx.canvas.height/c.scale,scale:c.scale};
 clearTerrainViewport(ctx);if(w.scene){ctx.fillStyle=w.scene.background;ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height)}ctx.save();ctx.scale(c.scale,c.scale);ctx.translate(-c.x,-c.y);if(w.combatTest&&!w.weather?.reducedMotion){const t=timeOf(w),amount=Math.min(1,Math.max(0,(w.shakeUntil-t)/.12));if(amount)ctx.translate(Math.sin(t*139)*2*amount/c.scale,Math.cos(t*113)*1.5*amount/c.scale)}if(w.scene)drawSceneTerrain(ctx,imgs,w.scene,viewport);else{
  const valley=!!w.layout?.windPassVersion&&drawWindValley(ctx,imgs,viewport);
  drawHomeTerrain(ctx,imgs,w.layout?.terrainImage,w.layout?.terrainBorder,viewport,depotOpaqueAreas(imgs,w.layout),valley);
  if(w.layout?.windPassVersion)drawWindRange(ctx,imgs,viewport,view.playing?w.player:undefined,
   view.playing&&!w.weather?.reducedMotion?timeOf(w):0,nightStrength(w),Math.max(w.weather?.rain??0,w.weather?.fog??0));
  if(w.layout?.windPassVersion)drawWindAscent(ctx,imgs,viewport);
 }
 drawDepotGround(ctx,imgs,w,viewport);
 drawFishingSiteGround(ctx,imgs,w,viewport);
 drawPlacedGround(ctx,imgs,w.layout,view.hideFoliage,viewport);
 if(w.scene)drawDepotShaftLife(ctx,w,imgs,viewport);
 else if(depotEnabled(w.layout))drawDepotHatches(ctx,w,imgs,viewport);
 drawPatchGroundContacts(ctx,w,viewport);
 const campContacts=w.scene?undefined:[] as CampGroundContact[];
 const outline=(view.playing||view.follow)&&!brutePlayerCarried(w)?playerOutlinePass(ctx,imgs,w,c.scale):undefined;
 const placed=placedDrawables(ctx,imgs,w,true,viewport,view.hideFoliage,campContacts,outline);
 if(campContacts)drawCampGroundContacts(ctx,campContacts,w,imgs.treeCanopyShade,view.hideFoliage);
 if(!view.hideFoliage)drawCampLeaves(ctx,w,viewport);
 const snowTracks=drawWindSnowTracks(ctx,w);
 const pickupScale=c.scale/Math.min(2,(ctx as CanvasRenderingContext2D&{pixelRatio?:number}).pixelRatio||globalThis.devicePixelRatio||1);
 if(view.playing)drawLootChestGround(ctx,imgs,w,{x:c.x,y:c.y,width:ctx.canvas.width/c.scale,height:ctx.canvas.height/c.scale});
 drawPatchScenery(ctx,imgs.patchScenery,w,viewport,placed);
 const scanFrame=view.playing?samplePatchScan(w):undefined;
 const scanner=scanFrame&&imgs.patchScenery?heldPatchScanner(w,scanFrame,imgs):undefined;
 const scan=scanFrame&&scanner?{...scanFrame,aperture:scanner.lens}:scanFrame;
 const legacyScanner=scanner&&!fieldAnimationAvailable(w,imgs);
 if(scan&&scanner&&legacyScanner)placed.push({y:w.player.y+(scanner.behind?-.01:.01),draw:()=>drawHeldPatchScanner(ctx,imgs.patchScenery,scanner,scan.opacity)});
 // Chest and effects now share one depth-sorted drawable, behind players in front.
 const pickupCues=view.playing?visiblePickupCues(w,{x:c.x,y:c.y,width:ctx.canvas.width/c.scale,height:ctx.canvas.height/c.scale,scale:c.scale}):[];
 const groundLoot=[...stoneDrawables(ctx,imgs,w,viewport),...scrapDrawables(ctx,imgs,w,viewport),...treeLogDrawables(ctx,imgs,w,viewport)];
 const chests=view.playing?lootChestDrawables(ctx,imgs,w,viewport):[];
 if(outline){
  for(const loot of groundLoot){
   if(Math.abs(loot.x-w.player.x)<110&&Math.abs(loot.y-w.player.y)<160)outline.addCover(loot,{x:loot.x-50,y:loot.y-70,width:100,height:80});
  }
  for(const chest of chests){
   if(Math.abs(chest.x-w.player.x)<160&&Math.abs(chest.y-w.player.y)<250)outline.addCover({y:chest.y,draw:chest.mask},{x:chest.x-90,y:chest.y-150,width:180,height:170});
  }
 }
 const draws:WorldDraw[]=[...patchDrawables(ctx,imgs,w,viewport,!view.playing),...groundLoot,...predatorDrawables(ctx,imgs,w,viewport),...placed,...chests,...bonfireFoodDrawables(ctx,imgs,w),...combatDrawables(ctx,imgs,w,outline),...chickenDrawables(ctx,imgs,w,viewport),...deerDrawables(ctx,imgs,w,viewport),...rabbitDrawables(ctx,imgs,w,viewport)];if(!brutePlayerCarried(w))draws.push({y:w.player.y,draw:()=>drawGroundedWorker(ctx,imgs,legacyScanner?{...w,player:{...w.player,equipped:null}}:w,atlas,snowTracks)});
 draws.push(...bowArrowDrawables(ctx,imgs,w));
 // Co-op phase 1: visual peers only. No peer is inserted into the local simulation.
 for(const peer of peers){
  if(peer.sceneId!==(w.scene?.id||'camp'))continue;
  const other=peerRenderWorld(w,peer);
  draws.push({y:peer.y,draw:()=>drawGroundedWorker(ctx,imgs,other,atlas)});
 }
 if(w.scene){
  const scene=w.scene;
  for(const polygon of scene.foreground){
   // Foreground terrain is replayed inside this polygon. Limit the replay
   // to its intersecting tiles, including the camera shake and antialias fringe.
   if(!polygon.length)continue;
   let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
   for(const [x,y] of polygon){
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
   }
   const margin=4/c.scale;
   left=Math.max(left-margin,viewport.x-margin);top=Math.max(top-margin,viewport.y-margin);
   right=Math.min(right+margin,viewport.x+viewport.width+margin);
   bottom=Math.min(bottom+margin,viewport.y+viewport.height+margin);
   if(right<left||bottom<top)continue;
   const region={x:left,y:top,width:right-left,height:bottom-top};
   const face={roof:true,layer:Infinity,y:0,draw:()=>{
    ctx.save();ctx.beginPath();polygon.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();ctx.clip();drawSceneTerrain(ctx,imgs,scene,region);ctx.restore();
   }};
   draws.push(face);
   if(outline&&!polygon.every(([x])=>x<outline.bounds.x)&&!polygon.every(([x])=>x>outline.bounds.x+outline.bounds.width)&&
    !polygon.every(([,y])=>y<outline.bounds.y)&&!polygon.every(([,y])=>y>outline.bounds.y+outline.bounds.height))outline.addCover(face,region);
  }
 }
 addDepotDrawables(ctx,imgs,w,viewport,draws,yardPlayerCover(outline),peers);
 const edge=outline?.drawable();if(edge)draws.push(edge);
 // A panel already exists in its full base painting. Replay it only if a
 // different drawable has been painted since, including actors and furniture.
 let uninterruptedBase:Placement|undefined;
 for(const d of draws.sort(compareWorldDrawables)){
  if(d.bakedInto&&d.bakedInto===uninterruptedBase)continue;
  d.draw();uninterruptedBase=d.paintingBase;
 }
 drawCampLighting(ctx,w,viewport,imgs,scan);
 if(!view.hideFoliage)drawCampFireflies(ctx,w,viewport);
 if(w.scene?.weather!=='sheltered'&&w.scene?.lighting!=='baked'&&w.weather){
  const weatherCtx=ctx as CanvasRenderingContext2D&{artworkSilhouette?:(image:HTMLImageElement,crop?:readonly number[])=>ShelterOutline;drawWeather?:(s:WeatherState,v:WeatherView,n:number,shelters:readonly (readonly [number,number][])[])=>void};
  const rain=view.playing?liquidRain(w):w.weather.rain;
  weatherCtx.drawWeather?.(w.weather,{...viewport,pixelRatio:density,liquidRain:rain},nightStrength(w),
   rain&&weatherCtx.artworkSilhouette?weatherShelters(w,imgs,(im,crop)=>weatherCtx.artworkSilhouette!(im,crop)):[]);
 }
 if(w.weather){const strike=groundLightning(w,{x:c.x,y:c.y,width:ctx.canvas.width/c.scale,height:ctx.canvas.height/c.scale});if(strike)(ctx as CanvasRenderingContext2D&{drawGroundLightning?:(strike:GroundStrike,age:number,reduced:boolean)=>void}).drawGroundLightning?.(strike,w.weather.strikeAge,w.weather.reducedMotion)}
 if(view.playing&&!w.scene&&w.layout?.windPassVersion)drawBuckleFlash(ctx,w);
 if(view.playing&&!view.hideFoliage)drawWindSpindrift(ctx,w,viewport,density,nightStrength(w));
 // Scanner light and evidence remain readable through scenery and weather.
 if(scan)drawPatchScanner(ctx,imgs.patchScenery,scan,viewport);
 if(view.playing&&w.fishingSession)drawFishingSignals(ctx,w,nightStrength(w));
 // These are light sources: darkness and weather must not dim their cores.
 if(w.combatTest){drawCombatGround(ctx,w,imgs);drawBomberGround(ctx,w);drawWalkerEmissives(ctx,w,imgs);drawBomberEmissives(ctx,w)}
 if(view.playing)drawPatchFeedback(ctx,imgs,w,{...viewport,scale:pickupScale});
 if(view.playing)drawResourceOutlines(ctx,imgs,w,{x:c.x,y:c.y,width:ctx.canvas.width/c.scale,height:ctx.canvas.height/c.scale,scale:pickupScale},view.hideFoliage,pickupCues);
 if(view.playing)drawResourceImpact(ctx,w,imgs);
 drawCombatFeedback(ctx,w,imgs);
 if(view.playing){drawAnimalHealth(ctx,w,{x:c.x,y:c.y,width:ctx.canvas.width/c.scale,height:ctx.canvas.height/c.scale,scale:pickupScale});drawAnimalHitFeedback(ctx,w,pickupScale)}
 if(view.playing)drawPickupGlints(ctx,pickupCues,pickupScale,timeOf(w),getFieldKitTarget(w),!!w.weather?.reducedMotion);
 if(view.playing)drawFieldKitTarget(ctx,w,pickupScale);
 if(view.playing){drawBuildingCondition(ctx,w,pickupScale,{x:c.x,y:c.y,width:ctx.canvas.width/c.scale,height:ctx.canvas.height/c.scale})}
 if(view.playing)drawCampfireHud(ctx,imgs,w,pickupScale);
 if(view.playing)drawBowLock(ctx,w,{x:c.x,y:c.y,width:ctx.canvas.width/c.scale,height:ctx.canvas.height/c.scale,scale:pickupScale});
 if(view.playing)drawWorldWaypoint(ctx,w,{x:c.x,y:c.y,width:ctx.canvas.width/c.scale,height:ctx.canvas.height/c.scale,scale:pickupScale});
 if(view.playing)drawDoorwaySign(ctx,w,pickupScale);
 if(view.playing && w.scene?.id==='iron-mine'){
  const mask=imgs[MINE_CHAMBER_MASK];
  if(mask)drawMineSightlines(ctx,mask,w.player,w.scene.width,w.scene.height);
 }
 if(view.grid&&!view.playing&&!w.scene){ctx.strokeStyle=nightStrength(w)>.5?'#a4c6c344':'#153d4430';ctx.lineWidth=1/c.scale;ctx.beginPath();const bounds=worldBounds(w);for(let x=Math.ceil(bounds.left/80)*80;x<bounds.right;x+=80){ctx.moveTo(x,bounds.top);ctx.lineTo(x,bounds.bottom)}for(let y=Math.ceil(bounds.top/80)*80;y<bounds.bottom;y+=80){ctx.moveTo(bounds.left,y);ctx.lineTo(bounds.right,y)}ctx.stroke()}
 if(view.collision&&!view.playing)for(const p of w.layout?.items||[])for(const b of placementBodies(p)){ctx.fillStyle='#ff6c4130';ctx.strokeStyle='#ff805d';ctx.lineWidth=2/c.scale;if(b.shape==='rect'){ctx.fillRect(b.x-b.hw,b.y-b.hh,b.hw*2,b.hh*2);ctx.strokeRect(b.x-b.hw,b.y-b.hh,b.hw*2,b.hh*2)}else if(b.shape==='polygon'){ctx.beginPath();b.points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();ctx.stroke()}else if(b.shape==='segment'){ctx.lineWidth=b.r*2;ctx.globalAlpha=.5;ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.ex,b.ey);ctx.stroke();ctx.globalAlpha=1}}
 const selection=!view.playing&&!w.scene&&view.selected&&w.layout?.items.find(p=>p.id===view.selected);if(selection&&!(view.hideFoliage&&isFoliageAsset(ASSET_BY_ID.get(selection.assetId)))){const b=placementBounds(selection);ctx.save();rotatePlacement(ctx,selection);ctx.strokeStyle=selection.locked?'#a2ecdf':'#ffe3a3';ctx.lineWidth=2.5/c.scale;ctx.setLineDash([8/c.scale,5/c.scale]);ctx.strokeRect(b.x,b.y,b.width,b.height);ctx.restore();ctx.setLineDash([]);ctx.fillStyle='#ffcf62';ctx.beginPath();ctx.arc(selection.x,selection.y,7/c.scale,0,Math.PI*2);ctx.fill();if(['generator','hearth','well','storage'].includes(selection.role)){ctx.strokeStyle='#8ae0d0';ctx.beginPath();ctx.arc(selection.x,selection.y+(selection.role==='generator'?85:65),19,0,Math.PI*2);ctx.stroke()}}
 if(view.ghost&&!view.playing&&!w.scene){
  const p=view.ghost,a=ASSET_BY_ID.get(p.assetId),im=a&&imgs[assetImageKey(a.image)];
  if(a&&im&&!(view.hideFoliage&&isFoliageAsset(a))){
   const b=placementBounds(p),rock=rockMaterials.get(a.id);
   ctx.save();rotatePlacement(ctx,p);ctx.globalAlpha=.65;
   if(rock){
    drawRockGround(ctx,p,a,b,rock,view.hideFoliage);
    drawRockFace(ctx,im,a.crop,b,rock,!!a.groundDetail);
   }else if(!drawTree(ctx,im,w,p,'preview'))ctx.drawImage(im,...a.crop as [number,number,number,number],b.x,b.y,b.width,b.height);
   ctx.restore();
  }
 }
 const spawn=w.layout?.spawn;if(spawn&&!view.playing&&!w.scene){ctx.strokeStyle='#a2ecdf';ctx.lineWidth=2/c.scale;ctx.beginPath();ctx.arc(spawn.x,spawn.y,24,0,Math.PI*2);ctx.moveTo(spawn.x-33,spawn.y);ctx.lineTo(spawn.x+33,spawn.y);ctx.moveTo(spawn.x,spawn.y-33);ctx.lineTo(spawn.x,spawn.y+33);ctx.stroke();ctx.fillStyle='#133338';ctx.fillRect(spawn.x-45,spawn.y+32,90,24);ctx.fillStyle='#b7ecdf';ctx.font="900 18px 'Barlow Condensed'";ctx.textAlign='center';ctx.fillText('SPAWN',spawn.x,spawn.y+50)}ctx.restore();
 drawCombatScreenFeedback(ctx,w);
 if(view.playing&&(c.meeting>0||patchChat(w))){
  ctx.save();ctx.scale(density,density);
  drawPatchMeeting(ctx,ctx.canvas.width/density,ctx.canvas.height/density,c.meeting);
  ctx.restore();
 }
 if(fade>0){ctx.save();ctx.globalAlpha=Math.min(1,fade);ctx.fillStyle='#100e0c';ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);ctx.restore()}
}
