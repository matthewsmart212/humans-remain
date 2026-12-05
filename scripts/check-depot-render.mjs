// Render the bundled yard through the real camera, image stream and shared Skia renderer.
// node scripts/check-depot-render.mjs [output-dir] [world-snapshot.json]
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {build} from 'esbuild';
import {captureExteriorRow} from './check-exterior-render.mjs';
import {checkDepotRailOpening,checkDepotReferenceViews} from './check-depot-reference.mjs';

const require=createRequire(import.meta.url),argv=process.argv.slice(2);
const exteriorRow=argv.find(arg=>arg.startsWith('--exterior-row='));
const [directory='.qa/depot-render',snapshot='native/assets/world-snapshot.json']=argv.filter(a=>!a.startsWith('--'));
const output=resolve(directory),temp=mkdtempSync(join(tmpdir(),'yard-render-'));
mkdirSync(output,{recursive:true});
const decoded=new Map();
let adapter,font,typeface,stream;
try{
 const file=join(temp,'game.cjs');
 const modules=['terrain-art-streams','world-master-plan','authored-world','imported-art','studio-play','camp-lighting','depot-space','survival-engine','world-assets','world-ground','world-road-pilot','outdoor-terrain','editor-image-sources','depot-art-stream','world-layout','gameplay-artwork','weather-model','placed-world-renderer','skia-adapter','yard-shell-art','robot-yard-fixtures','robot-yard-track','robot-yard-rail-operations','robot-yard-fabrication-cycle','yard-residents','world-scenes'];
 await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n')+
  "\nexport {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';",resolveDir:process.cwd()},bundle:true,outfile:file,platform:'node',format:'cjs',logLevel:'error'});
 const game=require(file);
 const kit=await require('canvaskit-wasm')({locateFile:name=>join(dirname(require.resolve('canvaskit-wasm')),name)});
 const skia=game.JsiSkApi(kit);adapter=game.createSkiaAdapter(skia);
 const data=skia.Data.fromBytes(readFileSync('public/fonts/barlow-condensed-black.ttf'));
 try{typeface=skia.Typeface.MakeFreeTypeFaceFromData(data);assert(typeface)}finally{data.dispose()}
 font=skia.Font(typeface,18);
 const saved=JSON.parse(readFileSync(snapshot,'utf8'));game.installImportedArt(saved.records);
 const layout=game.prepareAuthoredWorld(saved.layout);
 let state=1079;
 const random=Math.random;let world;
 try{Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};world=game.createCampPlaySession(layout,undefined,'survival')}finally{Math.random=random}
 world.survivorRole='survivor';world.tick=240;world.outdoorReady=new Set(game.OUTDOOR_TILES.map(t=>t.key));
 game.setWorldTimeOfDay(world,'day',true);game.setWorldWeather(world,game.CLEAR_WEATHER);
 const redirects=Object.assign({},...readdirSync('server').filter(n=>n.endsWith('-redirects.json')).map(n=>JSON.parse(readFileSync(join('server',n)))));
 const sources={...game.EDITOR_ENTRY_IMAGES,...game.playerMovementImagesForRole(world.survivorRole),...game.WORLD_GROUND_MATERIAL_SOURCES,...game.ROAD_PILOT_IMAGES,
  ...Object.fromEntries(game.OUTDOOR_SOURCE_TILES.map(t=>[t.key,t.image])),...game.requiredImages(layout.items.map(p=>p.assetId),layout.terrainImage,{animationFrames:false}),
  ...game.gameplayImageSources(world)};
 const sourceKeys=new Map();
 const images=new Proxy({}, {get(_,key){
  const url=sources[key];if(typeof url!=='string')return;
  const asset=redirects[url]||url;
  let image=decoded.get(asset);
  if(!image){
   const bytes=readFileSync(join('public',asset));
   assert(!bytes.subarray(0,43).toString().startsWith('version https://git-lfs.github.com/'),'Hydrate Git LFS artwork '+asset);
   const data=skia.Data.fromBytes(bytes);
   try{image=skia.Image.MakeImageFromEncoded(data)}finally{data.dispose()}
   assert(image,'Decode '+asset);decoded.set(asset,image);
  }
  sourceKeys.set(image,key);return image;
 }});
 if(exteriorRow){
  Object.assign(sources,game.depotImageSources);
  await captureExteriorRow({game,world,images,sources,sourceKeys,output,skia,adapter,font,row:Number(exteriorRow.split('=')[1])});
 }else{
  Object.assign(world.player,game.yardPoint(735,745));
  stream=game.createDepotArtStream(async batch=>Object.assign(sources,batch),keys=>{for(const key of keys)delete sources[key]});
  const isYardFloor=key=>typeof key==='string'&&key.startsWith('yard-floor-');
  const withoutFloor=new Proxy(images,{get:(target,key)=>isYardFloor(key)?undefined:target[key]});
  function capture(id,width,height,focus,zoom,{groundOnly=false,playing=false,imageSet=images,frameWorld=world}={}){
   const view={...focus,zoom,playing,fullZoom:true,follow:false,grid:false,collision:false,selected:null,ghost:null,placingSpawn:false};
   const surface=skia.Surface.Make(width,height),ctx=new adapter.SkiaContext(surface.getCanvas(),width,height,font);
   const draws=new Set(),fixtureFrames=new Set(),start=performance.now();
   try{
    ctx.requestDepotArtwork=(...args)=>{if(!groundOnly)stream.request(...args)};
    for(const method of ['drawImage','drawTexturedMesh','drawDepotMaterial','drawRockSurface']){
     const draw=ctx[method].bind(ctx);
     ctx[method]=(image,...args)=>{
      const key=sourceKeys.get(image);
      if(key)draws.add(key);
      if(key===game.robotYardOverview.key&&method==='drawImage')fixtureFrames.add(args.slice(0,4).join(','));
      return draw(image,...args);
     };
    }
    game.drawWorldEditor(ctx,{},imageSet,frameWorld,view);surface.flush();
    const shot=surface.makeImageSnapshot();
    try{writeFileSync(join(output,id+'.png'),shot.encodeToBytes())}finally{shot.dispose()}
   }finally{ctx.dispose();surface.dispose()}
   if(id==='district-overview'){
    const frames=JSON.parse(readFileSync('src/robot-yard-overview.json','utf8'));
    for(const fixture of game.robotYardFixtures){
     assert(frames[fixture.key]&&fixtureFrames.has(frames[fixture.key].join(',')),fixture.id+' is visible in the survey');
    }
   }
   console.log(id+' captured in '+Math.round(performance.now()-start)+' ms');
   return draws;
  }
  if(argv.includes('--factory-only')){
   Object.assign(sources,game.depotImageSources);
   const views=[
    ['01-welding',792,702,780,771,42.25],
    ['02-handcart-delivery',850,727,828,779,48.2],
    ['03-hoist-grip',923,671,946,747,4.9],
    ['04-loaded-outbound',1353,850,1332,906,21],
    ['05-empty-return',1353,850,1368,905,49],
    ['06-rail-service-shop',344,633,345,714,19],
   ];
   for(const [name,u,v,pu,pv,seconds] of views){
    world.tick=0;world.yardResidents=undefined;
    Object.assign(world.player,game.yardPoint(pu,pv));
    for(let i=0;i<Math.floor(seconds*60);i++){world.tick++;game.stepYardResidents(world)}
    const frame=capture(name,1280,720,game.yardPoint(u,v),.79,{playing:true});
    if(name==='01-welding')assert(frame.has('robot-yard:fabrication-shed')&&frame.has('robot-yard:fabrication-jig'),'Factory draws the painted production building and jig');
    if(name==='02-handcart-delivery')assert(frame.has('robot-yard:factory-handcart'),'The delivery uses the painted handcart');
    if(name==='03-hoist-grip')for(const k of ['gantry-runner','gantry-block','gantry-jaw-left','gantry-jaw-right'])
     assert(frame.has('robot-yard:'+k),'The final game renders painted '+k);
    if(name==='04-loaded-outbound'||name==='05-empty-return')assert(frame.has('robot-yard:rail-flatbed'),'The shuttle travels the east gate both ways');
    if(name==='04-loaded-outbound')assert(frame.has('robot-yard:engine-bogie'),'The wagon is laden on exit');
    if(name==='05-empty-return')assert(!frame.has('robot-yard:engine-bogie'),'The return is visibly empty');
   }
   const shop=game.SCENES.get('robot-yard-engine-house');
   const shopWorld=game.createWorld({...game.emptyLayout(),name:shop.name,spawn:shop.spawns.door});
   shopWorld.scene=shop;Object.assign(shopWorld.player,shop.spawns.door);
   Object.assign(sources,game.sceneImages(shop));
   const interior=capture('07-rail-service-interior',1200,720,{x:766,y:600},.65,{playing:true,frameWorld:shopWorld});
   assert(interior.has(shop.terrain.key),'The walkable service shop uses the interior artwork');
  }else{
  const focus=game.yardPoint(768,512),zoom=900/(1024*game.yardUnit);
  capture('world-ground',1536,1024,focus,zoom,{groundOnly:true,imageSet:withoutFloor});
  const overview=capture('district-overview',1536,1024,focus,zoom);
  for(const key of [game.yardOverview.key,game.robotYardOverview.key,'robotYardRailsSurvey','spurBuffer','yard-floor-paving','yard-floor-earth']){
   assert(overview.has(key),'The full district draws '+key);
  }
  assert(overview.has('yardResidentWalker')&&overview.has('yardResidentSkitter'),'The outdoor survey streams both resident models');
  assert(!game.robotYardFixtures.some(fixture=>overview.has(fixture.key)),'The distant district uses the compact fixture atlas');
  await stream.prepareVisible();
  const bare=capture('yard-without-floor',1536,1024,focus,zoom,{imageSet:withoutFloor});
  assert(bare.has('robotYardRailsSurvey')&&![...bare].some(isYardFloor));
  for(const [id,u,v,feetU,feetV] of [
   ['front-gate',750,952,750,908],['terrace-stair',745,273,745,280],
  ]){
   Object.assign(world.player,game.yardPoint(feetU,feetV));
   assert(!game.worldBlocked(world,world.player.x,world.player.y,19),id+' player footing is walkable');
   const drawn=capture(id,1100,520,game.yardPoint(u,v),1,{playing:true});
   assert([...drawn].some(key=>key.startsWith('yard-r')),id+' draws a streamed high-resolution tile');
  }
  // Frame both gate pillars, the rail bed and the surrounding approach at detail resolution.
  // This camera also catches a track that clips the foreground face of a pillar.
  const gateFocus=game.yardPoint(1360,850);
  Object.assign(world.player,game.yardPoint(1344,864));
  assert(!game.worldBlocked(world,world.player.x,world.player.y,19),'The survivor can stand beside the rails in the east opening');
  const gate=capture('east-opening',1536,900,gateFocus,.79,{playing:true});
  assert(gate.has('yard-r2c4')&&gate.has('robotYardRails'),'The open east passage draws its wall texture and detailed rails');
  await checkDepotRailOpening(game.yardRailSurvey[0]);
  const exteriorFocus=game.yardPoint(1490,1125);
  Object.assign(world.player,exteriorFocus);
  assert(!game.worldBlocked(world,exteriorFocus.x,exteriorFocus.y,19),'The survivor can stand on the exterior approach');
  const exterior=capture('east-rail-approach',1100,520,game.yardPoint(1400,1125),1.18,{playing:true});
  assert(exterior.has('robotYardRails'),'Walking outside the yard still draws the railway');
  assert(!exterior.has('yard-r2c4'),'The exterior camera lies beyond the wall tiles');
  const tracks=capture('yard-track-switch',1100,520,game.yardPoint(1130,815),1,{playing:true});
  assert(tracks.has('robotYardRails'),'The walking camera draws the track switch');
  if(argv.includes('--working-shift')){
   const imagesToLoad=game.depotImageSources;
   Object.assign(sources,imagesToLoad);
   const stations=[
    ['gantry',929,700,[[3,'waiting'],[6,'handling'],[10,'placed']]],
    ['east-gate',1354,852,[[21,'outbound'],[49,'return']]],
    ['service-annex',1080,352,[[9,'at-work']]],
   ];
   for(const [area,u,v,beats] of stations)for(const [seconds,beat] of beats){
    const oldTick=world.tick;world.tick=seconds*60;
    const camera=game.yardPoint(u,v);
    Object.assign(world.player,game.yardPoint(u+24,v+56));
    try{
     const drawn=capture('shift-'+area+'-'+beat,1280,720,camera,.88,{playing:true});
     if(area!=='service-annex')assert(drawn.has('robot-yard:rail-flatbed'),area+' renders a moving vehicle from the shared game renderer');
    }finally{world.tick=oldTick;}
   }
   if(argv.includes('--shift-frames')){
    const oldTick=world.tick,oldCrew=world.yardResidents;
    try{
     world.yardResidents=oldCrew?.map(resident=>({...resident}));
     world.tick=0;
     let frame=0;
     for(const [u,v,pU,pV,from,to] of [[936,705,965,756,1,12.75],[1357,865,1360,905,19,24]]){
      const focus=game.yardPoint(u,v);
      Object.assign(world.player,game.yardPoint(pU,pV));
      const start=Math.round(from*60),end=Math.round(to*60);
      for(let tick=start;tick<=end;tick+=8){
       while(world.tick<tick){world.tick++;game.stepYardResidents(world)}
       capture('shift-clip-'+String(frame++).padStart(3,'0'),900,508,focus,.90,{playing:true});
      }
     }
    }finally{world.tick=oldTick;world.yardResidents=oldCrew;}
   }
  }
  const fitter=game.yardResidentsForWorld(world).find(r=>r.id==='bay-fitter');
  assert(fitter,'The mechanical bay has a resident fitter');
  const crewView=capture('yard-fitter',850,550,{x:fitter.x,y:fitter.y-90},1,{playing:true});
  assert(crewView.has('yardResidentWalker')&&crewView.has('repairHammer'),'The fitter works with the equipped repair hammer at playing scale');
  const apronFeet=game.yardPoint(720,750);
  Object.assign(world.player,apronFeet);
  assert(!game.worldBlocked(world,apronFeet.x,apronFeet.y,19),'The survivor can stand on the lower yard floor');
  const apronDraws=capture('yard-apron',1100,520,apronFeet,1,{playing:true});
  assert([...apronDraws].some(key=>key.startsWith('yard-floor-earth-')),'The walking camera draws detailed lower-yard ground');
  const noEarthDetail=new Proxy(images,{get:(target,key)=>String(key).startsWith('yard-floor-earth-')?undefined:target[key]});
  const loading=capture('yard-apron-loading',1100,520,apronFeet,1,{playing:true,imageSet:noEarthDetail});
  assert(loading.has('yard-floor-earth'),'The low-resolution yard surface covers a pending floor page');
  const terrace=capture('yard-terrace-paving',1100,520,game.yardPoint(752,340),1,{playing:true});
  assert([...terrace].some(key=>key.startsWith('yard-floor-paving-')),'The walking camera draws detailed terrace paving');
  for(const filename of ['engine-house.webp','gantry.webp','electrical-bay.webp','mechanical-bay.webp','restoration-hall.webp']){
   const fixture=game.robotYardFixtures.find(f=>f.url.endsWith('/'+filename));
   assert(fixture,filename+' has a placement');
   const b=fixture.bounds;
   const focus={x:b.x+b.width*.5,y:b.y+b.height*.58};
   const point={x:focus.x,y:b.y+b.height+22};
   if(!game.worldBlocked(world,point.x,point.y,19))Object.assign(world.player,point);
   if(filename==='engine-house.webp'){
    // A ready low-resolution atlas keeps an individual shed visible during its detail request.
    const withoutDetail=new Proxy(images,{get(target,key){return key===fixture.key?undefined:target[key]}});
    const fallback=capture('yard-shed-loading',1100,520,focus,1,{playing:true,imageSet:withoutDetail});
    assert(fallback.has(game.robotYardOverview.key)&&!fallback.has(fixture.key),'The walking camera draws the fixture atlas while the shed texture is unavailable');
   }
   const drawn=capture('yard-'+filename.slice(0,-5),1100,520,focus,1,{playing:true});
   assert(drawn.has(fixture.key),filename+' draws from its individual texture at walking scale');
  }
  if(argv.includes('--phone')&&!argv.includes('--landscape-only')){
   capture('east-opening-portrait',710,1140,game.yardPoint(1358,857),1,{playing:true});
  }
  const hall=game.SCENES.get('robot-yard-restoration-hall');
  const indoor=game.createWorld({...game.emptyLayout(),name:hall.name,spawn:hall.spawns.door});
  indoor.scene=hall;
  Object.assign(indoor.player,hall.spawns.door);
  Object.assign(sources,game.sceneImages(hall));
  for(let i=0;i<46;i++){indoor.tick++;game.stepYardResidents(indoor)}
  const [machinist]=game.yardResidentsForWorld(indoor);
  assert.equal(machinist.id,'hall-machinist');
  const inside=capture('restoration-hall-machinist',1100,650,{x:machinist.x,y:machinist.y-80},.93,{playing:true,frameWorld:indoor});
  for(const key of [hall.terrain.key,'yardResidentWalker','repairHammer'])assert(inside.has(key),'Restoration Hall draws '+key);
  assert(!inside.has(game.yardOverview.key)&&!inside.has('yardResidentSkitter'),'The hall shows only its own crew and terrain');
  await checkDepotReferenceViews(output);
  }
 }
}finally{
 stream?.dispose();for(const image of decoded.values())image.dispose();
 font?.dispose();typeface?.dispose();adapter?.disposeLighting();
 rmSync(temp,{recursive:true,force:true});
}
