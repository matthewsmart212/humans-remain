import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'patch-scanner-'));
try{
 const output=path.join(temp,'model.cjs');
 const modules=['patch-drive-site','patch-scanner','patch-scanner-trail','patch-quest','patch-chat','patch-placement','patch-field-notes','patch-map','studio-play','survival-engine','run-save','scene-travel','imported-art','river-collision','field-kit','quick-items','depot-hatches','depot-shaft','robot-yard-rooms','patch-journal','scene-collision'];
 await build({stdin:{contents:modules.map(id=>`export * from './src/${id}'`).join('\n'),resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:output,logLevel:'error'});
 const m=createRequire(import.meta.url)(output);
 const src=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json','utf8'));m.installImportedArt(src.records);
 const layout=m.placePatchMaintenanceStation(src.layout),w=m.createCampPlaySession(layout,undefined,'survival');
 const q=m.ensurePatchQuest(w),site=m.patchRescueSite(layout),post=m.patchRouteSite(layout,'dispatch');
 Object.assign(w.player,site.approach);
 assert(!m.patchScannerAvailable(w)&&!m.pulsePatchScanner(w));
 function choose(id,world=w){
  while(m.patchChat(world).choices.some(choice=>choice.id==='more'))assert(m.choosePatchChat(world,'more'));
  assert(m.choosePatchChat(world,id),`Missing or inactive conversation reply ${id}`);
 }
 assert(m.inspectPatch(w));assert(!m.borrowPatchScanner(w));choose('borrow-scanner');
 assert(!m.patchChat(w)&&!m.borrowPatchScanner(w));
 assert(m.validPatchQuest(q));assert(m.validPatchQuest({...q,scannerLoaned:undefined}));
 assert(!m.validPatchQuest({...q,diagnosed:false}));assert(!m.validPatchQuest({...q,scannerLoaned:'yes'}));
 assert(m.isPatchScannerOn(w)&&q.scannerOn===true,'Borrowing powers on the equipped scanner');
 assert(!m.validPatchQuest({...q,scannerOn:'yes'}),'Saved power must be a boolean');
 assert(m.patchScannerAvailable(w));assert.equal(m.patchMapLead(w).kind,'hatch');
 // A patrol at the yard hatch used to replace CLIMB with TURN OFF until
 // two seconds after the last threat. Test both live danger and the grace period.
 for(const hatch of m.depotHatches){
  const kit=new m.FieldKitController();
  const p={...w.player,...hatch.surface,equipped:'scanner'};
  const escaping={...w,player:p,gateMotions:{},patchQuest:structuredClone(q),
   enemies:[{kind:'scrap-walker',hp:1,x:p.x+200,y:p.y}]};
  const climb=kit.sample(escaping).action;
  assert.equal(climb.key,hatch.id);
  assert(m.selectQuickItem(escaping,'fists'));
  assert(kit.sample(escaping).action.attack,'Normal combat actions retain priority');
  assert(!kit.press(escaping,climb),'A stale climb cannot replace an attack');
  assert(m.selectQuickItem(escaping,'scanner'));
  escaping.enemies=[];
  escaping.tick+=30;
  assert(kit.sample(escaping).combat);
  p.x+=160;
  assert(!kit.press(escaping,climb),'Moving away still cancels a climb');
  assert.equal(kit.sample(escaping).action.label,'TURN OFF');
  p.x-=160;
  assert(kit.press(escaping,kit.sample(escaping).action));kit.release();
  assert.equal(escaping.gateMotions[hatch.id].target,1);
  assert(kit.sample(escaping).action.disabled,'A lifting lid cannot be opened twice');
  assert(m.isPatchScannerOn(escaping));
 }
 const shaft={...w,scene:m.DEPOT_SHAFT_SCENE,patchQuest:structuredClone(q),
  player:{...w.player,...m.DEPOT_SHAFT_SCENE.spawns.outside}};
 assert(m.pulsePatchScanner(shaft)&&m.samplePatchScan(shaft).opacity===1,'Scanner keeps working underground');
 assert.match(m.patchScannerHint(shaft),/ladder/i);
 assert(m.togglePatchScanner(shaft)&&!m.isPatchScannerOn(shaft));
 assert(!shaft.patchQuest.depotCabinetScanned&&!m.claimPatchServo(shaft));
 const tracks=m.patchScannerTrail(layout,'footprints'),work=m.patchScannerTrail(layout,'haulage');
 assert(tracks.length>50&&work.length>50);
 assert(tracks.every(t=>!m.onPatchBridge(t)&&['right-tread','left-skid'].includes(t.kind)));
 assert(work.every(t=>!m.onPatchBridge(t)&&['rope','crawler'].includes(t.kind)));
 function sample(origin,direction,world=w){
  // Let previously revealed marks expire before beginning a new observation.
  world.tick+=240;Object.assign(world.player,origin,{direction,equipped:'scanner'});
  m.stepPatchScanner(world);world.tick+=12;m.stepPatchScanner(world);
  return m.samplePatchScan(world);
 }
 // The old logging road leads to a retired drive. Its crawler tracks are
 // only evidence in a prior investigation or on maps with a working hauler.
 const cleat=work.find(p=>p.kind==='crawler');
 const near={x:cleat.x-45*Math.cos(cleat.angle),y:cleat.y-45*Math.sin(cleat.angle)};
 const towards=m.facing(cleat.x-near.x,cleat.y-near.y);
 assert(!sample(near,towards).prints.some(p=>p.kind==='crawler'));
 assert(!sample(post.approach,'left').prints.some(p=>p.kind==='rope'));

 const carrying={...q,servoClaimed:true,depotCabinetScanned:true};
 const hall=m.robotYardRooms.find(room=>room.id===m.RESTORATION_HALL_ID);
 const returning={...w,player:{...w.player,...m.hallBench},scene:hall,patchQuest:carrying};
 const exit=m.patchMapLead(returning);
 assert(m.inSceneArea(hall.portals[0].area,exit.x,exit.y),'The lead is inside the south exit');
 assert.match(m.patchObjective(returning),/south doors/);
 assert.match(m.fieldNoteTracker(returning),/South doors/);
 returning.scene=undefined;
 Object.assign(returning.player,m.hallDoor);
 const [west,yard]=m.depotHatches;
 assert.deepEqual(m.patchMapLead(returning),{...yard.surface,label:'Yard hatch'});
 assert.match(m.patchObjective(returning),/stairs/);
 assert.match(m.fieldNoteTracker(returning),/hatch/);
 const mark=m.yardScannerTrail(returning)[1];
 assert(sample({x:mark.x-60,y:mark.y},'right',returning).prints.length,'Retrace the yard steps after taking the W-6');
 assert.match(m.patchScannerHint(returning),/hatch/);
 returning.scene=m.DEPOT_SHAFT_SCENE;
 sample(yard.below,'down-left',returning);
 assert.deepEqual(m.patchMapLead(returning),{...west.below,label:'West stairs'});
 assert.match(m.patchScannerHint(returning),/west stairs/);
 assert.match(m.patchObjective(returning),/southwest/);
 returning.scene=undefined;
 sample(west.surface,'up',returning);
 assert.equal(m.patchMapLead(returning).label,'P-04');
 assert.equal(m.samplePatchScan(returning).prints.length,0,'Outside, the player is no longer led back into the yard');
 assert.match(m.patchScannerHint(returning),/Return to P-04/);
 sample(site.approach,'left',returning);
 assert(!m.patchScannerHint(returning),'The scanner stops sending us to P-04 once we can speak to him');
 const sampleAtCot=sample(site.approach,'left');
 assert.deepEqual(new Set(sampleAtCot.prints.map(p=>p.kind)),new Set(['right-tread','left-skid']),'Looking at his sole shows two different marks');
 // Exercise the actual HUD controller: one physical hold cannot toggle twice,
 // stale actions cannot flip power back, and switching tools preserves the choice.
 const powerWorld={...w,player:{...w.player},patchQuest:structuredClone(q)},powerQuest=powerWorld.patchQuest;
 assert(sample(site.approach,'up-right',powerWorld).prints.length);
 Object.assign(powerWorld.player,{x:14000,y:14000});
 const controller=new m.FieldKitController(),turnOff=controller.sample(powerWorld).action;
 assert.equal(turnOff.label,'TURN OFF');assert(!turnOff.disabled&&!turnOff.attack);
 const notice=powerWorld.notice;
 assert(controller.press(powerWorld,turnOff));assert.equal(powerQuest.scannerOn,false);
 assert.equal(controller.holdingAttack,false);assert(!powerWorld.attackQueuedUntil);
 assert(!controller.press(powerWorld,controller.sample(powerWorld).action),'A held action cannot toggle repeatedly');
 controller.release();assert(!controller.press(powerWorld,turnOff),'A stale on-state action cannot toggle the off-state device');
 assert.equal(controller.sample(powerWorld).action.label,'TURN ON');
 assert.equal(powerWorld.notice,notice,'Power toggles do not repeat tutorial banners');
 const offFrame=m.samplePatchScan(powerWorld);
 assert(offFrame.equipped&&offFrame.opacity===0&&offFrame.prints.length===0,'Off removes all light and marks while retaining the physical held scanner');
 const beforeOff=powerQuest.footprintsFound,unseen=tracks.find(mark=>mark.section===2);
 Object.assign(powerWorld.player,{x:unseen.x+45,y:unseen.y,direction:'left'});powerWorld.tick+=180;
 assert(!m.stepPatchScanner(powerWorld)&&!m.pulsePatchScanner(powerWorld));
 assert.equal(powerQuest.footprintsFound,beforeOff,'Powered-off scanning cannot advance the quest');
 assert(!m.patchScannerHint(powerWorld));
 assert(m.selectQuickItem(powerWorld,'fists'));assert(!m.togglePatchScanner(powerWorld),'A stowed scanner cannot be toggled');
 assert(m.selectQuickItem(powerWorld,'scanner'));assert(!m.isPatchScannerOn(powerWorld),'Re-equipping keeps an explicit off choice');
 const powerSave=m.encodeRun(new m.SceneTravel(powerWorld,{pin(){},prepare:async()=>{},ready:()=>true}));
 const powerRestored=m.decodeRun(powerSave).worlds.find(([id])=>id==='camp')[1];
 assert.equal(powerRestored.patchQuest.scannerOn,false);assert.equal(powerRestored.player.equipped,'scanner');
 assert.equal(m.samplePatchScan(powerRestored).opacity,0,'Save/resume keeps the scanner off');
 Object.assign(powerWorld.player,{x:14000,y:14000});
 const turnOn=controller.sample(powerWorld).action;assert(controller.press(powerWorld,turnOn));controller.release();
 assert(m.isPatchScannerOn(powerWorld));assert.equal(m.samplePatchScan(powerWorld).opacity,1);
 Object.assign(powerWorld.player,site.approach);
 assert(controller.sample(powerWorld).action.key.startsWith('patch:'),'Nearby quest interactions retain priority over scanner power');
 assert(m.togglePatchScanner(powerWorld),'The compact fallback can still switch power beside a quest interaction');
 assert(controller.sample(powerWorld).action.key.startsWith('patch:'));
 const legacyPower={...powerWorld,patchQuest:{...powerQuest,scannerOn:undefined}};
 assert(m.isPatchScannerOn(legacyPower),'Owned legacy scanners without a saved preference default on');
 const frame=sample(site.approach,'up-right');assert(frame.prints.length>=2);
 assert.deepEqual(new Set(frame.prints.map(p=>p.kind)),new Set(['right-tread','left-skid']));
 assert(frame.prints.every(p=>p.opacity>0));
 assert.equal(frame.rays.length,13);assert(frame.rays.every(r=>r.radius===frame.radius),'Objects never shorten scanner rays');
 assert.deepEqual(m.samplePatchScan({...w,player:{...w.player}}),frame,'The interpolated render world sees the same marks');
 const facts=JSON.stringify(q);m.samplePatchScan(w);m.samplePatchScan(w);
 assert.equal(JSON.stringify(q),facts,'Rendering never advances quest facts');
 const moved={...w,player:{...w.player,x:w.player.x+90,y:w.player.y+30,direction:'down',moving:true}};
 const moving=m.samplePatchScan(moved);
 assert.deepEqual(moving.origin,{x:moved.player.x,y:moved.player.y});
 assert.equal(moving.angle,m.DIRECTION_ANGLES.down,'The continuous light follows rendered position and facing');
 w.tick+=600;m.stepPatchScanner(w);
 assert.equal(m.samplePatchScan(w).opacity,1,'Holding the scanner keeps its beam on beyond eight seconds');
 assert(m.samplePatchScan(w).prints.length,'The held beam keeps nearby evidence revealed');
 w.player.direction='down';w.tick+=12;m.stepPatchScanner(w);
 assert(m.samplePatchScan(w).prints.length,'Turning away leaves the evidence briefly visible');
 w.tick+=190;m.stepPatchScanner(w);
 assert.equal(m.samplePatchScan(w).prints.length,0,'Old marks fade independently while the scanner remains equipped');
 assert.equal(m.samplePatchScan(w).opacity,1);
 assert.equal(sample(site.approach,'down').prints.length,0,'Marks outside the forward cone remain hidden');
 assert(!q.driveLocated,'Shelter tracks cannot identify a distant drive');
 sample(post.approach,'down');assert(!q.driveLocated);assert(!m.claimPatchServo(w),'An empty mast cannot provide another drive');
 const discovered=sample(site.approach,'up-right');assert(discovered.prints.length);
 w.player.equipped=null;m.stepPatchScanner(w);
 assert.equal(m.samplePatchScan(w).opacity,0,'Putting the scanner away removes its beam immediately');
 w.tick+=60;m.stepPatchScanner(w);
 const fading=m.samplePatchScan(w);assert(fading.prints.some(p=>p.opacity>0&&p.opacity<1),'Only revealed evidence fades after putting it away');
 w.tick+=180;m.stepPatchScanner(w);assert(!m.samplePatchScan(w));assert(!m.patchScannerHint(w));
 // An owner can place scenery over the route without breaking the investigation.
 const forkMark=tracks.find(mark=>mark.x<-3630&&mark.y<6800);
 const obstacle={...site.station,id:'owner-road-obstruction',x:forkMark.x,y:forkMark.y,
  frame:{sourceAssetId:site.station.assetId,width:62,height:62,anchor:[.5,.5]},
  collision:{lineWidth:.01,paths:[{closed:true,points:[[0,0],[1,0],[1,1],[0,1]]}]},solid:true};
 const edited={...w,layout:{...layout,items:[...layout.items,obstacle]},player:{...w.player},patchQuest:{...q}};
 assert(m.worldBlocked(edited,forkMark.x,forkMark.y,19));
 const blocked=sample({x:forkMark.x+120,y:forkMark.y},'left',edited);
 assert(blocked.prints.some(p=>p.x===forkMark.x&&p.y===forkMark.y),'Scenery cannot hide the surveyed tracks');
 assert(blocked.rays.every(r=>r.radius===blocked.radius));
 const movedLayout={...layout,items:layout.items.map(p=>p.id===post.placement.id?{...p,x:p.x-150,y:p.y+80}:p)};
 const movedPost=m.patchRouteSite(movedLayout,'dispatch');assert.notDeepEqual(movedPost.approach,post.approach);
 const movedWorld={...edited,layout:movedLayout,patchQuest:{...q},player:{...w.player}};sample(movedPost.approach,'down',movedWorld);
 assert(m.patchScannerHint(movedWorld));
 const removed={...layout,items:layout.items.filter(p=>p.id!==post.placement.id)};
 assert.deepEqual(m.patchScannerTrail(removed,'footprints'),[]);assert.deepEqual(m.patchScannerTrail(removed,'haulage'),[]);
 const oldLayout={...layout,patchRouteVersion:undefined,items:layout.items.filter(p=>!Object.values(m.PATCH_ROUTE_IDS).some(id=>p.id.startsWith(id)))};
 assert(m.patchScannerTrail(m.placePatchMaintenanceStation(oldLayout),'footprints').length>50,'Migrating older scenery restores the surveyed trail');
 const without=m.createCampPlaySession(layout,undefined,'survival');Object.assign(without.player,site.approach);
 assert(m.inspectPatch(without));m.closePatchChat(without);
 Object.assign(without.player,post.approach);assert(!m.claimPatchServo(without));
 const progress=structuredClone(q);delete progress.footprintsFound;delete progress.scannerLoaned;assert(m.validPatchQuest(progress));
 assert.equal(m.patchMapLead({...w,patchQuest:progress}).label,'Field scanner','Older diagnosed runs can find the loan again');
 // Directional scan and legacy rescue hardware still work on custom terrain
 // where no robot yard exists. The normal survival map uses the guarded hall.
 const originalLayout=w.layout;
 w.layout={...w.layout,terrainImage:{...w.layout.terrainImage,url:'/custom/woodland.webp'}};
 assert(sample(near,towards).prints.some(p=>p.kind==='crawler'),'Keep the cable-hauler route on custom terrain');
 const drive=m.patchDriveSite(w);assert.equal(drive.kind,'hauler');
 const cableApproach={x:drive.x,y:drive.y+100};
 sample(cableApproach,'down');assert(!q.driveLocated,'Facing away cannot match the W-6');
 q.scannerOn=false;sample(cableApproach,'up');assert(!q.driveLocated,'The scanner must be powered');
 q.scannerOn=true;sample(cableApproach,'up');assert(q.driveLocated);
 const partial=new m.SceneTravel(w,{pin(){},prepare:async()=>{},ready:()=>true});
 const restoredTrail=m.decodeRun(m.encodeRun(partial)).worlds.find(([id])=>id==='camp')[1];
 assert(restoredTrail.patchQuest.driveLocated);
 assert.equal(restoredTrail.player.equipped,'scanner','Save/resume retains the equipped tool');
 assert.equal(m.samplePatchScan(restoredTrail).prints.length,0,'Transient marks are not saved');
 assert(!m.claimPatchServo(restoredTrail),'The drive must be within reach');
 Object.assign(restoredTrail.player,drive);
 assert(m.claimPatchServo(restoredTrail)&&!m.claimPatchServo(restoredTrail),'The W-6 can be collected once');
 const fallback={...w,layout:{...w.layout,items:w.layout.items.filter(p=>p.id!==m.PATCH_ROUTE_IDS.hauler)},patchQuest:{...q},player:{...w.player}};
 const chest=m.patchDriveSite(fallback);assert.equal(chest.kind,'chest');
 delete fallback.patchQuest.driveLocated;sample(chest,'up',fallback);
 assert(fallback.patchQuest.driveLocated&&m.claimPatchServo(fallback),'Layouts without a cable-hauler use the camp chest');
 delete q.driveLocated;
 Object.assign(w.player,site.approach);
 w.layout=originalLayout;
 // Old survey evidence survives, but unfinished searches point to the yard.
 delete q.footprintsFound;q.dispatchRead=true;
 assert.equal(m.patchMapLead(w).kind,'hatch');const drag=sample(post.approach,'left');assert(drag.prints.some(p=>p.kind==='rope'));
 assert(sample(near,towards).prints.some(p=>p.kind==='crawler'));
 assert(!q.haulerInspected&&!q.servoClaimed);
 const travel=new m.SceneTravel(w,{pin(){},prepare:async()=>{},ready:()=>true}),saved=m.encodeRun(travel);assert(saved);
 const restored=m.decodeRun(saved).worlds.find(([id])=>id==='camp')[1];
 assert(restored.patchQuest.scannerLoaned&&m.patchScannerAvailable(restored));
 assert.equal(m.samplePatchScan(restored).prints.length,0,'Save restores the equipped light without stale evidence');
 const legacy=JSON.parse(saved);delete legacy.worlds[0][1].patchQuest.scannerLoaned;
 const older=m.decodeRun(JSON.stringify(legacy)).worlds[0][1];
 assert(!m.patchScannerAvailable(older));assert.equal(m.patchMapLead(older).label,'Field scanner');
 assert(!m.patchScannerAvailable({...w,scene:{id:'iron-mine'}}));
 assert.equal(m.samplePatchScan({...w,patchQuest:structuredClone(q)}).prints.length,0,'Copying persistent facts never revives transient marks');
 console.log('Verified scanner acquisition, single-tap power on/off, held/stale-action guards, immediate beam and mark shutdown, powered-off quest guard, tool switching and power save/resume, contextual interactions, legacy defaults, continuous beam, render-only sampling, moving/facing, evidence fade, directional drive identification and the legacy camp cache, and conversion from the old survey.');
}finally{fs.rmSync(temp,{recursive:true,force:true})}
