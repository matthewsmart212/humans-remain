import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'reclamation-yard-collision-'));
try {
 const modules=['depot-space','depot-access','robot-yard-rooms','depot-layout','yard-shell-collision','authored-world','world-layout','imported-art','survival-engine','studio-play','robot-yard-fixtures','run-save','scene-travel','world-scenes','robot-yard-track','robot-yard-ground','yard-residents','outdoor-terrain','camp-collision'];
 const outfile=path.join(temp,'model.cjs');
 await build({stdin:{contents:modules.map(name=>`export * from './src/${name}';`).join('\n'),resolveDir:process.cwd()},outfile,bundle:true,platform:'node',format:'cjs',logLevel:'error'});
 const m=createRequire(import.meta.url)(outfile);
 const snapshot=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json','utf8'));
 m.installImportedArt(snapshot.records);
 const layout=m.prepareAuthoredWorld(m.validateLayout(snapshot.layout).layout);
 const world=m.createCampPlaySession(layout,undefined,'survival');
 assert.equal(layout.railworksVersion,5);
 const oldGateSave={...world,gateMotions:{'depot-main':{target:1,amount:1}}};
 const point=([u,v])=>m.yardPoint(u,v);
 function checkWall(uv,label){
  const {x,y}=point(uv);
  assert(m.yardShellBlocked(x,y,19),label+' missing shell at '+uv);
  for(const w of [world,oldGateSave])assert(m.worldBlocked(w,x,y,19),label+' at '+uv);
 }
 function walkLine(a,b,label,radius=19){
  const length=Math.hypot(a.x-b.x,a.y-b.y),n=Math.max(1,Math.ceil(length/8));
  assert(!m.depotCrossed(a.x,a.y,b.x,b.y,radius,world),label+' swept through a wall or fixture');
  for(let i=0;i<=n;i++){
   const x=a.x+(b.x-a.x)*i/n,y=a.y+(b.y-a.y)*i/n;
   assert(!m.worldBlocked(world,x,y,radius),label+' blocked at survey '+[(x-point([0,0]).x)/m.yardUnit,(y-point([0,0]).y)/m.yardUnit].map(Math.round));
  }
 }
 function navigate(start,target,label){
  const path=m.pathTo(start,target,world,Infinity,19);
  assert(path.length,label+' is reachable');
  for(const [i,p] of path.entries())walkLine(i?path[i-1]:start,p,label);
  walkLine(path.at(-1),target,label);
 }
 // The gate is released from the yard side only. The same state controls
 // the visible opening, actual body movement and cached navigation cells.
 const outsideGate=point([716,1040]),insideGate=point([716,906]);
 const traveller={...world,player:{...world.player},gateMotions:{}};
 const step=(ticks,peers=[])=>{
  for(let t=0;t<ticks;t++)m.stepDepotAccess(traveller,m.STEP,peers);
 };
 const walkTo=(p)=>Object.assign(traveller.player,p);
 for(const [id,west,east,approach,exit] of [
  ['depot-main',[624,1007],[808,1007],insideGate,outsideGate],
  ['depot-rail',[1300,960],[1383,928],point([1342,853]),point([1342,1005])],
 ]){
  const a=point(west),b=point(east);
  const sill={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
  for(let k=0;k<=40;k++)assert(m.worldBlocked(traveller,a.x+(b.x-a.x)*k/40,a.y+(b.y-a.y)*k/40,19),id+' spans the whole aperture');
  assert(m.depotCrossed(approach.x,approach.y,exit.x,exit.y,19,traveller),id+' stops a swept crossing');
  assert(!m.pathTo(exit,approach,traveller,800,19).length,id+' blocks navigation');
  walkTo(exit);
  for(let t=0;t<80;t++){
   step(1);
   m.movePlayer(traveller,{x:0,y:-1},true);
  }
  assert(traveller.player.y>sill.y&&m.depotAccessAmount(traveller,id)===0,id+' rejects an outside sprint');
  assert(!m.openDepotAccess(traveller,id),'The hatch action cannot release a perimeter gate');
  walkTo(approach);step(14);
  assert(m.depotAccessAmount(traveller,id)>0&&m.worldBlocked(traveller,sill.x,sill.y,19),id+' remains solid while opening');
  step(35);
  assert.equal(m.depotAccessAmount(traveller,id),1);
  assert(!m.depotCrossed(approach.x,approach.y,exit.x,exit.y,19,traveller),id+' clears the actual crossing');
  assert(m.pathTo(approach,exit,traveller,800,19).length,id+' clears previously blocked navigation');
  walkTo(sill);step(100);
  assert(!m.worldBlocked(traveller,sill.x,sill.y,19),id+' waits for the survivor on its sill');
  walkTo(exit);step(66,[{...sill,sceneId:'camp'}]);
  assert.equal(m.depotAccessAmount(traveller,id),1,id+' waits for the last party member');
  step(25);
  assert(m.depotAccessAmount(traveller,id)>0&&m.depotAccessAmount(traveller,id)<1,id+' closes after passage');
  step(50);
  assert.equal(m.depotAccessAmount(traveller,id),0);
  assert(!m.pathTo(exit,approach,traveller,800,19).length,id+' re-blocks cached navigation');
 }
 walkTo(outsideGate);
 step(60,[{...insideGate,sceneId:'ore-foundry'}]);
 assert.equal(m.depotAccessAmount(traveller,'depot-main'),0);
 step(60,[{...insideGate,sceneId:'camp'}]);
 assert(m.depotMainGateOpen(traveller),'An inside co-op player can let the party through');
 world.gateMotions=traveller.gateMotions;
 // Walk straight along the road and each stair to catch a blocked flight
 // even if pathfinding could still reach the target via another staircase.
 const routes=[
  ['Open south gate',[[716,1040],[716,900]]],
  ['Main road',[[716,900],[725,825],[747,684]]],
  ['West apron',[[125,734],[388,734],[510,755]]],
  ['Inside hatch to west stairs',[[139,660],[288,766],[410,682]]],
  ['Central lower staircase',[[747,684],[747,510]]],
  ['Upper staircase',[[759,387],[759,245]]],
  ['West staircase',[[410,510],[410,682]]],
 ];
 for(const [name,uv] of routes){
  const points=uv.map(point);
  for(let i=1;i<points.length;i++)walkLine(points[i-1],points[i],name);
  navigate(points[0],points.at(-1),name+' navigation');
 }
 for(const u of [650,716,780])walkLine(point([u,1020]),point([u,914]),'Full width of retracted steel gate');
 navigate(outsideGate,point([410,510]),'Gate to west landing');
 navigate(outsideGate,point([905,492]),'Gate to foundry apron');
 navigate(outsideGate,point([1340,735]),'Gate to loading apron');
 for(const [name,uv] of [
  ['Steel gate pillars',[[613,963],[820,963]]],
  ['Perimeter',[[14,567],[99,291],[399,65],[764,46],[1374,243],[1515,639],[1412,856],[1282,913],[1400,873],[426,958]]],
  ['Lower retaining walls',[[174,561],[518,576],[920,570],[1335,568],[1457,550]]],
  ['Upper retaining walls',[[352,292],[605,304],[992,295],[1204,293],[1325,284]]],
  ['Stair cheeks',[[321,610],[484,606],[668,610],[822,570],[689,328],[827,326]]],
 ])for(const sample of uv)checkWall(sample,name);
 // The wagon rolls east from the crane through a gap in the outer wall.
 assert.equal(m.robotYardRails.length,1);
 const line=m.robotYardRails[0],mainRoad=point([725,825]);
 const wagon=m.robotYardFixtures.find(f=>f.id==='rail-wagon').bounds;
 assert(line[0].x<=wagon.x&&line[0].x>=point([950,825]).x,'Track starts beneath the crane');
 assert(line.some(p=>Math.abs(p.x-(wagon.x+wagon.width/2))<4*m.yardUnit&&
  p.y>wagon.y+wagon.height*.8&&p.y<wagon.y+wagon.height),'Track meets the wagon wheels');
 assert(!m.yardShellContains(line.at(-1).x,line.at(-1).y),'Track continues beyond the wall');
 for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i];
  assert(m.OUTDOOR_FOOTPRINT.contains(b.x,b.y),'Every rail point lies on registered terrain');
  assert(b.x>a.x&&Math.hypot(b.x-a.x,b.y-a.y)<9*m.yardUnit,'Track is continuous and eastbound');
  assert(!m.yardShellCrossed(a.x,a.y,b.x,b.y,m.yardRailGauge*.5*m.yardUnit),'Rails clear the masonry');
 }
 const railView={...point([900,745]),width:1100*m.yardUnit,height:420*m.yardUnit,scale:1};
 assert(m.yardTrackVisible(railView),'Loading yard requests its railway');
 assert(!m.yardTrackVisible({...railView,...point([80,690]),width:755*m.yardUnit}),'West apron and main road are rail-free');
 const meshes=[];
 m.drawRobotYardGround({drawDepotMaterial:(_image,mesh)=>meshes.push(mesh)},{robotYardRails:{}},railView);
 assert(meshes.length>0,'Railway draws at walking zoom');
 for(const mesh of meshes)for(const [i,vertex] of mesh.positions.entries()){
  assert(m.OUTDOOR_FOOTPRINT.contains(vertex.x,vertex.y),'Ballast stays on painted ground');
  if(Math.hypot(vertex.x-point([1345,913]).x,vertex.y-point([1345,913]).y)<65*m.yardUnit)
   assert(mesh.alpha[i]>.95,'The rail bed remains visible through the opening');
 }

 const canopy=point([768,0]),inner=point([780,80]),outside=point([760,-40]);
 assert(!m.yardShellContains(canopy.x,canopy.y));
 assert(m.yardShellOverlapsRect(outside.x,outside.y,inner.x,inner.y));
 assert(!m.yardShellOverlapsRect(outside.x-1,outside.y-1,outside.x+1,outside.y+1));
 const fixture=id=>{
  const found=m.robotYardFixtures.find(f=>f.id===id);
  assert(found,'Authored yard fixture exists: '+id);
  return found;
 };
 // Survey these contact points on the actual sprite, so the same probe stays
 // on the painted masonry, machine or floor at any world-space size.
 const artPoint=(id,u,v)=>{
  const b=fixture(id).bounds;
  return {x:b.x+u*b.width,y:b.y+v*b.height};
 };
 for(const id of ['dispatch-office','restoration-hall','ore-foundry','loading-jib','flywheel-press']){
  const {depth,footprints}=fixture(id);
  assert(footprints.some(foot=>depth>=foot.y-foot.hh&&depth<=foot.y+foot.hh),
   id+' sorts the survivor at its painted foundation');
 }
 const covered=artPoint('mechanical-bay',.21,.86);
 for(const [id,u,v] of [
  ['dispatch-office',.52,.84],['restoration-hall',.52,.64],
  ['mechanical-bay',.58,.67],['calibration-annex',.87,.84],['ore-foundry',.29,.90],
  ['ore-foundry',.82,.81],['ingot-incline',.59,.55],['flywheel-press',.31,.91],
  ['loading-jib',.77,.89],['rail-buffer',.5,.80],['rail-wagon',.5,.60],['east-freight',.50,.81],
 ]){
  const p=artPoint(id,u,v);
  assert(fixture(id).footprints.some(c=>m.hitCollider(c,p.x,p.y,0)),id+' has a painted ground contact');
  assert(m.worldBlocked(world,p.x,p.y,19),id+' blocks the player at its ground contact');
 }
 assert(!m.robotYardFixtures.some(f=>f.id==='west-freight'),'No crates under the scanner');
 assert.equal(m.watchPosts.length,2);
 for(const {u,v} of m.watchPosts){
  const tower=point([u,v-10]),behind=point([u,v-36]),front=point([u,v+15]);
  assert(m.worldBlocked(world,tower.x,tower.y,19),'The scanner foundation blocks the player');
  assert(m.robotYardCrossed(behind.x,behind.y,front.x,front.y,19),'A sprint cannot pass through the tower');
  walkLine(point([u-40,v-36]),point([u+40,v-36]),'Clear behind the scanner');
  walkLine(point([u-40,v+15]),point([u+40,v+15]),'Clear in front of the scanner');
 }
 walkLine(point([190,830]),point([255,830]),'Former southwest footings removed');
 walkLine(point([949,890]),point([949,916]),'Former railway lookout is clear');
 // Approach each open bay from its apron and walk around the production
 // machinery. A single bounding box for a whole sprite would seal these paths.
 for(const [label,pins] of [
  ['Calibration bay',[[1126,250],[1126,214]]],
  ['Salvage bay',[[440,501],[440,449]]],
  ['Furnace doorway',[[942,512],[942,448]]],
  ['Mine approach',[[1120,521],[1350,521]]],
  ['Press and wagon lane',[[806,800],[1017,795],[1017,747],[1075,747]]],
  ['Under the crane boom',[[1075,747],[1120,722],[1280,722]]],
 ]){
  for(let i=1;i<pins.length;i++)walkLine(point(pins[i-1]),point(pins[i]),label);
 }
 const craneWest=point([1110,768]),craneEast=point([1295,768]);
 assert(m.robotYardCrossed(craneWest.x,craneWest.y,craneEast.x,craneEast.y,19),'Swept movement hits the jib footing');
 navigate(craneWest,craneEast,'Navigation detours around the jib footing');
 assert(m.robotYardBlocked(covered.x,covered.y,19)&&!m.yardShellBlocked(covered.x,covered.y,19));
 const resources={pin(){},ready:()=>true,prepare:async()=>{}};
 // Walk onto each painted sill, save while indoors, then head straight back
 // to the exit. A newly restored character can reach it during the cooldown.
 const yardDoors=m.scenePortals(world).filter(p=>p.id.startsWith('door:robot-yard-'));
 assert.equal(yardDoors.length,2);
 const oldOrigin=m.previousTerracePoint(0,0),origin=point([0,0]);
 assert(Math.hypot(oldOrigin.x-origin.x,oldOrigin.y-origin.y)>m.yardUnit*1024);
 const prior=p=>({...p,x:p.x-origin.x+oldOrigin.x,y:p.y-origin.y+oldOrigin.y});
 const sameSpot=(actual,expected,label)=>assert(Math.hypot(actual.x-expected.x,actual.y-expected.y)<.001,label);
 const campIn=save=>save.worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
 const customLayout={...layout,terrainImage:{url:'/custom-map.webp',width:1536,height:1024}};
 assert(!m.scenePortals({...world,layout:customLayout}).some(p=>p.id.startsWith('door:robot-yard-')));
 const centre=portal=>portal.area.reduce((p,[x,y])=>({x:p.x+x/portal.area.length,y:p.y+y/portal.area.length}),{x:0,y:0});
 function walkThrough(travel,portal,destination){
  const target=centre(portal);
  let walked=0;
  for(let n=0;n<150;n++){
   const w=travel.current, dx=target.x-w.player.x,dy=target.y-w.player.y,d=Math.hypot(dx,dy);
   if(!travel.busy&&m.sceneId(w)!==destination&&d>3){
    const {x,y}=w.player;
    m.movePlayer(w,{x:dx/d,y:dy/d});
    walked+=Math.hypot(w.player.x-x,w.player.y-y);
    assert(!m.worldBlocked(w,w.player.x,w.player.y,19),portal.id+' clear footing');
   }
   travel.tick(m.STEP);
   if(!travel.busy&&m.sceneId(travel.current)===destination){
    assert(walked>0,portal.id+' requires walking onto the sill');
    return;
   }
  }
  assert.fail('Cannot walk through '+portal.id+' to '+destination);
 }
 const roomSolids={
  'robot-yard-restoration-hall':[327,523],
  'robot-yard-dispatch-office':[756,466],
 };
 assert.deepEqual(yardDoors.map(door=>door.destination.sceneId).sort(),Object.keys(roomSolids).sort());
 for(const door of yardDoors){
  navigate(outsideGate,door.returnSpawn,door.id+' approach from the south gate');
  walkLine(door.returnSpawn,centre(door),door.id+' exterior threshold');
  const camp=m.createCampPlaySession(layout,undefined,'survival');
  Object.assign(camp.player,door.returnSpawn);
  const travel=new m.SceneTravel(camp,resources),id=door.destination.sceneId;
  walkThrough(travel,door,id);
  const inside=travel.current,workingHall=id===m.RESTORATION_HALL_ID;
  const scale=workingHall?m.hallScale:inside.scene.width/1536,[u,v]=roomSolids[id];
  assert(!m.worldBlocked(inside,inside.player.x,inside.player.y,19),id+' arrival floor');
  assert(m.worldBlocked(inside,u*scale,v*scale,19),id+' equipment footprint');
  if(workingHall){
   assert.equal(inside.scene.width,1586*scale);
   assert.equal(inside.scene.height,992*scale);
   const solid=(u,v)=>m.worldBlocked(inside,u*scale,v*scale,19);
   const lane=(label,points)=>{
    for(let i=1;i<points.length;i++){
     const [x,y]=points[i-1],[a,b]=points[i],steps=Math.ceil(Math.hypot(a-x,b-y));
     for(let j=0;j<=steps;j++){
      const u=x+(a-x)*j/steps,v=y+(b-y)*j/steps;
      assert(!solid(u,v),label+' is blocked at '+[u,v].map(Math.round));
     }
    }
   };
   lane('Entrance and W-6 approach',[[788,940],[788,811],[821,648],[793,454]]);
   lane('Operating table and test course perimeter',[[291,781],[342,636],[450,524],[1010,531],[1080,589],[1134,762],[1477,772]]);
   lane('West stairs and crane galleries',[[699,556],[550,518],[550,453],[593,351],[574,345],[570,339],[531,295],[111,295],[145,204],[548,204]]);
   lane('East stairs and observation booth',[[884,556],[1035,518],[1035,453],[990,351],[1014,345],[1018,339],[1060,295],[1480,295],[1448,219],[1436,204],[1364,204]]);
   for(const [u,v] of [[783,419],[215,611],[1330,591],[405,323],[1211,325],[537,391],[1048,391],[256,240],[893,877]]){
    assert(solid(u,v),'Solid hall machinery, doors and gallery edges at '+[u,v]);
   }
   assert.equal(m.yardResidentsForWorld(inside)[0].id,'hall-machinist');
   for(let t=0;t<480;t++){inside.tick++;m.stepYardResidents(inside)}
   assert(inside.yardResidents[0].walkDistance>0,'Hall machinist leaves the first workbench');
  }
  // Save away from the arrival spawn so a forced respawn cannot masquerade
  // as successful position restoration.
  const startY=inside.player.y;
  for(let i=0;i<8;i++)m.movePlayer(inside,{x:0,y:-1});
  assert(inside.player.y<startY-20,id+' can walk into the room');
  const encoded=m.encodeRun(travel);
  const snapshot=m.decodeRun(encoded);
  const legacy=JSON.parse(encoded),outside=campIn(legacy);
  delete outside.layout.yardLocationVersion;
  outside.player=prior(outside.player);
  legacy.route[0].spawn=prior(legacy.route[0].spawn);
  const migrated=m.decodeRun(JSON.stringify(legacy));
  assert.deepEqual(migrated.worlds.find(([scene])=>scene===id)[1].player,
   snapshot.worlds.find(([scene])=>scene===id)[1].player,'Interior positions stay scene-local');
  sameSpot(migrated.route[0].spawn,door.returnSpawn,id+' old return route follows the entrance');
  assert.equal(migrated.route[0].spawn.direction,door.returnSpawn.direction);
  const restoredTravel=new m.SceneTravel(camp,resources);
  await restoredTravel.restore(snapshot);
  assert.equal(m.sceneId(restoredTravel.current),id);
  assert.equal(restoredTravel.current.player.x,inside.player.x,id+' restores player x');
  assert.equal(restoredTravel.current.player.y,inside.player.y,id+' restores player y');
  walkThrough(restoredTravel,m.scenePortals(restoredTravel.current)[0],m.CAMP_SCENE_ID);
  const feet=restoredTravel.current.player;
  assert(Math.hypot(feet.x-door.returnSpawn.x,feet.y-door.returnSpawn.y)<1,id+' returns to its own door');
  assert(!m.worldBlocked(restoredTravel.current,feet.x,feet.y,19),id+' exterior landing is clear after reload');
  if(workingHall){
   walkThrough(restoredTravel,door,id);
   assert.deepEqual(restoredTravel.current.yardResidents,inside.yardResidents,'Visiting after an indoor save resumes the same shift');
  }
  restoredTravel.dispose();travel.dispose();
 }
 const saved=JSON.parse(m.encodeRun(new m.SceneTravel(world,resources)));
 const camp=saved.worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
 const safe=point([753,245]);
 // A player inside the retired station resumes on its outdoor apron. A
 // previously visited room must also disappear from an active outdoor save.
 const station='robot-yard-engine-house',oldLanding=point([328,802]);
 assert(!m.SCENES.has(station));
 for(const wasInside of [false,true]){
  const legacy=structuredClone(saved);
  const room=m.createCampPlaySession(layout,undefined,'survival');
  Object.assign(room.player,{x:783,y:804,hp:47,stamina:53});
  room.bag.wood=12;
  legacy.worlds.push([station,room]);
  if(wasInside){
   legacy.currentId=station;
   legacy.route=[{sceneId:m.CAMP_SCENE_ID,spawn:{...oldLanding,direction:'down'}}];
  }
  const resumed=m.decodeRun(JSON.stringify(legacy,m.runSaveValue)),outside=campIn(resumed);
  assert.equal(resumed.currentId,m.CAMP_SCENE_ID);
  assert(!resumed.worlds.some(([id])=>id===station));
  assert.deepEqual(resumed.route,[]);
  sameSpot(outside.player,wasInside?oldLanding:camp.player,'Restore the last outdoor position');
  assert(!m.worldBlocked(outside,outside.player.x,outside.player.y,19));
  if(wasInside){
   assert.equal(outside.player.hp,47);assert.equal(outside.player.stamina,53);
   assert.equal(outside.bag.wood,12);
  }
 }
 // Previous expeditions may have been saved outdoors with living characters,
 // player-dropped resources, a destination pin and an active patrol.
 const former=structuredClone(saved),outdoor=campIn(former);
 delete outdoor.layout.yardLocationVersion;
 const gate=point([716,964]),unrelated={...outdoor.layout.spawn};
 Object.assign(outdoor.player,prior(safe),{hp:71});
 outdoor.layout.spawn=prior(gate);
 outdoor.waypoint={sceneId:m.CAMP_SCENE_ID,...prior(mainRoad)};
 Object.assign(outdoor.patchQuest,{discovered:true,servoClaimed:true,servoInstalled:true,recruited:true,
  position:prior(mainRoad),followTrail:[prior(gate)],homeTrail:[unrelated,prior(mainRoad)]});
 const patrol=outdoor.yardResidents[0];
 Object.assign(patrol,prior(patrol),{walkDistance:443});
 const scrap={id:outdoor.serial++,kind:'scrap',amount:4,...prior(mainRoad)};
 outdoor.loot.push(scrap);
 const moved=campIn(m.decodeRun(JSON.stringify(former)));
 assert.equal(moved.layout.yardLocationVersion,1);
 assert.equal(moved.player.hp,71);
 sameSpot(moved.player,safe,'Survivor keeps the same terrace');
 sameSpot(moved.layout.spawn,gate,'Player spawn follows the gate');
 sameSpot(moved.waypoint,mainRoad,'Waypoint follows the main road');
 sameSpot(moved.patchQuest.position,mainRoad,'Companion moves with the yard');
 sameSpot(moved.patchQuest.followTrail[0],gate,'Follow trail moves with the yard');
 sameSpot(moved.patchQuest.homeTrail[0],unrelated,'Breadcrumb outside the yard stays put');
 sameSpot(moved.patchQuest.homeTrail[1],mainRoad,'Breadcrumb inside the yard moves');
 sameSpot(moved.loot.find(l=>l.id===scrap.id),mainRoad,'Dropped scrap moves with the yard');
 const crew=moved.yardResidents.find(r=>r.id===patrol.id);
 assert.equal(crew.walkDistance,443,'An active patrol is preserved');
 sameSpot(crew,camp.yardResidents[0],'Patrol follows the yard');
 moved.waypoint=outdoor.waypoint;
 const reloaded=campIn(m.decodeRun(m.encodeRun(new m.SceneTravel(moved,resources))));
 sameSpot(reloaded.waypoint,prior(mainRoad),'A new pin on the old site stays where the player put it');
 const actor=camp.animals.find(a=>a.deer);
 Object.assign(actor,covered);
 Object.assign(actor.deer.target,covered);
 Object.assign(actor.deer.home,covered);
 const habitat=camp.ecology.slots.find(s=>s.id===actor.wildlife.slot);
 Object.assign(habitat.home,covered);
 const atSafe=camp.animals.find(a=>a.chicken);
 const unchanged={x:atSafe.x,y:atSafe.y};
 Object.assign(camp.player,covered,{hp:69,stamina:51});
 Object.assign(camp.layout.spawn,covered);
 saved.route=[{sceneId:m.CAMP_SCENE_ID,spawn:{...covered,direction:'up'}}];
 Object.assign(camp.patchQuest,{discovered:true,servoClaimed:true,servoInstalled:true,recruited:true,
  position:{...covered},followTrail:[covered,safe],homeTrail:[safe,covered]});
 const itemId=camp.serial++;
 camp.loot.push({...covered,id:itemId,kind:'scrap',amount:6});
 const id=camp.serial++;
 camp.enemies.push({...covered,id,hp:31,maxHp:80,kind:'scrap-walker',path:[],repathAt:0,attackAt:0,flashUntil:0});
 const resume=m.decodeRun(JSON.stringify(saved)),restored=resume.worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
 const enemy=restored.enemies.find(e=>e.id===id),animal=restored.animals.find(a=>a.id===actor.id);
 const item=restored.loot.find(i=>i.id===itemId);
 assert.equal(item.amount,6);
 for(const [p,r] of [[restored.player,19],[restored.layout.spawn,19],[resume.route[0].spawn,19],
   [restored.patchQuest.position,15],[enemy,18],[item,19],[animal,20],[animal.deer.target,20],[animal.deer.home,20],
   [restored.ecology.slots.find(s=>s.id===habitat.id).home,30]]){
  assert(!m.worldBlocked(restored,p.x,p.y,r),'Covered actor/landing moved onto clear ground');
  assert(!m.yardShellCrossed(covered.x,covered.y,p.x,p.y,r),'Recovery stays on the same terrace');
 }
 assert.equal(restored.player.hp,69);assert.equal(restored.player.stamina,51);assert.equal(enemy.hp,31);
 assert.deepEqual(restored.patchQuest.homeTrail,[safe]);assert.deepEqual(restored.patchQuest.followTrail,[safe]);
 const other=restored.animals.find(a=>a.id===atSafe.id);
 assert.deepEqual({x:other.x,y:other.y},unchanged);
 const fresh=m.createCampPlaySession({...layout,spawn:covered});
 assert(!m.worldBlocked(fresh,fresh.player.x,fresh.player.y,19),'Owner-authored spawn inside a new building can play');
 assert.deepEqual(fresh.layout.spawn,{x:fresh.player.x,y:fresh.player.y});
 const second=m.decodeRun(m.encodeRun(new m.SceneTravel(restored,resources))).worlds[0][1];
 assert.deepEqual(second.player,restored.player,'Repeated resume preserves clear footing');
 console.log('Inside-only south and rail gates, three stairs, railway, machinery, two interior round trips, retired station and save resumption passed.');
} finally {fs.rmSync(temp,{recursive:true,force:true});}
