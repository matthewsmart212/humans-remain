import assert from 'node:assert/strict';
import {mock} from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import sharp from 'sharp';
import {build} from 'esbuild';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'gameplay-art-'));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
try{
 await build({stdin:{contents:`export * from './src/gameplay-artwork';export * from './src/field-art';export * from './src/field-gear';export {GEAR} from './src/player-gear';export {SURVIVOR_ROLES} from './src/survivor-roles';export * from './src/depot-art-stream';export * from './src/robot-yard-rooms';export * from './src/depot-space';export * from './src/depot-shaft';export * from './src/world-scenes';export * from './src/yard-shell-art';export * from './src/robot-yard-ground';export * from './src/robot-yard-fixtures';export * from './src/editor-image-sources';export * from './src/play-spawns';export * from './src/studio-play';export * from './src/imported-art';export * from './src/authored-world';export * from './src/ironworks-data';export * from './src/world-assets';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:path.join(temp,'model.cjs'),logLevel:'error'});
 const m=createRequire(import.meta.url)(path.join(temp,'model.cjs'));
 const snapshot=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json'));m.installImportedArt(snapshot.records);
 const w=m.createCampPlaySession(m.prepareAuthoredWorld(snapshot.layout),undefined,'survival');w.animals=[];
 const camp=m.nearbyPlacedArtwork(w);
 const approach=m.nearbyPlacedArtwork({...w,player:{...w.player,...m.yardPoint(654,1040)}});
 const campOnly=Object.keys(camp).filter(key=>key.startsWith('placed:')&&!(key in approach));
 assert(campOnly.length>0);
 const reloaded=[],retired=[];
 const scenery=new m.GameplayArtwork(async sources=>reloaded.push(...Object.keys(sources)),keys=>retired.push(...keys),new Set(['homeGround']),1500);
 scenery.adopt(['homeGround',...Object.keys(camp)]);
 await scenery.update(camp,0);
 assert.equal(reloaded.length,0,'Play reuses the camp images from startup');
 await scenery.update(approach,1600);
 assert(campOnly.every(key=>retired.includes(key))&&!retired.includes('homeGround'),'The yard approach releases camp scenery and keeps shared terrain');
 await scenery.update(camp,3200);
 assert(campOnly.every(key=>reloaded.includes(key)),'Returning to camp prepares the retired scenery again');
 scenery.dispose();
 // Exercise carried tool prefetch independently of the player's starting inventory.
 Object.assign(w.gear.bag,{woodenAxe:1,woodenPickaxe:1});
 const initial=JSON.stringify(w),first=m.gameplayImageSources(w);
 assert.equal(JSON.stringify(w),initial,'Reading artwork needs must not mutate a run');
 for(const key of Object.keys(m.spawnImages('scrap-walker')))assert(!(key in first),'The quiet first day does not preload a camp raid');
 for(const kind of ['scrap-hound','scrap-bomber','skitter','iron-brute'])for(const key of Object.keys(m.spawnImages(kind)))assert(!(key in first),'Absent enemy family must not preload');
 assert(first.woodenPickaxe);assert(first.woodenAxe);assert(!Object.keys(first).some(k=>k.startsWith('runnerWoodenAxe-')));assert(!first.metalSword);assert(!first['runnerBow-up']);assert(!first.furnaceFire0);
 w.round=2;const second=m.gameplayImageSources(w);assert(second['hound-down']);assert(!second['bomber-down']);
 for(const key of Object.keys(m.spawnImages('scrap-walker')))assert(key in second,'The first raid is prepared before spawning on day two');
 w.round=3;assert(m.gameplayImageSources(w)['bomber-down']);
 w.scene={id:'test'};w.gear.bag.bow=1;w.animals=[{x:w.player.x,y:w.player.y,chicken:{}},{x:w.player.x+4000,y:w.player.y,predator:{kind:'wolf'}}];
 const interior=m.gameplayImageSources(w);assert(interior.bowCarry&&interior.bowArrow);assert(!interior['runnerBow-up']);assert(interior.chickenUp);assert(!interior.wolfUp);assert(!interior['walker3-down']);
 w.ironworks={stations:{test:{level:1,fuel:30,queue:[{}],ready:0}}};assert(m.gameplayImageSources(w).furnaceFire0);
 const loaded={},prepared=m.prepareEditorMovement({loadImages:async()=>{},warmImages:async s=>Object.assign(loaded,s)},{items:[]});await prepared;
 assert(loaded.fieldUpper&&loaded.fieldStride);assert(!loaded.runnerCycleDown);assert(!loaded['hound-down']);assert(!loaded['runnerBow-up']);assert(!loaded.furnaceFire0,'Movement preparation must not warm unrelated animation families');
 // Every editor mode and every role, including a late co-op peer, uses the
 // same two pages. The legacy pose and full-body tool sheets stay archived.
 const sheets=m.FIELD_MOTION_IMAGES;
 assert.deepEqual(Object.keys(sheets).sort(),['fieldStride','fieldUpper']);
 for(const url of Object.values(sheets)){
  const {width,height,hasAlpha}=await sharp('public'+url).metadata();
  assert(hasAlpha&&width<=2048&&height<=2048,url+' fits the mobile sheet size');
 }
 assert.deepEqual(loaded,m.PLAYER_MOVEMENT_IMAGES,'The web warm set includes every pinned item');
 for(const key of ['provision_berries','provision_apple','bagScrap','bagFuel'])assert.equal(loaded[key],m.EDITOR_IMAGE_SOURCES[key]);
 // Exercise each art path in isolation. Retain the original inventory
 // illustrations and never decode one as the small rotating field sprite.
 let gearBytes=0;
 assert.equal(Object.keys(m.FIELD_GEAR_IMAGES).length,14);
 for(const [key,url] of Object.entries(m.FIELD_GEAR_IMAGES)){
  const id=key.startsWith('bow')?'bow':key==='campAxe'?'axe':key;
  const held=m.gameplayImageSources({...w,gear:{bag:{}},player:{...w.player,equipped:id}});
  assert.equal(held[key]??loaded[key],url,key+' available directly after a save restore');
  assert.equal(m.EDITOR_IMAGE_SOURCES[key],url);
  assert.equal(m.EDITOR_ENTRY_IMAGES[key]??m.EDITOR_MOVEMENT_IMAGES[key],url);
  if(m.GEAR[id])assert(!m.GEAR[id].image.includes('/field-gear/'),id+' has its independent menu icon');
  const {width,height,hasAlpha}=await sharp('public'+url).metadata();
  assert(hasAlpha&&width<=224&&height<=512,url+' fits the field texture budget');
  if(key==='bowCarry')assert.deepEqual([width,height],[127,512],'The string cuts use exact pixels');
  gearBytes+=width*height*4;
 }
 assert(gearBytes<2*1024*1024,'Full carried set stays below 2 MiB decoded');
 const preparedSets=[m.EDITOR_ENTRY_IMAGES,m.EDITOR_IMAGE_SOURCES,m.PLAYER_MOVEMENT_IMAGES,loaded];
 for(const {id} of m.SURVIVOR_ROLES){
  const movement=m.playerMovementImagesForRole(id);
  preparedSets.push(movement);
  assert.deepEqual(movement,m.playerMovementImagesForRole('survivor'));
  const gear=m.gameplayImageSources({...w,survivorRole:id,player:{...w.player,equipped:'scanner'}});
  assert(gear.patchScenery&&gear.bowCarry&&gear.bowArrow&&gear.woodenAxe&&gear.woodenPickaxe);
  assert(!Object.keys(gear).some(key=>/^(runner|hunter|engineer)/.test(key)));
 }
 for(const set of preparedSets){
  for(const [key,url] of Object.entries(sheets))assert.equal(set[key],url);
  assert(!Object.keys(set).some(key=>/^(runner|hunter|engineer|survivorBase|survivorRear)/.test(key)));
 }
 const food=m.gameplayImageSources({...w,kit:{provisions:{bag:{huntersMeal:1}}},player:{...w.player,equipped:'beans'},loot:[{kind:'carrot'}]});
 for(const key of ['provision_beans','provision_carrot','provision_huntersMeal']){
  assert(!(key in m.PLAYER_MOVEMENT_IMAGES),'Unloaded food cannot be marked as already pinned');
  assert.equal(food[key],m.EDITOR_IMAGE_SOURCES[key],'Bag, held and dropped foods stay drawable');
 }
 const airborne=m.gameplayImageSources({...w,gear:{bag:{}},player:{...w.player,equipped:null},bowArrows:[{}]});
 assert.equal(airborne.bowArrow,interior.bowArrow,'An arrow in flight survives a change of gear');
 assert.equal(m.EDITOR_IMAGE_SOURCES.bowCarry,interior.bowCarry);
 assert.equal(m.EDITOR_IMAGE_SOURCES.bowArrow,interior.bowArrow);
 const depotLoads=new Map(),depotStream=m.createDepotArtStream((sources,priority)=>{
  const [key]=Object.keys(sources);return new Promise(resolve=>depotLoads.set(key,{priority,resolve}));
 },()=>{});
 depotStream.request(false);await depotStream.prepareVisible();assert.equal(depotLoads.size,0);
 const camera={...m.yardPoint(996,300),width:600,height:360,scale:1};
 const distant={...camera,scale:.1/m.yardUnit};
 depotStream.request(true,distant);
 const foreground=[m.yardOverview.key,m.robotYardOverview.key,'terraceIronwork',...Object.keys(m.robotYardGroundVisible(distant))];
 assert.deepEqual([...depotLoads.keys()].sort(),foreground.sort(),'Distant cameras only warm the visible yard overviews');
 for(const job of depotLoads.values()){assert.equal(job.priority,'foreground');job.resolve()}
 await depotStream.prepareVisible();
 const fixture=m.robotYardFixtures.find(f=>f.id==='mechanical-bay');
 const bayCamera={...camera,x:fixture.bounds.x+fixture.bounds.width/2,y:fixture.bounds.y+fixture.bounds.height/2};
 depotStream.request(true,bayCamera);
 // Keep background jobs pending. The camera must be able to draw its atlas fallback.
 for(const job of depotLoads.values())if(job.priority==='foreground')job.resolve();
 await depotStream.prepareVisible();
 const visibleDetails=[...m.yardTiles,...m.robotYardFixtures].filter(i=>m.yardOverlaps(bayCamera,i.bounds,150));
 const detailKeys=[...new Set([...visibleDetails.map(i=>i.key),...Object.keys(m.visibleYardTrackDetails(bayCamera))])].sort();
 assert(detailKeys.includes(fixture.key),'The salvage bay is in view');
 assert.deepEqual([...depotLoads].filter(([,job])=>job.priority==='background').map(([key])=>key).sort(),detailKeys,
  'Walking streams only the walls, floor details and individual fixtures in camera range');
 const bayTower=depotLoads.get('terraceWatch');
 assert.equal(bayTower?.priority,'foreground','The second scanner streams at the salvage bay');
 depotStream.request(true,{...camera,...m.yardPoint(1310,790)});
 assert(depotLoads.has('terrace-ground-3-3')&&depotLoads.has('robotYardRails'),'The rail exit streams after the camera moves');
 assert.equal(depotLoads.get('robotYardRailGate')?.priority,'foreground','The moving rail gate is ready before crossing the sill');
 for(const key of ['terraceShunter','robot-yard:terrace-wagon','robot-yard:terrace-crane']){
  assert.equal(depotLoads.get(key)?.priority,'foreground','Cars and cargo stay ready at the gate: '+key);
 }
 depotStream.request(true,{...camera,...m.yardPoint(1630,1090),scale:.25/m.yardUnit});
 assert.equal(depotLoads.get('robot-yard:terrace-receiver-bins')?.priority,'foreground','The remote unloading dock streams beyond the wall');
 assert(!depotLoads.has('depotSurfaceHatch'),'The railway does not preload the distant west hatches');
 assert.equal(depotLoads.get('terraceWatch'),bayTower,'The railway does not reload the scanners');
 depotStream.request(true,{...camera,...m.DEPOT_SHAFT_ENTRANCE});
 assert.equal(depotLoads.get('depotSurfaceHatch')?.priority,'foreground','The maintenance hatch is ready on approach');
 depotStream.request(true,{...camera,...m.DEPOT_SHAFT_HATCH});
 assert.equal(depotLoads.get('terraceWatch')?.priority,'foreground','The scanner streams on the west hatch approach');
 assert.equal(m.depotImageSources.terraceWatch,'/survival/reclamation-robot-yard/terrace-scanner.webp');
 assert.equal(depotLoads.get('terraceOptics')?.priority,'foreground','Rotation atlas arrives with the tower');
 assert(!depotLoads.has('yardResidentBrute'),'A distant camera does not preload gate guards');
 const gateCamera={...camera,...m.yardPoint(605,965)};
 depotStream.request(true,gateCamera,[{...m.yardPoint(622,1043),kind:'iron-brute'},{...m.yardPoint(810,1043),kind:'iron-brute'}]);
 assert.equal(depotLoads.get('yardResidentBrute')?.priority,'foreground','Both gate guards share a visible Brute sprite page');
 assert.equal(depotLoads.get('robotYardGate')?.priority,'foreground','Gate art is ready on approach');
 assert([...depotLoads.keys()].every(k=>k in m.depotImageSources),'The area never requests retired artwork');
 for(const job of depotLoads.values())job.resolve();
 await tick();depotStream.dispose();
 const roomLoads={},roomStream=m.createDepotArtStream(async sources=>Object.assign(roomLoads,sources),()=>{});
 const roomView={x:20,y:10,width:550,height:400};
 roomStream.request(false,roomView);
 roomStream.request(false,roomView,[{kind:'scrap-walker',x:300,y:200},{kind:'skitter',x:2400,y:200}]);
 await roomStream.prepareVisible();
 assert.deepEqual(Object.keys(roomLoads),['yardResidentWalker'],'An interior camera warms only the visible worker page');
 const hall=m.robotYardRooms.find(room=>room.id===m.RESTORATION_HALL_ID);
 roomStream.request(false,roomView,[],{scene:hall,player:{x:1500,y:300}});
 await roomStream.prepareVisible();
 assert(!roomLoads.robotYardOverview,'The back of the room does not preload the yard');
 roomStream.request(false,roomView,[{kind:'scrap-walker',x:300,y:200}],{scene:hall,player:hall.spawns.door});
 await roomStream.prepareVisible();
 for(const key of [m.robotYardOverview.key,m.yardOverview.key,'terraceHallView','terraceWatch','terraceIronwork'])
  assert(roomLoads[key],'A resumed Hall can leave through a complete doorway: '+key);
 assert(!roomLoads['robot-yard:terrace-hall']&&!roomLoads.terraceShunter,'Return preparation skips detail pages and freight');
 roomStream.request(false,roomView,[],{scene:m.DEPOT_SHAFT_SCENE,player:m.DEPOT_SHAFT_SCENE.spawns.inside});
 await roomStream.prepareVisible();
 assert(roomLoads.depotSurfaceHatch,'Ladder exit prepares the matching surface hatch');
 roomStream.dispose();
 // A lap around both Hall galleries crosses the old warm radius repeatedly.
 let now=0,landings=0;
 const clock=mock.method(performance,'now',()=>now),landingKeys=new Set();
 const terrace=m.createDepotArtStream(async sources=>{
  if(sources.robotYardOverview)landings++;
  for(const key of Object.keys(sources))landingKeys.add(key);
 },keys=>{for(const key of keys)landingKeys.delete(key)});
 try{
  const visit=async distance=>{
   now+=9000; // Advance beyond the ordinary eviction grace.
   const {x,y}=hall.spawns.door;
   terrace.request(false,roomView,[],{scene:hall,player:{x,y:y-distance}});
   await terrace.prepareVisible();
  };
  await visit(0);
  assert(landingKeys.has('robotYardOverview'));
  await visit(1500);
  assert.equal(landingKeys.size,0,'A long visit releases exterior assets');
  for(const distance of [830,1300,980,710])await visit(distance);
  assert.equal(landings,1,'Crossing the workbench aisle does not rewarm the exterior');
  await visit(480);
  assert.equal(landings,2,'The final approach prepares the terrace');
  await visit(1100);
  assert(landingKeys.has('robotYardOverview'),'Turning back briefly keeps the prepared landing');
  await visit(100);
  assert.equal(landings,2,'The same landing stays warm through departure');
 }finally{terrace.dispose();clock.mock.restore()}
 const nativeBundle=fs.readFileSync('native/bundled-art.ts','utf8');
 // The Yard aliases use the exact Walker pages already present on iOS.
 // These are bound by the combat module, independently of the world export.
 const nativeWalker=fs.readFileSync('native/walker-art.ts','utf8');
 assert(fs.readFileSync('native/game-renderer.ts','utf8').includes('WALKER_NATIVE_ART[url]'));
 const bindings=new Map([...nativeBundle.matchAll(/^\s*"([^"]+)":require\("([^"]+)"\)/gm)].map(([,url,file])=>[url,file]));
 for(const [,url,file] of nativeWalker.matchAll(/^\s*'([^']+)':require\('([^']+)'\)/gm))bindings.set(url,file);
 const clearing={...w,scene:undefined,enemies:[],effects:[],animals:[]};
 assert(!m.gameplayImageSources(clearing).predatorStride);
 for(const kind of ['boar','wolf']){
  const sources=m.gameplayImageSources({...clearing,animals:[{...w.player,predator:{kind}}]});
  assert(sources.predatorStride&&sources.predatorStride===m.spawnImages(kind).predatorStride);
  assert.equal(sources.predatorStride,m.EDITOR_IMAGE_SOURCES.predatorStride);
 }
 const boss={...clearing,scene:hall,patchQuest:{scannerLoaned:true}};
 assert(!m.gameplayImageSources(clearing).depotYardkeeper);
 const press=m.patchGameplayImages(boss).depotYardkeeper;
 assert(press&&m.gameplayImageSources(boss).depotYardkeeper===press);
 const claimed={...boss,patchQuest:{scannerLoaned:true,servoClaimed:true}};
 assert.equal(m.patchGameplayImages({...claimed,effects:[{yardkeeper:true}]}).depotYardkeeper,press);
 assert(!m.patchGameplayImages(claimed).depotYardkeeper);
 const urls=new Set([...Object.values(m.depotImageSources),...Object.values(m.sceneImages(m.DEPOT_SHAFT_SCENE))]);
 for(const key of ['terrace-depot','engine-house-interior']){
  const path='/survival/reclamation-robot-yard/'+key+'.webp';
  assert(!urls.has(path)&&!bindings.has(path),'Retired station is removed from web and native game art');
 }
 for(const url of urls){
  const binding=bindings.get(url);
  assert(binding,'Offline iOS bundle includes '+url);
  const nativePath=path.resolve('native',binding),webPath=path.resolve('public','.'+url);
  assert.equal(nativePath,webPath,'Native and web use the same packed image for '+url);
  const bytes=fs.readFileSync(nativePath);
  assert.equal(bytes.toString('ascii',0,4),'RIFF',url+' is a binary asset');
  assert.equal(bytes.toString('ascii',8,12),'WEBP',url+' is packed WebP art');
 }
 const releases=[],loads=[],finish=new Map();
 const stream=new m.GameplayArtwork(s=>{const key=Object.keys(s)[0];loads.push(key);return new Promise((resolve,reject)=>finish.set(key,{resolve,reject}))},keys=>releases.push(...keys),new Set(['core']),100);
 const pending=stream.update({core:'/core',a:'/a'},0);const duplicate=stream.update({a:'/a'},10);assert.deepEqual(loads,['a']);finish.get('a').resolve();await Promise.all([pending,duplicate]);assert.equal(stream.stats().resident,1);
 await stream.update({},50);assert(!releases.length,'Short absences retain warmed art');await stream.update({},111);assert.deepEqual(releases,['a']);
 const old=stream.update({b:'/b'},200);await stream.update({},201);finish.get('b').resolve();await old;assert(releases.includes('b'),'A late completion cannot resurrect unwanted artwork');
 const changing=stream.update({c:'/c'},300);stream.clear();finish.get('c').resolve();await changing;assert(releases.includes('c'),'Hidden tabs release in-flight artwork when it completes');
 const failing=stream.update({d:'/d'},400);finish.get('d').reject(Error('offline'));await assert.rejects(failing,/offline/);await stream.update({d:'/d'},401);assert.equal(loads.filter(k=>k==='d').length,1,'Automatic retry backs off');
 const retry=stream.update({d:'/d'},402,true);finish.get('d').resolve();await retry;assert.equal(stream.stats().resident,1);
 const close=stream.update({e:'/e'},500);stream.dispose();stream.dispose();finish.get('e').resolve();await close;assert.equal(stream.stats().resident,0);assert(releases.includes('d'));assert(releases.includes('e'));
 console.log('PASS: yard overview, viewport detail loading and offline bindings, current-wave prefetch, nearby animals, carried equipment, core-only movement startup, no run mutation, coalesced loads, grace-period eviction, failed-load retry, hidden-tab and late/disposed cleanup.');
}finally{fs.rmSync(temp,{recursive:true,force:true})}
