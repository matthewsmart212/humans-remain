// node scripts/check-resource-impacts.mjs
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';
import {collectStarterTools,reachCampLevel,supply} from './fixtures/camp-progression.mjs';

async function load(){
 const modules=['resource-flight','mining-renderer','resource-impacts','resource-impact-renderer','survival-engine','studio-play','world-layout',
  'authored-world','imported-art','player-gear','field-pose','survivor-roles','combat-renderer',
  'tree-chopping','rock-mining','foraging','loot-chest','camp-materials','run-progression','building-repair',
  'camp-levels','camp-restoration','expedition-inventory','scene-travel','run-save'];
 const tmp=mkdtempSync(join(tmpdir(),'material-hits-')),outfile=join(tmp,'game.cjs');
 try{
  const contents=modules.map(id=>"export * from './src/"+id+"';").join('\n');
  await build({stdin:{contents,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile,logLevel:'error'});
  return createRequire(import.meta.url)(outfile);
 }finally{rmSync(tmp,{recursive:true,force:true})}
}
const m=await load();
const imgs={provision_potato:'potato',provision_carrot:'carrot'};
// Exercise the shared Canvas2D subset. Track transforms as well as appearance,
// so drawing a paused or interpolated frame twice must be exactly repeatable.
function paint(w,render=m.drawResourceImpact){
 const stack=[],ops=[];
 const ctx={globalAlpha:.84,
  save(){stack.push(this.globalAlpha)},restore(){this.globalAlpha=stack.pop()},
  createRadialGradient(){return {addColorStop(){}}},
  fill(){ops.push(['fill',this.globalAlpha,this.fillStyle])},
 };
 for(const key of ['translate','rotate','scale','beginPath','moveTo','lineTo','closePath','fillRect','drawImage','fillText','strokeText','stroke']){
  ctx[key]=(...args)=>{for(const n of args)if(typeof n==='number')assert(Number.isFinite(n));ops.push([key,...args])};
 }
 render(ctx,w,imgs);
 assert.equal(stack.length,0);assert.equal(ctx.globalAlpha,.84);
 return ops;
}
function verify(w,material){
 const hit=m.recentResourceImpact(w);assert.equal(hit?.material,material);
 const sample={...w,tick:hit.tick+4,player:{...w.player}},ops=paint(sample);
 assert(ops.length>5);assert.deepEqual(paint(sample),ops);
 assert.deepEqual(paint({...sample,weather:{reducedMotion:true}}),[]);
 assert.deepEqual(paint({...sample,scene:{id:'elsewhere'}}),[]);
 assert.deepEqual(paint({...sample,gear:{...w.gear}}),[]);
 assert.deepEqual(paint({...w,tick:hit.tick-1}),[]);
 assert.deepEqual(paint({...w,tick:hit.tick+27}),[]);
 if(!imgs['provision_'+material]){
  Object.assign(sample.player,{x:1800,y:50,direction:'down'});
  assert.deepEqual(paint(sample),ops,'Debris stays on the contact after moving');
 }
 return ops;
}
function target(id,patch={}){
 const layout=m.emptyLayout(),p={...m.newPlacement(id,900,1000),id:'target',...patch};
 layout.items=[p];layout.spawn={x:900,y:1060};
 const w=m.createWorld(layout);
 w.enemies=[];w.animals=[];w.loot=[];w.breakables=[];w.combatTest=true;
 Object.assign(w.player,layout.spawn,{direction:'up'});
 return {w,p};
}
for(const id of m.TREE_ART.keys()){
 const {w,p}=target(id,{rotation:37,flipX:true});
 const root=m.treeRoot(p);Object.assign(w.player,{x:root.x,y:root.y+65});
 const angle=-Math.PI/2;
 assert(!m.chopTree(w,angle,136,1,40,()=>false));assert.deepEqual(paint(w),[]);
 assert(m.chopTree(w,angle,136,1,40,()=>true),id);verify(w,'wood');
 assert(!m.recentResourceImpact(w).final);
 w.tick+=40;assert(m.chopTree(w,angle,136,1,999,()=>true));assert(m.recentResourceImpact(w).final);
 w.tick+=40;assert(!m.chopTree(w,angle,136,1,999,()=>true));assert.deepEqual(paint(w),[]);
}
for(const [direction,angle] of Object.entries(m.DIRECTION_ANGLES)){
 const {w,p}=target('art_rock_split_forest_rock');
 const edge=m.rockContact(p,{x:p.x-250*Math.cos(angle),y:p.y-250*Math.sin(angle)});
 Object.assign(w.player,{x:edge.x-60*Math.cos(angle),y:edge.y-60*Math.sin(angle),direction,equipped:'woodenPickaxe'});
 w.gear.bag.woodenPickaxe=1;
 w.axeSwing={started:0,angle,cut:1,tool:'woodenPickaxe',resolved:false};
 w.tick=21;m.stepAxe(w);assert.deepEqual(paint(w),[]);
 w.tick++;m.stepAxe(w);const ops=verify(w,'stone');
 const [,x,y]=ops.find(([op])=>op==='translate');
 const {hand,pitch,mirror}=m.fieldPose(w);
 const dx=w.player.x+(mirror?-1:1)*(hand[0]+Math.sin(pitch)*39)-x;
 const dy=w.player.y+hand[1]-Math.cos(pitch)*39-y;
 assert(Math.hypot(dx,dy)<7,direction+' spark begins on the pick');
 assert(w.effects.at(-1).y-100<=w.player.y-118,'Mining label clears the head');
 // Force the bonus as well. Each arc must land outside the coat on the
 // unblocked fixture, on the ground position used by manual pickup.
 w.rockMining[p.id].ore=1;w.rockMining[p.id].hp=1;
 assert(m.mineRock(w,angle));
 assert.deepEqual(w.loot.map(l=>l.kind),['stone','ironOre']);
 assert.equal(m.pickupTarget(w),undefined);
 for(const drop of w.loot){
  const {x,y,flight}=drop;
  assert(Math.abs(x-w.player.x)>42,direction+' visible ground');
  assert(m.withinActionReach(w,drop),direction+' within reach');
  assert.deepEqual(m.resourceFlight({...w,weather:{reducedMotion:true}},drop,30),{x,y,rise:0});
  const middle={...w,tick:60*(flight.born+.39*(flight.lands-flight.born))};
  const ground=m.resourceFlight(middle,drop,30);
  assert(Math.abs(ground.rise-30)<.001);
  assert(Math.abs(ground.y-(flight.from.y*.55+y*.45))<.001);
  const drawable=m.stoneDrawables({}, {},middle)[w.loot.indexOf(drop)];
  assert.equal(drawable.y,ground.y,'Depth follows the contact shadow');
  assert.equal(drawable.x,ground.x);
  const settled={...w,tick:Math.ceil(flight.lands*60)};
  assert.deepEqual(m.resourceFlight(settled,drop,30),{x,y,rise:0});
 }
 w.tick+=40;
 assert(m.pickup(w));assert(m.pickup(w));
 assert(!w.loot.length);assert(!m.pickup(w));
}
for(const [id,spec] of m.MINEABLE_ROCKS){
 const {w}=target(id);w.player.equipped='metalPickaxe';w.gear.bag.metalPickaxe=1;
 assert(!m.mineRock(w,Math.PI/2));assert.deepEqual(paint(w),[]);
 assert(m.mineRock(w,-Math.PI/2),id);verify(w,spec.metalOnly?'iron':'stone');
 const combat=paint(w,m.drawCombatFeedback);
 assert(combat.some(op=>op[0]==='fillText'),'Damage label preserved');
 assert(!combat.some(op=>op[0]==='stroke'),'No duplicate generic rays');
}
for(const crop of ['potato','carrot']){
 const {w,p}=target('art_forage_wild_'+crop);
 assert(m.pickForage(w,p.id));const ops=verify(w,crop);
 assert.equal(ops.filter(([key,img])=>key==='drawImage'&&img===crop).length,1);
 w.tick+=30;assert(!m.pickForage(w,p.id));assert.deepEqual(paint(w),[]);
}
const snapshot=JSON.parse(readFileSync('native/assets/world-snapshot.json'));
m.installImportedArt(snapshot.records);
const layout=m.prepareAuthoredWorld(snapshot.layout);
function begin(){
 const w=m.createCampPlaySession(layout,undefined,'survival'),id='workshop';
 collectStarterTools(m,w);reachCampLevel(m,w,m.CAMP_REPAIRS[id].level);
 const {x,y}=m.campRepairSite(w,id);w.stationPanel=undefined;
 Object.assign(w.player,{x,y,equipped:'repairHammer'});
 supply(m,w,m.CAMP_REPAIRS[id].cost);assert(m.beginBuildingRepair(w,id));m.holdBuildingRepair(w,true);
 return w;
}
function advance(w,ticks){
 for(let n=0;n<ticks;n++){w.tick++;m.stepBuildingRepair(w,{x:0,y:0})}
}
const stopped=begin();advance(stopped,18);assert.deepEqual(paint(stopped),[]);
m.holdBuildingRepair(stopped,false);advance(stopped,1);assert.deepEqual(paint(stopped),[]);
m.holdBuildingRepair(stopped,true);advance(stopped,38);assert.deepEqual(paint(stopped),[]);
stopped.tick++;m.stepBuildingRepair(stopped,{x:1,y:0});assert.deepEqual(paint(stopped),[]);
const w=begin();advance(w,19);const normal=verify(w,'repair');assert(!m.recentResourceImpact(w).final);
for(const {id} of m.SURVIVOR_ROLES)for(const direction of Object.keys(m.DIRECTION_ANGLES)){
 const pose=m.fieldPose({...w,survivorRole:id,player:{...w.player,direction}});
 const head=m.fieldToolContact(direction);
 const dx=(pose.hand[0]+Math.sin(pose.pitch)*34)*(pose.mirror?-1:1)-head.x;
 const dy=pose.hand[1]-Math.cos(pose.pitch)*34-head.y;
 assert(Math.hypot(dx,dy)<1,id+' '+direction+' repair contact');
}
advance(w,341);assert(!w.buildingRepair);assert(w.repairHammerUntil);
advance(w,18);assert.deepEqual(paint(w),[]);
advance(w,1);const final=verify(w,'repair');assert(m.recentResourceImpact(w).final);
assert(final.length>normal.length,'The last paid stroke has a wider fan');
const travel=new m.SceneTravel(w,{pin(){},prepare:async()=>{},ready:()=>true});
assert.deepEqual(paint(m.decodeRun(m.encodeRun(travel)).worlds[0][1]),[],'No transient effect in a save');
console.log('PASS',m.TREE_ART.size,'trees,',m.MINEABLE_ROCKS.size,'boulders, both crops, held and completed repairs, 4 roles × 8 directions, paired mineral landings, missed hits, movement, pause, motion preference and reload.');
