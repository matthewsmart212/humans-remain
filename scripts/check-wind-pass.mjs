#!/usr/bin/env node
// Interaction, migration and reward tests. Set up contact positions directly.
// Optional --world <snapshot> --snapshots <directory> uses solo-route defaults.
import assert from 'node:assert/strict';
import {startSoloRoute} from './solo-route.mjs';

const {m,camp,ctrl,travel,tap,wait,checkpoint,checkLayout}=await startSoloRoute({
 extraModules:['survival-needs','expedition-inventory','backpack','wind-bell','wind-pass-version','wind-pass-ground','wind-story-data','wind-moment','quest-reading','wind-pass','wind-pass-quest','wind-renderer','wind-landscape','world-layout','world-assets','patch-evidence','quest-ledger','coop-protocol','field-work','../native/run-save-store'],
});
const layout=camp.layout;
assert.equal(layout.windPassVersion,m.WIND_PASS_VERSION);
assert.equal(m.placeWindPass(layout),layout);
const at=site=>layout.items.find(p=>p.id==='wind-'+site);
const pools=at('basin-pools');
assert.equal(pools.assetId,'wind-pools');
assert(!pools.solid&&pools.layer<0,'Spring terraces are walkable ground');
assert.deepEqual(m.placementBodies(pools),[]);
// Test visibility behind the hub as well as access from the front.
const pump=at('pump'),pumpBox=m.placementBounds(pump);
assert(m.windCover(pump,pumpBox,{x:pump.x,y:pump.y-433})<.3);
assert.equal(m.windCover(pump,pumpBox,{x:pump.x,y:pump.y+48}),1);
assert.equal(m.windCover(pump,pumpBox,{x:pump.x,y:pumpBox.y}),1,'Sails return above the last blade');
const post=at('bank-orchard'),postBox=m.placementBounds(post);
assert(m.windCover(post,postBox,{x:2*postBox.x+postBox.width-post.x,y:post.y-76})<.45);
const contact=(site,offset=45)=>{
 const p=at(site);
 assert(p,site);
 const point={x:p.x,y:p.y+offset};
 assert(!m.worldBlocked(camp,point.x,point.y,19),'Clear approach to '+site);
 Object.assign(camp.player,point,{direction:'up'});
 assert(m.validCoopPose({...camp.player,sceneId:m.sceneId(camp)}));
};
const close=()=>{camp.stationPanel=undefined;ctrl.release()};
const state=()=>camp.progression.windPass;
const school=w=>m.questLedger(w).find(q=>q.id==='wind');
const ids=entries=>entries.map(e=>e.id);
function inPlay(kind,pattern){
 const hud=ctrl.sample(camp);
 assert.equal(hud.stationPanel,undefined,'Only reading a register should open the reader');
 assert(!m.atPatchEvidence(camp));
 assert.equal(hud.wind?.kind,kind);
 assert.match(hud.wind.text,pattern);
}
const save=()=>JSON.parse(m.encodeRun(travel));
const reload=envelope=>m.decodeRun(JSON.stringify(envelope)).worlds.find(([id])=>id===m.CAMP_SCENE_ID)[1];
const pristine=save();
const previous=pristine.worlds[0][1];
delete previous.layout.windPassVersion;
previous.layout.items=previous.layout.items.filter(p=>!p.id.startsWith('wind-'));
previous.bag.pallets=3;
const restored=reload(pristine);
assert.equal(restored.bag.pallets,3);
assert.equal(restored.progression.windPass,undefined);
assert.deepEqual(m.questLedger(restored),[]);
assert.equal(restored.layout.items.length,layout.items.length);
assert.equal(restored.layout.windPassVersion,m.WIND_PASS_VERSION);
assert.deepEqual([restored.player.x,restored.player.y],[camp.player.x,camp.player.y]);
assert.deepEqual(restored.patchQuest,{...camp.patchQuest,running:false});

// An old player can be parked where the cart or a grove now stands.
const cart=at('cart');
const grove=layout.items.find(p=>p.solid&&p.id.startsWith('wind-grove-')&&p.y> -5700&&m.placementBodies(p).length);
assert(grove);
for(const prop of [cart,grove]){
 const body=m.placementBodies(prop)[0];
 const {x,y}=body;
 assert(!m.layoutBlocked(previous.layout,x,y,19));
 assert(m.layoutBlocked(layout,x,y,19));
 Object.assign(previous.player,{x,y});
 const old=reload(pristine);
 assert.deepEqual([old.player.x,old.player.y],[x,y]);
 assert(!m.worldBlocked(old,x,y,19));
 assert(old.layout.items.some(p=>p.id==='wind-pump'));
 assert(!old.layout.items.find(p=>p.id===prop.id)?.solid);
}

const pinned={x:cart.x,y:cart.y,sceneId:'camp'};
camp.waypoint=pinned;
contact('cart');
const arrival=ctrl.sample(camp);
assert.equal(arrival.wind.kind,'thought');
assert.match(arrival.wind.text,/children/);
assert(!arrival.guidance);
assert.deepEqual(m.questLedger(camp),[]);
tap('wind-cart:READ');
assert(m.atPatchEvidence(camp));
assert.deepEqual(m.patchEvidence(camp),m.windRecords.cart);
assert.match(m.patchEvidence(camp).text,/East Relay/);
assert.equal(ctrl.sample(camp).stationPanel,'patch-evidence');
const rollCall=checkpoint('roll-call');
assert.deepEqual(rollCall.progression.windPass,{cart:true});
assert.deepEqual(ids(m.questLedger(rollCall)),['wind']);
const first=school(rollCall);
assert.equal(first.title,m.storyTitle);
assert(!first.complete);
assert.match(first.goal,/brake/);
assert.deepEqual(ids(first.entries),['cart']);
assert(!first.entries[0].text.includes(m.windRecords.tent.annotation));
assert.deepEqual(first.destination,{x:at('pump').x,y:at('pump').y+45});
assert(!m.questMarked(rollCall,first));
assert(m.markQuest(rollCall,first)&&m.questMarked(rollCall,first));
assert.deepEqual(camp.waypoint,pinned,'Reading never replaces a player pin');

// Finding the machines out of order cannot reveal either register.
const fromProgress=progress=>({...camp,progression:{...camp.progression,windPass:progress}});
const mechanical=school(fromProgress({pump:true,tank:true}));
assert.deepEqual(ids(mechanical.entries),['pump']);
assert.match(mechanical.entries[0].text,/wire/);
assert.match(mechanical.goal,/register/);
assert(!JSON.stringify(mechanical).includes(m.windRecords.tent.annotation));
const tentFirst=school(fromProgress({tent:true}));
assert.deepEqual(ids(tentFirst.entries),['tent']);
assert.match(tentFirst.goal,/brake/);
const paused=camp.tick;
m.questReading.add(camp);wait(240);
assert.equal(camp.tick,paused);
m.questReading.delete(camp);
close();

// Check optional found supplies, including the wooden case's reveal delay.
for(const site of ['lunch','supply']){
 contact(site,site==='supply'?40:10);
 const id=m.placedLootContainerId(at(site));
 tap('rare-chest:'+id);
 if(site==='supply'){assert.equal(camp.stationPanel,undefined);wait(70)}
 assert.equal(camp.stationPanel,'rare-cache');
 assert(m.takeAllLootChestRewards(camp)>0);
 assert.equal(m.takeAllLootChestRewards(camp),0);
 close();
 assert.equal(m.lootChestRemaining(checkpoint(site),id),0);
}

contact('tent');
tap('wind-tent:READ');
assert(m.atPatchEvidence(camp));
assert.deepEqual(m.patchEvidence(camp),m.windRecords.tent);
assert.match(m.patchEvidence(camp).text,/Kit/);
close();
const both=school(camp);
assert.deepEqual(ids(both.entries),['cart','tent']);
assert.match(both.entries[1].text,/safe/);
assert.match(both.goal,/brake/);
for(const site of ['bench','spring','tank']){
 contact(site);
 tap('wind-'+site+':CHECK');
 inPlay('result',/Pump to the south/);
 assert.deepEqual(state(),{cart:true,tent:true});
}
contact('pump');
const brake=ctrl.sample(camp).action;
contact('bench');
assert(!brake.interaction.perform());
assert(!ctrl.press(camp,brake));
contact('pump');
tap('wind-pump:RELEASE');
assert.equal(m.fieldWork(camp).action,'gather');
inPlay('result',/Valve to the north/);
assert.match(school(camp).goal,/red valve/);
const base={x:0,y:0,scale:.47};
assert.equal(m.windReveal(camp,base,844,390),base);
const cameraWorld={...camp,tick:camp.tick+150};
const shot=m.windReveal(cameraWorld,base,844,390);
assert(shot.scale<base.scale);
assert((at('pump').y-735-shot.y)*shot.scale>0,'Blade tips in frame');
assert.equal(m.windReveal({...cameraWorld,weather:{reducedMotion:true}},base,844,390),base);
assert.equal(m.windReveal({...camp,tick:camp.tick+360},base,844,390),base);
assert.equal(ctrl.sample(camp).action.label,'CHECK');
assert(!brake.interaction.perform());
assert(checkpoint('pump').progression.windPass.pump);
contact('tank');
tap('wind-tank:OPEN');
assert(state().tank);
inPlay('reward',/Clean water at Lantern Fold/);
assert.match(school(camp).goal,/cup/);
assert(checkpoint('water').progression.windPass.tank);

// Recreate a v1 save halfway through the trip, stopped at the old valve.
// Restoring it should move the remaining goal, not the player or their progress.
const v1=save(),oldCamp=v1.worlds[0][1];
oldCamp.layout.windPassVersion=1;
oldCamp.layout.items=oldCamp.layout.items.filter(p=>p.id!=='wind-bell');
for(const [site,x,y] of [['tank',-2280,-7800],['tent',-1335,-7000],['spring',-912,-7045],['bench',-960,-6700]]){
 Object.assign(oldCamp.layout.items.find(p=>p.id==='wind-'+site),{x,y});
}
Object.assign(oldCamp.player,{x:-2280,y:-7755});
oldCamp.patchQuest.noteRead=true;
const resumed=reload(v1);
assert.deepEqual(resumed.progression.windPass,state());
assert.equal(resumed.layout.windPassVersion,m.WIND_PASS_VERSION);
assert.equal(m.placeWindPass(resumed.layout),resumed.layout);
assert.deepEqual([resumed.player.x,resumed.player.y],[-2280,-7755]);
assert(!m.worldBlocked(resumed,resumed.player.x,resumed.player.y,19));
assert.deepEqual(ids(m.questLedger(resumed)),['patch','wind']);
assert.equal(m.lootChestRemaining(resumed,m.placedLootContainerId(at('supply'))),0);
for(const site of ['tank','tent','spring','bench','bell'])assert.deepEqual(m.windFixture(resumed.layout,site),at(site));
assert.deepEqual(school(resumed).destination,{x:at('spring').x,y:at('spring').y+45});

// A prior owner keeps both benefits, even without any of the new story flags.
// The answering signal is still available without making them repeat the trip.
const prior=save();
prior.worlds[0][1].layout.windPassVersion=2;
prior.worlds[0][1].progression.windPass.harness=true;
const owner=reload(prior);
assert.equal(m.packCapacity(owner),32);
assert(school(owner).complete);
Object.assign(owner.player,{x:at('bell').x,y:at('bell').y+45});
const signal=m.windPassInteraction(owner);
assert.equal(signal.shortLabel,'RING');
assert(signal.perform());
assert(owner.progression.windPass.answered);
assert.equal(m.packCapacity(owner),32);
const oldTrip=new m.SceneTravel(owner,{pin(){},prepare:async()=>{},ready:()=>true});
const oldReload=reload(JSON.parse(m.encodeRun(oldTrip)));
assert(school(oldReload).complete&&oldReload.progression.windPass.answered);
assert.equal(oldReload.layout.windPassVersion,m.WIND_PASS_VERSION);
assert.equal(m.placeWindPass(oldReload.layout),oldReload.layout);

// An alpine save already owns its ridge. Recover the old bank pennant
// without resurrecting a removed crag or duplicating an editor's decorations.
const alpine=save(),v3=alpine.worlds[0][1];
const removed=layout.items.find(p=>p.id.startsWith('wind-ridge-')&&p.solid);
const bank={id:'wind-post-bank',assetId:'wind-post',x:-2760,y:-9850,
 scale:1,solid:false,role:'prop',roof:'auto'};
const birch={id:'wind-grove-2434-12218',assetId:'art_tree_birch_bent',x:-2434,y:-12218,
 scale:.97,flipX:true,solid:true,role:'prop',roof:'auto'};
v3.layout.windPassVersion=3;
v3.layout.items=v3.layout.items
 .filter(p=>p.id!==removed.id&&p.id!==pools.id&&!p.id.startsWith('wind-bank-'))
 .map(p=>p.id===bank.id?bank:p.id===birch.id?birch:p);
const imported=m.validateLayout(v3.layout);
assert.deepEqual(imported.errors,[]);
const otherTerrain={...v3.layout,terrainImage:{url:'/api/asset-files/custom'}};
assert.equal(m.placeWindPass(otherTerrain),otherTerrain);
const projected=m.placeWindPass(imported.layout);
assert.equal(projected.windPassVersion,m.WIND_PASS_VERSION);
assert.equal(m.placeWindPass(projected),projected);
assert.deepEqual(m.validateLayout(projected).errors,[]);
assert.deepEqual(projected.items.find(p=>p.id===bank.id),at('post-bank'));
assert(!projected.items.some(p=>p.id===removed.id));
const priorIds=new Set(v3.layout.items.map(p=>p.id));
const extra=projected.items.filter(p=>!priorIds.has(p.id));
assert(extra.every(p=>!p.solid),'A saved landing must stay clear');
assert.equal(projected.items.length,priorIds.size+extra.length,'Every existing ID survives');
const upgraded=reload(alpine);
assert.deepEqual(upgraded.layout.items,projected.items);
assert.deepEqual(upgraded.progression.windPass,state());
assert.deepEqual(upgraded.waypoint,pinned);
assert.deepEqual([upgraded.player.x,upgraded.player.y],[v3.player.x,v3.player.y]);

// The birch on the descent moves unless a save occupies the new trunk.
// Keep both the traveller and any axe damage in that case.
const destination=projected.items.find(p=>p.id===birch.id);
assert.deepEqual(destination,at('grove-2434-12218'));
const {x,y}=m.placementBodies(destination)[0];
assert(!m.layoutBlocked(v3.layout,x,y,22)&&m.layoutBlocked(projected,x,y,19));
const occupiedTent={...v3.layout,items:v3.layout.items.map(p=>p.id==='wind-tent'?{...p,x,y:y-45}:p)};
assert.deepEqual(m.placeWindPass(occupiedTent).items.find(p=>p.id===birch.id),birch,'Do not plant a trunk at an edited tent entrance');
for(const occupant of ['player','loot']){
 const run=structuredClone(alpine),saved=run.worlds[0][1];
 if(occupant==='player')Object.assign(saved.player,{x,y});
 else saved.loot.push({id:81063,kind:'scrap',amount:2,x,y});
 saved.treeChops={[birch.id]:{hp:20,hitAt:0,direction:1}};
 const loaded=reload(run);
 assert.deepEqual(loaded.layout.items.find(p=>p.id===birch.id),birch);
 assert.deepEqual(loaded.treeChops,saved.treeChops);
 assert.deepEqual([loaded.player.x,loaded.player.y],[saved.player.x,saved.player.y]);
 assert.deepEqual(loaded.loot,saved.loot);
 assert(!m.worldBlocked(loaded,x,y,19));
}

// A compact upgrade writes the alternate slot, leaving the old bytes alone.
async function checkCompactUpgrade(source,expected){
 const version=source.layout.windPassVersion;
 const slots=new Map();
 const compact=new m.NativeRunSaveStore({getItem:async k=>slots.get(k)??null,setItem:async (k,v)=>slots.set(k,v)});
 const resources={pin(){},prepare:async()=>{},ready:()=>true};
 await compact.save(compact.prepare(new m.SceneTravel(source,resources)));
 const originalSlot=slots.get(m.NATIVE_LAYOUT_SAVE_KEYS.a);
 assert.equal(JSON.parse(originalSlot).layouts[0].windPassVersion,version);
 const compactCamp=(await compact.load()).worlds[0][1];
 assert.deepEqual(compactCamp.layout.items,expected.items);
 await compact.save(compact.prepare(new m.SceneTravel(compactCamp,resources)));
 assert.equal(compact.error,'');
 assert.equal(slots.get(m.NATIVE_LAYOUT_SAVE_KEYS.a),originalSlot);
 assert.equal(JSON.parse(slots.get(m.NATIVE_LAYOUT_SAVE_KEYS.b)).layouts[0].windPassVersion,m.WIND_PASS_VERSION);
}
await checkCompactUpgrade(v3,projected);
for(const edit of [{locked:true},{x:bank.x+30},{rotation:15},{layer:-2},{allowTransparency:false}]){
 const custom={...bank,...edit};
 const items=v3.layout.items.map(p=>p.id===bank.id?custom:p);
 if(extra.length)items.push({...bank,id:extra[0].id,locked:true});
 const result=m.placeWindPass({...v3.layout,items});
 assert.deepEqual(result.items.filter(p=>p.id===bank.id),[custom]);
 if(extra.length)assert.deepEqual(result.items.filter(p=>p.id===extra[0].id),[items.at(-1)]);
}
for(const invalid of [0,'3',null,m.WIND_PASS_VERSION+1]){
 v3.layout.windPassVersion=invalid;
 assert.match(m.validateLayout(v3.layout).errors[0],/Wind Pass version/);
 assert.throws(()=>reload(alpine),/Wind Pass version/);
}

// Restore stock v4 placements and a deleted orchard light. A traveller
// halfway through the water line must keep the old landing and their loot.
const basin=save(),v4=basin.worlds[0][1];
const fir={id:'wind-ridge-2665-6495',assetId:'wind-fir',x:-2665,y:-6495,scale:.76,solid:true,role:'prop',roof:'auto'};
const peak={id:'wind-ridge-3160-5655',assetId:'wind-tooth',x:-3160,y:-5655,scale:.74,solid:true,role:'prop',roof:'auto'};
const pine={id:'wind-grove-2738-6814',assetId:'art_tree_pine_bent',x:-2738,y:-6814,scale:1.05,solid:true,role:'prop',roof:'auto'};
const fence=[{...at('rail-fold'),x:-1425},{...at('rail-fold-end'),x:-1235}];
const priorFixtures=new Map([fir,peak,pine,...fence].map(p=>[p.id,p]));
v4.layout.windPassVersion=4;
v4.layout.items=v4.layout.items.filter(p=>p.id!==pools.id&&p.id!==post.id)
 .map(p=>priorFixtures.get(p.id)??p);
const v4Text=JSON.stringify(v4.layout);
const upgradedBasin=m.placeWindPass(v4.layout);
assert.equal(JSON.stringify(v4.layout),v4Text);
assert.equal(upgradedBasin.windPassVersion,7);
assert.equal(upgradedBasin.items.length,v4.layout.items.length+1);
assert.equal(m.placeWindPass(upgradedBasin),upgradedBasin);
assert.deepEqual(m.validateLayout(upgradedBasin).errors,[]);
assert(!upgradedBasin.items.some(p=>p.id===post.id));
assert.deepEqual(upgradedBasin.items.filter(p=>p.id===pools.id),[pools]);
const basinReload=reload(basin);
assert.deepEqual(basinReload.layout.items,upgradedBasin.items);
assert.deepEqual(basinReload.progression.windPass,state());
assert.deepEqual(basinReload.waypoint,pinned);
assert.equal(m.lootChestRemaining(basinReload,m.placedLootContainerId(at('supply'))),0);
await checkCompactUpgrade(v4,upgradedBasin);

// V5 already has the basin and the complete ridge. Only move the two
// original markers and keep their IDs, even on a halfway save.
const markerSave=save(),v5=markerSave.worlds[0][1];
const markers=[
 ['stone-spout',-2010,-9312,-2645,-9124],
 ['post-bench',-2410,-12602,-3100,-12763],
];
v5.layout.windPassVersion=5;
for(const [site,oldX,oldY,x,y] of markers){
 const current=at(site);
 assert.deepEqual([current.x,current.y,current.solid],[x,y,false]);
 assert.deepEqual(m.placementBodies(current),[]);
 assert(!m.layoutBlocked(layout,x,y,60),'Marker should clear adjacent fixtures');
 Object.assign(v5.layout.items.find(p=>p.id===current.id),{x:oldX,y:oldY});
}
const v5Text=JSON.stringify(v5.layout);
assert.deepEqual(m.validateLayout(v5.layout).errors,[]);
const aligned=m.placeWindPass(v5.layout);
assert.equal(JSON.stringify(v5.layout),v5Text);
assert.equal(aligned.windPassVersion,7);
assert.equal(m.placeWindPass(aligned),aligned);
assert.deepEqual(aligned.items,layout.items);
const markerReload=reload(markerSave);
assert.deepEqual(markerReload.layout.items,aligned.items);
assert.deepEqual(markerReload.progression.windPass,state());
assert.deepEqual(markerReload.waypoint,pinned);
assert.deepEqual(markerReload.lootChests,v5.lootChests);
assert.deepEqual([markerReload.player.x,markerReload.player.y],[v5.player.x,v5.player.y]);
await checkCompactUpgrade(v5,aligned);
const customSave=structuredClone(markerSave),customV5=customSave.worlds[0][1].layout;
customV5.items=customV5.items.filter(p=>p.id!=='wind-stone-spout');
customV5.items.find(p=>p.id==='wind-post-bench').rotation=18;
assert.deepEqual(reload(customSave).layout.items,customV5.items);
const v5Lamp=v5.layout.items.find(p=>p.id==='wind-post-bench');
const earlyEdit={...v4.layout,items:v4.layout.items.map(p=>p.id===v5Lamp.id?v5Lamp:p)};
assert.deepEqual(m.placeWindPass(earlyEdit).items.find(p=>p.id===v5Lamp.id),v5Lamp);
for(const [site,,,x,y] of markers){
 const id=at(site).id,stock=v5.layout.items.find(p=>p.id===id);
 for(const edit of [{rotation:17},{x:stock.x+1},{scale:.74},{flipX:true},{locked:true},{layer:2},{solid:true},{allowTransparency:false}]){
  const custom={...stock,...edit};
  const copy={...v5.layout,items:v5.layout.items.map(p=>p.id===id?custom:p)};
  const result=m.placeWindPass(copy);
  assert.deepEqual(result.items,layout.items.map(p=>p.id===id?custom:p));
  assert.equal(m.placeWindPass(result),result);
 }
 const deleted={...v5.layout,items:v5.layout.items.filter(p=>p.id!==id)};
 assert.deepEqual(m.placeWindPass(deleted).items,layout.items.filter(p=>p.id!==id));
 const occupied={...v5.layout,items:[...v5.layout.items,{...stock,id:'editor-marker',x,y}]};
 for(const result of [m.placeWindPass(occupied),m.placeWindPass({...v5.layout,spawn:{x,y}})])
  assert.deepEqual(result.items.find(p=>p.id===id),stock,'Keep the old position if the new site is occupied');
}
// V6 woodland berries, verge plants and pennants must keep their IDs,
// locks and harvest history on the way to the new sockets.
const vergeSave=save(),v6=vergeSave.worlds[0][1];
const vergeSockets=[
 ['forage-v1-berry-41',-2259.3751724207355,-5493.421430867167,-2156,-5456],
 ['wind-bank-orchard',-1696,-10124,-1710,-10203],
 ['wind-grove-2502-12125',-2502,-12125,-2502,-12235],
 // The spring post and the flowers at its elbow migrate together.
 ['wind-post-tap',-1963,-11935,-2078,-12031],
 ['wind-grove-1979-12028',-1979,-12028,-1999,-12025],
];
v6.layout.windPassVersion=6;
v6.forage={'forage-v1-berry-41':{remaining:2,pickedAt:0,picked:2,to:{x:-2250,y:-5500}}};
for(const [id,oldX,oldY,x,y] of vergeSockets){
 const p=v6.layout.items.find(p=>p.id===id);
 assert.deepEqual([p.x,p.y,p.solid],[x,y,false]);
 assert.equal(!!p.locked,id==='forage-v1-berry-41');
 Object.assign(p,{x:oldX,y:oldY});
}
const v6Lamp=v6.layout.items.find(p=>p.id==='wind-post-tap');
const tapEdit={...v4.layout,items:v4.layout.items.map(p=>p.id===v6Lamp.id?v6Lamp:p)};
assert.deepEqual(m.placeWindPass(tapEdit).items.find(p=>p.id===v6Lamp.id),v6Lamp);
const v6Text=JSON.stringify(v6.layout),cleared=m.placeWindPass(v6.layout);
assert.equal(JSON.stringify(v6.layout),v6Text);
assert.deepEqual(cleared.items,layout.items);
assert.equal(m.placeWindPass(cleared),cleared);
const vergeReload=reload(vergeSave);
assert.deepEqual(vergeReload.layout.items,cleared.items);
assert.deepEqual(vergeReload.forage,v6.forage);
await checkCompactUpgrade(v6,cleared);
for(const [id,,,x,y] of vergeSockets){
 const stock=v6.layout.items.find(p=>p.id===id);
 for(const edit of [{x:stock.x+1},{locked:!stock.locked},{flipX:!stock.flipX},{rotation:5}]){
  const changed={...stock,...edit};
  const custom={...v6.layout,items:v6.layout.items.map(p=>p===stock?changed:p)};
  assert.deepEqual(m.placeWindPass(custom).items.find(p=>p.id===id),changed);
 }
 const deleted={...v6.layout,items:v6.layout.items.filter(p=>p!==stock)};
 assert(!m.placeWindPass(deleted).items.some(p=>p.id===id));
 const occupied={...v6.layout,items:[...v6.layout.items,{...stock,id:'editor-flower',x,y}]};
 assert.deepEqual(m.placeWindPass(occupied).items.find(p=>p.id===id),stock);
}
for(const p of layout.items){
 if(!(p.id.startsWith('wind-grove-')&&p.assetId.startsWith('art_foliage_')||p.id==='forage-v1-berry-41'))continue;
 for(const trail of [m.windPassTrail,m.foldTrail,m.returnTrail])for(let i=1;i<trail.length;i++){
  const [x,y]=trail[i-1],dx=trail[i][0]-x,dy=trail[i][1]-y;
  const t=Math.max(0,Math.min(1,((p.x-x)*dx+(p.y-y)*dy)/(dx*dx+dy*dy)));
  assert(Math.hypot(p.x-x-t*dx,p.y-y-t*dy)>75,'Clear the walking line at '+p.id);
 }
}
// The two rails share a post, including on a save beside the end panel.
const garden=structuredClone(basin),besideFence={x:-1112,y:-7173};
Object.assign(garden.worlds[0][1].player,besideFence);
assert(!m.layoutBlocked(v4.layout,besideFence.x,besideFence.y,19));
assert(m.layoutBlocked(upgradedBasin,besideFence.x,besideFence.y,19));
for(const result of [reload(garden).layout,m.placeWindPass({...v4.layout,spawn:besideFence})]){
 for(const panel of fence)assert.deepEqual(result.items.find(p=>p.id===panel.id),panel);
}
// A legal 19-unit save can touch the 22-unit safety margin of the old
// trunk. The damaged tree must survive rollback in its original position.
const edge=structuredClone(basin),nearPine=edge.worlds[0][1];
const foot={x:-2772.75,y:-6862.07};
Object.assign(nearPine.player,foot);
nearPine.treeChops={[pine.id]:{hp:20,hitAt:0,direction:1}};
assert(!m.worldBlocked(nearPine,foot.x,foot.y,19));
assert(m.layoutBlocked(v4.layout,foot.x,foot.y,22));
assert(m.layoutBlocked(upgradedBasin,foot.x,foot.y,19));
const atEdge=reload(edge);
assert.deepEqual(atEdge.layout.items.filter(p=>p.id===pine.id),[pine]);
assert.deepEqual(atEdge.treeChops,nearPine.treeChops);
assert.deepEqual([atEdge.player.x,atEdge.player.y],[foot.x,foot.y]);
assert(!m.worldBlocked(atEdge,foot.x,foot.y,19));
for(const old of [fir,peak]){
 const next=layout.items.find(p=>p.id===old.id);
 assert.notEqual(next.x,old.x);
 assert.deepEqual(upgradedBasin.items.find(p=>p.id===old.id),next);
 const {x,y}=m.placementBodies(next)[0];
 assert(!m.layoutBlocked(v4.layout,x,y,22)&&m.layoutBlocked(upgradedBasin,x,y,19));
 const atSpawn=m.placeWindPass({...v4.layout,spawn:{x,y}});
 assert.deepEqual(atSpawn.items.find(p=>p.id===old.id),old,'Keep the custom spawn clear');
 const site=v4.layout.items.map(p=>p.id==='wind-tent'?{...p,x,y:y-45}:p);
 const tent=m.placeWindPass({...v4.layout,items:site});
 assert.deepEqual(tent.items.find(p=>p.id===old.id),old,'Keep the tent entrance clear');
 const trip=structuredClone(basin),w=trip.worlds[0][1];
 Object.assign(w.player,{x,y});
 w.treeChops={[fir.id]:{hp:20,hitAt:0,direction:1}};
 const migrated=reload(trip);
 assert.deepEqual([migrated.player.x,migrated.player.y],[x,y]);
 assert(!m.worldBlocked(migrated,x,y,19));
 assert.deepEqual(migrated.layout.items.filter(p=>p.id===old.id),[old]);
 assert.deepEqual(migrated.treeChops,w.treeChops);
 for(const patch of [{locked:true},{x:old.x+2},{rotation:5},{flipX:true},{allowTransparency:false},{frame:m.placementFrame(old)},null]){
  const custom=patch?{...old,...patch}:null;
  const items=v4.layout.items.flatMap(p=>p.id===old.id?(custom?[custom]:[]):[p]);
  const result=m.placeWindPass({...v4.layout,items});
  assert.deepEqual(result.items.filter(p=>p.id===old.id),custom?[custom]:[]);
 }
}
for(const spring of [null,{...at('spring'),x:at('spring').x+90}]){
 const items=v4.layout.items.flatMap(p=>p.id==='wind-spring'?(spring?[spring]:[]):[p]);
 assert(!m.placeWindPass({...v4.layout,items}).items.some(p=>p.id===pools.id),'No detached pools after an editor change');
}

contact('bell');
assert.equal(ctrl.sample(camp).action.key,'wind-bell:CHECK');
contact('bench');
assert.equal(ctrl.sample(camp).action.key,'wind-bench:CHECK');
assert.equal(m.packCapacity(camp),24);
contact('spring');
const fill=ctrl.sample(camp).action;
assert.equal(fill.key,'wind-spring:FILL');
tap(fill.key);
assert(state().cup&&!state().answered);
assert(!fill.interaction.perform(),'No double fill');
assert(!camp.stationPanel);
const fullCup=checkpoint('cup');
assert.deepEqual(fullCup.progression.windPass,state());
assert.deepEqual(school(fullCup).destination,{x:at('bell').x,y:at('bell').y+45});


contact('spring');
camp.thirst=65;
tap('wind-spring:DRINK');
assert.equal(camp.thirst,100);
assert.equal(m.fieldWork(camp).action,'drink');
assert(!camp.stationPanel);
camp.thirst=95;
assert(ctrl.sample(camp).action.disabled);
wait(125);
tap('wind-spring:DRINK');
assert.equal(camp.thirst,100);

contact('bench');
assert.equal(ctrl.sample(camp).action.key,'wind-bench:CHECK','The cup alone cannot unlock the harness');
contact('bell');
const ring=ctrl.sample(camp).action;
tap('wind-bell:RING');
assert.equal(m.windBellStrike(camp),camp.tick);
assert(!ring.interaction.perform(),'One answer per ring');
assert(state().answered&&!state().harness&&!camp.stationPanel);
const lampView={x:at('bench').x+535,y:at('bench').y-465,width:20,height:20};
const farLight=w=>m.windLights(w.layout,lampView,w).find(l=>l.x===lampView.x+10&&l.y===lampView.y+10);
assert(!farLight(camp));
assert(farLight({...camp,tick:camp.tick+180}));
const answered=checkpoint('answered');
assert(farLight(answered),'On reload the answering lantern stays lit');
assert.deepEqual(answered.progression.windPass,state());
assert.equal(m.windBellStrike(answered),undefined,'A reload never replays the bell');
assert.match(school(answered).goal,/harness.*bench/);
assert(!school(answered).destination,'The bench is already inside the waypoint arrival radius');
assert.deepEqual(school({...answered,player:fullCup.player}).destination,{x:at('bench').x,y:at('bench').y+45});
Object.assign(answered.player,{x:at('bench').x,y:at('bench').y+45});
const delivered=m.windPassInteraction(answered);
assert.equal(delivered.shortLabel,'FIT','Saving mid-delivery will not strand the harness');
answered.player.stamina=0;
answered.survival.exhausted=true;
assert(delivered.perform());
assert(m.canSprint(answered),'A weary survivor can sprint immediately after fitting');
assert.equal(new m.FieldKitController().sample(answered).wind?.kind,'gear');
assert.equal(m.packCapacity(answered),32);
contact('bench');
assert(m.LINE_SECONDS>=5,'Let both bells finish before delivery');
wait(Math.ceil(m.LINE_SECONDS/m.STEP)-1);
assert.notEqual(ctrl.sample(camp).action.key,'wind-bench:FIT','Wait for the sling to arrive');
assert.equal(m.packCapacity(camp),24);
wait(1);
camp.player.stamina=36;
const before=checkpoint('bench');
const fit=ctrl.sample(camp).action;
tap('wind-bench:FIT');
assert.equal(camp.player.stamina,100);
camp.player.stamina=81;
assert(!fit.interaction.perform(),'No double claim');
assert.equal(camp.player.stamina,81);
assert.equal(m.packCapacity(camp),32);
const worn=m.backpackItems(ctrl.sample(camp)).filter(item=>item.id==='rescueHarness');
assert.equal(worn.length,1);
assert.equal(worn[0].facts[0][1],'+8 kg');
inPlay('gear',/\+8 kg.*20%/);
assert.equal(ctrl.sample(camp).action.label,'CHECK');
assert.deepEqual(camp.waypoint,pinned);
const after=checkpoint('harness');
assert.deepEqual(after.progression.windPass,{cart:true,tent:true,pump:true,tank:true,cup:true,answered:true,harness:true});
assert.equal(m.windPassInteraction(after).shortLabel,'CHECK');
assert.equal(m.packCapacity(after),32);
assert.equal(after.player.stamina,81,'Fitting restores stamina once');
assert.equal(after.stationPanel,undefined);
const coda={...after,player:{...after.player,x:at('cart').x,y:at('cart').y+45},stationPanel:'patch-evidence'};
assert.match(m.windPassNote(coda).annotation,/Eighteen home/);
assert.equal(m.windPassNote({...coda,progression:fullCup.progression}),m.windRecords.cart);
const done=school(after);
assert(done.complete&&!done.destination);
assert.match(done.goal,/20%/);
assert.deepEqual(ids(done.entries),['cart','pump','tent','answer','bench']);
assert.match(done.entries.at(-2).text,/Two/);
assert.match(done.entries.at(-1).text,/32 kg/);
assert.deepEqual(done.entries.flatMap(e=>e.plate?[e.plate]:[]),['cart','pump','tent','answer','bench']);
assert.match(done.entries.at(-1).text,/20%/);
assert.equal(m.patchJournal(after),undefined,'The rescued school register does not start the Patch quest');
assert.deepEqual(ids(m.questLedger(after)),['wind']);
after.patchQuest.noteRead=true;
const journal=m.patchJournal(after);
assert.equal(journal.entries.at(-1).id,'note','Preserve current Patch instruction');
const mixed=m.questLedger(after);
assert.deepEqual(ids(mixed),['patch','wind']);
assert.deepEqual(ids(mixed[0].entries),['note']);
assert(!mixed[0].complete&&mixed[0].destination);
assert.deepEqual(mixed[1],done,'Patch progress never overwrites the school reward');
const relay=m.questLedger({...after,patchQuest:{...after.patchQuest,suppliesDelivered:true,nameIntroduced:true,relayLogRead:true}});
assert.deepEqual(ids(relay),['relay','patch','wind'],'Current lead first, completed quests stay separate');
assert.deepEqual(ids(relay[0].entries),['relay','log']);
assert.match(relay[0].goal,/946/);
assert.equal(relay[1].entries.at(-1).id,'home');
assert.match(relay[2].entries[0].text,/empty wagon/);
assert.equal(m.lootChestRemaining(after,m.placedLootContainerId(at('supply'))),0);
const spend=w=>{
 const old=w.player.stamina;
 m.movePlayer(w,{x:0,y:1},true);
 assert(w.player.sprinting);
 return old-w.player.stamina;
};
assert(Math.abs(spend(after)/spend(before)-.8)<1e-6,'20% less actual sprint drain, loaded');
const forged=save();
for(const bad of [{tank:true},{harness:true},{cup:true},{pump:true,cup:true},{answered:true},{pump:true,tank:true,answered:true},{pump:1},[],null]){
 forged.worlds[0][1].progression.windPass=bad;
 assert.throws(()=>reload(forged),/Wind Pass/);
}
const storage=new Map();
const store=new m.NativeRunSaveStore({getItem:async k=>storage.get(k)??null,setItem:async (k,v)=>storage.set(k,v)});
await store.save(store.prepare(travel));
assert.equal(store.error,'');
const restoredNative=(await store.load()).worlds[0][1];
assert.deepEqual(restoredNative.progression.windPass,state());
assert.equal(m.packCapacity(restoredNative),32);
checkLayout();
console.log('PASS Wind Pass fresh and legacy v1/v2/v3/v4/v5/v6 saves, editor changes, quest ledger, collision, loot, water, signal, delivery, harness, web + native save formats and co-op poses');
