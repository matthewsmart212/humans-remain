import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'reclamation-yard-collision-'));
try {
 const modules=['depot-space','depot-layout','yard-shell-collision','authored-world','world-layout','imported-art','survival-engine','studio-play','robot-yard-fixtures','run-save','scene-travel','world-scenes','robot-yard-track','robot-yard-ground','yard-residents','outdoor-terrain','camp-collision'];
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
  assert(!m.depotCrossed(a.x,a.y,b.x,b.y,radius),label+' swept through a wall or fixture');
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
 // Walk straight across the tracks and each stair to catch a blocked flight
 // even if pathfinding could still reach the target via another staircase.
 const routes=[
  ['Open south gate',[[716,1040],[716,900]]],
  ['Level crossing',[[716,900],[725,825],[747,684]]],
  ['Central lower staircase',[[747,684],[747,510]]],
  ['Upper staircase',[[759,387],[759,245]]],
  ['West staircase',[[410,510],[410,682]]],
 ];
 for(const [name,uv] of routes){
  const points=uv.map(point);
  for(let i=1;i<points.length;i++)walkLine(points[i-1],points[i],name);
  navigate(points[0],points.at(-1),name+' navigation');
 }
 const outsideGate=point([716,1040]);
 navigate(outsideGate,point([410,510]),'Gate to west landing');
 navigate(outsideGate,point([905,492]),'Gate to foundry apron');
 navigate(outsideGate,point([1340,735]),'Gate to loading apron');
 for(const [name,uv] of [
  ['Open gate leaves',[[650,950],[780,957]]],
  ['Perimeter',[[14,567],[99,291],[399,65],[764,46],[1374,243],[1515,639],[1412,856],[1345,913],[426,958]]],
  ['Lower retaining walls',[[174,561],[518,576],[920,570],[1335,568],[1457,550]]],
  ['Upper retaining walls',[[352,292],[605,304],[992,295],[1204,293],[1325,284]]],
  ['Stair cheeks',[[321,610],[484,606],[668,610],[822,570],[689,328],[827,326]]],
 ])for(const sample of uv)checkWall(sample,name);
 // One continuous static line fades into the culvert at the front wall.
 assert.equal(m.robotYardRails.length,1);
 const line=m.robotYardRails[0];
 const [leftHead,rightHead]=m.yardShedRailHeads;
 assert.deepEqual(line[0],point([(leftHead[0]+rightHead[0])/2,(leftHead[1]+rightHead[1])/2]));
 assert.deepEqual(line.at(-1),point([1345,895]));
 const crossing=point([725,825]);
 assert(line.some(p=>Math.hypot(p.x-crossing.x,p.y-crossing.y)<4*m.yardUnit),
  'Railway meets the pedestrian crossing at grade');
 for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i];
  assert(m.OUTDOOR_FOOTPRINT.contains(b.x,b.y),'Every rail point lies on registered terrain');
  assert(Math.hypot(b.x-a.x,b.y-a.y)<9*m.yardUnit,'Track is continuous');
  if(Math.hypot(b.x-line.at(-1).x,b.y-line.at(-1).y)>50*m.yardUnit){
   assert(!m.yardShellCrossed(a.x,a.y,b.x,b.y,m.yardRailGauge*.5*m.yardUnit),'Rails clear the masonry until the culvert');
  }
 }
 const railView={...point([200,745]),width:1200*m.yardUnit,height:190*m.yardUnit,scale:1};
 assert(m.yardTrackVisible(railView),'Loading yard requests its railway');
 assert(!m.yardTrackVisible({...railView,...point([1400,1040])}),'No obsolete exterior spur');
 const meshes=[];
 m.drawRobotYardGround({drawDepotMaterial:(_image,mesh)=>meshes.push(mesh)},{robotYardRails:{}},railView);
 assert(meshes.length>0,'Railway draws at walking zoom');
 for(const mesh of meshes)for(const vertex of mesh.positions){
  assert(m.OUTDOOR_FOOTPRINT.contains(vertex.x,vertex.y),'Ballast stays on painted ground');
 }
 assert(meshes.at(-1).alpha.at(-1)===0,'Rail bed fades behind the wall');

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
 for(const [index,[u,v]] of [[.480,.89],[.541,.867]].entries()){
  const tip=artPoint('engine-house',u,v),head=point(m.yardShedRailHeads[index]);
  assert(Math.hypot(head.x-tip.x,head.y-tip.y)<m.yardUnit,'Track meets painted depot rail '+index);
 }
 for(const id of ['dispatch-office','restoration-hall','engine-house','ore-foundry','loading-jib','flywheel-press']){
  const {depth,footprints}=fixture(id);
  assert(footprints.some(foot=>depth>=foot.y-foot.hh&&depth<=foot.y+foot.hh),
   id+' sorts the survivor at its painted foundation');
 }
 const covered=artPoint('engine-house',.28,.74);
 for(const [id,u,v] of [
  ['engine-house',.28,.74],['dispatch-office',.52,.84],['restoration-hall',.52,.64],
  ['mechanical-bay',.58,.67],['calibration-annex',.87,.84],['ore-foundry',.29,.90],
  ['ore-foundry',.82,.81],['ingot-incline',.59,.55],['flywheel-press',.31,.91],
  ['loading-jib',.77,.89],['rail-wagon',.5,.60],['west-freight',.50,.81],['east-freight',.50,.81],
 ]){
  const p=artPoint(id,u,v);
  assert(fixture(id).footprints.some(c=>m.hitCollider(c,p.x,p.y,0)),id+' has a painted ground contact');
  assert(m.worldBlocked(world,p.x,p.y,19),id+' blocks the player at its ground contact');
 }
 // Approach each open bay from its apron and walk around the production
 // machinery. A single bounding box for a whole sprite would seal these paths.
 for(const [label,pins] of [
  ['Calibration bay',[[1126,250],[1126,214]]],
  ['Salvage bay',[[440,501],[440,449]]],
  ['Furnace doorway',[[942,512],[942,448]]],
  ['Mine approach',[[1120,521],[1350,521]]],
  ['Press and wagon lane',[[806,805],[1017,805],[1017,747],[1075,747]]],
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
 assert.equal(yardDoors.length,3);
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
  'robot-yard-restoration-hall':[224,579],
  'robot-yard-dispatch-office':[756,466],
  'robot-yard-engine-house':[772,427],
 };
 assert.deepEqual(yardDoors.map(door=>door.destination.sceneId).sort(),Object.keys(roomSolids).sort());
 for(const door of yardDoors){
  navigate(outsideGate,door.returnSpawn,door.id+' approach from the south gate');
  walkLine(door.returnSpawn,centre(door),door.id+' exterior threshold');
  const camp=m.createCampPlaySession(layout,undefined,'survival');
  Object.assign(camp.player,door.returnSpawn);
  const travel=new m.SceneTravel(camp,resources),id=door.destination.sceneId;
  walkThrough(travel,door,id);
  const inside=travel.current, scale=inside.scene.width/1536, [u,v]=roomSolids[id];
  assert(!m.worldBlocked(inside,inside.player.x,inside.player.y,19),id+' arrival floor');
  assert(m.worldBlocked(inside,u*scale,v*scale,19),id+' equipment footprint');
  if(id==='robot-yard-engine-house'){
   assert.equal(inside.scene.name,'Rail Service Shop');
   const railFloor=[[376,812],[375,690],[375,455]];
   // The former painted locomotive lane is a level, capped inspection track,
   // so a survivor can walk the entire diagonal without an invisible blocker.
   for(let j=1;j<railFloor.length;j++)for(let i=0;i<=20;i++){
    const [ax,ay]=railFloor[j-1],[bx,by]=railFloor[j],t=i/20;
    assert(!m.worldBlocked(inside,(ax+(bx-ax)*t)*scale,(ay+(by-ay)*t)*scale,19),
     'Rail Service Shop inspection track remains walkable');
   }
  }
  const workingHall=id==='robot-yard-restoration-hall';
  if(workingHall){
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
 // Previous expeditions may have been saved outdoors with living characters,
 // player-dropped resources, a destination pin and an active patrol.
 const former=structuredClone(saved),outdoor=campIn(former);
 delete outdoor.layout.yardLocationVersion;
 const gate=point([716,964]),unrelated={...outdoor.layout.spawn};
 Object.assign(outdoor.player,prior(safe),{hp:71});
 outdoor.layout.spawn=prior(gate);
 outdoor.waypoint={sceneId:m.CAMP_SCENE_ID,...prior(crossing)};
 Object.assign(outdoor.patchQuest,{discovered:true,servoClaimed:true,servoInstalled:true,recruited:true,
  position:prior(crossing),followTrail:[prior(gate)],homeTrail:[unrelated,prior(crossing)]});
 const patrol=outdoor.yardResidents[0];
 Object.assign(patrol,prior(patrol),{walkDistance:443});
 const scrap={id:outdoor.serial++,kind:'scrap',amount:4,...prior(crossing)};
 outdoor.loot.push(scrap);
 const moved=campIn(m.decodeRun(JSON.stringify(former)));
 assert.equal(moved.layout.yardLocationVersion,1);
 assert.equal(moved.player.hp,71);
 sameSpot(moved.player,safe,'Survivor keeps the same terrace');
 sameSpot(moved.layout.spawn,gate,'Player spawn follows the gate');
 sameSpot(moved.waypoint,crossing,'Waypoint follows the railway');
 sameSpot(moved.patchQuest.position,crossing,'Companion moves with the yard');
 sameSpot(moved.patchQuest.followTrail[0],gate,'Follow trail moves with the yard');
 sameSpot(moved.patchQuest.homeTrail[0],unrelated,'Breadcrumb outside the yard stays put');
 sameSpot(moved.patchQuest.homeTrail[1],crossing,'Breadcrumb inside the yard moves');
 sameSpot(moved.loot.find(l=>l.id===scrap.id),crossing,'Dropped scrap moves with the yard');
 const crew=moved.yardResidents.find(r=>r.id===patrol.id);
 assert.equal(crew.walkDistance,443,'An active patrol is preserved');
 sameSpot(crew,camp.yardResidents[0],'Patrol follows the yard');
 moved.waypoint=outdoor.waypoint;
 const reloaded=campIn(m.decodeRun(m.encodeRun(new m.SceneTravel(moved,resources))));
 sameSpot(reloaded.waypoint,prior(crossing),'A new pin on the old site stays where the player put it');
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
 console.log('South gate, three stairs, static railway, machinery, three interior round trips and save resumption passed.');
} finally {fs.rmSync(temp,{recursive:true,force:true});}
