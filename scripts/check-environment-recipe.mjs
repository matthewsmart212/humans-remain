import { strict as assert } from 'node:assert';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { loadCaptureRecipe } from './environment-capture-recipe.mjs';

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
}finally{rmSync(tmp,{recursive:true,force:true});}
console.log('Environment palette, matched cameras, motion assertions and malicious/oversize recipe guards passed.');
