import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'reclamation-yard-collision-'));
try {
 const modules=['depot-space','yard-shell-collision','authored-world','world-layout','imported-art','survival-engine','studio-play','robot-yard-fixtures','run-save','scene-travel','world-scenes','robot-yard-track','robot-yard-ground','yard-residents','outdoor-terrain','camp-collision'];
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
  for(const w of [world,oldGateSave])assert(m.worldBlocked(w,x,y,19),label+' at '+uv);
 }
 function walkLine(a,b,label,radius=19){
  const length=Math.hypot(a.x-b.x,a.y-b.y),n=Math.max(1,Math.ceil(length/8));
  for(let i=0;i<=n;i++){
   const x=a.x+(b.x-a.x)*i/n,y=a.y+(b.y-a.y)*i/n;
   assert(!m.worldBlocked(world,x,y,radius),label+' blocked at survey '+[(x-point([0,0]).x)/m.yardUnit,(y-point([0,0]).y)/m.yardUnit].map(Math.round));
  }
 }
 const routes=[
  ['Open east entrance',[[1400,901],[1354,849],[1281,786]]],
  ['Wide staircase from outer yard',[[504,625],[505,569],[517,493],[535,420],[542,389]]],
  ['Central upper staircase',[[740,345],[745,309],[751,249],[753,216]]],
  ['Narrow service staircase',[[1005,535],[1018,502],[1047,470],[1064,448],[1070,407],[1070,385]]],
 ];
 for(const [name,uv] of routes){
  const points=uv.map(point);
  for(let i=1;i<points.length;i++)walkLine(points[i-1],points[i],name);
  const start=points[0],target=points.at(-1);
  const nav=m.pathTo(start,target,world,Infinity,19);
  assert(nav.length>0,name+' navigation route exists');
  const path=[start,...nav,target];
  for(let i=1;i<path.length;i++)walkLine(path[i-1],path[i],name+' navigation');
 }
 // A locally clear staircase is only useful when the floors on both sides
 // also connect. Follow actual pathfinding from the entrance to the upper tier.
 for(const [a,b,label] of [
  [[1354,849],[504,625],'East entrance to the broad staircase'],
  [[542,389],[740,345],'First landing to the upper staircase'],
  [[1354,849],[1005,535],'East entrance to the service stair'],
 ]){
  const start=point(a),end=point(b),path=m.pathTo(start,end,world,Infinity,19);
  assert(path.length,label+' is reachable');
  for(const [i,p] of path.entries())walkLine(i?path[i-1]:start,p,label);
  walkLine(path.at(-1),end,label);
 }
 for(const [name,uv] of [
  ['Front gate faces',[[716,960],[743,976],[781,951],[795,982]]],
  ['Perimeter',[[33,657],[81,501],[399,65],[764,46],[1374,347],[1500,639],[1412,816],[1233,908],[426,958]]],
  ['Lower retaining walls',[[355,447],[713,455],[943,457],[1165,433],[1295,354],[238,353]]],
  ['Upper retaining walls',[[352,263],[605,267],[992,272],[1204,263],[1269,220]]],
  ['Stair cheeks',[[459,523],[577,461],[690,301],[794,304],[1007,495],[1052,490]]],
 ])for(const sample of uv)checkWall(sample,name);
 // Follow the running line continuously from the switch, through the open
 // gate, and to the end of the registered ground. Include both sleeper ends.
 const outlet=m.yardRailSurvey[0].findIndex(([u])=>u>=1180);
 const runningLine=m.robotYardRails[0];
 for(let i=outlet;i<runningLine.length-1;i++){
  const a=runningLine[i],b=runningLine[i+1];
  assert(!m.yardShellCrossed(a.x,a.y,b.x,b.y,24*m.yardUnit),'East gate clears the whole sleeper');
  assert(m.OUTDOOR_FOOTPRINT.contains(b.x,b.y),'Track remains on registered exterior terrain');
  if(m.yardRailSurvey[0][i+1][0]<1510)walkLine(a,b,'Eastbound railway');
 }
 const exteriorView={...point([1410,1040]),width:150*m.yardUnit,height:165*m.yardUnit,scale:1};
 assert(m.yardTrackVisible(exteriorView),'An exterior-only walking camera can stream its railway');
 const exteriorMeshes=[];
 m.drawRobotYardGround({drawDepotMaterial:(_image,mesh)=>exteriorMeshes.push(mesh)},{robotYardRails:{}},exteriorView);
 assert(exteriorMeshes.length>0,'The exterior walk draws the continuation');
 for(const mesh of exteriorMeshes)for(const vertex of mesh.positions){
  assert(m.OUTDOOR_FOOTPRINT.contains(vertex.x,vertex.y),'Even the outer ballast stays on painted ground');
 }
 // These samples were clear before the buildings were installed.
 // Keep the old shell routes available wherever the new fixtures have no footing.
 for(const sample of [[1074,142],[223,527],[690,542],[901,180],[655,891],[1164,159],[465,305],[399,800]]){
  const p=point(sample);
  assert.equal(m.worldBlocked(world,p.x,p.y,19),m.robotYardBlocked(p.x,p.y,19),'No retired collision at '+sample);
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
 for(const id of ['dispatch-office','restoration-hall','engine-house','electrical-bay','overhead-gantry']){
  const {depth,footprints}=fixture(id);
  assert(footprints.some(foot=>depth>=foot.y-foot.hh&&depth<=foot.y+foot.hh),
   id+' sorts the survivor at its painted foundation');
 }
 // Match both painted railhead tips on the shop sprite, not the old
 // shunter axle in the middle of the doorway.
 const railHeads=[[965/1536,917/991],[1133/1536,915/991]];
 const shedStart=m.yardRailSurvey[0][0],shedNext=m.yardRailSurvey[0][1];
 const normal=m.yardRailNormal(shedNext[0]-shedStart[0],shedNext[1]-shedStart[1],0,0);
 for(const [i,[u,v]] of railHeads.entries()){
  const painted=artPoint('engine-house',u,v),side=i?1:-1;
  const head=m.yardPoint(shedStart[0]+normal.nx*m.yardRailGauge*.5*side,shedStart[1]+normal.ny*m.yardRailGauge*.5*side);
  assert(Math.hypot(head.x-painted.x,head.y-painted.y)<m.yardUnit*.65,
   'The external running head meets the corresponding painted rail at the service shop');
 }
 const covered=artPoint('engine-house',.28,.74);
 for(const [id,u,v] of [
  ['engine-house',.28,.74],['dispatch-office',.42,.84],['restoration-hall',.52,.78],
  ['mechanical-bay',.58,.76],['electrical-bay',.36,.83],['electrical-bay',.71,.84],
  ['overhead-gantry',.085,.86],['overhead-gantry',.86,.91],['dispatch-board',.17,.932],
  ['crane-service-arm',.46,.89],['crane-tool-chest',.64,.85],
 ]){
  const p=artPoint(id,u,v);
  assert(m.worldBlocked(world,p.x,p.y,19),id+' blocks the player at its ground contact');
 }
 // The shared power platform blocks only its painted iron and the service
 // kiosk, not the paved east aisle leading from the service stairs.
 for(const [a,b] of [[[1070,385],[1137,385]],[[1137,385],[1208,381]],[[1208,381],[1218,383]]]){
  walkLine(point(a),point(b),'Electrical service apron');
 }
 assert(fixture('electrical-bay').depth<point([1170,380]).y,
  'Worker on the apron sorts in front of its floor');
 const approach=artPoint('mechanical-bay',.54,1.06);
 assert(!m.worldBlocked(world,approach.x,approach.y,19),'Walk along the open repair-bay frontage');
 // Walk from the public apron onto each stall floor at the survivor's real
 // radius. Retain the individual load-bearing piers at the mouths.
 for(const u of [.18,.37,.65,.865]){
  const occupied=u===.18||u===.865;
  // The center two stalls are accessible up to the staged metal and rack.
  walkLine(artPoint('mechanical-bay',u,1.12),artPoint('mechanical-bay',u,occupied?1.055:1.014),'Working stall access '+u);
  if(occupied){
   const equipment=point(u===.18?[366,373]:[627,375]);
   assert(m.worldBlocked(world,equipment.x,equipment.y,19),'The production tool has a solid pedestal '+u);
  }
 }
 for(const u of [.058,.283,.507,.736,.971]){
  const p=artPoint('mechanical-bay',u,.955);
  assert(m.worldBlocked(world,p.x,p.y,19),'Repair shelter front pier at '+u);
 }
 // The gantry tender and survivor use the aisle between the arm and tool chest.
 walkLine(point([1181,757]),point([1181,712]),'Gantry tool aisle');
 // The siding must pass between the two shoes with clearance for both rails.
 const craneFeet=fixture('overhead-gantry').footprints;
 const siding=m.robotYardRails[1];
 for(let i=1;i<siding.length;i++){
  const a=siding[i-1],b=siding[i];
  const dx=b.x-a.x,dy=(b.y-a.y)/.60,length=Math.hypot(dx,dy);
  for(const side of [-24,0,24]){
   const x=b.x+side*m.yardUnit*dy/length,y=b.y-side*m.yardUnit*dx*.60/length;
   assert(craneFeet.every(foot=>!m.hitCollider(foot,x,y,2)),'Both gantry feet clear the rails and sleepers');
  }
 }
 const underBeam=artPoint('overhead-gantry',.43,.86);
 assert(!m.worldBlocked(world,underBeam.x,underBeam.y,19),'Walkway beneath the gantry');
 const craneWest=artPoint('overhead-gantry',-.055,.86),craneEast=artPoint('overhead-gantry',.32,.86);
 assert(m.robotYardCrossed(craneWest.x,craneWest.y,craneEast.x,craneEast.y,19),'Track a whole movement edge through a crane leg');
 const around=m.pathTo(craneWest,craneEast,world,Infinity,19);
 assert(around.length,'Navigation detours around the gantry foot');
 for(const [i,p] of around.entries())walkLine(i?around[i-1]:craneWest,p,'Gantry foot detour');
 walkLine(around.at(-1),craneEast,'Gantry foot approach');
 assert(m.robotYardBlocked(covered.x,covered.y,19)&&!m.yardShellBlocked(covered.x,covered.y,19));
 const resources={pin(){},ready:()=>true,prepare:async()=>{}};
 // Walk onto each painted sill, save while indoors, then head straight back
 // to the exit. A newly restored character can reach it during the cooldown.
 const yardDoors=m.scenePortals(world).filter(p=>p.id.startsWith('door:robot-yard-'));
 assert.equal(yardDoors.length,3);
 const customLayout={...layout,terrainImage:{url:'/custom-map.webp',width:1536,height:1024}};
 assert(!m.scenePortals({...world,layout:customLayout}).some(p=>p.id.startsWith('door:robot-yard-')));
 function walkThrough(travel,portal,destination){
  const target=portal.area.reduce((p,[x,y])=>({x:p.x+x/portal.area.length,y:p.y+y/portal.area.length}),{x:0,y:0});
  for(let n=0;n<150;n++){
   const w=travel.current, dx=target.x-w.player.x,dy=target.y-w.player.y,d=Math.hypot(dx,dy);
   if(!travel.busy&&m.sceneId(w)!==destination&&d>3)m.movePlayer(w,{x:dx/d,y:dy/d});
   travel.tick(m.STEP);
   if(!travel.busy&&m.sceneId(travel.current)===destination)return;
  }
  assert.fail('Cannot walk through '+portal.id+' to '+destination);
 }
 const roomSolids={
  'robot-yard-restoration-hall':[224,579],
  'robot-yard-dispatch-office':[756,466],
  'robot-yard-engine-house':[772,427],
 };
 for(const door of yardDoors){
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
  const snapshot=m.decodeRun(m.encodeRun(travel));
  const restoredTravel=new m.SceneTravel(camp,resources);
  await restoredTravel.restore(snapshot);
  assert.equal(m.sceneId(restoredTravel.current),id);
  walkThrough(restoredTravel,m.scenePortals(restoredTravel.current)[0],m.CAMP_SCENE_ID);
  const feet=restoredTravel.current.player;
  assert(Math.hypot(feet.x-door.returnSpawn.x,feet.y-door.returnSpawn.y)<1,id+' returns to its own door');
  if(workingHall){
   walkThrough(restoredTravel,door,id);
   assert.deepEqual(restoredTravel.current.yardResidents,inside.yardResidents,'Visiting after an indoor save resumes the same shift');
  }
  restoredTravel.dispose();travel.dispose();
 }
 const saved=JSON.parse(m.encodeRun(new m.SceneTravel(world,resources)));
 const camp=saved.worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
 const safe=point([753,216]);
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
 console.log('Yard entrances, stairs, routes, painted foundations, fixture collision and save resumption passed.');
} finally {fs.rmSync(temp,{recursive:true,force:true});}
