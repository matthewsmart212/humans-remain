// Render the bundled yard through the real camera, image stream and shared Skia renderer.
// node scripts/check-depot-render.mjs [output-dir] [world-snapshot.json]
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {captureEnvironment,loadCaptureRecipe} from './environment-capture-recipe.mjs';
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {build} from 'esbuild';
import {captureExteriorRow} from './check-exterior-render.mjs';
import {checkDepotRailOpening,checkDepotReferenceViews} from './check-depot-reference.mjs';

const require=createRequire(import.meta.url),argv=process.argv.slice(2);
const recipeFile=argv.find(arg=>arg.startsWith('--recipe='))?.slice('--recipe='.length);
const recipe=recipeFile?loadCaptureRecipe(recipeFile):null;
const exteriorRow=argv.find(arg=>arg.startsWith('--exterior-row='));
const motionSequence=argv.find(arg=>arg.startsWith('--motion-sequence='))?.split('=')[1];
const [directory='.qa/depot-render',snapshot='native/assets/world-snapshot.json']=argv.filter(a=>!a.startsWith('--'));
const output=resolve(directory),temp=mkdtempSync(join(tmpdir(),'yard-render-'));
mkdirSync(output,{recursive:true});
if(recipe)assert.equal(readdirSync(output).length,0,'Use a fresh capture directory for a recipe (prevents mixing old frames)');
const decoded=new Map();
let adapter,font,typeface,stream;
try{
 const file=join(temp,'game.cjs');
 const modules=['terrain-art-streams','world-master-plan','authored-world','imported-art','studio-play','camp-lighting','depot-space','survival-engine','world-assets','world-ground','world-road-pilot','outdoor-terrain','editor-image-sources','depot-art-stream','world-layout','gameplay-artwork','patch-quest','weather-model','placed-world-renderer','skia-adapter','yard-shell-art','robot-yard-fixtures','robot-yard-track','robot-yard-rail-operations','robot-yard-fabrication-cycle','robot-yard-works-cycle','robot-yard-mine-lift','robot-yard-ore-conveyor','robot-yard-ingot-casting','robot-yard-works-art','robot-yard-works-freight','robot-yard-reference','robot-yard-works-art','robot-yard-works-cycle','robot-yard-works-freight','robot-yard-export-dock','robot-yard-downhill-line','robot-yard-service-shunt','yard-residents','world-scenes'];
 if(recipe)modules.push('depot-access','terrace-cycle');
 await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n')+
  "\nexport {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';",resolveDir:process.cwd()},bundle:true,outfile:file,platform:'node',format:'cjs',logLevel:'error'});
 const game=require(file);
 const kit=await require('canvaskit-wasm')({locateFile:name=>join(dirname(require.resolve('canvaskit-wasm')),name)});
 const skia=game.JsiSkApi(kit);adapter=game.createSkiaAdapter(skia);
 const headline=readFileSync('public/fonts/barlow-condensed-black.ttf');
 const data=skia.Data.fromBytes(argv.includes('--reference-brief')&&headline.subarray(0,7).toString()==='version'
  ?readFileSync('public/fonts/barlow-medium.ttf'):headline);
 try{typeface=skia.Typeface.MakeFreeTypeFaceFromData(data);assert(typeface)}finally{data.dispose()}
 font=skia.Font(typeface,18);
 const saved=JSON.parse(readFileSync(snapshot,'utf8'));game.installImportedArt(saved.records);
 const layout=game.prepareAuthoredWorld(saved.layout);
 if(recipe){
  const checked=game.validateLayout(saved.layout);
  assert(checked.layout&&!checked.errors.length,checked.errors.join(' '));
 }
 let state=1079;
 const random=Math.random;let world;
 try{Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296};world=game.createCampPlaySession(layout,undefined,'survival')}finally{Math.random=random}
 world.survivorRole='survivor';world.tick=240;world.outdoorReady=new Set(game.OUTDOOR_TILES.map(t=>t.key));
 game.setWorldTimeOfDay(world,'day',true);game.setWorldWeather(world,game.CLEAR_WEATHER);
 const redirects=Object.assign({},...readdirSync('server').filter(n=>n.endsWith('-redirects.json')).map(n=>JSON.parse(readFileSync(join('server',n)))));
 const sources={...game.EDITOR_ENTRY_IMAGES,...game.playerMovementImagesForRole(world.survivorRole),...game.WORLD_GROUND_MATERIAL_SOURCES,...(recipe?game.editorTerrainDetail(layout.terrainImage):{}),...game.ROAD_PILOT_IMAGES,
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
  function capture(id,width,height,focus,zoom,{groundOnly=false,playing=false,imageSet=images,frameWorld=world,collision=false}={}){
   const view={...focus,zoom,playing,fullZoom:true,follow:false,grid:false,collision,selected:null,ghost:null,placingSpawn:false};
   const surface=skia.Surface.Make(width,height),ctx=new adapter.SkiaContext(surface.getCanvas(),width,height,font);
   if(recipe)ctx.riverTime=frameWorld.tick*game.STEP;
   const draws=new Set(),fixtureFrames=new Set(),start=performance.now();
   try{
    ctx.requestDepotArtwork=(...args)=>{if(!groundOnly)stream.request(...args)};
    for(const method of ['drawImage','drawTexturedMesh','drawDepotMaterial','drawRockSurface','drawRiverTerrainPatch']){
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
  if(recipe){
   const commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
   const sourceIsDirty=!!execFileSync('git',['status','--porcelain','--','src','native','scripts','tools/environment'],{encoding:'utf8'}).trim();
   captureEnvironment({recipe,game,world,snapshot,saved,sources,capture,output,commit,sourceIsDirty,stillsOnly:argv.includes('--stills-only')});
  }else if(argv.includes('--handoff-proof')){
   Object.assign(sources,game.depotImageSources);
   const anchor=game.yardPoint(790,612);
   const f=game.yardPoint(...game.refPin(575,323.5));
   const z=1/(game.factoryReferenceScale*game.yardUnit*Math.max(1150/1800,647/900));
   for(const [id,t,focus,zoom,w,h] of [
    ['01-two-matching-belts',30,f,z,1150,647],
    ['02-pour-left',19.61,game.yardPoint(943,385),1.05,1000,625],
    ['03-pour-right',20.75,game.yardPoint(943,385),1.05,1000,625],
    ['04-registered-takeoff',24.32,game.yardPoint(918,409),.92,1000,625],
    ['05-porter-approaches',34.7,game.yardPoint(813,551),.89,1000,625],
    ['06-gauntlet-pickup',36.2,game.yardPoint(813,551),.89,1000,625],
    ['07-second-pickup',38.15,game.yardPoint(813,551),.89,1000,625],
    ['08-walk-to-tools',40.15,game.yardPoint(813,570),.89,1000,625],
   ]){
    const scene=game.createCampPlaySession(layout,anchor,'survival');
    scene.outdoorReady=new Set(game.OUTDOOR_TILES.map(t=>t.key));
    scene.survivorRole='survivor';
    scene.tick=Math.round(t*60);
    Object.assign(scene.player,anchor);
    const keys=capture(id,w,h,focus,zoom,{playing:true,frameWorld:scene});
    if(id==='01-two-matching-belts')assert(keys.has('robot-yard:works-belt-trestle')&&keys.has('robot-yard:works-ingot-down-frame')&&keys.has('robot-yard:works-ingot'));
    if(id.includes('pour'))assert(keys.has('robot-yard:works-casting-crucible')&&keys.has('robot-yard:works-molds'));
   }
  }else if(argv.includes('--yard-cycle-audit')){
   Object.assign(sources,game.depotImageSources);
   const rows=[
    ['01-upper-ore-dock',4.13,729,445,725,562,.90],
    ['02-upper-furnace-charge',9.3,905,391,920,406,.83],
    ['03-casting-pour',20.63,943,385,920,406,.89],
    ['04-ramp-and-bench',30.6,853,499,801,576,.72],
    ['05-plate-pickup',36.26,780,559,795,608,.91],
    ['06-press-working',43.43,786,560,795,608,.91],
    ['07-lathe-working',47.52,800,561,795,608,.91],
    ['08-inspection',59.3,1007,559,1016,588,.84],
    ['09-sort-pickup',69.0,1052,590,1108,612,.87],
    ['10-cart-receives',73.29,1076,598,1108,612,.91],
    ['11-cart-rolling',75.98,1076,604,1108,612,.91],
    ['12-cart-unloads',78.33,1068,624,1108,612,.86],
    ['13-packing-buffer',86.12,988,645,1011,674,.85],
    ['13b-empty-cart-return',85.3,1076,604,1108,612,.91],
    ['14-plate-rail-lift',120.60,950,675,1011,674,.80],
    ['15-rail-departing',139.2,1370,864,1368,905,.75],
    ['16-exterior-receiver',151.28,1478,1165,1490,1125,.81],
    ['16b-plate-unload',154.78,1478,1165,1490,1125,.81],
    ['17-empty-return',164.5,1364,850,1368,905,.75],
    ['18-night-lathe',47.52,800,561,795,608,.91],
    ['19-rain-packing',78.33,1068,624,1108,612,.86],
   ];
   const section=argv.find(arg=>arg.startsWith('--audit-section='))?.split('=')[1];
   for(const [name,t,u,v,pu,pv,zoom] of rows){
    if(section&&!section.split(',').some(prefix=>name.startsWith(prefix)))continue;
    const feet=game.yardPoint(pu,pv);
    const scene=game.createCampPlaySession(layout,feet,'survival');
    scene.outdoorReady=new Set(game.OUTDOOR_TILES.map(a=>a.key));
    scene.survivorRole='survivor';scene.tick=Math.round(t*60);
    game.setWorldTimeOfDay(scene,name.includes('night')?'night':'day',true);
    const rain=name.includes('rain');
    game.setWorldWeather(scene,rain?{...game.CLEAR_WEATHER,rain:true,heavyRain:true}:game.CLEAR_WEATHER);
    if(rain)Object.assign(scene.weather,{rain:.85,heavy:.6,time:15,rainTravel:7});
    assert(!game.worldBlocked(scene,feet.x,feet.y,19),name+' has an accessible viewpoint');
    Object.assign(scene.player,feet);
    const keys=capture(name,1000,600,game.yardPoint(u,v),zoom,{playing:true,frameWorld:scene});
    if(/^1[0123]|^19/.test(name))assert(keys.has('yardWorksGravel'),'Lower production lane renders its true ground material');
    if(name.includes('cart'))assert(keys.has('robot-yard:factory-handcart'),'Cart still draws before, during and after the delivery');
    if(name.startsWith('16'))assert(keys.has('robot-yard:works-bins')&&keys.has('robot-yard:rail-flatbed'),'Painted ground-side receiver mates to the stopped flatbed');
   }
  }else if(motionSequence){
   Object.assign(sources,game.depotImageSources);
   const scenes={
    pickup:[35.6,3.8,[756,558],1.01],
    press:[43.10,1.85,[784,562],1.01],
    lathe:[46.85,2.4,[793,565],1.03],
    ore:[3.2,2.5,[729,444],.92],
    gantry:[4.8,3.1,[916,653],.73],
    train:[19.5,2.3,[1189,777],.71],
    casting:[18.8,3.0,[943,385],.98],
    handcart:[72.95,6.45,[1064,601],.92],
    returning:[81.55,3.65,[1071,605],.89],
    unloading:[152.15,3.49,[1477,1164],.90],
   };
   assert(scenes[motionSequence],'Known factory motion sequence');
   const [start,duration,center,zoom]=scenes[motionSequence],focus=game.yardPoint(...center);
   const walker=motionSequence==='unloading'?[1490,1125]:
    motionSequence==='handcart'||motionSequence==='returning'?[1108,612]:motionSequence==='casting'?[920,406]:[790,612];
   Object.assign(world.player,game.yardPoint(...walker));
   const frameRate=12;
   for(let frame=0;frame<Math.ceil(duration*frameRate);frame++){
    world.tick=Math.round((start+frame/frameRate)*60);
    capture(motionSequence+'-'+String(frame).padStart(3,'0'),650,380,focus,zoom,{playing:true});
   }
  }else if(argv.includes('--motion-proof')){
   Object.assign(sources,game.depotImageSources);
   const anchor=game.yardPoint(790,612);
   const railCamera=game.yardRailOperationAt(22.2).wagon,shuntCamera=game.referenceServiceShuntAt(9.5);
   const rows=[
    ['01-mine-loading',4.42,game.yardPoint(723,451),.92,1100,670,'works-mine-cage'],
    ['02-mold-pour',20.61,game.yardPoint(943,385),.92,1100,670,'works-casting-crucible'],
    ['03-plate-pickup',36.95,game.yardPoint(752,558),1.02,1100,670,'works-ingot'],
    ['04-press-contact',43.42,game.yardPoint(786,560),.87,1100,670,'works-ram'],
    ['05-lathe-cut',47.42,game.yardPoint(786,560),.87,1100,670,'works-chuck'],
    ['06-night-machining',47.61,game.yardPoint(786,560),.87,1100,670,'works-chuck'],
    ['07-service-arm',16.6,game.yardPoint(1106,691),.88,1100,670,'pivot-machine'],
    ['08-gantry-transfer',5.88,game.yardPoint(916,656),.77,1100,670,'gantry-runner'],
    ['09-train-moving',22.2,game.yardPoint(railCamera.x-15,railCamera.y-18),.74,1100,670,'rail-flatbed'],
    ['10-rail-service-shunt',9.5,game.yardPoint(shuntCamera.u-12,shuntCamera.v-36),.72,1100,670,'traction-hood'],
   ];
   for(const [name,t,focus,zoom,width,height,asset] of rows){
    const scene=game.createCampPlaySession(layout,anchor,'survival');
    scene.outdoorReady=new Set(game.OUTDOOR_TILES.map(t=>t.key));
    scene.survivorRole='survivor';
    game.setWorldWeather(scene,game.CLEAR_WEATHER);
    game.setWorldTimeOfDay(scene,name.includes('night')?'night':'day',true);
    scene.tick=Math.round(t*60);
    Object.assign(scene.player,anchor);
    const seen=capture(name,width,height,focus,zoom,{playing:true,frameWorld:scene});
    // Press, spindle, and rail hardware must be resolved by the real renderer.
    if(!name.includes('mine'))assert(seen.has('robot-yard:'+asset),name+' draws '+asset);
   }
  }else if(argv.includes('--style-proof')){
   Object.assign(sources,game.depotImageSources);
   const f=game.yardPoint(...game.refPin(575,323.5));
   const z=1/(game.factoryReferenceScale*game.yardUnit*Math.max(1150/1800,647/900));
   const rows=[
    ['01-factory-full',f,z,30,1150,647,801,576],
    ['02-upper-operations',game.yardPoint(949,203),.64,33,1140,665,801,576],
    ['03-ore-and-casting',game.yardPoint(846,390),.75,19.65,1160,700,920,406],
    ['04-lower-works',game.yardPoint(788,572),.86,43.42,1050,670,790,612],
    ['05-rail-loading',game.yardPoint(945,680),.72,6.1,1090,677,1011,674],
    ['06-factory-night',f,z,30,1150,647,801,576],
    ['07-lower-night',game.yardPoint(788,572),.86,43.42,1050,670,790,612],
   ];
   for(const [name,focus,zoom,t,w,h,pu,pv] of rows){
    const feet=game.yardPoint(pu,pv);
    const scene=game.createCampPlaySession(layout,feet,'survival');
    scene.outdoorReady=new Set(game.OUTDOOR_TILES.map(t=>t.key));
    scene.survivorRole='survivor';
    game.setWorldWeather(scene,game.CLEAR_WEATHER);
    game.setWorldTimeOfDay(scene,name.endsWith('night')?'night':'day',true);
    scene.tick=Math.round(t*60);
    assert(!game.worldBlocked(scene,feet.x,feet.y,19),name+' open viewpoint');
    Object.assign(scene.player,feet);
    const keys=capture(name,w,h,focus,zoom,{playing:true,frameWorld:scene});
    if(name.includes('lower'))assert(keys.has('robot-yard:works-press-apron')&&keys.has('robot-yard:works-press-iron'),
     name+' shows the two grounded assets and the new finish');
   }
  }else if(argv.includes('--downhill-proof')){
   Object.assign(sources,game.depotImageSources);
   const focus=game.yardPoint(...game.refPin(575,323.5));
   const zoom=1/(game.factoryReferenceScale*game.yardUnit*Math.max(1150/1800,647/900));
   const player=game.yardPoint(801,576);
   assert(!game.worldBlocked(world,player.x,player.y,19),'The lower receiving aisle is open');
   Object.assign(world.player,player);
   for(const [name,t,near,z,w,h] of [
    ['casting',19.65,focus,zoom,1150,647],
    ['cooling-belt',30.0,focus,zoom,1150,647],
    ['lower-hand-off',37.1,game.yardPoint(848,570),.83,1000,650],
    ['lower-press',42.96,game.yardPoint(775,584),.83,1000,650],
    ['train-loading',6.1,game.yardPoint(943,671),.79,1050,610],
   ]){
    world.tick=Math.round(t*60);
    const keys=capture(name,w,h,near,z,{playing:true});
    assert(!keys.has('robot-yard:ref-covered-chute'),'Old covered chute must not render');
    if(name==='cooling-belt'){
     assert(keys.has('robot-yard:works-ingot-down-frame')&&keys.has('robot-yard:works-ingot-down-table')&&keys.has('robot-yard:works-ingot'));
    }
   }
  }else if(argv.includes('--exact-factory')){
   Object.assign(sources,game.depotImageSources);
   const f=game.yardPoint(...game.refPin(575,323.5));
   const z=1/(game.factoryReferenceScale*game.yardUnit*Math.max(1150/1800,647/900));
   for(const [name,t] of [['exact-alignment-belt',8.82],['exact-alignment-pour',19.6],['exact-alignment-mine',0.3]]){
    world.tick=Math.round(t*60);
    Object.assign(world.player,game.yardPoint(...game.refPin(546,598)));
    const keys=capture(name,1150,647,f,z,{playing:true});
    assert(keys.has('robot-yard:ref-mine')&&keys.has('robot-yard:ref-foundry')&&keys.has('robot-yard:works-belt-trestle'));
   }
   game.setWorldTimeOfDay(world,'night',true);
   world.tick=19.62*60;
   capture('exact-alignment-night',1150,647,f,z,{playing:true});
  }else if(argv.includes('--line-proof')){
   Object.assign(sources,game.depotImageSources);
   const views=[
    ['01-shaft-tipping',710,482,757,598,2.6,'mine-cage',.67],
    ['02-ore-on-slats',808,430,769,589,6.8,'belt-slats',.67],
    ['03-ore-into-mouth',905,398,920,406,10.22,'belt-pan-b',.79],
    ['04-hot-metal-pour',942,389,920,406,19.58,'casting-crucible',.90],
    ['05-cast-ingots',936,391,920,406,21.7,'ingot',.86],
    ['06-ingot-carrier',838,576,815,552,37.5,'ingot',.76],
    ['07-press-before',763,576,815,552,43.27,'ingot',.95],
    ['08-press-finished',763,576,815,552,43.53,'plates',.95],
    ['09-loading-flatbed',943,671,1011,674,6.1,'plates',.79],
    ['10-laden-eastbound',1354,850,1367,905,21,'plates',.80],
   ];
   const sceneAt=(name,u,v,pu,pv,t,z,width=1050,height=610)=>{
    world.tick=Math.round(t*60);Object.assign(world.player,game.yardPoint(pu,pv));
    assert(!game.worldBlocked(world,world.player.x,world.player.y,19),name+' clear player footing');
    return capture(name,width,height,game.yardPoint(u,v),z,{playing:true});
   };
   for(const [name,u,v,pu,pv,t,k,z] of views){
    const frame=sceneAt(name,u,v,pu,pv,t,z);
    assert(frame.has('robot-yard:works-'+k),name+' renders painted '+k);
   }
   sceneAt('00-mockup-angle',839,447,769,589,7.8,.51,1260,940);
   if(argv.includes('--line-motion')){
    const segments=[
     ['ore',806,434,769,589,3.25,9.9,.66],
     ['cast',936,391,920,406,19,22,.89],
     ['ingot',838,576,815,552,35.9,39.5,.77],
     ['ship',1354,853,1367,905,19,23,.78],
    ];
    for(const [name,u,v,pu,pv,start,end,z] of segments){
     let n=0;
     for(let t=start;t<end;t+=.22){
      sceneAt('line-'+name+'-'+String(n++).padStart(3,'0'),u,v,pu,pv,t,z,890,540);
     }
    }
   }
  }else if(argv.includes('--polish-rails')){
   Object.assign(sources,game.depotImageSources);
   for(const [name,u,v,pu,pv,t] of [
    ['shed-rail-sill',375,680,343,728,17],['siding-buffer-rails',704,586,742,615,22],
    ['turnout-rails',1135,782,1182,753,7],['east-gate-rails',1353,854,1368,905,21.2]
   ]){
    Object.assign(world.player,game.yardPoint(pu,pv));world.tick=Math.round(t*60);
    assert(!game.worldBlocked(world,world.player.x,world.player.y,19),name+' clear footing');
    const keys=capture(name,920,600,game.yardPoint(u,v),.83,{playing:true});
    assert(keys.has('robotYardRails'),name+' draws the registered high-resolution track');
   }
  }else if(argv.includes('--polish-cargo')){
   Object.assign(sources,game.depotImageSources);
   for(const [name,u,v,pu,pv,t,key] of [
    ['carry-to-calibration',936,588,1016,588,51,'robot-yard:works-plates'],
    ['casting-hauler',838,576,815,552,37.5,'robot-yard:works-ingot'],
    ['cart-at-packing-apron',1075,600,1108,612,10.5,'robot-yard:factory-handcart'],
    ['housing-to-rack',944,625,1020,616,8.8,'robot-yard:works-housing']
   ]){
    Object.assign(world.player,game.yardPoint(pu,pv));
    assert(!game.worldBlocked(world,world.player.x,world.player.y,19),name+' clear footing');
    world.tick=Math.round(t*60);
    const frame=capture(name,890,540,game.yardPoint(u,v),.82,{playing:true});
    assert(frame.has(key)&&frame.has('yardResidentWalker'),name+' visibly renders worker with load');
   }
   if(argv.includes('--polish-cargo-motion')){
    Object.assign(world.player,game.yardPoint(1108,612));
    for(let n=0;n<24;n++){
     world.tick=Math.round((8.85+n*.17)*60);
     capture('cart-motion-'+String(n).padStart(3,'0'),890,540,game.yardPoint(1076,601),.85,{playing:true});
    }
   }
  }else if(argv.includes('--polish-mine')){
   Object.assign(sources,game.depotImageSources);
   Object.assign(world.player,game.yardPoint(769,589));
   assert(!game.worldBlocked(world,world.player.x,world.player.y,19),'Mine apron clear footing');
   const frameAt=(name,t)=>{
    world.tick=Math.round((70+t)*60);
    return capture(name,680,620,game.yardPoint(707,498),.59,{playing:true});
   };
   for(const [name,t,loaded] of [['01-loaded-bottom',-5,true],['02-loaded-rising',-3,true],['03-docked-top',2.1,true],
    ['04-lowered-empty',10.7,false],['05-reserve-trip',21,true]]){
    const keys=frameAt(name,t);
    assert(keys.has('robot-yard:works-mine-cage')&&keys.has('robot-yard:works-ref-wheel'),'Mine uses its painted mechanical parts at '+name);
    const pose=game.yardMineLiftAt(game.yardWorksAt(70+t));
    assert.equal(pose.loaded,loaded,'Correct loaded/empty skip at '+name);
    if(loaded)assert(keys.has('robot-yard:works-ore'),'The renderer draws the loaded ore at '+name);
   }
   const transfer=frameAt('06-tip-into-transfer',3.4);
   assert(transfer.has('robot-yard:works-belt-intake')&&transfer.has('robot-yard:works-ore'),'Ore and its receiving throat render together at the tipping stop');
   if(argv.includes('--polish-mine-motion')){
    let n=0;
    for(const range of [[-5.7,3.25],[6.5,13.75]]){
     for(let time=range[0];time<range[1];time+=.37)frameAt('mine-motion-'+String(n++).padStart(3,'0'),time);
    }
   }
  }else if(argv.includes('--reference-brief')){
   Object.assign(sources,game.depotImageSources);
   for(const [id,u,v,pu,pv,t,key,z,width,height] of [
    ['01-reference-match',768,512,715,635,90.9,'robotYardOverview',900/(1024*game.yardUnit),1536,1024],
    ['02-headframe-and-chute',785,484,773,589,0,'robot-yard:ref-mine',.79,1100,660],
    ['03-casting-works',887,352,883,413,20,'robot-yard:ref-foundry',.79,1100,660],
    ['04-four-production-bays',470,345,426,405,33,'robot-yard:ref-assembly-bay',.60,1230,650],
    ['05-inspection',1162,199,1171,237,67,'robot-yard:ref-qc-frame',.79,1100,660],
    ['06-real-shop-shunter',359,647,341,726,8,'robot-yard:traction-hood',.79,1100,660],
    ['07-electrical',1176,337,1137,385,12,'robot-yard:ref-electrical',.79,1100,660],
    ['08-front-stock',825,838,857,846,54,'robot-yard:ref-drive-rack',.79,1100,620],
    ['09-signal-tower',605,157,604,230,2,'robot-yard:ref-signal-tower',.79,1100,620],
   ]){
    world.tick=Math.round(t*60);Object.assign(world.player,game.yardPoint(pu,pv));
    assert(!game.worldBlocked(world,world.player.x,world.player.y,19),id+' survivor camera footing');
    const keys=capture(id,width,height,game.yardPoint(u,v),z,{playing:z>.29});
    assert(keys.has(key),id+' uses '+key);
   }
  }else if(argv.includes('--works-overview-only')){
   Object.assign(sources,game.depotImageSources);
   world.tick=0;Object.assign(world.player,game.yardPoint(740,575));
   const frame=capture('works-overview',1536,1024,game.yardPoint(768,512),900/(1024*game.yardUnit));
   assert(frame.has(game.robotYardOverview.key),'Final factory appears in the real overview atlas');
  }else if(argv.includes('--works-rail-motion')){
   Object.assign(sources,game.depotImageSources);
   for(const [id,start,end] of [['outbound',19,23],['return',47,50.75]]){
    Object.assign(world.player,game.yardPoint(1368,905));
    assert(!game.worldBlocked(world,world.player.x,world.player.y,19),'East gate standing point');
    for(let n=0;n<Math.round((end-start)*8);n++){
     world.tick=Math.round((start+n/8)*60);
     const frame=capture(id+'-'+String(n).padStart(3,'0'),770,440,game.yardPoint(1353,850),.79,{playing:true});
     assert(frame.has('robot-yard:rail-flatbed'),'Wagon remains on the existing surveyed rail');
     if(id==='return')assert(!frame.has('robot-yard:engine-bogie'),'The return is empty');
    }
   }
  }else if(argv.includes('--works-night-only')){
   Object.assign(sources,game.depotImageSources);
   game.setWorldTimeOfDay(world,'night',true);
   for(const [id,u,v,pu,pv,t] of [
    ['night-mine',705,495,769,589,1],
    ['night-foundry',844,377,882,415,20.2],
    ['night-inspection',1170,210,1171,238,67],
    ['night-rail',1351,854,1368,905,21.45],
   ]){
    world.tick=Math.round(t*60);
    Object.assign(world.player,game.yardPoint(pu,pv));
    assert(!game.worldBlocked(world,world.player.x,world.player.y,19),id+' clear footing');
    capture(id,1100,650,game.yardPoint(u,v),.79,{playing:true});
   }
  }else if(argv.includes('--works-only')){
   Object.assign(sources,game.depotImageSources);
   const samples=[
    ['01-working-overview',768,512,740,575,0,null,900/(1024*game.yardUnit),1536,1024],
    ['02-mine-loaded',705,480,769,589,0,'works-ore'],
    ['03-mine-empty',705,495,769,589,13.25,'works-mine-cage'],
    ['04-charge-foundry',854,376,881,415,12,'works-ore'],
    ['05-casting-pour',887,365,881,415,20,'ref-foundry'],
    ['06-plate-press',370,352,372,396,34.6,'works-plates'],
    ['07-actuator-cell',626,351,628,402,37.2,'works-housing'],
    ['08-parcel-lift',842,273,756,213,49.7,'works-cage'],
    ['09-plate-calibration',1172,207,1171,238,59,'works-plates'],
    ['10-housing-calibration',1172,207,1171,238,67,'works-housing'],
    ['11-exports',1101,624,1101,651,13.35,'works-plates'],
    ['12-rail-loaded',1353,850,1332,906,21,'engine-bogie'],
    ['13-rail-empty',1353,850,1368,905,49,'rail-flatbed'],
    ['14-factory-control',466,141,478,227,54,'signal-box'],
    ['15-electrical-annex',1088,347,1139,390,16,'ref-electrical'],
    ['18-freight-sorter',985,560,1020,586,6,'works-conveyor'],
    ['19-packing-handcart',1075,600,1108,612,10.5,'factory-handcart'],
    ['20-foundry-heat',842,384,883,411,20.5,'works-ladle'],
   ];
   if(argv.includes('--works-portrait'))samples.push(
    ['16-upper-portrait',1164,217,1171,238,67,'ref-qc-frame',.79,600,920],
    ['17-mine-portrait',705,491,769,589,1,'ref-mine',.79,600,920],
   );
   const frameAt=(name,u,v,pu,pv,time,zoom=.79,width=1100,height=650)=>{
    world.tick=Math.round(time*60);
    Object.assign(world.player,game.yardPoint(pu,pv));
    assert(!game.worldBlocked(world,world.player.x,world.player.y,19),name+' place to stand');
    return capture(name,width,height,game.yardPoint(u,v),zoom,{playing:zoom>.28});
   };
   for(const [name,u,v,pu,pv,time,expected,zoom,width,height] of samples){
    const frame=frameAt(name,u,v,pu,pv,time,zoom,width,height);
    if(expected)assert(frame.has('robot-yard:'+expected),name+' renders painted '+expected);
    if(name==='03-mine-empty')assert(!frame.has('robot-yard:works-ore'),'The empty descending skip has no ore duplicate');
    if(name==='13-rail-empty'){
     assert(!frame.has('robot-yard:engine-bogie'),'Returning rail wagon has no heavy payload');
     assert.equal(game.yardWorksFreightAt(time).owner,'none','Returning rail wagon has no plate load');
    }
   }
   for(const [id,seconds,focus] of [
    ['dispatch-office',12.4,{x:570,y:410}],['engine-house',10,{x:1010,y:480}]
   ]){
    const room=game.SCENES.get('robot-yard-'+id), frameWorld=game.createWorld({...game.emptyLayout(),name:room.name,spawn:room.spawns.door});
    frameWorld.scene=room;frameWorld.tick=Math.round(seconds*60);
    Object.assign(frameWorld.player,room.spawns.door);
    Object.assign(sources,game.sceneImages(room));
    const frame=capture('works-interior-'+id,1100,650,focus,1,{playing:true,frameWorld});
    assert(frame.has(room.terrain.key)&&frame.has('yardResidentWalker'),'A worker is physically on the interior floor');
   }
   game.setWorldTimeOfDay(world,'night',true);
   frameAt('21-mine-at-night',705,495,769,589,20.3);
   game.setWorldTimeOfDay(world,'day',true);
   if(argv.includes('--works-motion')){
    let frame=0;
    const shots=[
     [927,438,976,515,0,4,], [927,447,976,515,8,12.5],
     [851,378,881,415,17.7,21.8], [370,352,372,396,33,36.6],
     [842,270,756,213,48.5,50.95], [1172,208,1171,238,65.2,68.6],
     [1101,624,1101,651,12,15.4], [1353,850,1368,905,19,23], [1353,850,1368,905,47,50.8],
    ];
    for(const [u,v,pu,pv,start,end] of shots){
     for(let n=0;n<Math.round((end-start)*8);n++){
      frameAt('works-motion-'+String(frame++).padStart(3,'0'),u,v,pu,pv,Math.max(0,(start<0?70:0)+start+n/8),.79,770,440);
     }
    }
   }
  }else if(argv.includes('--factory-only')){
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
  for(const filename of ['engine-house.webp','gantry.webp','ref-electrical.webp','ref-assembly-bay.webp','restoration-hall.webp']){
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
