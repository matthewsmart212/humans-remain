import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
const scratch=mkdtempSync(join(tmpdir(),'yard-works-cycle-'));
try {
 const outfile=join(scratch,'works.cjs');
 await build({stdin:{contents:"export * from './src/robot-yard-works-cycle';export {yardDownhillReleaseAge,yardDownhillIngotAt} from './src/robot-yard-downhill-line';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile,logLevel:'error'});
 const {yardWorksAt:at,yardWorksCadenceSeconds:cadence,yardWorksPhaseOffsetSeconds:offset,yardDownhillReleaseAge:release,yardDownhillIngotAt:ingot}=createRequire(import.meta.url)(outfile);
 const age=(t)=>at(t-offset);
 assert.equal(cadence,70);
 assert.equal(offset,9);
 assert.deepEqual(at(0),at(cadence));
 assert.deepEqual(at(Number.NaN),at(0));
 assert.deepEqual(at(-1),at(cadence-1));
 assert.equal(at(0).mine.phase,'arrive');
 assert(at(0).mine.loaded,'The first visible work cycle already has ore in transit');
 assert.equal(age(3).mine.trackProgress,0);assert(age(9).mine.trackProgress<1);
 assert.equal(age(11).mine.trackProgress,1);assert.equal(age(15).mine.trackProgress,1);
 assert(age(20).mine.trackProgress>0&&age(20).mine.trackProgress<age(16).mine.trackProgress);
 assert.equal(age(23).mine.trackProgress,0);
 assert.deepEqual(at(0).products.map(p=>p.station),['dispatch','archive'],'The previous load is still being sorted while the first skip moves');
 for(const [clock,phase,loaded,ore,furnace] of [
  [0,'hidden',false,'none','idle'],[3,'emerge',true,'mine','idle'],[6,'arrive',true,'mine','idle'],
  [11,'unload',true,'mine','idle'],[12,'unload',false,'ore-intake','idle'],
  [15,'return',false,'ore-intake','idle'],[19,'return',false,'furnace','charge'],
  [22,'return',false,'furnace','smelt'],[23,'hidden',false,'furnace','smelt'],
  [28,'hidden',false,'furnace','pour'],[31,'hidden',false,'none','reset'],[35,'hidden',false,'none','idle']
 ]){
  const expected={mine:phase,loaded,ore,furnace},s=age(clock);
  assert.deepEqual({mine:s.mine.phase,loaded:s.mine.loaded,ore:s.ore.station,furnace:s.furnace.phase},expected);
 }
 // The foundry cools both castings on one belt, then hands them to separate workers.
 assert.deepEqual(release,{plates:45,actuator:46.9});
 for(const [clock,plate,housing] of [
  [31,'cooling','cooling'],[44.99,'cooling','cooling'],[45,'plates-line','cooling'],
  [46.89,'plates-line','cooling'],[46.9,'plates-line','actuator-line'],[66,'plates-line','actuator-line'],
  [67,'inspection','actuator-line'],[71,'dispatch','actuator-line'],[74,'dispatch','inspection'],
  [79,'dispatch','archive'],[92,'dispatch','hidden'],[95,'external','hidden'],[99,'hidden','hidden']
 ]){
  const s=age(clock);assert.deepEqual(s.products.map(p=>p.station),[plate,housing]);
 }
 for(const [kind,begin,end] of [['plates',31,99],['actuator',31,92]]){
  assert(end-begin<cadence,kind+' span cannot lap the next same-kind token');
 }
 for(const [i,kind,end] of [[0,'plates',67],[1,'actuator',74]]){
  const start=release[kind];
  assert(Math.abs(age(start).products[i].progress)<1e-12);
  assert.equal(ingot(kind,start-.001).visible,true);
  assert.equal(ingot(kind,start).owner,'worker');
  assert.equal(ingot(kind,start).visible,false,'No duplicate ingot at the handoff');
  assert(Math.abs(age((start+end)/2).products[i].progress-.5)<1e-9,kind+' uses the entire post-cooling lane');
 }
 assert.equal(age(83).products[0].progress,.5,'Plate dispatch uses the whole 24-second route');
 for(let i=0;i<cadence*40;i++){
  const t=i/40,s=at(t),prev=at(t-cadence),next=at(t+cadence);
  for(const neighbor of [prev,next]){
   assert(Math.abs(s.time-neighbor.time)<1e-9,'Clock stays phase-deterministic across cycles');
   assert.deepEqual(s.products.map(p=>p.station),neighbor.products.map(p=>p.station));
   assert.equal(s.mine.phase,neighbor.mine.phase);
  }
  assert.equal(s.mine.loaded,s.ore.station==='mine','An ore token cannot be drawn on both skip and transfer');
  if(s.mine.phase==='return')assert(!s.mine.loaded,'Empty skip travels back down the mine railway');
  assert.equal(new Set(s.products.map(p=>p.kind)).size,2,'Exactly one of each output token');
  const visible=s.products.filter(p=>p.visible);
  const separate=visible.filter(p=>p.station!=='cooling');
  assert.equal(new Set(separate.map(p=>p.station)).size,separate.length,'QC/lanes cannot simultaneously own two outputs');
  for(const p of s.products)assert.equal(p.station==='cooling',ingot(p.kind,s.time).visible,'Cooling owns each ingot exactly until release');
  for(const p of visible){
   assert.equal(s.stations[p.station].active,true);
   assert.equal(s.stations[p.station].progress,p.progress);
  }
  for(const progress of [s.mine.progress,s.mine.trackProgress,s.ore.progress,s.furnace.progress,s.furnace.heat,...s.products.map(x=>x.progress),...Object.values(s.stations).map(x=>x.progress)]){
   assert(progress>=0&&progress<=1);
  }
 }
 for(const sec of [0,1,6,20,40,100,5000]){
  assert.deepEqual(at(sec,true),at(0),'Reduced-motion snapshots do not advance any moving prop');
 }
 console.log('material works: loaded approach, single ore owner, empty return, furnace and molds, staggered QC/dispatch/archive, repeat and reduced motion passed');
}finally{rmSync(scratch,{recursive:true,force:true})}
