// Render the shipped world and raid through the game camera and shared Skia adapter.
// Run from a checkout with Git LFS artwork hydrated: node scripts/check-depot-render.mjs [output-dir] [world-snapshot.json]
import assert from 'node:assert/strict';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {build} from 'esbuild';
import {captureExteriorRow} from './check-exterior-render.mjs';
import {runYardAudit} from './depot-yard-audit.mjs';
import {runDepotPhoneChecks,runDepotWalkingDetail,walkingLandmarkBaseKey} from './depot-phone-render.mjs';
import {checkDepotReferenceViews,checkRemovedDepotLayers,depotReferenceFrames} from './check-depot-reference.mjs';

const require=createRequire(import.meta.url);
const temporary=mkdtempSync(join(tmpdir(),'depot-render-'));
// --phone walks the approach in Play, then exercises phone viewports, weather and zoom.
// --cost repeats only three representative camera loads for a serial A/B measurement.
// --capture-only refreshes phone artifacts; --landscape-only repeats the landscape workload.
// --reference checks both registered overview resolutions, the main gate and the Hall.
// --walking-detail captures the live portrait player camera at the Hall and salvage siding.
const exteriorRow=process.argv.find(arg=>arg.startsWith('--exterior-row='));
const audit=process.argv.includes('--yard-audit');
const walkingOnly=process.argv.includes('--walking-detail');
const referenceOnly=process.argv.includes('--reference');
const args=process.argv.slice(2).filter(arg=>arg!==exteriorRow&&arg!=='--yard-audit'&&arg!=='--walking-detail'&&arg!=='--phone'&&arg!=='--cost'&&arg!=='--hatches'&&arg!=='--reference'&&arg!=='--capture-only'&&arg!=='--landscape-only');
const costOnly=process.argv.includes('--cost');
const captureOnly=process.argv.includes('--capture-only'),landscapeOnly=process.argv.includes('--landscape-only');
const phone=audit||walkingOnly||costOnly||captureOnly||landscapeOnly||process.argv.includes('--phone');
const output=resolve(args[0]||'.qa/depot-render');
mkdirSync(output,{recursive:true});
const modules=['terrain-art-streams','world-master-plan','authored-world','imported-art','studio-play','studio-combat','depot-encounter','camp-lighting','depot-art','depot-layout','depot-space',
 'survival-engine','patch-quest','patch-scanner','player-gear','world-assets','world-ground','world-road-pilot','outdoor-terrain','editor-image-sources',
 'railworks-terrain','depot-shaft','depot-rail-plan','depot-art-stream','depot-access','play-interaction','scene-terrain','world-layout','gameplay-artwork','scene-travel','weather-model','placed-world-renderer','skia-adapter'];
const decoded=new Map();
let adapter,font,typeface;
try{
 const file=join(temporary,'renderer.cjs');
 await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n')+
  "\nexport {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';",resolveDir:process.cwd()},
  bundle:true,outfile:file,platform:'node',format:'cjs',logLevel:'error'});
 const game=require(file);
 const kit=await require('canvaskit-wasm')({locateFile:name=>join(dirname(require.resolve('canvaskit-wasm')),name)});
 const skia=game.JsiSkApi(kit);
 adapter=game.createSkiaAdapter(skia);
 const fontData=skia.Data.fromBytes(readFileSync('public/fonts/barlow-condensed-black.ttf'));
 try{typeface=skia.Typeface.MakeFreeTypeFaceFromData(fontData);assert(typeface,'The shipped signage font decodes')}finally{fontData.dispose()}
 font=skia.Font(typeface,18);
 const saved=JSON.parse(readFileSync(args[1]||'native/assets/world-snapshot.json','utf8'));
 game.installImportedArt(saved.records);
 const layout=game.prepareAuthoredWorld(saved.layout);
 // Only seed normal session creation (wildlife and loot); the renderer sees the full authored scene.
 let state=1079;
 const random=Math.random;
 let world;
 try{
  Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};
  world=game.createCampPlaySession(layout,undefined,'survival');
 }finally{Math.random=random}
 world.survivorRole='survivor';
 world.outdoorReady=new Set(game.OUTDOOR_TILES.map(tile=>tile.key));
 world.tick=240;
 const q=game.ensurePatchQuest(world);
 Object.assign(q,{discovered:true,diagnosed:true,scannerLoaned:true});
 const redirects=Object.assign({},...readdirSync('server').filter(name=>name.endsWith('-redirects.json')).map(name=>JSON.parse(readFileSync(join('server',name),'utf8'))));
 const sourceKeys=new Map();
 const sources={...game.EDITOR_ENTRY_IMAGES,...game.playerMovementImagesForRole(world.survivorRole),
  ...game.WORLD_GROUND_MATERIAL_SOURCES,...game.ROAD_PILOT_IMAGES,
  ...Object.fromEntries(game.OUTDOOR_SOURCE_TILES.map(tile=>[tile.key,tile.image])),
  ...(phone?{}:game.requiredImages(world.layout.items.map(p=>p.assetId),world.layout.terrainImage,{animationFrames:false})),
  ...game.DEPOT_IMAGES};
 // Decode on first actual canvas/image lookup. All faces use their real runtime URL, including
 // production redirects and the original imported images. No cropped or placeholder fixtures.
 const images=new Proxy({},{
  get(_,key){
   const url=sources[key];if(typeof url!=='string')return;
   const path=redirects[url]||url;
   let image=decoded.get(path);
   if(!image){
    const bytes=readFileSync(join('public',path));
    assert(!bytes.subarray(0,43).toString().startsWith('version https://git-lfs.github.com/'),'Hydrate Git LFS artwork '+path);
    const data=skia.Data.fromBytes(bytes);
    try{image=skia.Image.MakeImageFromEncoded(data)}finally{data.dispose()}
    assert(image,'Decode '+path);
    decoded.set(path,image);
   }
   sourceKeys.set(image,key);
   return image;
  },
 });
 const {shopSurveyPoint:at,yardPoint:site,DEPOT_POINTS:p}=game;
 const piece=id=>game.assetImageKey(game.railworksSprite(id));
 const atlasRects=Object.entries(JSON.parse(readFileSync('src/railworks-survey-atlas.json','utf8')));
 const shellKeys={hall:'depotHallPainting',entry:'depotDoorwayPainting',gate:'depotGatePainting'};
 // This district owns its worksite art rather than borrowing camp landmarks.
 for(const key of ['depotStore','depotCrusher','depotServiceCart','depotShed','depotFleet','depotInstruments','depotGroundWorks','depotBoulevardSurface','depotBoulevardPavers','depotArmatureWagon','depotCoolantWagon','depotHandBench']){
  assert(game.DEPOT_IMAGES[key]?.includes('reclamation-depot'),key+' has dedicated depot artwork');
 }
 assert.equal(new Set(['depotStore','depotCrusher','depotServiceCart','depotShed'].map(key=>game.DEPOT_IMAGES[key])).size,4,'Intake, reclaim, service and dispatch landmarks have distinct artwork');
 assert(!game.DEPOT_IMAGES.depotVan&&!game.DEPOT_IMAGES.depotIdleUnit,'The depot fleet uses its own machinery atlas');
 const doorOffset=(depth)=>({x:p.workshopDoor.x,y:p.workshopDoor.y-game.depotLength(depth)});
 const workshopCamera={focus:at(9900,-2970),zoom:.8,width:1240,height:640};
 const views=[
  ...game.yardTiles.map(tile=>{
   const focus={x:tile.x+tile.size*.5,y:tile.y+tile.size*.5};
   // Sample the tile from the nearest free footing if its centre is inside a building.
   const candidates=[focus];
   for(let radius=8;radius<=96;radius+=8)for(let step=0;step<8;step++){
    const angle=step*Math.PI/4;
    candidates.push({x:focus.x+Math.cos(angle)*radius*game.yardUnit,y:focus.y+Math.sin(angle)*radius*game.yardUnit});
   }
   const feet=candidates.find(p=>!game.worldBlocked(world,p.x,p.y,19));
   assert(feet,'Every survey tile has a free camera sample');
   return {id:'survey-'+tile.u+'-'+tile.v,focus,feet,width:960,height:480,zoom:1,keys:[tile.key]};
  }),
  ...[false,true].map(hideFoliage=>({
   id:hideFoliage?'gate-foliage-hidden':'gate-foliage-visible',hideFoliage,editor:true,
   focus:site(500,875),feet:site(654,925),zoom:.38,width:1500,height:700,
   keys:[hideFoliage?'depotBareMasonryMedium':'depotMasonryPainting','depotGatePainting',hideFoliage?'depotBareYardMedium':'depotYardMedium'],
  })),
  // At fixed bounds, the 2× survey uses the intermediate ground texture. The 24 walking cameras above exercise the detailed tiles.
  ...[1,2].map(density=>({
   id:density===1?'district-overview':'district-detail-overview',
   focus:site(768,512),feet:site(638,935),editor:true,zoom:900/(1024*game.yardUnit),width:1536*density,height:1024*density,
   keys:['depotHallPainting','depotGatePainting',density===1?'depotMasonryOverview':'depotMasonryPainting',piece('wreck-crane'),piece('dispatch-platform'),piece('engine-shed'),piece('points-cabin'),
    density===1?'depotYardPainting':'depotYardMedium'],
  })),
  {id:'west-wall-portrait',focus:site(20,531),feet:site(8,531),width:710,height:1140,zoom:1,keys:['depotMasonryPainting']},
  {id:'salvage-walk',focus:site(277,602),feet:site(277,602),width:1536,height:709,zoom:.8,keys:[piece('incoming-2'),piece('incoming-3'),'depotYardPainting']},
  {id:'sorting-sheds',focus:site(259,673),feet:site(260,707),width:1536,height:709,zoom:.8,keys:[piece('parts-library')]},
  {id:'engine-shed-walk',focus:site(1224,354),feet:site(1204,413),width:1536,height:709,keys:[piece('engine-shed'),'depotGroundTile-4-1']},
  {id:'boiler-walk',focus:site(922,463),feet:site(970,493),width:1280,height:590,keys:[piece('hall-boilers')]},
  {id:'culvert-phone',focus:site(350,860),feet:site(353,905),width:710,height:1140,keys:['depotMasonryPainting','depotGroundTile-1-3']},
  {id:'southwest-culvert',focus:game.DEPOT_SHAFT_ENTRANCE,feet:{...game.DEPOT_SHAFT_ENTRANCE,y:game.DEPOT_SHAFT_ENTRANCE.y+game.depotLength(72)},zoom:1.2,keys:['depotShaftHatch']},
  {id:'yard-hatch',focus:game.DEPOT_SHAFT_HATCH,feet:{...game.DEPOT_SHAFT_HATCH,y:game.DEPOT_SHAFT_HATCH.y+game.depotLength(72)},zoom:1.2,keys:['depotShaftHatch']},
  {id:'main-gate',focus:site(660,886),feet:site(655,925),keys:['depotGatePainting','depotMasonryPainting']},
  {id:'restoration-hall-exterior',focus:site(735,436),feet:site(687,555),width:1536,height:860,zoom:.58,keys:[piece('hall-stack'),'depotHallPainting']},
  {id:'workshop-front',focus:at(9920,-3040),feet:at(9874,-2540),zoom:.78,keys:['depotHallPainting','depotDoorwayPainting']},
  // Keep the camera locked to the building. Only the survivor crosses the sill.
  {id:'doorway-outside',...workshopCamera,feet:doorOffset(-90),roof:'covered',keys:['depotHallPainting']},
  {id:'doorway-side',...workshopCamera,feet:{x:p.workshopDoor.x-game.depotLength(220),y:p.workshopDoor.y+game.depotLength(66)},roof:'covered',keys:['depotHallPainting']},
  {id:'doorway-sill',...workshopCamera,feet:doorOffset(0),roof:'covered',keys:['depotHallPainting']},
  {id:'doorway-lifting',...workshopCamera,feet:doorOffset(31),roof:'lifting',keys:['depotHallPainting','depotInterior']},
  {id:'first-entry',...workshopCamera,feet:doorOffset(100),roof:'open',bay:'closed',keys:['depotCabinet','depotReceivers','depotYardkeeper']},
  {id:'workshop-first-look',focus:at(10185,-3079),feet:doorOffset(105),zoom:1,width:1480,height:850,
   bay:'closed',keys:['depotInterior','depotWorkshopWings','depotReceivers','depotYardkeeper','depotCabinet','depotHandBench']},
  {id:'first-entry-night',...workshopCamera,feet:doorOffset(130),roof:'open',bay:'closed',night:true,keys:['depotCabinet','depotReceivers','depotYardkeeper']},
  {id:'doorway-return',...workshopCamera,feet:doorOffset(-90),roof:'covered',keys:['depotHallPainting']},
  {id:'scrap-annex',focus:site(220,510),feet:site(230,575),keys:[piece('wreck-crane'),piece('incoming-1')]},
  {id:'repair-bay',bay:'closed',focus:at(9965,-3100),feet:{x:p.yardkeeper.x-game.depotLength(92),y:p.yardkeeper.y+game.depotLength(54)},width:1240,
   keys:['depotInterior','depotCabinet','depotWorkshopWings','depotReceivers','depotYardkeeper','campAxe']},
  {id:'dispatch',focus:site(1200,515),feet:site(1220,583),zoom:.82,keys:[piece('dispatch-platform'),'depotYardPainting']},
  {id:'upper-control',focus:site(842,158),feet:site(780,153),keys:[piece('control-room'),'depotMasonryPainting']},
  ...game.DEPOT_TURNOUTS.map(({toe},i)=>({id:'turnout-'+i,focus:toe,feet:{x:toe.x,y:toe.y+175},keys:['depotYardPainting']})),
  {id:'night-gate',focus:site(650,870),feet:site(645,925),night:true,zoom:.62,width:1680,height:900,keys:['depotGatePainting','depotMasonryPainting']},
  {id:'offsite-culling',focus:site(-490,610),feet:site(-490,610),offsite:true,checkOnly:true,keys:[]},
  {id:'cleared-workshop',bay:'open',focus:at(9965,-3100),feet:p.cabinetApproach,width:1240,checkOnly:true,
   keys:['depotInterior','depotEmptyCabinet','depotWorkshopWings','depotReceivers']},
 ].filter(shot=>referenceOnly?depotReferenceFrames.includes(shot.id):!process.argv.includes('--hatches')||['southwest-culvert','yard-hatch'].includes(shot.id));
 if(!exteriorRow&&!audit&&(walkingOnly||phone&&!costOnly&&!landscapeOnly)){
  await runDepotWalkingDetail({game,world,images,sources,sourceKeys,output,skia,adapter,font});
 }
 if(exteriorRow){
  await captureExteriorRow({game,world,images,sources,sourceKeys,output,skia,adapter,font,row:Number(exteriorRow.split('=')[1])});
 }else if(audit){
  await runYardAudit({game,world,images,sources,sourceKeys,output,skia,adapter,font});
 }else if(phone){
  if(!walkingOnly)await runDepotPhoneChecks({game,world,images,sources,sourceKeys,output,skia,adapter,font,costOnly,captureOnly,landscapeOnly});
 }else{
 const captures=[];
 let firstKeeper,registeredShell;
 for(const shot of views){
  Object.assign(world.player,shot.feet,{moving:false,direction:shot.id==='repair-bay'?'up-right':'up',equipped:null});
  if(shot.id==='repair-bay'){
   Object.assign(world.player,p.cabinetApproach,{direction:'up',equipped:'scanner'});
   assert(game.stepPatchScanner(world,true)&&q.depotCabinetScanned,'The borrowed scanner identifies the cabinet');
   Object.assign(world.player,p.scanner);
   assert(game.examinePatchSite(world,'bay'),'The switch enables the real repair bay encounter');
   Object.assign(world.player,shot.feet);
   world.gear.bag.axe=1; // A survivor who brought their camp axe on this expedition.
   assert(game.equipGear(world,'axe'),'The survivor puts away the scanner and equips the axe');
  }
  world.tick=Math.ceil(world.tick/24)*24;
  game.stepDepotRoster(world,game.spawnCombatEnemyAt);
  if(shot.id==='first-entry'||shot.id==='doorway-return'){
   const guard=world.enemies.find(e=>e.depot==='yardkeeper');
   assert(guard&&!q.depotCabinetScanned&&!world.depotRaid.bayActive,'The living Yardkeeper is present on the first visit before scanning or powering the room');
   // A player must be able to walk under the roof, alongside all three berths,
   // and across both former cabinet barriers before touching the bay controls.
   const clearAisles=[
    [doorOffset(0),doorOffset(160)],[at(9875,-2915),at(10065,-3110)],
    [at(9950,-3072),at(10100,-3072)],[at(10225,-2890),at(10225,-3040)],
   ];
   for(const [a,b] of clearAisles){
    for(let step=0;step<=12;step++){
     const x=a.x+(b.x-a.x)*step/12,y=a.y+(b.y-a.y)*step/12;
     assert(!game.worldBlocked(world,x,y,19),'The first-visit repair-bay aisles are open to the survivor');
    }
   }
   if(firstKeeper===undefined)firstKeeper=guard.id;
   else assert.equal(guard.id,firstKeeper,'Retreating through the door keeps the same guardian');
  }
  world.tick+=96;
  if(shot.bay==='open'){
   const keeper=world.enemies.find(enemy=>enemy.depot==='yardkeeper');
   assert(keeper,'The previously powered bay retains its live guardian');
   // Advance actual bow contacts, victory, and the cabinet interaction.
   for(let i=0;i<24&&!game.yardkeeperDefeated(world);i++){
    world.bowArrows=[{id:world.serial++,x:keeper.x,y:keeper.y,born:game.timeOf(world),angle:0,travelled:0}];
    game.stepBow(world);
   }
   assert(game.yardkeeperDefeated(world)&&game.examinePatchSite(world,'cabinet')&&q.servoClaimed,'The cleared bay releases the W-6');
   // Let the disabled robot's brief shutdown pose fade before photographing the empty bay.
   for(let i=0;i<120;i++){world.tick++;game.stepCombatEnemies(world)}
  }
  if(shot.id==='repair-bay'){
   const keeper=world.enemies.find(e=>e.depot==='yardkeeper');
   assert(keeper,'The live encounter spawned its Yardkeeper');
   game.stepDepotEnemy(world,keeper);
   assert.equal(keeper.brute.phase,'melee-windup','The camera captures the press wind-up');
   world.tick+=18;
  }
  Object.assign(sources,game.gameplayImageSources(world));
  world.torchOn=!!shot.night;
  if(shot.night){
   world.tools.torch=true; // Night expedition with a carried torch.
   Object.assign(world.player,{direction:'up-right',equipped:'torch'});
  }
  game.setWorldTimeOfDay(world,shot.night?'night':'day',true);
  const width=shot.width||1500,height=shot.height||800;
  const surface=skia.Surface.Make(width,height);assert(surface);
  const ctx=new adapter.SkiaContext(surface.getCanvas(),width,height,font);
  const counts={},castShadows=new Set(),streamRequests=[],shellFootprints=[],roofAlpha=[];
  let nightSources=0,visibleSurvivorPixels;
  const nightLighting=ctx.drawNightLighting.bind(ctx);
  ctx.drawNightLighting=(lights,amount,viewport,...args)=>{
   if(amount===1)nightSources=lights.filter(l=>l.x>=viewport.x&&l.x<=viewport.x+viewport.width&&l.y>=viewport.y&&l.y<=viewport.y+viewport.height).length;
   return nightLighting(lights,amount,viewport,...args);
  };
  ctx.requestDepotArtwork=(visible,bay)=>streamRequests.push({visible,bay});
  const shadow=ctx.drawDepotShadow.bind(ctx);
  ctx.drawDepotShadow=(image,...args)=>{
   castShadows.add(sourceKeys.get(image));
   return shadow(image,...args);
  };
  for(const method of ['drawImage','drawDepotMaterial','drawTexturedMesh','drawTerrainTile']){
   const draw=ctx[method].bind(ctx);
   ctx[method]=(image,...args)=>{
    const key=sourceKeys.get(image);
    if(key)counts[key]=(counts[key]||0)+1;
    const baseKey=walkingLandmarkBaseKey(key,game);
    if(baseKey)counts[baseKey]=(counts[baseKey]||0)+1;
    if(key==='depotLandmarksOverview'&&method==='drawImage'){
     const [sx,sy,sw,sh]=args;
     const hit=atlasRects.find(([name,[x,y,w,h]])=>sy===y&&sh===h&&
      (name==='gate'?sx>=x&&sx+sw<=x+w:sx===x&&sw===w));
     assert(hit,'The survey draw samples a registered landmark');
     const part=shellKeys[hit[0]]??piece(hit[0]);
     counts[part]=(counts[part]||0)+1;
    }
    if(shot.roof&&method==='drawImage'){
     if(key==='depotWorkshopWings')shellFootprints.push(args);
     if((baseKey??key)==='depotHallPainting')roofAlpha.push(ctx.globalAlpha);
    }
    return draw(image,...args);
   };
  }
  const view={...shot.focus,zoom:shot.zoom||1,playing:!shot.editor,hideFoliage:!!shot.hideFoliage,fullZoom:true,follow:!!shot.follow,grid:false,collision:false,selected:null,ghost:null,placingSpawn:false};
  try{
   game.drawWorldEditor(ctx,{},images,world,view);
   surface.flush();
   if(!shot.checkOnly){
    const image=surface.makeImageSnapshot();
    try{writeFileSync(join(temporary,shot.id+'.png'),image.encodeToBytes());writeFileSync(join(output,shot.id+'.png'),image.encodeToBytes())}finally{image.dispose()}
   }
   assert.deepEqual(streamRequests.map(request=>request.visible),[!shot.offsite],shot.id+' must request depot artwork only on site');
   if(shot.offsite)assert(!castShadows.size&&!Object.keys(counts).some(k=>k.startsWith('depot')),'No depot draw was submitted off site');
   else{
    for(const key of shot.keys)assert(counts[key]||(key==='depotYardPainting'&&Object.keys(counts).some(k=>k.startsWith('depotGroundTile-'))),shot.id+' must draw '+key);
    if(shot.id==='district-detail-overview'){
     assert(!Object.keys(counts).some(key=>key.startsWith('depotGroundTile-')||key.startsWith('depotWalk')),
      'A medium survey uses one terrain image and leaves walking art off the canvas');
    }
    if(shot.hideFoliage!==undefined){
     assert.equal(Boolean(counts.depotBareYardMedium),shot.hideFoliage,'The cleared verge is selected with Hide Foliage');
     assert.equal(!!counts.depotBareMasonryMedium,shot.hideFoliage,'Bare masonry covers ivy when the editor hides foliage');
     const leaves=Object.keys(counts).filter(key=>key==='depotSurveyFoliage'||key==='depotAutumnCanopy'||key==='depotAutumnUnderstory');
     if(shot.hideFoliage)assert.equal(leaves.length,0,'Hide Foliage removes live yard plants');
     else assert(leaves.length>0,'The same camera shows separate vegetation when enabled');
    }
    if(shot.roof){
     if(shot.roof==='open'||shot.roof==='lifting')assert(shellFootprints.length,'The cutaway shell is visible inside the Hall');
     if(shellFootprints.length){
      registeredShell??=shellFootprints;
      assert.deepEqual(shellFootprints,registeredShell,'The interior shell retains its registration throughout the roof lift');
     }
     if(shot.roof==='covered')assert(roofAlpha.some(alpha=>alpha===1),'The roof stays solid before entering');
     if(shot.roof==='lifting')assert(roofAlpha.some(alpha=>alpha>0&&alpha<1),'Only the overhead layer fades as the survivor steps inside');
     if(shot.roof==='open'){
      assert(!counts.depotHallPainting,'The overhead roof lifts inside');
      assert.equal(counts.depotReceivers,3,'Three individually mounted Patch units line the left wall');
     }
    }
    if(shot.id==='doorway-sill'||shot.id==='doorway-lifting'){
     // A draw submission can still land under an opaque painted doorway.
     // Compare the final pixels at the survivor with a second pass omitting only the actor art.
     const reference=skia.Surface.Make(width,height),background=new adapter.SkiaContext(reference.getCanvas(),width,height,font);
     const normal=surface.makeImageSnapshot();
     let withoutActor;
     try{
      const draw=background.drawImage.bind(background);
      background.drawImage=(image,...args)=>{
       if(!sourceKeys.get(image)?.startsWith('survivor'))return draw(image,...args);
      };
      game.drawWorldEditor(background,{},images,world,view);reference.flush();
      withoutActor=reference.makeImageSnapshot();
      const camera=game.editorCamera(width,height,world,view);
      const x=Math.floor((world.player.x-camera.x)*camera.scale)-34;
      const y=Math.floor((world.player.y-camera.y)*camera.scale)-80;
      const size={...normal.getImageInfo(),width:68,height:86};
      const a=normal.readPixels(x,y,size),b=withoutActor.readPixels(x,y,size);
      assert(a&&b,'Read the rendered doorway pixels');
      let visible=0;
      for(let i=0;i<a.length;i+=4){
       if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>36)visible++;
      }
      visibleSurvivorPixels=visible;
      assert(visible>=160,'The doorway must leave the survivor visibly on top of the floor ('+visible+' pixels at '+shot.id+')');
     }finally{normal.dispose();withoutActor?.dispose();background.dispose();reference.dispose()}
    }
    if(shot.id==='main-gate')assert(counts.depotGatePainting>=2,'Both independently moving steel door leaves are visible');
    if(shot.id==='workshop-front')assert(counts.depotHallPainting&&counts.depotDoorwayPainting,'Doorway and removable exterior render independently');
    if(shot.night)assert(nightSources>=3&&counts.torch,'The standard night renderer illuminates the gate and worksite');
    assert(counts.survivorBase||counts.survivorRear,shot.id+' must draw the production player');
    assert(!game.worldBlocked(world,world.player.x,world.player.y,19),shot.id+' must have walkable player footing');
    if(shot.bay)assert.equal(streamRequests[0].bay,shot.bay,'Request the cutaway for this quest state');
    const hidden=shot.bay==='open'?['depotHallPainting','depotCabinet','depotYardkeeper']
     :shot.bay==='closed'?['depotHallPainting','depotEmptyCabinet']
     :[];
    for(const key of hidden)assert(!counts[key],shot.id+' must hide '+key);
   }
   console.log('Verified '+shot.id);
   captures.push({view:shot.id,mode:shot.editor?'editor':'play',timeOfDay:shot.night?'night':'day',zoom:view.zoom,width,height,visibleSurvivorPixels,depotDraws:Object.fromEntries(Object.entries(counts).filter(([key])=>key.startsWith('depot')))});
   if(shot.id==='district-overview'){
    assert(counts.depotLandmarksOverview,'The survey camera uses registered landmark sprites from the overview atlas');
    // Remove the actual editor placement and open the working gate at the same camera.
    const changed={...world,layout:{...world.layout,items:world.layout.items.filter(p=>p.id!=='railworks-engine-shed')},
     gateMotions:{...world.gateMotions,'depot-main':{amount:1,target:1}}};
    game.drawWorldEditor(ctx,{},images,changed,view);
    surface.flush();const frame=surface.makeImageSnapshot();
    try{await checkRemovedDepotLayers(join(output,shot.id+'.png'),frame.encodeToBytes())}finally{frame.dispose()}
   }
  }finally{ctx.dispose();surface.dispose()}
 }
 for(const shot of views.filter(view=>!view.checkOnly)){
  const name=shot.id+'.png';copyFileSync(join(temporary,name),join(output,name));
 }
 if(!process.argv.includes('--hatches'))await checkDepotReferenceViews(output);
 // Render the same underground scene through the production camera and adapter.
 const shaft=game.DEPOT_SHAFT_SCENE;
 Object.assign(sources,shaft.images,{[shaft.terrain.key]:shaft.terrain.url});
 const indoor=game.createWorld(game.emptyLayout());indoor.scene=shaft;indoor.editorPreview=true;indoor.survivorRole='survivor';
 for(const [id,feet] of Object.entries({stairs:shaft.spawns.outside,passage:{x:2130,y:1246},ladder:shaft.spawns.inside})){
  Object.assign(indoor.player,feet,{direction:'up-right'});
  const surface=skia.Surface.Make(1000,650),ctx=new adapter.SkiaContext(surface.getCanvas(),1000,650,font);
  try{
   game.drawWorldEditor(ctx,{},images,indoor,{x:feet.x,y:feet.y,zoom:1,playing:true,fullZoom:true,follow:false,grid:false,collision:false,selected:null,ghost:null,placingSpawn:false});
   surface.flush();const frame=surface.makeImageSnapshot();
   try{writeFileSync(join(output,'shaft-'+id+'.png'),frame.encodeToBytes())}finally{frame.dispose()}
   assert(!game.worldBlocked(indoor,feet.x,feet.y,19));
  }finally{ctx.dispose();surface.dispose()}
 }
 writeFileSync(join(output,'render-checks.json'),JSON.stringify({basePlacements:saved.layout.items.length,snapshotRevision:saved.revision,renderer:'drawWorldEditor, production Skia adapter on software CanvasKit',captures},null,2)+'\n');
 console.log('PASS: '+captures.length+' outdoor views and 3 underground shaft views in '+output);
 }
}finally{
 for(const image of decoded.values())image.dispose();
 font?.dispose();typeface?.dispose();adapter?.disposeLighting();rmSync(temporary,{recursive:true,force:true});
}
