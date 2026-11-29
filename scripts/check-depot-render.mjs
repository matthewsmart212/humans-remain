// Render the shipped world and raid through the game camera and shared Skia adapter.
// Run from a checkout with Git LFS artwork hydrated: node scripts/check-depot-render.mjs [output-dir] [world-snapshot.json]
import assert from 'node:assert/strict';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {build} from 'esbuild';
import {runDepotPhoneChecks} from './depot-phone-render.mjs';

const require=createRequire(import.meta.url);
const temporary=mkdtempSync(join(tmpdir(),'depot-render-'));
// --phone walks the approach in Play, then exercises phone viewports, weather and zoom.
// --cost repeats only three representative camera loads for a serial A/B measurement.
const args=process.argv.slice(2).filter(arg=>arg!=='--phone'&&arg!=='--cost');
const costOnly=process.argv.includes('--cost');
const phone=costOnly||process.argv.includes('--phone');
const output=resolve(args[0]||'.qa/depot-render');
mkdirSync(output,{recursive:true});
const modules=['authored-world','imported-art','studio-play','studio-combat','depot-encounter','camp-lighting','depot-art','depot-layout',
 'survival-engine','patch-quest','patch-scanner','player-gear','world-assets','world-ground','world-road-pilot','outdoor-terrain','editor-image-sources',
 'gameplay-artwork','weather-model','placed-world-renderer','skia-adapter'];
const decoded=new Map();
let adapter,font;
try{
 const file=join(temporary,'renderer.cjs');
 await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n')+
  "\nexport {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';",resolveDir:process.cwd()},
  bundle:true,outfile:file,platform:'node',format:'cjs',logLevel:'error'});
 const game=require(file);
 const kit=await require('canvaskit-wasm')({locateFile:name=>join(dirname(require.resolve('canvaskit-wasm')),name)});
 const skia=game.JsiSkApi(kit);
 adapter=game.createSkiaAdapter(skia);font=skia.Font(undefined,18);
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
 const {depotPoint:at,DEPOT_POINTS:p}=game;
 const views=[
  {id:'district-overview',focus:at(10000,-2400),feet:at(9130,-1440),editor:true,zoom:.30,width:1680,height:980,
   keys:['depotWorkshop','depotPier','depotFence','depotCharger','depotTower','depotGantry','depotDock','depotRailWagon',
    'depotConcrete','depotApronSlabs','depotBallast','depotVerge','depotGroundDetails','depotGroundScatter','depotAutumnUnderstory','depotAutumnCanopy']},
  {id:'main-gate',focus:at(9010,-1260),feet:at(8980,-1070),keys:['depotPier','depotFence']},
  {id:'workshop-front',focus:at(9920,-3040),feet:at(9874,-2540),zoom:.78,keys:['depotWorkshop','depotWorkshopSigns']},
  {id:'scrap-annex',focus:at(8770,-2485),feet:at(8695,-2195),keys:['depotCrusher','depotGantry']},
  {id:'repair-bay',bay:'closed',focus:at(9965,-3100),feet:at(9850,-3010),width:1240,
   keys:['depotInterior','depotCabinet','depotWorkshopSigns','depotWorkshopWings','depotReceivers','depotYardkeeper','campAxe']},
  {id:'east-rail-apron',focus:at(11130,-2720),feet:at(10910,-2368),zoom:.88,keys:['depotRailWagon','depotDock','depotTrack','depotBallast']},
  {id:'night-gate',focus:at(9410,-2010),feet:at(9020,-1135),night:true,zoom:.50,width:1680,height:900,
   keys:['depotPier','depotFence','depotTower','depotCharger']},
  {id:'offsite-culling',focus:at(4000,-3700),feet:at(4000,-3700),offsite:true,checkOnly:true,keys:[]},
  {id:'cleared-workshop',bay:'open',focus:at(9965,-3100),feet:p.cabinetApproach,width:1240,checkOnly:true,
   keys:['depotInteriorOpen','depotEmptyCabinet','depotWorkshopWings','depotReceivers']},
 ];
 if(phone){
  await runDepotPhoneChecks({game,world,images,sources,sourceKeys,output,skia,adapter,font,costOnly});
 }else{
 const captures=[];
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
  const counts={},castShadows=new Set(),streamRequests=[];
  let nightSources=0;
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
    return draw(image,...args);
   };
  }
  const view={...shot.focus,zoom:shot.zoom||1,playing:!shot.editor,fullZoom:true,follow:false,grid:false,collision:false,selected:null,ghost:null,placingSpawn:false};
  try{
   game.drawWorldEditor(ctx,{},images,world,view);
   surface.flush();
   if(!shot.checkOnly){
    const image=surface.makeImageSnapshot();
    try{writeFileSync(join(temporary,shot.id+'.png'),image.encodeToBytes())}finally{image.dispose()}
   }
   assert.deepEqual(streamRequests.map(request=>request.visible),[!shot.offsite],shot.id+' must request depot artwork only on site');
   if(shot.offsite)assert(!castShadows.size&&!Object.keys(counts).some(k=>k.startsWith('depot')),'No depot draw was submitted off site');
   else{
    for(const key of [...shot.keys,'depotSurface'])assert(counts[key],shot.id+' must draw '+key);
    if(shot.id==='main-gate')assert(castShadows.has('depotPier')&&castShadows.has('depotPierEast')&&castShadows.has('depotFence'),'The gate pillars and chain-link fence cast silhouettes');
    if(shot.id==='workshop-front')assert(castShadows.has('depotWorkshop'),'The workshop casts its own silhouette');
    if(shot.night)assert(nightSources>=3&&counts.torch,'The standard night renderer illuminates the gate and worksite');
    assert(counts.survivorBase||counts.survivorRear,shot.id+' must draw the production player');
    assert(!game.worldBlocked(world,world.player.x,world.player.y,19),shot.id+' must have walkable player footing');
    if(shot.bay)assert.equal(streamRequests[0].bay,shot.bay,'Request the cutaway for this quest state');
    const hidden=shot.bay==='open'?['depotWorkshop','depotInterior','depotCabinet','depotYardkeeper']
     :shot.bay==='closed'?['depotWorkshop','depotInteriorOpen','depotEmptyCabinet']
     :['depotInterior','depotInteriorOpen','depotWorkshopWings','depotCabinet','depotEmptyCabinet'];
    for(const key of hidden)assert(!counts[key],shot.id+' must hide '+key);
   }
   console.log('Verified '+shot.id);
   captures.push({view:shot.id,mode:shot.editor?'editor':'play',timeOfDay:shot.night?'night':'day',zoom:view.zoom,width,height,depotDraws:Object.fromEntries(Object.entries(counts).filter(([key])=>key.startsWith('depot')))});
  }finally{ctx.dispose();surface.dispose()}
 }
 for(const shot of views.filter(view=>!view.checkOnly)){
  const name=shot.id+'.png';copyFileSync(join(temporary,name),join(output,name));
 }
 writeFileSync(join(output,'render-checks.json'),JSON.stringify({basePlacements:saved.layout.items.length,snapshotRevision:saved.revision,renderer:'drawWorldEditor, production Skia adapter on software CanvasKit',captures},null,2)+'\n');
 console.log('PASS: seven painted depot views, cleared W-6 workshop and off-site culling in '+output);
 }
}finally{
 for(const image of decoded.values())image.dispose();
 font?.dispose();adapter?.disposeLighting();rmSync(temporary,{recursive:true,force:true});
}
