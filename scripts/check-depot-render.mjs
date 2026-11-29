// Render the shipped world and raid through the game camera and shared Skia adapter.
// Run from a checkout with Git LFS artwork hydrated: node scripts/check-depot-render.mjs [output-dir]
import assert from 'node:assert/strict';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {build} from 'esbuild';

const require=createRequire(import.meta.url);
const temporary=mkdtempSync(join(tmpdir(),'depot-render-'));
const output=resolve(process.argv[2]||'.qa/depot-render');
mkdirSync(output,{recursive:true});
const modules=['authored-world','imported-art','studio-play','studio-combat','depot-encounter','camp-lighting','depot-art','depot-layout',
 'survival-engine','patch-quest','patch-scanner','world-assets','world-ground','world-road-pilot','outdoor-terrain','editor-image-sources',
 'gameplay-artwork','placed-world-renderer','skia-adapter'];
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
 const saved=JSON.parse(readFileSync('native/assets/world-snapshot.json','utf8'));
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
  ...game.requiredImages(world.layout.items.map(p=>p.assetId),world.layout.terrainImage,{animationFrames:false}),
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
   keys:['depotWorkshop','depotPier','depotFence','depotCharger','depotTower','depotGantry','depotDock','depotRailWagon']},
  {id:'main-gate',focus:at(9100,-1320),feet:at(9020,-1135),keys:['depotPier','depotFence']},
  {id:'repair-bay',focus:at(9965,-3100),feet:at(9850,-3010),width:1240,keys:['depotInterior','depotCabinet','depotReceivers','depotPressShoe']},
  {id:'east-rail-apron',focus:at(11350,-2330),feet:at(11160,-2240),keys:['depotRailWagon','depotDock']},
  {id:'night-gate',focus:at(9410,-2010),feet:at(9020,-1135),night:true,zoom:.50,width:1680,height:900,
   keys:['depotPier','depotFence','depotTower','depotCharger']},
  {id:'offsite-culling',focus:at(4000,-3700),feet:at(4000,-3700),offsite:true,keys:[]},
 ];
 const captures=[];
 for(const shot of views){
  Object.assign(world.player,shot.feet,{moving:false,direction:shot.id==='repair-bay'?'up-right':'up',equipped:null});
  if(shot.id==='repair-bay'){
   Object.assign(world.player,p.cabinetApproach,{direction:'up',equipped:'scanner'});
   assert(game.stepPatchScanner(world,true)&&q.depotCabinetScanned,'The borrowed scanner identifies the cabinet');
   Object.assign(world.player,p.scanner);
   assert(game.examinePatchSite(world,'bay'),'The switch enables the real repair bay encounter');
   Object.assign(world.player,shot.feet,{equipped:'scanner'});
  }
  world.tick=Math.ceil(world.tick/24)*24;
  game.stepDepotRoster(world,game.spawnCombatEnemyAt);
  world.tick+=96;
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
  const counts={},streamRequests=[];
  let nightSources=0;
  const nightLighting=ctx.drawNightLighting.bind(ctx);
  ctx.drawNightLighting=(lights,amount,viewport,...args)=>{
   if(amount===1)nightSources=lights.filter(l=>l.x>=viewport.x&&l.x<=viewport.x+viewport.width&&l.y>=viewport.y&&l.y<=viewport.y+viewport.height).length;
   return nightLighting(lights,amount,viewport,...args);
  };
  ctx.requestDepotArtwork=visible=>streamRequests.push(visible);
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
   if(!shot.offsite){
    const image=surface.makeImageSnapshot();
    try{writeFileSync(join(temporary,shot.id+'.png'),image.encodeToBytes())}finally{image.dispose()}
   }
   assert.deepEqual(streamRequests,[!shot.offsite],shot.id+' must request depot artwork only on site');
   if(shot.offsite)assert(!Object.keys(counts).some(k=>k.startsWith('depot')),'No depot draw was submitted off site');
   else{
    for(const key of [...shot.keys,'depotSurface'])assert(counts[key],shot.id+' must draw '+key);
    if(shot.night)assert(nightSources>=3&&counts.torch,'The standard night renderer illuminates the gate and worksite');
    assert(counts.survivorBase||counts.survivorRear,shot.id+' must draw the production player');
    if(shot.id==='repair-bay')assert(Object.keys(counts).some(key=>key.startsWith('brute-')),'The real Yardkeeper body is painted');
    assert(!counts[shot.id==='repair-bay'?'depotWorkshop':'depotInterior'],'Roof and cutaway are mutually exclusive');
   }
   console.log('Verified '+shot.id);
   captures.push({view:shot.id,mode:shot.editor?'editor':'play',timeOfDay:shot.night?'night':'day',zoom:view.zoom,width,height,depotDraws:Object.fromEntries(Object.entries(counts).filter(([key])=>key.startsWith('depot')))});
  }finally{ctx.dispose();surface.dispose()}
 }
 for(const shot of views.filter(view=>!view.offsite)){
  const name=shot.id+'.png';copyFileSync(join(temporary,name),join(output,name));
 }
 writeFileSync(join(output,'render-checks.json'),JSON.stringify({snapshotRevision:saved.revision,renderer:'drawWorldEditor, production Skia adapter on software CanvasKit',captures},null,2)+'\n');
 console.log('PASS: five painted depot views and off-site culling in '+output);
}finally{
 for(const image of decoded.values())image.dispose();
 font?.dispose();adapter?.disposeLighting();rmSync(temporary,{recursive:true,force:true});
}
