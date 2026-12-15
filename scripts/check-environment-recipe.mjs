import { strict as assert } from 'node:assert';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build } from 'esbuild';
import { captureEnvironment, loadCaptureRecipe } from './environment-capture-recipe.mjs';

const file='tools/environment/reclamation-yard.capture.json';
const approved=loadCaptureRecipe(file);
assert.match(approved.sha256,/^[a-f\d]{64}$/);
const day=approved.views.find(v=>v.id==='02-foundry-day');
const night=approved.views.find(v=>v.id==='03-foundry-night');
for(const field of ['focus','feet','patch','zoom','size','at'])assert.deepEqual(day[field],night[field],field+' is fixed across light comparison');
assert.equal(day.light,'day');assert.equal(night.light,'night');
assert(approved.views.some(v=>v.collision&&v.editor),'include an editor collision check');
const loading=approved.motion.find(v=>v.id==='loading-apron');
assert(loading.hide.includes('robot-yard:rail-flatbed')&&loading.hide.includes('robot-yard:engine-bogie'),
 'The static yard must not draw the retired animated train or its cargo');
for(const key of ['belt','press','crane','wagon'])assert(loading.show.includes('robot-yard:terrace-'+key));

const palette=JSON.parse(readFileSync('tools/environment/asset-palette.json','utf8'));
const ids=new Set();
for(const group of ['ground','buildings','industrial','natural','story','atmosphere']){
 assert(palette.groups[group]?.length,group);
 for(const asset of palette.groups[group]){
  assert(asset.id&&!ids.has(asset.id),'asset ids must be unique');
  ids.add(asset.id);
  if(asset.path)assert(existsSync(asset.path),'missing asset '+asset.path);
  assert(existsSync(asset.source),'missing source '+asset.source);
 }
}

const tmp=mkdtempSync(join(tmpdir(),'environment-recipe-'));
try{
 const test=join(tmp,'recipe.json');
 for(const alter of [
   r=>{r.views[0].id='../outside';},
   r=>{r.views[1].id=r.views[0].id;},
   r=>{r.views[0].zoom=-1;},
   r=>{r.views[0].size=[10000,600];},
   r=>{r.motion[0].fps=96;},
   r=>{r.views[1].editor=true;},
 ]){
  const sample=JSON.parse(readFileSync(file,'utf8'));alter(sample);
  writeFileSync(test,JSON.stringify(sample));
  assert.throws(()=>loadCaptureRecipe(test));
 }

 // Exercise the actual production and gate clocks, with only the drawing callback omitted.
 const modules=['authored-world','imported-art','studio-play','survival-engine','outdoor-terrain',
  'depot-access','depot-space','terrace-cycle','camp-lighting','weather-model','gameplay-artwork','patch-quest'];
 const outfile=join(tmp,'game.cjs');
 await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n'),resolveDir:process.cwd()},
  outfile,bundle:true,platform:'node',format:'cjs',logLevel:'error'});
 const game=createRequire(import.meta.url)(outfile);
 const snapshot='native/assets/world-snapshot.json',saved=JSON.parse(readFileSync(snapshot,'utf8'));
 game.installImportedArt(saved.records);
 const world=game.createCampPlaySession(game.prepareAuthoredWorld(saved.layout),undefined,'survival');
 world.outdoorReady=new Set(game.OUTDOOR_TILES.map(tile=>tile.key));
 const probe={...loading,show:[],at:21.5,duration:6,fps:2};
 const views=[{...approved.views.find(v=>v.id==='06-loading-bay'),show:[],at:27}];
 const seen=[];
 captureEnvironment({recipe:{...approved,views,motion:[probe]},game,world,snapshot,saved,sources:{},output:tmp,
  capture(){
   const {t,bars,distance}=game.terraceCycle(world);
   assert(Math.abs(t-world.tick*game.STEP)<1e-7,'Freight follows each camera timestamp');
   seen.push([bars,distance>0,game.depotAccessReady(world,'depot-rail')]);
   return new Set();
  }});
 assert.deepEqual(seen[0],[3,true,true],'First camera sees the train crossing the open gate');
 assert.deepEqual(seen[1],[2,false,false],'Earlier motion starts with a closed gate and the last bar still held');
 assert.deepEqual(seen[2],[3,false,false],'Crane releases the third bar onto a stationary wagon at 22s');
 assert.deepEqual(seen.at(-1),seen[0],'Motion reaches the same crossing as the still');
 const report=JSON.parse(readFileSync(join(tmp,'capture-report.json'),'utf8'));
 assert.deepEqual(report.frames[1].freight[1],{seconds:22,bars:3,railGate:0});
}finally{rmSync(tmp,{recursive:true,force:true});}
console.log('Environment palette, matched cameras, freight handoff, gate timing and recipe guards passed.');
