// Production checks for the blueprint: connectivity, planned crossings,
// adjoining ground, fixed camp scale, and the playable depot inside its wider district.
import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {createRequire} from 'node:module';import {build} from 'esbuild';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'check-world-plan-'));
try{
 await build({stdin:{contents:"export * from './src/world-master-plan';export * from './src/world-plan-geometry';export * from './src/outdoor-terrain';export * from './src/east-approach';export * from './src/terrain-art';export {WORLD_GROUND_OVERLAP} from './src/world-ground';export {DEPOT_POINTS,DEPOT_OUTLINE,DEPOT_RAIL} from './src/depot-layout';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:path.join(temp,'plan.cjs')});
 const p=createRequire(import.meta.url)(path.join(temp,'plan.cjs'));
 assert.deepEqual(p.validateWorldPlan(),[],'Invalid world geography');
 const reachable=p.connectedPlanNodes();for(const d of p.WORLD_PLAN_DISTRICTS)assert.ok(reachable.has(d.node),d.name+' cannot be reached from camp');
 const bridges=p.riverRouteCrossings();assert.equal(bridges.length,6);assert.ok(bridges.every(b=>b.bridge),'A road crosses water without a reserved bridge');
 for(const area of p.WORLD_PLAN_QUIET)assert.ok(area.polygon.every(v=>p.insideRect(v,p.WORLD_PLAN_BOUNDS)),area.id+' leaves the planned world');
 for(const r of [...p.WORLD_PLAN_RIVERS,...p.WORLD_PLAN_RAIL])assert.ok(r.points.every(v=>p.insideRect(v,p.WORLD_PLAN_BOUNDS)),r.id+' leaves the planned world');
 for(const d of p.WORLD_PLAN_DISTRICTS)assert.ok(d.outline.every(v=>p.insideRect(v,p.WORLD_PLAN_BOUNDS)),d.id+' leaves the planned world');
 const rectangles=new Map([['original-camp',{x:0,y:0,width:p.HOME_TERRAIN.fullSize,height:p.HOME_TERRAIN.fullSize}]]);
 const overlap=(a,b)=>({width:Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x),height:Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y)});
 for(const batch of p.WORLD_PLAN_BATCHES){
  assert.ok(p.insideRect([batch.bounds.x,batch.bounds.y],p.WORLD_PLAN_BOUNDS)&&p.insideRect([batch.bounds.x+batch.bounds.width,batch.bounds.y+batch.bounds.height],p.WORLD_PLAN_BOUNDS));
  for(const id of batch.joins){const neighbour=rectangles.get(id);assert.ok(neighbour,batch.id+' depends on unavailable neighbour '+id);const contact=overlap(batch.bounds,neighbour);assert.ok(contact.width>0&&contact.height>0,batch.id+' does not overlap '+id)}
  rectangles.set(batch.id,batch.bounds);
 }
 const a1=p.WORLD_PLAN_BATCHES[0];assert.equal(overlap(a1.bounds,rectangles.get('original-camp')).height,388);
 assert.deepEqual(new Set(p.patchRouteContacts(a1.bounds).map(c=>c.side)),new Set(['north','west']),'The southwest batch lost a required route contact');
 assert.equal(p.patchRouteContacts(p.WORLD_PLAN_BATCHES.find(b=>b.id==='A4').bounds).length,0,'The reserved western woodland patch must stay road-free');
 // The shipped grid replaced the directional sector paintings and now spans the full plan.
 const tiles=new Map(p.OUTDOOR_SOURCE_TILES.map(tile=>[tile.key,tile]));
 assert.equal(tiles.size,16*16);assert.deepEqual(p.OUTDOOR_SOURCE_BOUNDS,p.WORLD_PLAN_BOUNDS);
 for(const tile of tiles.values()){
  assert(p.insideRect([tile.x,tile.y],p.WORLD_PLAN_BOUNDS)&&p.insideRect([tile.x+tile.width,tile.y+tile.height],p.WORLD_PLAN_BOUNDS),'Ground tile extends outside the blueprint');
  if(tile.x>p.WORLD_PLAN_BOUNDS.x)assert.equal(overlap(tile,tiles.get(tile.westKey)).width,p.WORLD_GROUND_OVERLAP,'East/west tiles overlap at their painted seam');
  if(tile.y>p.WORLD_PLAN_BOUNDS.y)assert.equal(overlap(tile,tiles.get(tile.northBlendKey)).height,p.WORLD_GROUND_OVERLAP,'North/south tiles overlap at their painted seam');
 }
 for(const batch of p.WORLD_PLAN_BATCHES.filter(b=>b.status==='built')){const [x,y]=p.sourcePointToWorld([batch.bounds.x+batch.bounds.width/2,batch.bounds.y+batch.bounds.height/2],p.EAST_TERRAIN_SCALE);assert(p.OUTDOOR_FOOTPRINT.contains(x,y),batch.id+' is marked built outside playable ground')}
 const [hx,hy]=p.sourcePointToWorld(p.WORLD_PLAN_CAMP,p.EAST_TERRAIN_SCALE);
 assert.ok(Math.abs(hx-1718.1675873489273)<1e-8&&Math.abs(hy-1573.5124773329626)<1e-8,'Saved hearth anchor changed');
 assert.ok(p.OUTDOOR_FOOTPRINT.contains(hx,hy));
 for(const d of p.WORLD_PLAN_DISTRICTS){const [x,y]=p.sourcePointToWorld(d.centre,p.EAST_TERRAIN_SCALE);assert(p.OUTDOOR_FOOTPRINT.contains(x,y),d.name+' needs installed ground independently of its building plans')}
 const factory=p.WORLD_PLAN_DISTRICTS.find(d=>d.id==='factory');
 assert.equal(factory.status,'planned','The open depot is only part of the wider factory district');
 assert.equal(p.districtStatusLabel(factory),'Depot and east siding open');
 for(const point of [...p.DEPOT_OUTLINE,...p.DEPOT_RAIL.flat(),p.DEPOT_POINTS.workshopDoor,p.DEPOT_POINTS.breach])assert(p.OUTDOOR_FOOTPRINT.contains(point.x,point.y),'Depot, routes and rail must be on installed ground');
 const railPoints=id=>p.WORLD_PLAN_RAIL.find(rail=>rail.id===id).points.map(point=>p.sourcePointToWorld(point,p.EAST_TERRAIN_SCALE));
 const plannedMain=railPoints('main-rail'),plannedSiding=railPoints('factory-siding');
 // Master-plan pins reserve the district-scale corridors. The built curves use
 // tangent turnouts between those pins, so an angled survey bend is never a joint.
 const closeTo=(p,q,r=1)=>Math.hypot(p.x-q[0],p.y-q[1])<r;
 const [main,,storage,factorySiding]=p.DEPOT_RAIL;
 assert(closeTo(main[0],plannedMain[2])&&closeTo(main.at(-1),plannedMain[5]),'Main line bridges its surveyed northern and southern limits');
 assert(plannedMain.slice(3,5).every(pin=>main.some(v=>closeTo(v,pin,170*p.EAST_TERRAIN_SCALE))),'Main stays in the reserved rail corridor');
 assert(closeTo(factorySiding.at(-1),plannedSiding.at(-1))&&factorySiding.some(v=>closeTo(v,plannedSiding[1])),'Factory track meets the surveyed motor-pool stop');
 assert(storage.some(v=>Math.hypot(v.x-factorySiding[0].x,v.y-factorySiding[0].y)<1),'Factory track has a connected switch to the yard lead');
 assert(!p.DEPOT_RAIL.some(track=>closeTo(track.at(-1),railPoints('scrap-siding').at(-1))),'The southern scrap siding remains planned');
 const published=JSON.parse(fs.readFileSync('public/planning/world-plan.json','utf8')),publishedFactory=published.districts.find(d=>d.id==='factory');
 assert.equal(publishedFactory.purpose,factory.purpose);
 assert.equal(publishedFactory.statusLabel,p.districtStatusLabel(factory));
 assert(fs.readFileSync('public/world-plan.html','utf8').includes(p.districtStatusLabel(factory)),'The generated district list names the open depot');
 const output={districtsConnected:p.WORLD_PLAN_DISTRICTS.length,reservedCrossings:bridges.length,roadFreeAreas:p.WORLD_PLAN_QUIET.length,adjoiningBatches:p.WORLD_PLAN_BATCHES.length,completedBatches:p.WORLD_PLAN_BATCHES.filter(b=>b.status==='built').map(b=>b.id),campAnchorUnchanged:true,runtimeSourceBounds:p.OUTDOOR_SOURCE_BOUNDS,groundTiles:tiles.size,depotAndEastSidingOpen:true,widerFactoryStatus:factory.status};
 fs.mkdirSync('docs/qa/world-master-plan',{recursive:true});fs.writeFileSync('docs/qa/world-master-plan/checks.json',JSON.stringify(output,null,2)+'\n');console.log(JSON.stringify(output));
}finally{fs.rmSync(temp,{recursive:true,force:true})}
