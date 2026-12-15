import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'patch-quest-'));
try{
 await build({stdin:{contents:[
  ...['patch-drive-site','quick-items','depot-space','depot-hatches','depot-access','robot-yard-rooms','depot-raid-state','patch-field-notes','play-interaction','player-presentation','patch-scanner','patch-scanner-trail','patch-quest','patch-chat','patch-map','patch-journal','patch-placement','studio-play','survival-engine','imported-art','loot-chest','run-save','scene-travel','world-scenes','world-layout','world-assets','layout-views','field-kit','station-access','camp-gates','wildlife-population','patch-evidence'].map(id=>`export * from './src/${id}';`),
  "export * from './native/run-save-store';",
 ].join('\n'),resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:path.join(temporary,'model.cjs'),logLevel:'error'});
 const m=createRequire(import.meta.url)(path.join(temporary,'model.cjs'));
 const authored=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json','utf8'));m.installImportedArt(authored.records);
 const layout=m.placePatchMaintenanceStation(authored.layout),site=m.patchQuestSite(layout);assert(site,'Authored station must be installed');
 const fresh=()=>m.createCampPlaySession(layout,undefined,'survival');
 const step=(w,n=1,input={x:0,y:0})=>{for(let i=0;i<n;i++){w.tick++;m.stepPatchQuest(w,input)}};
 const playerAt=(w,p)=>Object.assign(w.player,{x:p.x,y:p.y,hp:100,hurtUntil:0,downedUntil:0});
 const finishLine=w=>{while(m.patchChat(w)?.choices.some(choice=>choice.id==='more'))assert(m.choosePatchChat(w,'more'));};

 const world=fresh(),q=m.ensurePatchQuest(world),originalLayout=JSON.stringify(world.layout);
 assert(q&&!q.noteRead&&!q.discovered&&!q.servoClaimed&&!q.servoInstalled);
 assert.equal(m.patchStatus(world).title,'P-04');
 assert.equal(m.patchMapLead(world),undefined,'No map spoiler on a new run');
 assert(m.PATCH_NOTE_TEXT.includes('before it gives out'),'The note precedes the stranding');
 assert(m.PATCH_NOTE_TEXT.endsWith('P-04'));

 const post=m.patchRouteSite(layout,'dispatch'),hauler=m.patchRouteSite(layout,'hauler');
 assert(post&&hauler?.release,'The reachable search route is installed');
 // The service apron is outside the pack's ordinary patrol and sight envelope.
 const wolves=world.animals.filter(a=>a.wildlife?.group==='north-wolves');
 assert.equal(wolves.length,2);
 for(const wolf of wolves)for(const point of [hauler.approach,hauler.release]){
  assert(Math.hypot(wolf.predator.home.x-point.x,wolf.predator.home.y-point.y)>900);
 }
 const legacy=fresh();
 const slots=legacy.ecology.slots.filter(slot=>slot.group==='north-wolves');
 const original=slots.map(s=>({...s.home}));
 for(const slot of slots){slot.home.x-=200;slot.home.y+=850;}
 const living=legacy.animals.find(a=>a.id===slots[0].entityId);
 Object.assign(living,slots[0].home,{hp:53});
 Object.assign(legacy.player,{x:living.x,y:living.y});
 const visible={x:living.x,y:living.y};
 m.migrateCableWorksWolfDen(legacy);m.migrateCableWorksWolfDen(legacy);
 assert.deepEqual(slots.map(s=>s.home),original);
 assert.equal(living.hp,53);assert.deepEqual({x:living.x,y:living.y},visible,'Visible animals keep their position across save migration');

 const robotDock={x:site.robot.x,y:site.robot.y+45};
 let searchSteps=0;
 function walkSearchLeg(to){
  const route=m.pathTo(world.player,to,world,Infinity,26);
  assert(route.length>0,'The clue leads to a reachable place');
  for(const point of [...route,to]){
   for(let n=0;n<200;n++){
    const dx=point.x-world.player.x,dy=point.y-world.player.y,span=Math.hypot(dx,dy);
    if(span<3)break;
    const travel=Math.min(span,4.75);m.moveBody(world,world.player,dx/span*travel,dy/span*travel);
    step(world);searchSteps++;
    assert(n<199,'A search route is obstructed at '+JSON.stringify(point));
   }
  }
  assert(m.withinActionReach(world,to,60),'The survivor walks within reach of the physical clue');
 }
 assert.equal(m.patchJournal(world),undefined,'No quest spoilers before finding evidence');
 world.bag.pallets=999;
 playerAt(world,hauler.release);assert(!m.claimPatchServo(world),'A fresh survivor cannot take an unidentified machine drive');
 playerAt(world,site.locker);assert(!m.patchInteraction(world),'The retired locker no longer yields a servo');
 playerAt(world,robotDock);assert(m.inspectPatch(world));assert(q.discovered&&!q.noteRead);
 assert.equal(m.patchJournal(world).stage,'diagnose');
 for(let i=0;i<3;i++){
  finishLine(world);const closing=m.patchChat(world);
  assert(m.closePatchChat(world));
  assert(!m.choosePatchChat(world,'borrow-scanner',closing),'Releasing a reply after dismissing cannot start diagnosis');
  assert(m.inspectPatch(world));
  assert(!m.choosePatchChat(world,'borrow-scanner',closing),'A stale tap cannot select a matching reply after reopening');
  assert(!q.diagnosed&&q.discovered,'Dismissal preserves the discovery and leaves the investigation untouched');
 }
 finishLine(world);assert(m.choosePatchChat(world,'borrow-scanner'));assert(q.diagnosed);m.closePatchChat(world);
 assert(m.inspectPatch(world));
 assert(!m.patchChat(world).choices.some(choice=>choice.id==='borrow-scanner'),'An earned milestone survives dismissing and reopening');
 m.closePatchChat(world);
 assert(world.repairCheckpoint);world.repairCheckpoint=false;
 const hatch=m.patchDriveLead(world);
 const sweep=(w,mark)=>{
  w.player.equipped='scanner';
  w.player.direction=m.facing(mark.x-w.player.x,mark.y-w.player.y);w.tick+=25;
  assert(m.pulsePatchScanner(w));
 };
 assert.deepEqual(m.patchMapLead(world),hatch);assert.equal(hatch.kind,'hatch');
 playerAt(world,post.approach);assert(!m.claimPatchServo(world),'The dispatch post cannot award the W-6');
 playerAt(world,hauler.approach);sweep(world,hauler.approach);
 assert(!q.driveLocated&&!m.claimPatchServo(world),'The old cable winch cannot bypass the hall');
 playerAt(world,{x:hatch.x,y:hatch.y+96});walkSearchLeg(hatch);
 sweep(world,hatch);assert(!q.depotCabinetScanned&&!m.claimPatchServo(world));
 const resources={pin(){},prepare:async()=>{},ready:()=>true};
 const travelTo=(travel,id)=>{
  for(let n=0;n<120&&(travel.current.scene?.id!==id||travel.busy);n++){
   if(!travel.busy)m.stepDepotAccess(travel.current,m.STEP);
   travel.tick(m.STEP);assert(!travel.error,travel.error);
  }
  assert(!travel.busy);assert.equal(travel.current.scene?.id,id);
  return travel.current;
 };
 function walkTo(w,to){
  for(let n=0;n<2400;n++){
   const dx=to.x-w.player.x,dy=to.y-w.player.y,d=Math.hypot(dx,dy);
   if(d<4)return;
   const direction={x:dx/d,y:dy/d};
   m.movePlayer(w,direction);step(w,1,direction);
  }
  assert.fail('Blocked on the way to '+JSON.stringify(to)+' at '+w.player.x+','+w.player.y);
 }
 function visitHall(camp){
  const travel=new m.SceneTravel(camp,resources);
  playerAt(camp,hatch);assert(m.playInteraction(camp).perform());
  const tunnel=travelTo(travel,m.SHAFT_ID);
  const ladder=m.patchMapLead(tunnel);assert.equal(ladder.kind,'ladder');
  walkTo(tunnel,ladder);assert(m.playInteraction(tunnel).perform());
  travelTo(travel,undefined);
  assert.equal(m.patchMapLead(camp).kind,'door');
  // Follow the scanner tracks up both flights, using ordinary survivor movement.
  for(const point of m.yardLine([[237,684],[401,683],[405,521],[582,505],[757,485],[757,343],[758,240]]))walkTo(camp,point);
  return enterHall(travel);
 }
 function enterHall(travel){
  const camp=travel.current;
  const entrance=m.scenePortals(camp).find(p=>p.destination.sceneId===m.RESTORATION_HALL_ID);
  const [left,right]=[entrance.area[0],entrance.area[2]];
  walkTo(camp,{x:(left[0]+right[0])/2,y:(left[1]+right[1])/2});
  travelTo(travel,m.RESTORATION_HALL_ID);
  return travel;
 }
 function defeatGuardian(hall,scanFirst=true){
  const keeper=hall.enemies.find(e=>e.depot==='yardkeeper');
  assert(keeper&&keeper.kind==='iron-brute');assert(!m.yardkeeperDefeated(hall));
  assert.match(m.fieldNoteTracker(hall),/Yardkeeper/);
  const drive=m.patchDriveSite(hall);assert.equal(drive.kind,'bench');
  if(scanFirst){
   playerAt(hall,drive);sweep(hall,drive);
   assert(hall.patchQuest.depotCabinetScanned);
   assert(!m.claimPatchServo(hall)&&!m.patchInteraction(hall),'A matched servo is still locked while guarded');
  }
  const oldGear=hall.player.equipped;
  hall.gear.bag.metalSword=1;
  Object.assign(hall.player,{x:keeper.x,y:keeper.y+111,direction:'up',equipped:'metalSword'});
  for(let i=0;i<540&&!m.yardkeeperDefeated(hall);i++)m.stepCampPlaySession(hall,{x:0,y:0},false,true);
  assert(m.yardkeeperDefeated(hall),'Real combat opens the parts lock');
  assert.equal(hall.enemies.filter(e=>e.depot).length,0);
  hall.player.equipped=oldGear;
  for(let i=0;i<125;i++)m.stepCampPlaySession(hall,{x:0,y:0},false,false);
  walkTo(hall,drive);
  if(!scanFirst){
   assert(!m.claimPatchServo(hall),'A defeated guard does not identify the W-6');
   assert.equal(m.patchInteraction(hall).shortLabel,'SCAN');
   assert(m.selectQuickItem(hall,'scanner'));
   for(let n=0;n<24;n++)m.stepCampPlaySession(hall,{x:0,y:0},false,false);
   assert(hall.patchQuest.depotCabinetScanned);
   assert.equal(m.patchInteraction(hall).shortLabel,'TAKE');
  }
  assert.equal(m.patchJournal(hall).stage,'recover');
 }
 function exitHall(travel){
  const hall=travel.current;
  const portal=hall.scene.portals[0].area;
  walkTo(hall,{x:(portal[0][0]+portal[2][0])/2,y:(portal[0][1]+portal[2][1])/2});
  return travelTo(travel,undefined);
 }
 // Test a partial fight separately. Leaving or saving must never
 // spawn a second guard, reset earned damage or unlock the bench early.
 {
  const camp=fresh(),quest=m.ensurePatchQuest(camp);
  Object.assign(quest,{discovered:true,diagnosed:true,scannerLoaned:true,scannerOn:true});
  const attempt=visitHall(camp),room=attempt.current,guard=room.enemies.find(e=>e.depot==='yardkeeper');
  assert.equal(room.yardResidents.length,0);
  const nativeArt=fs.readFileSync('native/brute-art.ts','utf8');
  const {hallMachinery,hallTraining,...guardImages}=room.scene.images;
  const bundledArt=fs.readFileSync('native/bundled-art.ts','utf8');
  for(const src of [hallMachinery,hallTraining]){
   assert(src&&bundledArt.includes(src)&&fs.existsSync('public'+src),'Missing hall animation '+src);
  }
  const views=Object.values(guardImages);
  assert.equal(views.length,5);
  for(const src of views)assert(nativeArt.includes(src)&&fs.existsSync('public'+src),'Missing preloaded view '+src);
  room.gear.bag.metalSword=1;
  Object.assign(room.player,{x:guard.x,y:guard.y+111,direction:'up',equipped:'metalSword'});
  assert(m.thrustSword(room));
  for(let i=0;i<28;i++)m.stepCampPlaySession(room,{x:0,y:0},false,false);
  assert(guard.hp>0&&guard.hp<guard.maxHp);
  const restored=new m.SceneTravel(fresh(),resources);
  await restored.restore(m.decodeRun(m.encodeRun(attempt)));
  const verifyKeeper=()=>{
   const enemies=restored.current.enemies.filter(e=>e.depot==='yardkeeper');
   assert.equal(enemies.length,1);assert.equal(enemies[0].hp,guard.hp);assert.equal(enemies[0].id,guard.id);
   assert.equal(restored.current.gear.bag.metalSword,1);
   assert(!m.claimPatchServo(restored.current));
  };
  verifyKeeper();
  const outside=exitHall(restored);
  assert(!outside.enemies.some(e=>e.depot==='yardkeeper')&&!outside.patchQuest.servoClaimed);
  enterHall(restored);verifyKeeper();
  defeatGuardian(restored.current,false);
  const cleared=new m.SceneTravel(fresh(),resources);
  await cleared.restore(m.decodeRun(m.encodeRun(restored)));
  assert(m.yardkeeperDefeated(cleared.current)&&!cleared.current.enemies.some(e=>e.depot==='yardkeeper'));
  assert(m.claimPatchServo(cleared.current));
  assert(exitHall(cleared).patchQuest.servoClaimed);
  enterHall(cleared);
  assert(!cleared.current.enemies.some(e=>e.depot==='yardkeeper')&&!m.claimPatchServo(cleared.current));
 }
 const questTrip=visitHall(world);
 const hall=questTrip.current;defeatGuardian(hall);
 assert(m.examinePatchSite(hall,'drive'));assert(!m.examinePatchSite(hall,'drive'));
 assert.equal(exitHall(questTrip),world);
 assert.deepEqual(m.patchJournal(world).entries.map(e=>e.id),['shelter','drive','scanner','bay','yardkeeper','recovered']);
 assert.equal(m.patchJournal(world).stage,'repair');assert.equal(world.bag.pallets,999);
 playerAt(world,robotDock);
 assert(m.beginPatchRepair(world),'No hammer or workshop is required');m.holdPatchRepair(world,true);step(world,120);
 assert(m.patchRepairProgress(world)>.3&&!q.servoInstalled);
 step(world,1,{x:1,y:0});assert(!world.patchRepair&&q.servoClaimed&&!q.servoInstalled,'Movement cancels without consuming');
 assert(m.beginPatchRepair(world));m.holdPatchRepair(world,true);step(world,60);world.player.hp-=1;step(world);
 assert(!world.patchRepair&&!q.servoInstalled,'Damage cancels the hold');world.player.hp=100;
 assert(m.beginPatchRepair(world));m.holdPatchRepair(world,true);step(world,60);m.holdPatchRepair(world,false);
 assert(!world.patchRepair&&!q.servoInstalled,'Release never leaves a background hold');
 assert(m.beginPatchRepair(world));m.holdPatchRepair(world,true);step(world,359);assert(!q.servoInstalled);
 step(world);assert(q.servoInstalled&&!world.patchRepair);assert(!m.beginPatchRepair(world),'The repair cannot be paid twice');
 assert(m.recruitPatch(world));assert(!m.recruitPatch(world));assert.equal(q.command,'follow');
 assert.match(world.notice,/following.*camp chest/,'Inviting P-04 replaces the prompt to speak to him');
 assert.equal(m.patchStatus(world).title,'P-04','The nickname waits for homecoming');
 const campLead=m.campLootChest(world);
 assert.deepEqual(m.patchMapLead(world),{x:campLead.x,y:campLead.y+78,label:'Camp chest'});

 // Follow the real authored route around Stillwater and over its bridge.
 // The test survivor opens the real camp gates before walking home; the NPC
 // never receives a teleport or collision exemption for water/structures.
 for(const p of m.layoutViews(world.layout).gates)(world.gateMotions??={})[p.id]={amount:1,target:1};
 const chest=m.campLootChest(world),home={x:chest.x,y:chest.y+78};
 const route=m.pathTo(world.player,home,world,Infinity,31);assert(route.length>20,'This is an actual outdoor route');route.push(home);
 world.repairCheckpoint=false;
 let routeIndex=0,walked=0,stalled=0,lastDistance=Infinity;
 for(let tick=0;tick<18000&&!q.suppliesDelivered;tick++){
  const target=route[routeIndex];
  if(target){
   const dx=target.x-world.player.x,dy=target.y-world.player.y,d=Math.hypot(dx,dy);
   if(d<10){routeIndex++;stalled=0;lastDistance=Infinity}
   else{
    if(d>=lastDistance-.01)stalled++;else stalled=0;lastDistance=d;
    assert(stalled<120,`Survivor route stalled at ${routeIndex}: ${JSON.stringify({target,player:{x:world.player.x,y:world.player.y},home,blocked:m.worldBlocked(world,target.x,target.y,19),robot:q.position,delivered:q.suppliesDelivered})}`);
    m.moveBody(world,world.player,dx/d*Math.min(285/60,d),dy/d*Math.min(285/60,d));walked++;
   }
  }
  const before={...q.position};step(world);
  assert(!m.worldBlocked(world,q.position.x,q.position.y,15),'Patch stays on clear physical ground');
  assert(Math.hypot(q.position.x-before.x,q.position.y-before.y)<=470/60+.01,'Recovery does not teleport');
 }
 assert(q.suppliesDelivered&&q.returnedToCamp,'The companion reaches the chest over the authored route');assert(world.repairCheckpoint);
 assert.equal(m.patchSpeech(world),'Supplies are in the chest.');
 assert.equal(world.notice,'P-04 is home · Speak to him by the chest.');
 assert.equal(m.patchStatus(world).title,'P-04');
 playerAt(world,q.position);assert(m.inspectPatch(world));finishLine(world);
 assert(!world.notice.includes('Speak to him'),'The invitation clears as soon as he introduces himself');
 assert(q.nameIntroduced,'The nickname is earned when Patch speaks his introduction');
 m.closePatchChat(world);
 assert.deepEqual(m.patchMapLead(world),{...q.position,label:'Patch'});
 assert.equal(m.patchStatus(world).title,'Patch');assert.equal(q.command,'stay');
 assert.equal(world.bag.pallets,999,'The parcel remains outside a full bag');
 let contents=m.lootChestContents(world,m.LOOT_CHEST_ID);assert.equal(contents.pallets,2);assert.equal(contents.scrap,2);
 const emptied=fresh(),emptiedState=m.ensurePatchQuest(emptied);
 Object.assign(emptiedState,{discovered:true,servoClaimed:true,servoInstalled:true,recruited:true,position:{...home}});
 emptied.lootChests={[m.LOOT_CHEST_ID]:{openedAt:0,rewardVersion:2,menuShown:true}};
 playerAt(emptied,site.approach);assert(!m.deliverPatchSupplies(emptied),'Homecoming waits for the survivor to be there');
 playerAt(emptied,home);assert(m.deliverPatchSupplies(emptied));assert.deepEqual(emptied.lootChests[m.LOOT_CHEST_ID].contents,{pallets:2,scrap:2});
 assert(!m.deliverPatchSupplies(world));step(world,120);assert.equal(contents.pallets,2);assert.equal(contents.scrap,2);
 assert.equal(JSON.stringify(world.layout),originalLayout,'Runtime progress never mutates the editor layout');

 // Exercise the bedside, the chest apron, and the actual stopping point on
 // the walked escort route. A solid camp prop can close an individual approach.
 const meeting=fresh(),actor=m.ensurePatchQuest(meeting),neutral={x:0,y:0};
 meeting.enemies=[];meeting.animals=[];meeting.survivalEnabled=false;
 for(const [robot,repaired] of [[site.robot,false],[home,true],[q.position,true]]){
  Object.assign(actor,{position:{...robot},discovered:true,servoInstalled:repaired,servoClaimed:repaired,
   recruited:repaired,returnedToCamp:repaired,suppliesDelivered:repaired,command:'stay'});
  const starts=[[0,0],[37,23],[65,22],...Array.from({length:16},(_,n)=>[74*Math.cos(n*Math.PI/8),74*Math.sin(n*Math.PI/8)])];
  let checked=0,alreadyClear=0;
  for(const [index,[dx,dy]] of starts.entries()){
   const start={x:robot.x+dx,y:robot.y+dy};playerAt(meeting,start);
   const accessible=!m.worldBlocked(meeting,start.x,start.y,19)&&m.inspectPatch(meeting);
   if(index===0||robot===home&&index===1)assert(accessible,'Coincident feet and the photographed camp approach must be reachable');
   if(!accessible)continue;
   checked++;
   for(let tick=0;tick<65;tick++){
    const before={x:meeting.player.x,y:meeting.player.y};
    if(index<2)m.stepCampPlaySession(meeting,neutral,false,false);
    else{m.movePlayer(meeting,m.patchMeetingInput(meeting,neutral));step(meeting)}
    const travelled=Math.hypot(meeting.player.x-before.x,meeting.player.y-before.y);
    assert(travelled<=2.7,'The entrance walks at a normal gentle pace');
    assert(!m.worldBlocked(meeting,meeting.player.x,meeting.player.y,19));
    assert(m.withinActionReach(meeting,actor.position,80)&&m.patchChat(meeting),'Physical staging retains conversation access');
   }
   assert.deepEqual(actor.position,robot,'The stranded or waiting robot stays put');
   assert(Math.abs(meeting.player.x-robot.x)>=61,'The survivor clears the optic from approach '+JSON.stringify({dx,dy,robot,repaired,player:meeting.player}));
   const settledDx=meeting.player.x-actor.position.x,settledDy=meeting.player.y-actor.position.y;
   if(repaired&&settledDy>0&&settledDy<Math.abs(settledDx)*.4){
    assert.equal(actor.direction,settledDx>0?'down-right':'down-left','The shallow side of the chest still shows the optic');
   }
   if(Math.abs(dx)>=61){
    alreadyClear++;assert.deepEqual({x:meeting.player.x,y:meeting.player.y},start,'A clear composition needs no step');
   }
   if(robot===home&&index===1){
    assert.equal(actor.direction,'down-right','The homecoming shows the painted amber eye in three-quarter view');
    assert.equal(meeting.player.direction,'left','The survivor faces the rescuer in profile');
   }
   m.closePatchChat(meeting);
  }
  assert(checked>=9&&alreadyClear>0,'Exercise both overlapping and unobstructed views from the usable directions');
 }
 playerAt(meeting,actor.position);assert(m.inspectPatch(meeting));m.stepCampPlaySession(meeting,neutral,false,false);
 const steer={x:0,y:1};assert.equal(m.patchMeetingInput(meeting,steer),steer,'The first movement input takes over');
 assert.equal(m.patchMeetingInput(meeting,neutral),neutral,'Releasing the stick does not resume the entrance');
 m.closePatchChat(meeting);

 // All commands are physical. Stay is stable, and Return uses the walked
 // ground trail even when the camera's texture-stream mask is elsewhere.
 playerAt(world,q.position);assert(m.commandPatch(world,'follow'));
 assert.equal(m.patchMapLead(world),undefined,'Nearby followers leave the atlas clear');
 assert.deepEqual(m.patchMapLead({...world,player:{...world.player,...site.approach}}),{...q.position,label:'Patch'},'A separated follower can be located again');
 const away=m.pathTo(world.player,site.approach,world,Infinity,31).slice(0,15);assert(away.length);
 for(const target of away){for(let i=0;i<180;i++){
  const dx=target.x-world.player.x,dy=target.y-world.player.y,d=Math.hypot(dx,dy);if(d<10)break;
  m.moveBody(world,world.player,dx/d*Math.min(285/60,d),dy/d*Math.min(285/60,d));step(world);
 }}
 step(world,90);playerAt(world,q.position);assert(m.commandPatch(world,'stay'));const stayed={...q.position};step(world,90);assert.deepEqual(q.position,stayed);
 assert(m.commandPatch(world,'camp'));world.outdoorReady=new Set();
 for(let i=0;i<3000&&q.command!=='stay';i++)step(world);
 world.outdoorReady=undefined;assert.equal(q.command,'stay',`Patch returns over known ground even off camera: ${JSON.stringify({pos:q.position,home,trail:q.homeTrail})}`);
 assert(Math.hypot(q.position.x-home.x,q.position.y-home.y)<80);

 // Isolate follower ergonomics from the authored world without replacing the
 // actual collision, movement, routing, interaction or quest implementation.
 const follower=(player={x:1300,y:1000},position={x:1000,y:1000})=>{
  const w=m.createWorld({...m.emptyLayout(),spawn:player});w.editorPreview=true;w.progression=structuredClone(world.progression);
  w.patchQuest={...structuredClone(q),position:{...position},command:'follow',moving:false,walkDistance:0,followTrail:[],homeTrail:[]};return w;
 };
 const corner=follower({x:1040,y:1000},{x:960,y:1000});
 const wallId='patch-corner-fixture';m.ASSET_BY_ID.set(wallId,{id:wallId,name:'Corner fixture',group:'Test',image:'/fixture.webp',crop:[0,0,20,180],anchor:[10,90],width:20,height:180,solid:true,role:'prop',body:[{x:0,y:0,hw:10,hh:90}]});
 corner.layout={...corner.layout,items:[{id:wallId,assetId:wallId,x:1000,y:1000,scale:1,solid:true,role:'prop',roof:'auto'}]};
 assert.equal(m.patchInteraction(corner),null,'A wall blocks conversation even at short straight-line distance');
 corner.player.x=970;assert(m.inspectPatch(corner));corner.player.x=1040;
 assert(!m.choosePatchChat(corner,'ask')&&!m.patchChat(corner),'A wall breaks a conversation before a stale response can be selected');
 for(let i=0;i<480;i++){step(corner);assert(!m.worldBlocked(corner,corner.patchQuest.position.x,corner.patchQuest.position.y,15))}
 assert(corner.patchQuest.position.x>1025,'The follower rounds the wall instead of stopping within 88 units on its far side');

 const catching=follower({x:1219,y:1000});let before={...catching.patchQuest.position};step(catching);
 const firstStride=Math.hypot(catching.patchQuest.position.x-before.x,catching.patchQuest.position.y-before.y);
 catching.player.x=catching.patchQuest.position.x+221;before={...catching.patchQuest.position};step(catching);
 const secondStride=Math.hypot(catching.patchQuest.position.x-before.x,catching.patchQuest.position.y-before.y);
 assert(firstStride<1&&secondStride>firstStride,'The motor takes up speed from a standstill');
 assert(Math.abs(firstStride-secondStride)<.5,'Crossing the old catch-up threshold does not abruptly switch walking speed');
 assert.equal(m.patchStatus(catching).line,'With you.');
 // Start with the recorded stride of a pre-upgrade save. Watch the actual follower accelerate,
 // switch sheets at both footfall boundaries, slow down, and plant its feet.
 const changing=follower({x:1143,y:1000});
 const gait=changing.patchQuest,changes=[];
 delete gait.gaitDistance;delete gait.running;gait.walkDistance=105;
 const modulo=n=>(n%112+112)%112;
 let previousPhase=105,previousTravel=105;
 for(let tick=0;tick<450;tick++){
  const input=tick<340?{x:1,y:0}:{x:0,y:0};
  const previousSample=m.samplePlayer(changing),wasRunning=!!gait.running;
  const origin={...gait.position};
  m.movePlayer(changing,input,tick>=120&&tick<240);step(changing);
  const moved=Math.hypot(gait.position.x-origin.x,gait.position.y-origin.y);
  assert(Math.abs(gait.walkDistance-modulo(previousTravel+moved))<1e-6,'The ground odometer is independent of the active gait');
  const phase=gait.gaitDistance,advance=modulo(phase-previousPhase);
  assert(advance>=moved*.87-1e-6&&advance<=moved*1.08+1e-6,'Calibrated foot travel preserves the phase through acceleration and braking');
  if(wasRunning!==!!gait.running){
   assert(gait.moving,'A walking/running transition happens while travelling');
   assert.notEqual(Math.floor(phase/56),Math.floor(previousPhase/56),'Both gaits switch at the same planted foot');
   const beforeContact=m.presentPlayer(changing,previousSample,0).presentedPatch;
   const afterContact=m.presentPlayer(changing,previousSample,1).presentedPatch;
   assert.equal(!!beforeContact.running,wasRunning);assert.equal(!!afterContact.running,!!gait.running);
   changes.push(!!gait.running);
  }
  previousPhase=phase;previousTravel=gait.walkDistance;
 }
 assert.deepEqual(changes,[true,false],'One sprint produces one run and one return to walking');
 assert(!gait.moving,'Both clocks and the gait settle with the companion');
 // Measure the real follower, rather than calling the stride calculation.
 // A faster approach changes cadence, not the distance covered by the same
 // painted stride. Running uses its own longer step after a shared contact.
 const groundStride=(speed,running)=>{
  const w=follower({x:1200,y:1000}),q=w.patchQuest;
  q.gaitDistance=0;q.running=false;
  let travel=0,cycles=0;
  for(let tick=0;tick<240;tick++){
   w.player.x=q.position.x+88+speed/4;
   const origin={...q.position},phase=q.gaitDistance;
   step(w);
   if(tick<120)continue;
   assert.equal(!!q.running,running,'The measured approach uses the intended gait');
   travel+=Math.hypot(q.position.x-origin.x,q.position.y-origin.y);
   cycles+=modulo(q.gaitDistance-phase)/112;
  }
  return travel/cycles;
 };
 const walkingStrides=[groundStride(240,false),groundStride(320,false)];
 const runningStrides=[groundStride(365,true),groundStride(440,true)];
 assert(Math.abs(walkingStrides[0]-walkingStrides[1])<.1,'Walking foot travel stays fixed at different approach speeds');
 assert(Math.abs(runningStrides[0]-runningStrides[1])<.1,'Running foot travel stays fixed at different catch-up speeds');
 assert(walkingStrides.every(n=>n>90&&n<118),'A walking cycle covers the shorter painted step');
 assert(runningStrides.every(n=>n>120&&n<145),'Running covers a longer painted step without the old skating stride');
 const settled=follower();let walkedDistance=0;
 for(let i=0;i<180;i++){before={...settled.patchQuest.position};step(settled);walkedDistance+=Math.hypot(settled.patchQuest.position.x-before.x,settled.patchQuest.position.y-before.y)}
 const gap=Math.hypot(settled.player.x-settled.patchQuest.position.x,settled.player.y-settled.patchQuest.position.y);
 assert(gap>80&&gap<=91,'The intentional stand-off leaves the tool action available');
 assert.equal(m.patchInteraction(settled),null);
 assert(Math.abs(settled.patchQuest.walkDistance-walkedDistance%112)<1e-6,'Walking frames remain driven by actual ground travel');
 const rest={...settled.patchQuest.position},restGait=settled.patchQuest.walkDistance;step(settled,90);
 assert.deepEqual(settled.patchQuest.position,rest);assert.equal(settled.patchQuest.walkDistance,restGait);assert(!settled.patchQuest.moving,'Settled feet do not creep or cycle the gait');
 settled.player.x=settled.patchQuest.position.x+76;step(settled,30);assert.deepEqual(settled.patchQuest.position,rest,'Patch does not back away when approached');
 assert.equal(m.patchInteraction(settled)?.target,'robot');assert(m.commandPatch(settled,'stay'));
 assert.equal(m.patchStatus(settled).line,'I will wait here.','Waiting away from camp does not claim shelter occupancy');
 const talking=follower({x:1040,y:1000});talking.patchQuest.command='camp';talking.patchQuest.homeTrail=[{x:700,y:1000}];
 assert.equal(m.patchStatus(talking).line,'On my way home.');
 talking.patchQuest.moving=true;talking.patchQuest.direction='left';
 assert(m.inspectPatch(talking));assert(!talking.patchQuest.moving,'Starting a conversation plants both feet while the simulation continues');
 assert.equal(talking.patchQuest.direction,'right','A repaired Patch turns to the person he is talking to');
 const talkingPosition={...talking.patchQuest.position};step(talking,90);
 assert.deepEqual(talking.patchQuest.position,talkingPosition,'Opening conversation pauses Return to camp without changing its command');
 assert.equal(talking.patchQuest.command,'camp');m.closePatchChat(talking);step(talking,30);
 assert(talking.patchQuest.position.x<talkingPosition.x,'Closing conversation resumes the selected command');
 const signalling=fresh();let pulses=0,lit=false;
 for(let tick=0;tick<324;tick++){signalling.tick=tick;const next=m.patchBeacon(signalling)>.5;if(next&&!lit)pulses++;lit=next}
 assert.equal(pulses,3,'The unrepaired beacon matches the three-flash clue');
 signalling.weather={reducedMotion:true};const steady=m.patchBeacon(signalling);
 for(const tick of [0,54,108,250]){signalling.tick=tick;assert.equal(m.patchBeacon(signalling),steady,'Reduced motion keeps the beacon steady')}

 // Reading after recruitment never resets discovery or unique grants.
 playerAt(world,{x:chest.x,y:chest.y+45});world.lootChestId=m.LOOT_CHEST_ID;world.stationPanel='rare-cache';
 assert(m.readPatchNote(world));assert(q.noteRead&&q.suppliesDelivered&&q.servoInstalled);
 const missing=fresh();missing.layout={...missing.layout,items:missing.layout.items.filter(p=>p.id!==m.PATCH_ROUTE_IDS.shelter)};
 const missingChest=m.campLootChest(missing);missing.lootChests={[m.LOOT_CHEST_ID]:{openedAt:0,menuShown:true,rewardVersion:2,contents:{}}};
 missing.lootChestId=m.LOOT_CHEST_ID;missing.stationPanel='rare-cache';playerAt(missing,{x:missingChest.x,y:missingChest.y+45});
 assert(m.readPatchNote(missing),'Owner removal cannot hide the paper');assert.equal(m.patchMapLead(missing),undefined,'No ghost lead for missing scenery');assert(!m.patchInteraction({...missing,stationPanel:undefined}));

 // Exercise the same primary-action controller and simulation loop that both
 // web and native use, including the opening/reveal and range guards.
 const integrated=fresh(),controller=new m.FieldKitController();
 integrated.enemies=[];integrated.animals=[];integrated.loot=[];integrated.survivalEnabled=false;
 const liveStep=(n=1,input={x:0,y:0})=>{for(let i=0;i<n;i++)m.stepCampPlaySession(integrated,input,false,false)};
 const integratedChest=m.campLootChest(integrated);playerAt(integrated,{x:integratedChest.x,y:integratedChest.y+45});
 let shown=controller.sample(integrated).action;assert(shown.key.startsWith('rare-chest:'));assert(controller.press(integrated,shown));controller.release();
 liveStep(m.LOOT_CHEST_OPEN_TICKS+m.LOOT_CHEST_REVEAL_HOLD_TICKS);assert.equal(integrated.stationPanel,'rare-cache');
 assert(m.readPatchNote(integrated));assert.deepEqual(m.patchMapLead(integrated),{...site.approach,label:'Rescue shelter'});
 const preservedWaypoint={x:270,y:300,sceneId:'camp'};integrated.waypoint=preservedWaypoint;
 assert.equal(m.patchMapLead({...integrated,scene:{id:'bunker'}}),undefined,'Camp leads stay outdoors');
 integrated.stationPanel='patch-note';assert(m.atStation(integrated));
 controller.sample(integrated);assert.equal(integrated.stationPanel,'patch-note','Paper stays open beside its chest');
 liveStep();assert(!integrated.notice?.startsWith('Quest added'),'Wait until the letter is closed');
 integrated.player.x+=500;controller.sample(integrated);assert.equal(integrated.stationPanel,undefined,'The paper closes outside chest range');
 liveStep();assert.match(integrated.notice,/Quest added/);
 const expires=integrated.noticeUntil;
 liveStep(180);assert(expires<m.timeOf(integrated)&&integrated.noticeUntil===expires,'The journal announcement expires once');
 playerAt(integrated,{x:site.robot.x,y:site.robot.y+45});shown=controller.sample(integrated).action;
 assert.equal(shown.label,'INSPECT');assert(controller.press(integrated,shown));controller.release();
 assert.equal(integrated.stationPanel,undefined);assert(!m.atStation(integrated));assert(m.patchChat(integrated));
 const startedX=integrated.player.x;liveStep(3,{x:1,y:0});assert(integrated.player.x>startedX,'Player movement continues during a conversation');assert(m.patchChat(integrated));
 integrated.player.x+=300;liveStep();assert(!m.patchChat(integrated),'Walking away ends the live exchange');
 playerAt(integrated,robotDock);assert(m.inspectPatch(integrated));finishLine(integrated);
 assert(m.choosePatchChat(integrated,'borrow-scanner'));assert(!m.patchChat(integrated));
 const journey=visitHall(integrated),room=journey.current;defeatGuardian(room);
 assert(integrated.patchQuest.depotCabinetScanned);
 shown=controller.sample(room).action;
 assert.equal(shown.key,'patch:drive');assert(controller.press(room,shown));controller.release();
 assert.equal(exitHall(journey),integrated);
 assert(integrated.patchQuest.servoClaimed);assert(!integrated.stationPanel);
 playerAt(integrated,robotDock);shown=controller.sample(integrated).action;
 assert.equal(shown.label,'TALK');assert(controller.press(integrated,shown));controller.release();
 assert(m.patchChat(integrated),'The player can still ask about the part before fitting it');m.closePatchChat(integrated);
 shown=controller.sample(integrated).repairAction;
 assert.equal(shown.key,'patch:repair');assert(shown.repair&&shown.patchRepair&&!shown.disabled);
 assert(controller.pressRepair(integrated,shown));assert(controller.holdingRepair);liveStep(90);
 assert.equal(controller.sample(integrated).repairAction.target.detail,'Opening the drive housing');
 assert.equal(controller.sample(integrated).repairAction.label,'HOLD');assert(m.patchRepairProgress(integrated)>.24);
 controller.release();assert(!integrated.patchRepair&&!integrated.patchQuest.servoInstalled);
 shown=controller.sample(integrated).repairAction;assert(controller.pressRepair(integrated,shown));liveStep(30);controller.cancel();
 assert(!integrated.patchRepair,'Input reset/background cancellation cannot retain a held repair');
 shown=controller.sample(integrated).repairAction;assert(controller.pressRepair(integrated,shown));liveStep(180);assert.equal(controller.sample(integrated).repairAction.target.detail,'Seating the servo');
 liveStep(179);assert.equal(controller.sample(integrated).repairAction.target.detail,'Calibrating the joint');assert(!integrated.patchQuest.servoInstalled);
 liveStep();assert(integrated.patchQuest.servoInstalled&&!integrated.patchRepair);controller.release();
 assert.equal(controller.sample(integrated).action.key,'patch:robot');
 assert.equal(integrated.waypoint,preservedWaypoint,'The chapter never replaces the player’s navigation pin');
 integrated.phase='over';assert.equal(m.patchInteraction(integrated),null);assert(!m.recruitPatch(integrated));

 // The published camp now has permanent road openings. Owner-authored and
 // older saves can retain the real retired gate geometry: that closing gate
 // must also wait for the companion's feet, without allowing shut-gate travel.
 const gated=fresh(),gatedState=m.ensurePatchQuest(gated),gateArt=JSON.parse(fs.readFileSync('src/camp-perimeter-art.json','utf8')).find(a=>a.gate);assert(gateArt);
 if(!m.ASSET_BY_ID.has(gateArt.id))m.ASSET_BY_ID.set(gateArt.id,{...gateArt,crop:[0,0,...gateArt.size],anchor:gateArt.anchor.map((v,i)=>v*gateArt.size[i]),perimeter:'gate',role:'prop',body:[],solid:true});
 const gate={id:'patch-gate-fixture',assetId:gateArt.id,x:site.approach.x+800,y:site.approach.y,scale:1,solid:true,role:'prop'};
 gated.layout={...gated.layout,items:[...gated.layout.items,gate]};
 Object.assign(gatedState,{discovered:true,servoClaimed:true,servoInstalled:true});
 const leaf=m.gateColliders(gate,0).find(c=>c.id.endsWith(':leaf-closed'));assert(leaf);
 gated.enemies=[];gated.animals=[];playerAt(gated,site.approach);gatedState.position={x:(leaf.x+leaf.ex)/2,y:(leaf.y+leaf.ey)/2};
 gated.gateMotions={[gate.id]:{amount:1,target:0,held:true,clearFor:0}};
 for(let i=0;i<60;i++)m.stepGates(gated,1/60);assert.equal(gated.gateMotions[gate.id].amount,1);
 gatedState.position={...site.robot};for(let i=0;i<20;i++)m.stepGates(gated,1/60);assert.equal(gated.gateMotions[gate.id].amount,0);

 // Real production serializers retain the exact milestones/trails and reject
 // corrupt linked states. Native and web both discard a held repair input.
 const travel=new m.SceneTravel(world,{pin(){},prepare:async()=>{},ready:()=>true});
 world.patchRepair={worked:2,duration:6,held:true,updatedAt:world.tick/60,origin:{x:0,y:0},hp:100,hurtUntil:0};
 const encoded=m.encodeRun(travel);assert(encoded&&!encoded.includes('patchRepair'));
 const active=snapshot=>snapshot.worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
 const loaded=active(m.decodeRun(encoded));assert.deepEqual(loaded.patchQuest,q);assert(!loaded.patchRepair);
 const values=new Map(),store=new m.NativeRunSaveStore({async getItem(key){return values.get(key)??null},async setItem(key,value){values.set(key,value)}});
 const prepared=store.prepare(travel);assert(prepared&&!prepared.text.includes('patchRepair'));await store.save(prepared);assert.equal(store.error,'');
 assert.deepEqual(active(await store.load()).patchQuest,q);
 const raw=JSON.parse(encoded),preGait=structuredClone(raw),old=structuredClone(raw);
 const legacyWalker=active(preGait).patchQuest;delete legacyWalker.running;delete legacyWalker.gaitDistance;
 assert.equal(active(m.decodeRun(JSON.stringify(preGait))).patchQuest.walkDistance,legacyWalker.walkDistance,'A previous-release walker retains its saved phase');
 delete active(old).patchQuest;
 const migrated=active(m.decodeRun(JSON.stringify(old)));assert(migrated.patchQuest&&!migrated.patchQuest.noteRead&&!migrated.patchQuest.servoClaimed,'An older run gains fresh optional quest facts');
 // In the previous release, Patch could be told to wait on the ground now
 // occupied by the hauler. A restored companion and its trails must stay usable.
 const priorRoute=structuredClone(raw),priorWorld=active(priorRoute);
 const routeIds=Object.values(m.PATCH_ROUTE_IDS);
 priorWorld.layout.items=priorWorld.layout.items.filter(item=>!routeIds.some(id=>item.id===id||item.id.startsWith(id+'-')));
 delete priorWorld.layout.patchRouteVersion;
 const footprint={x:hauler.placement.x,y:hauler.placement.y},safeGround=hauler.approach;
 assert(!m.layoutBlocked(priorWorld.layout,footprint.x,footprint.y,15));
 assert(m.layoutBlocked(layout,footprint.x,footprint.y,15));
 Object.assign(priorWorld.patchQuest,{position:footprint,command:'stay',homeTrail:[safeGround,footprint],followTrail:[footprint,safeGround]});
 const restored=active(m.decodeRun(JSON.stringify(priorRoute))),companion=restored.patchQuest;
 assert.equal(restored.layout.patchRouteVersion,1);
 assert(!m.worldBlocked(restored,companion.position.x,companion.position.y,15),'Move Patch onto clear ground beside the new hauler');
 assert(Math.hypot(companion.position.x-footprint.x,companion.position.y-footprint.y)<150);
 assert.deepEqual(companion.homeTrail,[safeGround]);assert.deepEqual(companion.followTrail,[safeGround]);
 assert.equal(companion.command,'stay');assert(companion.suppliesDelivered);
 priorWorld.patchQuest.position=safeGround;
 assert.deepEqual(active(m.decodeRun(JSON.stringify(priorRoute))).patchQuest.position,safeGround,'Keep a waiting companion on undisturbed ground');
 for(const corrupt of [
  v=>v.gaitDistance=-1,v=>v.gaitDistance=113,v=>v.running='yes',v=>v.version=2,v=>v.position.x=NaN,v=>v.servoClaimed=false,v=>v.discovered=false,v=>v.servoInstalled=false,
  v=>v.recruited=false,v=>v.returnedToCamp=false,v=>v.command='fly',v=>v.dispatchRead='true',v=>v.diagnosed=false,v=>v.footprintsFound=4,v=>v.scannerLoaned=false,v=>v.homeTrail=[{x:1e9,y:0}],v=>v.followTrail=null,
 ]){const bad=structuredClone(raw);corrupt(active(bad).patchQuest);assert.throws(()=>m.decodeRun(JSON.stringify(bad)),/Patch|patch|companion|incomplete|supported/)}
 const newRun=fresh(),newState=m.ensurePatchQuest(newRun);assert(!newState.noteRead&&!newState.servoClaimed&&!newState.suppliesDelivered);assert(!newRun.lootChests?.[m.LOOT_CHEST_ID]);
 console.log(`PASS: stage-aware atlas leads, separate conversation and repair controls, staged feedback, homecoming, journal evidence, scanner handoff, maintenance tunnel, guarded hall scan and unique W-6 pickup (${searchSteps} movement ticks), late note discovery, full-bag unique claims, movement/damage/release cancellation, exact six-second repair, authored bridge journey (${walked} movement ticks), physical follow/stay/return, wall-corner approach, smooth catch-up and stable tool-safe stopping, shared footfalls at both gait transitions, legacy stride migration, travel-driven gait, conversation pause/resume, once-only chest parcel, owner-removal paper, actual FieldKit/controller/studio-loop repair and range guards, companion gate occupancy, fresh-run reset, strict web/native round trips and transient-input omission.`);
}finally{fs.rmSync(temporary,{recursive:true,force:true})}
