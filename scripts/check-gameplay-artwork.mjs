import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'gameplay-art-'));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
try{
 await build({stdin:{contents:`export * from './src/gameplay-artwork';export * from './src/depot-art-stream';export * from './src/depot-space';export * from './src/railworks-walk-stream';export * from './src/editor-image-sources';export * from './src/play-spawns';export * from './src/studio-play';export * from './src/imported-art';export * from './src/authored-world';export * from './src/ironworks-data';export * from './src/depot-woodland';export * from './src/world-assets';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:path.join(temp,'model.cjs'),logLevel:'error'});
 const m=createRequire(import.meta.url)(path.join(temp,'model.cjs'));
 const snapshot=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json'));m.installImportedArt(snapshot.records);
 const w=m.createCampPlaySession(m.prepareAuthoredWorld(snapshot.layout),undefined,'survival');w.animals=[];
 // Generated depot trees must retain their species art even when the saved
 // layout has no nearby tree of that species to keep the image stream alive.
 const generated=m.depotLandscape(w.layout).filter(p=>p.id.startsWith('reclamation-approach-plant-'));
 assert(generated.length>0);
 const start={x:w.player.x,y:w.player.y},layoutBefore=JSON.stringify(w.layout);
 let generatedOnlySpecies=0;
 for(const p of generated){
  Object.assign(w.player,{x:p.x,y:p.y});
  const art=m.nearbyPlacedArtwork(w),required=m.requiredImages([p.assetId],w.layout.terrainImage,{animationFrames:false});
  for(const key of Object.keys(required))assert(key in art,`${p.id}: composed scenery artwork stays requested while nearby`);
  if(!w.layout.items.some(q=>q.assetId===p.assetId&&Math.abs(q.x-p.x)<1650&&Math.abs(q.y-p.y)<1650))generatedOnlySpecies++;
 }
 assert(generatedOnlySpecies>0,'The regression exercises species missing from the old raw-item stream');
 Object.assign(w.player,start);assert.equal(JSON.stringify(w.layout),layoutBefore,'Artwork composition preserves the saved layout');
 // Exercise carried tool prefetch independently of the player's starting inventory.
 Object.assign(w.gear.bag,{woodenAxe:1,woodenPickaxe:1});
 const initial=JSON.stringify(w),first=m.gameplayImageSources(w);
 assert.equal(JSON.stringify(w),initial,'Reading artwork needs must not mutate a run');
 for(const key of Object.keys(m.spawnImages('scrap-walker')))assert(!(key in first),'The quiet first day does not preload a camp raid');
 for(const kind of ['scrap-hound','scrap-bomber','skitter','iron-brute'])for(const key of Object.keys(m.spawnImages(kind)))assert(!(key in first),'Absent enemy family must not preload');
 assert(first.woodenPickaxe);assert(Object.keys(first).some(k=>k.startsWith('runnerWoodenAxe-')));assert(!first.metalSword);assert(!first['runnerBow-up']);assert(!first.furnaceFire0);
 w.round=2;const second=m.gameplayImageSources(w);assert(second['hound-down']);assert(!second['bomber-down']);
 for(const key of Object.keys(m.spawnImages('scrap-walker')))assert(key in second,'The first raid is prepared before spawning on day two');
 w.round=3;assert(m.gameplayImageSources(w)['bomber-down']);
 w.scene={id:'test'};w.gear.bag.bow=1;w.animals=[{x:w.player.x,y:w.player.y,chicken:{}},{x:w.player.x+4000,y:w.player.y,predator:{kind:'wolf'}}];
 const interior=m.gameplayImageSources(w);assert(interior['runnerBow-up']);assert(interior.chickenUp);assert(!interior.wolfUp);assert(!interior['walker3-down']);
 w.ironworks={stations:{test:{level:1,fuel:30,queue:[{}],ready:0}}};assert(m.gameplayImageSources(w).furnaceFire0);
 const loaded={},prepared=m.prepareEditorMovement({loadImages:async()=>{},warmImages:async s=>Object.assign(loaded,s)},{items:[]});await prepared;
 assert(loaded.runnerCycleDown);assert(!loaded['hound-down']);assert(!loaded['runnerBow-up']);assert(!loaded.furnaceFire0,'Movement preparation must not warm unrelated animation families');
 // A cold save on site cannot reveal a one-sided gate while its second
 // pier is uploading. Off-site starts do not prefetch depot art.
 const depotLoads=new Map(),depotStream=m.createDepotArtStream((sources,priority)=>{
  const [key]=Object.keys(sources);
  return new Promise(resolve=>depotLoads.set(key,{priority,resolve}));
 },()=>{});
 depotStream.request(false);await depotStream.prepareVisible();assert.equal(depotLoads.size,0);
 depotStream.request(true,undefined,true);
 for(const key of ['depotYardPainting','depotMasonryOverview','depotHallPainting','depotDoorwayPainting','depotGatePainting','depotBoundary','depotTerraceWings','depotAutumnCanopy','depotAutumnUnderstory'])assert.equal(depotLoads.get(key)?.priority,'foreground');
 assert.equal(depotLoads.get('depotCachePoster')?.priority,'background');
 assert(!depotLoads.has('depotWorkshop')&&!depotLoads.has('depotBoulevardPavers'),'The surveyed yard does not warm the superseded exterior');
 let playable=false;
 const entering=depotStream.prepareVisible().then(()=>{playable=true});
 for(const [key,job] of depotLoads)if(job.priority==='foreground'&&key!=='depotGatePainting')job.resolve();
 await tick();assert(!playable,'The moving gate must be uploaded before Play');
 depotLoads.get('depotGatePainting').resolve();await entering;
 for(const job of depotLoads.values())job.resolve();
 depotStream.request(true,'closed',true);
 assert.equal(depotLoads.get('depotYardkeeper')?.priority,'foreground','The resident is part of the first playable workshop frame');
 for(const job of depotLoads.values())job.resolve();
 await depotStream.prepareVisible();
 const camera={...m.yardPoint(610,606),width:600,height:360,scale:1};
 depotStream.request(true,undefined,true,{...camera,scale:2/m.yardUnit});
 assert(depotLoads.has('depotYardMedium'),'Intermediate zoom uses one 2× ground texture');
 assert(![...depotLoads.keys()].some(key=>key.startsWith('depotGroundTile-')||key.startsWith('depotWalk-')));
 for(const job of depotLoads.values())job.resolve();
 await depotStream.prepareVisible();
 depotStream.request(true,undefined,true,camera);
 const tiles=[...depotLoads.keys()].filter(key=>key.startsWith('depotGroundTile-'));
 assert(tiles.length>0&&tiles.length<=4,'A walking camera warms just its nearby detailed ground');
 for(const job of depotLoads.values())job.resolve();
 await depotStream.prepareVisible();
 depotStream.request(true,undefined,true,{...camera,...m.yardPoint(1150,268)});
 assert([...depotLoads.keys()].some(key=>key.startsWith('depotGroundTile-4-')),'Panning across the yard requests newly visible tiles immediately');
 for(const job of depotLoads.values())job.resolve();
 await depotStream.prepareVisible();
 const gateCamera={...camera,...m.yardPoint(610,920)};
 depotStream.request(true,undefined,true,gateCamera,true);
 assert.equal(depotLoads.get('depotBareYardPainting')?.priority,'foreground','Hide Foliage has a cleared overview while detail streams');
 assert([...depotLoads.keys()].some(key=>/^depotGroundTile-bare-\d-3$/.test(key)),'The editor streams the cleared ground at the gate');
 for(const job of depotLoads.values())job.resolve();
 await depotStream.prepareVisible();
 depotStream.request(true,undefined,true,gateCamera,false);
 assert([...depotLoads.keys()].some(key=>/^depotGroundTile-\d-3$/.test(key)),'Returning to Play restores the painted tiles at the same camera position');
 for(const job of depotLoads.values())job.resolve();
 await tick();depotStream.dispose();
 // A moved railway car keeps its walking artwork. Loading it at the former
 // siding as well would consume the phone texture budget and undo a saved edit.
 const wagon=w.layout.items.find(p=>p.assetId==='railworks-painted-incoming-4');
 assert(wagon);
 const moved={...wagon,x:start.x,y:start.y,rotation:25};
 const migrated={...w.layout,items:w.layout.items.map(p=>p===wagon?moved:p)};
 const focus=p=>({x:p.x-80,y:p.y-60,width:160,height:120,scale:1});
 const wanted=(p,layout)=>m.visibleWalkLandmarks(focus(p),layout,false).map(item=>item.key);
 assert(wanted(moved,migrated).includes('depotWalk-incoming-4'));
 assert(!wanted(wagon,migrated).includes('depotWalk-incoming-4'));
 assert(!wanted(moved,migrated).includes('depotWalk-engine-shed'));
 assert.deepEqual(m.visibleWalkLandmarks({...focus(moved),scale:.12},migrated,false),[]);
 const releases=[],loads=[],finish=new Map();
 const stream=new m.GameplayArtwork(s=>{const key=Object.keys(s)[0];loads.push(key);return new Promise((resolve,reject)=>finish.set(key,{resolve,reject}))},keys=>releases.push(...keys),new Set(['core']),100);
 const pending=stream.update({core:'/core',a:'/a'},0);const duplicate=stream.update({a:'/a'},10);assert.deepEqual(loads,['a']);finish.get('a').resolve();await Promise.all([pending,duplicate]);assert.equal(stream.stats().resident,1);
 await stream.update({},50);assert(!releases.length,'Short absences retain warmed art');await stream.update({},111);assert.deepEqual(releases,['a']);
 const old=stream.update({b:'/b'},200);await stream.update({},201);finish.get('b').resolve();await old;assert(releases.includes('b'),'A late completion cannot resurrect unwanted artwork');
 const changing=stream.update({c:'/c'},300);stream.clear();finish.get('c').resolve();await changing;assert(releases.includes('c'),'Hidden tabs release in-flight artwork when it completes');
 const failing=stream.update({d:'/d'},400);finish.get('d').reject(Error('offline'));await assert.rejects(failing,/offline/);await stream.update({d:'/d'},401);assert.equal(loads.filter(k=>k==='d').length,1,'Automatic retry backs off');
 const retry=stream.update({d:'/d'},402,true);finish.get('d').resolve();await retry;assert.equal(stream.stats().resident,1);
 const close=stream.update({e:'/e'},500);stream.dispose();stream.dispose();finish.get('e').resolve();await close;assert.equal(stream.stats().resident,0);assert(releases.includes('d'));assert(releases.includes('e'));
 console.log('PASS: current-wave prefetch, nearby animals, carried equipment, core-only movement startup, no run mutation, coalesced loads, grace-period eviction, failed-load retry, hidden-tab and late/disposed cleanup.');
}finally{fs.rmSync(temp,{recursive:true,force:true})}
