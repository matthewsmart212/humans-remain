import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'reclamation-depot-layout-'));
try{
 const modules=['railworks-yard-fixtures','depot-layout','depot-space','railworks-survey','depot-rail-plan','depot-caches','depot-woodland','layout-views','world-layout','authored-world','imported-art','survival-engine','studio-play','patch-placement','loot-chest','chest-animation','wooden-loot-art','run-save','scene-travel','depot-shaft','scene-collision','world-scenes','play-interaction','outdoor-terrain','depot-access'];
 const outfile=path.join(temp,'model.cjs');
 await build({stdin:{contents:modules.map(name=>`export * from './src/${name}';`).join('\n'),resolveDir:process.cwd()},outfile,bundle:true,platform:'node',format:'cjs',logLevel:'error'});
 const m=createRequire(import.meta.url)(outfile);
 const snapshot=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json','utf8'));
 m.installImportedArt(snapshot.records);
 const layout=m.prepareAuthoredWorld(m.validateLayout(snapshot.layout).layout),original=JSON.stringify(layout);
 const world=m.createCampPlaySession(layout,undefined,'survival');
 const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
 const near=(points,p)=>Math.min(...points.map(q=>distance(q,p)));
 function clearPath(name,path,radius=19){
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],n=Math.ceil(distance(a,b)/10);
   for(let j=0;j<=n;j++){
    const x=a.x+(b.x-a.x)*j/n,y=a.y+(b.y-a.y)*j/n;
    assert(!m.worldBlocked(world,x,y,radius),`${name} blocked at ${x.toFixed(1)}, ${y.toFixed(1)}`);
   }
  }
 }
 function route(a,b){
  const path=m.pathTo(a,b,world,Infinity,21);
  assert(path.length>0,'The destination has a route through the actual world colliders');
  const length=path.reduce((total,p,i)=>total+distance(p,path[i-1]??a),0);
  return{path,length};
 }

 const points=m.DEPOT_POINTS,view=m.depotLandscape(layout);
 assert.deepEqual(m.visiblePlacements(layout),view);
 assert.equal(JSON.stringify(layout),original,'Composing depot scenery preserves the saved editor layout');
 const focused={...layout,items:layout.items.filter(p=>p.id.startsWith('smallholding-'))};
 assert(focused.items.length>0&&focused.worldPlantingVersion);
 assert.equal(m.depotLandscape(focused),focused.items,'A local area view never adds distant depot plants or caches');
 const originalIds=new Set(layout.items.map(p=>p.id)),visibleIds=new Set(view.map(p=>p.id));
 const clipped=layout.items.filter(p=>!visibleIds.has(p.id));
 assert(clipped.length>0&&clipped.every(p=>m.depotCoversPlacement(p)));
 assert.equal(new Set(view.map(p=>p.id)).size,view.length,'Every scenery and chest ID is unique');
 const retained=layout.items.filter(p=>!m.depotCoversPlacement(p));
 assert(retained.every(p=>visibleIds.has(p.id)),'Every placement outside the new clearing survives');
 assert.equal(layout.railworksVersion,4);
 assert.equal(layout.railworksFixturesVersion,1);
 assert.equal(m.validateLayout(layout).layout?.railworksFixturesVersion,1,'All factory fixtures survive save validation');
 const lamp=layout.items.find(p=>p.id.endsWith('service-lamp-574-165'));
 assert(lamp,'Upper service court lamp exists');
 const movedLamp={...lamp,...m.yardPoint(-450,600),scale:1.5,rotation:46,flipX:true};
 const relocated={...layout,items:layout.items.map(p=>p.id===lamp.id?movedLamp:p)};
 const expected=m.placementArtPoint(movedLamp,8.125/17,10.875/49);
 const lampView={x:expected.x-3,y:expected.y-3,width:6,height:6};
 const lamps=m.getYardFixtureLights(relocated,lampView);
 assert.equal(lamps.length,1,'The offsite moved lamp carries its light');
 assert(distance(lamps[0],expected)<.01&&lamps[0].radius===234,'Edited lamp lens and light radius follow the artwork');
 const afterRemoval={...relocated,items:relocated.items.filter(p=>p.id!==lamp.id)};
 assert(!m.getYardFixtureLights(m.placeYardFixtures(afterRemoval),lampView).length,'Removing a migrated lamp also removes its glow');

 // Probe narrow footprints with the live survivor radius and a removal control.
 // Coordinates in survey texels distinguish actual shoes, skids and bases
 // from upper artwork and walkable paving immediately beside the fixtures.
 const fixtureProbes={
  'west-workshop-stores':[[52,41],[39,51]], 'jib-service-tank':[[17,36],[40,47]],
  'stair-stores':[[23,47],[35,56]], 'engine-spares':[[24,20],[19,28]],
  'service-bollard':[[5,16],[7,10]], 'service-lamp':[[8,44],[8,37]],
 };
 const fixtures=layout.items.filter(p=>p.id.startsWith('railworks-service-'));
 assert.equal(fixtures.length,17);
 for(const p of fixtures){
  const kind=p.assetId.slice('railworks-service-'.length),a=m.placementGeometryAsset(p);
  const [foot,beside]=fixtureProbes[kind].map(([u,v])=>m.placementArtPoint(p,u*8/a.crop[2],v*8/a.crop[3]));
  const removed={...world,layout:{...layout,items:layout.items.filter(item=>item.id!==p.id)}};
  assert(p.solid&&a.solid&&m.worldBlocked(world,foot.x,foot.y,19),p.id+' blocks its painted floor contact');
  assert(!m.worldBlocked(removed,foot.x,foot.y,19),p.id+' alone supplies that contact');
  assert(!m.worldBlocked(world,beside.x,beside.y,19),p.id+' leaves the neighbouring floor open');
 }
 const ownerCollision={paths:[],lineWidth:.012};
 const ownerLamp={...movedLamp,solid:false,collision:ownerCollision};
 const ownerItems=afterRemoval.items.filter(p=>p.id!==fixtures[0].id).concat(ownerLamp);
 const ownerResult=m.placeYardFixtures({...layout,items:ownerItems});
 assert.deepEqual(ownerResult.items,ownerItems,'Reload preserves owner solids, collision, transforms and deletions');
 const firstFixtures=m.placeYardFixtures({...layout,railworksFixturesVersion:undefined,items:[ownerLamp]});
 assert.deepEqual(firstFixtures.items.find(p=>p.id===ownerLamp.id),ownerLamp,'Adding the other fixtures preserves an existing owner override');
 assert(!m.placementBodies(ownerLamp).length&&!m.placementBodies({...ownerLamp,solid:true}).length);
 const movedShoe=m.placementArtPoint(movedLamp,8/17,44/49);
 const movedWorld={...world,layout:relocated};
 assert(m.worldBlocked(movedWorld,movedShoe.x,movedShoe.y,19),'The shoe follows rotation, scale and flip');
 const originalShoe=m.placementArtPoint(lamp,8/17,44/49);
 assert(!m.worldBlocked(movedWorld,originalShoe.x,originalShoe.y,19),'Moving the lamp frees its old floor');
 for(const [u,v] of [[1074,142],[1275,143],[1262,170]]){
  const p=m.yardPoint(u,v);
  assert(!m.depotBlocked(p.x,p.y,19,true,false)&&m.worldBlocked(world,p.x,p.y,19),
   'Each upper-store case blocks its physical foot inside the fence');
 }
 for(const [u,v] of [[1075,151],[1275,153],[1263,183],[1164,184],[1164,159]]){
  const p=m.yardPoint(u,v);
  assert(!m.worldBlocked(world,p.x,p.y,19),'The store aisle beside the cases and gate stays walkable');
 }

 // Both curved wings stand on the lower courtyard. A straight line from the
 // stair to the perimeter would miss the masonry and block the paved east lot.
 for(const [u,v] of [[64,363],[120.75,329],[156,309.5],[260,296],[334.5,307],[373,315],
                       [1354,267],[1365.5,273.5],[1391.5,292.5],[1420,315.5],[1442.5,339.5]]){
  const p=m.yardPoint(u,v);
  assert(m.worldBlocked(world,p.x,p.y,19),'Restored wing blocks the survivor at '+u+','+v);
 }
 for(const [u,v] of [[152,299],[156,319],[201,287],[201,309],[390,316],
                       [1172,278],[1260,265],[1391,246],[1394,279],[1391,307]]){
  const p=m.yardPoint(u,v);
  assert(!m.worldBlocked(world,p.x,p.y,19),'Open pavement beside the wing at '+u+','+v);
 }

 for(const [name,from,to] of [
  ['Upper oil court',[641,187],[724,180]],['West stair stores',[480,337],[589,337]],
  ['Store gateway',[1121,184],[1192,184]],['Engine spares',[1330,406],[1402,406]],
  ['Grand stair treads',[446,323],[446,245]],['West wing foreground',[156,323],[350,326]],
  ['East service court',[1172,260],[1172,294]],['East wing foreground',[1341,286],[1424,346]],
  ['East wing rear approach',[1363,251],[1430,292]],
 ]){
  const a=m.yardPoint(...from),b=m.yardPoint(...to),path=m.pathTo(a,b,world,Infinity,19);
  assert(path.length>0,name+' has a navigation route around rigid feet');
  // The navigation route ends at a grid cell, so include the precise destination.
  clearPath(name,[a,...path,b]);
 }

 const boundary=m.DEPOT_OUTLINE;
 const area=Math.abs(boundary.reduce((sum,a,i)=>{const b=boundary[(i+1)%boundary.length];return sum+a.x*b.y-b.x*a.y},0))/2;
 assert(Math.abs(area/(6750052.5*m.depotLength(1)**2)-6)<.001,'The enclosed railworks has six times the original playable footprint');
 const edited=layout.items.filter(p=>p.id!=='railworks-control-room');
 assert(!m.prepareAuthoredWorld({...layout,items:edited}).items.some(p=>p.id==='railworks-control-room'),'Editor deletions survive reload');
 const origin=m.yardPoint(0,0);
 const oldItems=edited.map(item=>{
  if(!item.id.startsWith('railworks-'))return item;
  if(item.id==='railworks-points-cabin')return {...item,x:item.x+900,y:item.y-90};
  return {...item,...m.previousYardPoint((item.x-origin.x)/m.yardUnit,(item.y-origin.y)/m.yardUnit)};
 });
 const migrated=m.prepareAuthoredWorld({...layout,items:oldItems,railworksVersion:1});
 assert.equal(migrated.railworksVersion,4);
 assert(!migrated.items.some(item=>item.id==='railworks-control-room'));
 for(const id of ['railworks-engine-shed','railworks-incoming-1','railworks-points-cabin']){
  const expected=(id==='railworks-points-cabin'?oldItems:edited).find(p=>p.id===id);
  assert(distance(migrated.items.find(p=>p.id===id),expected)<.01,'Migrated railworks position '+id);
 }
 const previousProps=layout.items.filter(p=>!['railworks-upper-jib','railworks-terrace-pumps','railworks-hall-boilers','railworks-hall-stores','railworks-incoming-4'].includes(p.id)).map(p=>{
  if(p.id==='railworks-incoming-2')return {...p,x:p.x+84,rotation:12,scale:.8,assetId:'railworks-flatcar'};
  if(p.id==='railworks-incoming-3')return {...p,assetId:'railworks-shunter'};
  return p;
 });
 const upgraded=m.prepareAuthoredWorld({...layout,items:previousProps,railworksVersion:2});
 const customCar=previousProps.find(p=>p.id==='railworks-incoming-2');
 assert.deepEqual(upgraded.items.find(p=>p.id===customCar.id),{...customCar,assetId:'railworks-painted-incoming-2'});
 assert.equal(upgraded.items.find(p=>p.id==='railworks-incoming-3').assetId,'railworks-shunter');
 assert(!upgraded.items.some(p=>p.id==='railworks-incoming-4'));
 assert.equal(upgraded.items.filter(p=>p.id==='railworks-upper-jib').length,1);
 const v3=layout.items.filter(p=>p.id!=='railworks-hall-stack').map(p=>{
  if(p.id==='railworks-control-room')return {...p,assetId:'railworks-control-house',rotation:38,scale:.83,x:p.x+61};
  if(p.id==='railworks-parts-library')return {...p,assetId:'railworks-signal-house'};
  return p;
 });
 const continued=m.prepareAuthoredWorld({...layout,items:v3,railworksVersion:3});
 const editedSignalBox=v3.find(p=>p.id==='railworks-control-room');
 assert.deepEqual(continued.items.find(p=>p.id===editedSignalBox.id),{...editedSignalBox,assetId:'railworks-painted-control-room'});
 assert(!continued.items.some(p=>p.id==='railworks-hall-stack'),'Deleted scenery stays absent from its painted ground');
 assert.equal(continued.items.find(p=>p.id==='railworks-parts-library').assetId,'railworks-signal-house');
 // Inspect the same rail curves that drive the mesh, player map and ballast.
 // Diverging rails start on the stock line with the same direction of travel.
 for(const {toe,through,branch,reverse} of m.DEPOT_TURNOUTS){
  const p=branch[reverse?branch.length-1:0],q=branch[reverse?branch.length-2:1];
  assert(distance(toe,p)<.01&&m.nearestRail(p,through).distance<.01,'The switch toe is physically joined');
  const tangent=m.nearestRail({x:(p.x+q.x)/2,y:(p.y+q.y)/2},through);
  const dot=((q.x-p.x)*tangent.dx+(q.y-p.y)*tangent.dy)/distance(p,q);
  assert((reverse?-1:1)*dot>Math.cos(6*Math.PI/180),'The first track section leaves tangentially');
 }
 const oldTree={...clipped[0],id:'reclamation-approach-plant-11420--3930',assetId:'art_tree_rowan',...m.DEPOT_TURNOUTS[0].toe,solid:true};
 const savedWithTree={...layout,items:[...layout.items,oldTree]};
 assert(!m.depotLandscape(savedWithTree).some(v=>v.id===oldTree.id),'Old generated trees cannot reappear on a switch');
 assert(!m.depotCoversPlacement({...oldTree,id:'owner-custom-tree'}),'Player placements keep their edit precedence');
 assert.deepEqual(m.DEPOT_RAIL_STOPS.map(stop=>stop.foot),
  [m.DEPOT_RAIL[1].at(-1),m.DEPOT_RAIL[2][0],m.DEPOT_RAIL[0][0]],
  'The salvage, dispatch and southern main-line ends have buffers');
 for(const {foot} of m.DEPOT_RAIL_STOPS)assert(m.depotBlocked(foot.x,foot.y,8,true),'The buffer beam blocks the player');
 assert(view.filter(p=>/plant|woodland|forage/.test(p.id)).every(p=>!m.depotTrackClearance(p,m.depotLength(61))),'The sleeper bed stays clear of authored and generated planting');
 for(const w of m.DEPOT_WAGONS){
  assert(m.DEPOT_RAIL.some(path=>m.nearestRail(w.center,path).distance<.01));
  assert(m.worldBlocked(world,w.center.x,w.center.y,8),'The railcar collision follows its parked body');
 }
 const custom={...layout,terrainImage:{...layout.terrainImage,url:'/owner/independent-terrain.webp'}};
 assert.equal(m.depotLandscape(custom),custom.items);
 assert.deepEqual(m.depotPoint(600,600),{x:0,y:0});
 world.outdoorReady=new Set(m.OUTDOOR_TILES.map(t=>t.key));
 for(const [a,b] of [...m.TERRACES,m.FREIGHT_GATE.slice(0,2),m.DEPOT_MAIN_BARRIER]){
  const x=(a.x+b.x)/2,y=(a.y+b.y)/2;
  assert(m.worldBlocked(world,x,y,19),'The retaining walls and closed gates block the player');
 }
 for(const stair of m.STAIRS)clearPath('Northern staircase',m.yardLine([[stair.x,stair.y+8],[stair.x,stair.y-stair.depth-6]]));
 assert.equal(m.depotWorkshopReveal(points.chargingYard),0);
 for(const id of ['workshopDoor','cabinetApproach','scanner','yardkeeper']){
  const p=points[id];assert(!m.worldBlocked(world,p.x,p.y,id==='yardkeeper'?45:19),id+' has clear feet');
 }
 for(const p of [m.DEPOT_SHAFT_ENTRANCE,m.DEPOT_SHAFT_HATCH]){
  assert(!m.worldBlocked(world,p.x,p.y,19),'The hatch mouth is clear');
  assert(!m.worldBlocked(world,p.x,p.y+m.depotLength(72),19),'The return landing is clear');
 }
 clearPath('Northwest shaft approach',m.DEPOT_PATHS.shaft);
 route(points.westRoad,m.DEPOT_SHAFT_ENTRANCE);
 route(m.DEPOT_SHAFT_HATCH,m.DEPOT_GATE_CONTROL);
 Object.assign(world.player,{...m.DEPOT_GATE_CONTROL,y:m.DEPOT_GATE_CONTROL.y+m.depotLength(50)});
 let control=m.playInteraction(world);
 assert.equal(control?.target?.id,'depot-main');assert(control.perform());
 assert.equal(world.gateMotions['depot-main'].amount,0,'The heavy doors begin in the closed pose');
 assert(!m.depotMainGateOpen(world),'Releasing the latch does not clear collision before the doors move');
 m.stepDepotAccess(world,.1);
 assert(world.gateMotions['depot-main'].amount>0&&world.gateMotions['depot-main'].amount<1,'The doors have an intermediate animated pose');
 assert(!m.depotMainGateOpen(world),'A narrow initial opening remains blocked');
 for(let n=0;n<12;n++)m.stepDepotAccess(world,.1);
 assert(m.depotMainGateOpen(world));
 clearPath('Released main road',m.DEPOT_PATHS.main);
 Object.assign(world.player,points.mainGate);
 assert.notEqual(m.playInteraction(world)?.target?.id,'depot-main','The latch cannot be operated from outside');
 Object.assign(world.player,m.DEPOT_GATE_CONTROL);
 assert(m.playInteraction(world).perform());assert(!m.depotMainGateOpen(world));
 assert.equal(world.gateMotions['depot-main'].amount,1,'Closing starts from the open pose');
 m.stepDepotAccess(world,.1);
 assert(world.gateMotions['depot-main'].amount>0&&world.gateMotions['depot-main'].amount<1,'Closing also animates');
 for(let n=0;n<12;n++)m.stepDepotAccess(world,.1);
 assert.equal(world.gateMotions['depot-main'].amount,0);
 world.patchQuest.servoClaimed=true;
 assert(m.worldBlocked(world,points.mainGate.x,points.mainGate.y,19),'Claiming the servo cannot open the front gate');
 world.patchQuest.servoClaimed=false;
 const shaft=m.DEPOT_SHAFT_SCENE;
 // Follow the actual floor centreline, including the narrow end landings.
 const portalCenter=portal=>portal.area.reduce((p,[x,y])=>({x:p.x+x/portal.area.length,y:p.y+y/portal.area.length}),{x:0,y:0});
 const [westEnd,eastEnd]=shaft.portals.map(portalCenter);
 const originalShaftLength=Math.hypot(1410-155,257-885);
 assert(distance(westEnd,eastEnd)>=originalShaftLength*2.9,'The underground walk is at least three times its former length');
 for(let n=0;n<=300;n++){
  const t=n/300,x=westEnd.x+(eastEnd.x-westEnd.x)*t,y=westEnd.y+(eastEnd.y-westEnd.y)*t;
  assert(!m.sceneBlocked(shaft,x,y,19),'The entire extended escape shaft can be walked');
 }
 const travel=new m.SceneTravel(world,{pin(){},ready(){return true},async prepare(){}});
 const advance=(steps=30)=>{for(let n=0;n<steps;n++){m.stepDepotAccess(travel.current,.1);travel.tick(.1)}};
 const openHatch=id=>{
  const action=m.playInteraction(travel.current);
  assert.equal(action?.target?.id,id,'The nearby closed hatch has an explicit opening action');
  assert.equal(action.shortLabel,'OPEN');assert(action.perform());
  assert.equal(travel.current.gateMotions[id].amount,0,'Clicking Open begins at the closed lid pose');
  assert(!m.depotAccessReady(travel.current,id));
  const scene=travel.current.scene;
  advance(3);
  const amount=travel.current.gateMotions[id].amount;
  assert(amount>0&&amount<1,'The hatch lid visibly passes through a partial opening');
  assert.equal(travel.current.scene,scene,'A partially opened lid cannot trigger travel');
  assert.equal(m.playInteraction(travel.current)?.shortLabel,'OPENING');
  advance();
 };
 for(const [entry,id,exit,spawn] of [
  [m.DEPOT_SHAFT_ENTRANCE,'depot-hatch-outside',shaft.portals[1],m.DEPOT_SHAFT_HATCH],
  [m.DEPOT_SHAFT_HATCH,'depot-hatch-inside',shaft.portals[0],m.DEPOT_SHAFT_ENTRANCE],
 ]){
  // Exercise each direction from a fresh closed physical pair. Entering one
  // face and leaving the other must propagate their poses between maps.
  for(const hatch of ['depot-hatch-outside','depot-hatch-inside'])(travel.current.gateMotions??={})[hatch]={amount:0,target:0};
  Object.assign(travel.current.player,entry);advance();
  assert(!travel.current.scene,'Walking onto a closed surface hatch does not enter the shaft');
  openHatch(id);
  assert.equal(travel.current.scene?.id,shaft.id);
  assert(m.depotAccessReady(travel.current,id),'An opened surface cover is also open from below');
  assert.equal(travel.current.depotShaftRevision,2,'New shaft worlds record their extended geometry revision');
  advance();
  assert.equal(travel.current.scene?.id,shaft.id,'Arrival does not immediately send the survivor back up');
  const saved=m.encodeRun(travel);assert(saved&&m.decodeRun(saved).currentId===shaft.id,'Saving inside the shaft retains the scene');
  const legacy=JSON.parse(saved),legacyShaft=legacy.worlds.find(([id])=>id===shaft.id)[1];
  delete legacyShaft.depotShaftRevision;
  Object.assign(legacyShaft.player,{x:782.5,y:571});
  Object.assign(legacyShaft.layout.spawn,{x:782.5,y:571});
  const upgraded=m.decodeRun(JSON.stringify(legacy)),upgradedShaft=upgraded.worlds.find(([id])=>id===shaft.id)[1];
  assert.equal(upgradedShaft.depotShaftRevision,2,'Legacy shaft saves acquire the current revision');
  const extendedMidpoint={x:(westEnd.x+eastEnd.x)/2,y:(westEnd.y+eastEnd.y)/2};
  assert(distance(upgradedShaft.player,extendedMidpoint)<.01,'A legacy survivor halfway through remains halfway along the extended shaft');
  assert(distance(upgradedShaft.layout.spawn,extendedMidpoint)<.01,'Legacy saved spawn geometry moves with the corridor');
  assert(!m.sceneBlocked(shaft,upgradedShaft.player.x,upgradedShaft.player.y,19),'The migrated survivor stands on the new walkway');
  const reloaded=m.decodeRun(JSON.stringify({...legacy,...upgraded},m.runSaveValue)).worlds.find(([id])=>id===shaft.id)[1];
  assert(distance(reloaded.player,upgradedShaft.player)<.01,'Loading an upgraded save again does not extend its coordinates twice');
  Object.assign(travel.current.player,portalCenter(exit));advance();
  assert.equal(travel.current.scene?.id,shaft.id,'A closed hatch also blocks travel from below');
  openHatch(exit.accessMotionId);
  assert(!travel.current.scene,'Both ends return to the outdoor world after the lid opens');
  assert(m.depotAccessReady(travel.current,exit.accessMotionId),'Opening from below leaves the same surface cover open');
  assert(distance(travel.current.player,{...spawn,y:spawn.y+m.depotLength(72)})<1,'The correct exterior landing is used');
  advance();assert(!travel.current.scene,'The return landing prevents an immediate trip back down');
 }
 Object.assign(world.player,m.DEPOT_GATE_CONTROL);assert(m.playInteraction(world).perform());
 for(let n=0;n<12;n++)m.stepDepotAccess(world,.1);
 const persisted=m.decodeRun(m.encodeRun(travel)).worlds.find(([id])=>id==='camp')[1];
 assert(m.depotMainGateOpen(persisted),'The interior gate release survives saving');
 for(const id of ['depot-hatch-outside','depot-hatch-inside'])assert(m.depotAccessReady(persisted,id),'Opened surface hatches retain their state when saving');

 // Exercise actual latch positions, opening animation, inventory and the normal save/load path.
 const caches=m.layoutViews(world.layout).lootCamps.filter(p=>m.DEPOT_CACHES.some(c=>p.id===c.id));
 assert.equal(caches.length,2);
 const resources={pin(){},async prepare(){}};
 const inspect=(w,cache)=>{
  const latch=m.placementArtPoint(cache,...m.WOODEN_LOOT_LATCH),id=m.placedLootChestId(cache.id);
  Object.assign(w.player,latch);w.stationPanel=undefined;w.rareCacheMenuAt=undefined;
  assert(!m.worldBlocked(w,latch.x,latch.y,19),JSON.stringify({cache:cache.id,latch}));
  assert.equal(m.nearbyLootChest(w)?.id,id);
  assert(m.openLootChest(w,id));w.tick+=90;m.stepLootChest(w);
  assert.equal(w.stationPanel,'rare-cache');return id;
 };
 for(const cache of caches){
  const id=inspect(world,cache);
  const expected=m.lootChestRewards(id).reduce((sum,row)=>sum+row.amount,0);
  assert.equal(m.lootChestRemaining(world,id),expected);
  assert.equal(m.takeAllLootChestRewards(world),expected);
  assert.equal(m.takeAllLootChestRewards(world),0);
 }
 const save=m.encodeRun(new m.SceneTravel(world,resources));assert(save);
 const restored=m.decodeRun(save).worlds.find(([id])=>id==='camp')[1];
 for(const cache of caches){
  const id=inspect(restored,cache);
  assert.equal(m.lootChestRemaining(restored,id),0);
  assert.equal(m.takeAllLootChestRewards(restored),0,'A previously scavenged cache stays empty after reloading');
 }
 console.log('Depot geometry and loot passed.',{
  preservedPlacements:retained.length,coveredPlantings:clipped.length,newScenery:view.filter(p=>!originalIds.has(p.id)).length,
  shaftTravel:true,sealedPerimeter:true,persistentGate:true,
 });
}finally{fs.rmSync(temp,{recursive:true,force:true})}
