#!/usr/bin/env node
// Run from the repo root. Optional argument: a pre-expansion published export.
// Only decoded textures are simulated. The route planner chooses stick headings.
// Survival, collisions, time, wildlife, HUD interactions and saves are real.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';

const source=JSON.parse(readFileSync(process.argv[2]??'native/assets/world-snapshot.json','utf8'));
const modules=['authored-world','coop-protocol','expedition-inventory','field-kit','imported-art','loot-chest','outdoor-terrain','patch-evidence','run-save','scene-travel','studio-play','survival-engine','world-layout','wind-bell','wind-pass-version','wind-pass-ground'];
const bundle=await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n'),resolveDir:process.cwd()},write:false,bundle:true,platform:'node',format:'esm',logLevel:'error'});
const game=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
game.installImportedArt(source.records);
const prepared=game.prepareAuthoredWorld(source.layout);
assert.equal(prepared.windPassVersion,game.WIND_PASS_VERSION);
// Reserve turning room around each stop. Sample a 360-unit neighbourhood
// with 100 units of clearance (Hunter's 19 plus space to sidestep).
for(const [name,x,y,minimum] of [
 ['notch',-2880,-8420,.65],['spring',-2210,-11780,.65],
 ['upper steps',-2800,-12200,.50],['bench',-2770,-12670,.45],['bell',-2770,-12970,.36],
]){
 let clear=0,total=0;
 for(let dy=-360;dy<=360;dy+=24)for(let dx=-360;dx<=360;dx+=24){
  if(Math.hypot(dx,dy)>360)continue;
  total++;
  const hits=game.layoutColliderHits(prepared,x+dx,y+dy,100);
  if(hits!==true&&!hits.length)clear++;
 }
 assert(clear/total>=minimum,name+' lost turning room ('+clear+'/'+total+')');
}
const ready=new Set(game.OUTDOOR_TILES.map(t=>t.key));
const travel=layout=>new game.SceneTravel(game.createCampPlaySession(layout,undefined,'survival'),{ready:()=>true,pin(){},prepare:async()=>{}});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const coords=p=>[Math.round(p.x),Math.round(p.y)].join(',');

async function rehearse(legacy){
 let seed=1079;
 Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const kit=new game.FieldKitController();
 // Simulate a run saved with all previous upgrades but no Wind Pass.
 const old={...prepared,windPassVersion:undefined,items:prepared.items.filter(p=>!p.id.startsWith('wind-'))};
 let trip=travel(legacy?old:prepared),world=trip.current;
 world.outdoorReady=ready;
 console.log(legacy?'Pre-expansion save':'Fresh survival',coords(world.player),world.layout.items.length,'placements');
 const thoughts=new Set();
 let readCount=0;
 function observe(){
  const view=kit.sample(world);
  if(view.wind?.kind==='thought'){
   thoughts.add(view.wind);
   assert(thoughts.size<=(world.progression.windPass?.answered?2:1),'Do not narrate every landmark');
  }
  assert(!view.wind||!(view.notice||view.guidance||view.campThreat||view.stationPanel));
  return view;
 }
 const blocked=p=>game.worldBlocked(world,p.x,p.y,19);
 function step(input={x:0,y:0}){
  game.stepCampPlaySession(world,input,false,false);
  trip.tick(game.STEP);
  assert(!trip.busy&&!trip.error,'Unexpected scene transition');
  assert.notEqual(world.phase,'over',world.cause);
  assert(!blocked(world.player),'Collision at '+coords(world.player));
  // Phase 1 co-op is presence only. Check the same 100 ms pose cadence.
  if(world.tick%6===0){
   assert(game.validCoopPose({...world.player,sceneId:'camp'}));
   observe();
  }
 }
 function aim(stop,label){
  let budget=Math.max(120,distance(world.player,stop));
  while(distance(world.player,stop)>5){
   const p=world.player,d=distance(p,stop);
   assert(--budget>0,label+' stuck at '+coords(p)+' toward '+coords(stop));
   step({x:(stop.x-p.x)/d,y:(stop.y-p.y)/d});
  }
 }
 function walk(label,x,y){
  const target={x,y},start=world.tick;
  assert(!blocked(target),label+' target blocked at '+coords(target));
  if(distance(world.player,target)<=5)return;
  const route=game.pathTo(world.player,target,world,Infinity,28);
  assert(route.length,label+' unreachable from '+coords(world.player));
  for(const stop of [...route,target])aim(stop,label);
  step();
  if(label)console.log(label,coords(world.player),world.tick-start,'frames',world.player.hp,'HP');
 }
 // Between stops follow the painted track, without pathfinding around
 // obstacles. Test the main trail as well as the return through the garden.
 function follow(label,trail,goal){
  const start=world.tick;
  const points=trail.map(([x,y])=>({x,y}));
  const nearest=to=>points.reduce((i,p,j)=>distance(to,p)<distance(to,points[i])?j:i,0);
  const a=nearest(world.player),b=nearest(goal),dir=Math.sign(b-a);
  walk('',points[a].x,points[a].y);
  for(let i=a;i!==b;i+=dir)aim(points[i+dir],label);
  console.log(label,coords(world.player),world.tick-start,'frames',world.player.hp,'HP');
 }
 function press(key){
  const {action}=kit.sample(world);
  assert.equal(action.key,key,'At '+coords(world.player)+' expected '+key+', saw '+action.key);
  assert(kit.press(world,action),key+' failed');
  kit.release();
 }
 function loot(id,expected){
  press('rare-chest:'+id);
  for(let i=0;i<120&&!world.stationPanel;i++)step();
  assert.equal(kit.sample(world).stationPanel,'rare-cache');
  assert.equal(game.takeAllLootChestRewards(world),expected);
  assert.equal(game.lootChestRemaining(world,id),0);
  world.stationPanel=undefined;
 }
 async function resume(){
  const saved=game.encodeRun(trip);
  assert(saved);
  const prior=world;
  trip.dispose();
  trip=travel(prepared);
  await trip.restore(game.decodeRun(saved));
  world=trip.current;
  world.outdoorReady=ready;
  assert.equal(distance(world.player,prior.player),0,'Resume moved player');
  assert.equal(world.tick,prior.tick);
  assert.deepEqual(world.bag,prior.bag);
  assert.deepEqual(world.lootChests,prior.lootChests);
  assert.deepEqual(world.progression.windPass,prior.progression.windPass);
  assert.equal(world.layout.windPassVersion,game.WIND_PASS_VERSION);
  assert(!blocked(world.player));
  console.log('Continue',coords(world.player),world.layout.items.length,'placements');
 }
 const placement=id=>world.layout.items.find(p=>p.id==='wind-'+id);
 function visit(site,verb){
  const p=placement(site);
  assert(p,'Missing '+site);
  walk(site,p.x,p.y+45*p.scale);
  press(p.id+':'+verb);
  const view=observe();
  if(verb==='READ'){
   readCount++;
   assert.equal(view.stationPanel,'patch-evidence');
   assert.equal(game.patchEvidence(world).wind,site);
   world.stationPanel=undefined;
  }else{
   assert.equal(view.stationPanel,undefined,verb+' should not stop play');
   if(verb==='RING')assert.equal(game.windBellStrike(world),world.tick);
  }
 }
 const join=game.foldTrail.findIndex(([x,y])=>x===game.returnTrail[0][0]&&y===game.returnTrail[0][1]);
 assert(join>=0,'Return path must meet the lower garden trail');
 const outer=[...game.foldTrail.slice(0,join),...game.returnTrail];
 const mainTo=site=>follow('Trail toward '+site,game.windPassTrail,placement(site));
 const starter=game.campLootChest(world);
 walk('Camp chest',starter.x,starter.y-95);
 loot(starter.id,3);
 walk('East of woodland camp',-1440,-3470);
 walk('Birch screen',-1480,-4070);
 if(legacy){
  assert.equal(world.layout.windPassVersion,undefined);
  await resume();
  assert.equal(game.lootChestRemaining(world,starter.id),0);
 }
 walk('Pennant bend',-2130,-4470);
 visit('cart','READ');
 const bag=game.placedLootContainerId(placement('lunch'));
 walk('School bag',placement('lunch').x,placement('lunch').y+45);
 loot(bag,4);
 walk('Old edge',-2440,-6400);
 walk('Fork',-2160,-6790);
 if(legacy){
  follow('Outer path north',outer,placement('tent'));
  visit('tent','READ');
  mainTo('bench');
  visit('bench','CHECK');
  visit('bell','CHECK');
  assert.equal(game.windBellStrike(world),undefined,'The frozen bell is silent');
  assert(!world.progression.windPass.answered);
  mainTo('spring');
  visit('spring','CHECK');
  assert(!world.progression.windPass.harness);
  mainTo('tank');
  visit('tank','CHECK');
  assert(!world.progression.windPass.tank);
 }
 mainTo('pump');
 visit('pump','RELEASE');
 assert(world.progression.windPass.pump);
 const chest=game.placedLootContainerId(placement('supply'));
 walk('Supply chest',placement('supply').x,placement('supply').y+55);
 loot(chest,3);
 await resume();
 mainTo('tank');
 visit('tank','OPEN');
 if(!legacy){
  mainTo('tent');
  visit('tent','READ');
 }
 mainTo('spring');
 visit('spring','FILL');
 assert(world.progression.windPass.cup);
 if(legacy)await resume();
 const water=world.thirst;
 visit('spring','DRINK');
 assert(world.thirst>water);
 mainTo('bench');
 visit('bench','CHECK');
 assert.equal(game.packCapacity(world),24);
 assert.equal(thoughts.size,1,'An arrival thought introduces the trail');
 visit('bell','RING');
 assert(world.progression.windPass.answered);
 // The delivery runs in world time. A player heading straight back to the
 // bench must be able to watch it arrive before fitting the harness.
 const rang=world.tick;
 const bench=placement('bench');
 walk('Back to bench',bench.x,bench.y+45*bench.scale);
 assert(!observe().rescueHarness);
 assert.equal(observe().action.key,'wind-bench:CHECK','Wait for the carrier to arrive');
 const remaining=Math.ceil(game.LINE_SECONDS/game.STEP)-(world.tick-rang);
 for(let i=0;i<remaining;i++)step();
 visit('bench','FIT');
 assert(observe().rescueHarness);
 assert.equal(game.packCapacity(world),32);
 assert.equal(readCount,2);
 assert.equal(thoughts.size,2,'Hunter acknowledges the answering signal');
 assert.deepEqual(world.progression.windPass,{cart:true,tent:true,pump:true,tank:true,cup:true,answered:true,harness:true});
 await resume();
 assert.equal(game.windBellStrike(world),undefined);
 visit('bench','CHECK');
 assert.equal(game.packCapacity(world),32,'Harness retained after resuming');
 if(legacy)mainTo('pump');
 else follow('Outer path south',outer,{x:outer[0][0],y:outer[0][1]});
 visit('pump','CHECK');
 walk('Supply revisit',placement('supply').x,placement('supply').y+55);
 loot(chest,0);
 walk('Return fork',-2160,-6790);
 walk('School bag revisit',placement('lunch').x,placement('lunch').y+45);
 loot(bag,0);
 walk('Woodland camp return',-2100,-3850);
 walk('Home',prepared.spawn.x,prepared.spawn.y);
 await resume();
 assert(world.progression.windPass.harness);
 console.log('PASS',world.tick,'simulation steps',Math.round(world.hunger),'food',Math.round(world.thirst),'water');
 trip.dispose();
}
await rehearse(false);
await rehearse(true);
