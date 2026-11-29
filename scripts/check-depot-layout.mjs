import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'reclamation-depot-layout-'));
try{
 const modules=['depot-layout','depot-rail-plan','depot-caches','depot-woodland','layout-views','world-layout','authored-world','imported-art','survival-engine','studio-play','patch-placement','loot-chest','chest-animation','wooden-loot-art','run-save','scene-travel'];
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
 const grove=layout.items.filter(p=>p.id.startsWith('world-plant-v1-factory-ridge-8-'));
 assert(grove.some(p=>p.assetId.includes('tree'))&&grove.some(p=>p.assetId.includes('slate')));
 assert(grove.every(p=>visibleIds.has(p.id)),'Every original plant/tree/rock in the eastern rail-apron grove survives');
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
 assert.equal(m.DEPOT_RAIL_STOPS.length,4,'The four terminal ends have buffers');
 assert(view.every(p=>!m.depotTrackClearance(p,m.depotLength(61))),'The sleeper bed stays clear of authored and generated planting');
 for(const w of m.DEPOT_WAGONS){
  assert(m.DEPOT_RAIL.some(path=>m.nearestRail(w.center,path).distance<.01));
  assert(m.worldBlocked(world,w.center.x,w.center.y,8),'The railcar collision follows its parked body');
 }
 for(const [sx,sy] of [[11201,-2913],[11156,-1199]]){
  const crossing=m.depotPoint(sx,sy);
  for(const fence of m.DEPOT_FENCE)assert(m.nearestRail(crossing,fence).distance>m.depotLength(85),'Freight can pass through the fence opening');
 }
 assert(!m.depotCoversPlacement({...clipped[0],id:'independent-owner-placement'}));
 const custom={...layout,terrainImage:{...layout.terrainImage,url:'/owner/independent-terrain.webp'}};
 assert.equal(m.depotLandscape(custom),custom.items);
 assert.deepEqual(m.depotPoint(600,600),{x:0,y:0});
 assert(distance(points.mainGate,m.depotPoint(9070,-1210))<.01);

 clearPath('Main gate road',m.DEPOT_PATHS.main);
 clearPath('Scrapyard track',m.DEPOT_PATHS.scrap);
 for(const [id,patrol] of Object.entries(m.DEPOT_PATROLS))clearPath(id,patrol,26);
 for(const id of ['mainGate','breach','workshopDoor','cabinetApproach','scanner','yardkeeper']){
  const p=points[id];assert(!m.worldBlocked(world,p.x,p.y,id==='yardkeeper'?45:19),id+' has clear feet');
 }
 assert(m.depotWorkshopReveal(points.workshopDoor)<.015&&m.depotWorkshopReveal(points.scanner)>.90,'The roof opens only beyond the physical sill');
 assert.equal(m.depotWorkshopReveal(points.chargingYard),0);
 route(world.player,points.mainGate);route(points.mainGate,points.scanner);
 route(points.breach,points.scanner);route(points.scanner,points.cabinetApproach);

 const shelter=m.patchRescueSite(world.layout).approach;
 route(points.cabinetApproach,points.westRoad);route(points.cabinetApproach,shelter);
 const lockedRoad=route(points.serviceHatch,points.westRoad),lockedShelter=route(points.serviceHatch,shelter);
 assert(m.worldBlocked(world,points.serviceGate.x,points.serviceGate.y,19));
 assert(!m.worldBlocked(world,points.serviceHatch.x,points.serviceHatch.y,19),'The open workshop service door has no indoor wicket');
 world.patchQuest.servoClaimed=true;
 assert(!m.worldBlocked(world,points.serviceGate.x,points.serviceGate.y,19));
 assert(!m.worldBlocked(world,points.serviceHatch.x,points.serviceHatch.y,19));
 clearPath('Unlocked shortcut to the village road',m.DEPOT_PATHS.service);
 route(points.cabinetApproach,points.westRoad);route(points.cabinetApproach,shelter);
 const unlockedRoad=route(points.serviceHatch,points.westRoad),unlockedShelter=route(points.serviceHatch,shelter);
 assert(unlockedRoad.length+45<lockedRoad.length,'The open outdoor gate shortens the walk from the workshop service door to the village road');
 assert(unlockedShelter.length<=lockedShelter.length+.01,'The service exit preserves a shortest route all the way to the shelter');
 for(const [closed,open] of [[lockedRoad,unlockedRoad],[lockedShelter,unlockedShelter]]){
  assert(near(closed.path,points.serviceGate)>110&&near(open.path,points.serviceGate)<110,'Pathfinding uses the open service gate and avoids the closed one');
 }
 world.patchQuest.servoClaimed=false;

 // Exercise actual latch positions, opening animation, inventory and the normal save/load path.
 const caches=m.layoutViews(world.layout).lootCamps.filter(p=>m.DEPOT_CACHES.some(c=>p.id===c.id));
 assert.equal(caches.length,2);
 const resources={pin(){},async prepare(){}};
 const inspect=(w,cache)=>{
  const latch=m.placementArtPoint(cache,...m.WOODEN_LOOT_LATCH),id=m.placedLootChestId(cache.id);
  Object.assign(w.player,latch);w.stationPanel=undefined;w.rareCacheMenuAt=undefined;
  assert(!m.worldBlocked(w,latch.x,latch.y,19));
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
  preservedEasternGrove:grove.length,coveredPlantings:clipped.length,newScenery:view.filter(p=>!originalIds.has(p.id)).length,
  westRoad:[lockedRoad,unlockedRoad].map(r=>Math.round(r.length)),shelter:[lockedShelter,unlockedShelter].map(r=>Math.round(r.length)),
 });
}finally{fs.rmSync(temp,{recursive:true,force:true})}
