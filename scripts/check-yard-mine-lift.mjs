import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';

const temp=mkdtempSync(join(tmpdir(),'yard-mine-'));
try{
 const outfile=join(temp,'mine.cjs');
 await build({stdin:{contents:['robot-yard-reference','robot-yard-mine-lift','robot-yard-works-cycle','robot-yard-works-art']
  .map(id=>"export * from './src/"+id+"';").join('\n'),resolveDir:process.cwd()},outfile,bundle:true,platform:'node',format:'cjs'});
 const {yardMineLiftAt:lift,yardWorksAt:at,mineSkipContact:lug,mineSkipPaint:paint,referenceMine:shaft,
  yardWorksPayloads:payloads,yardWorksCadenceSeconds:cadence}=createRequire(import.meta.url)(outfile);
 const pose=(t)=>lift(at(t-9));
 const bottom=pose(0),top=pose(11);
 assert(bottom.v>top.v+70&&bottom.v+paint.height/2<shaft.slotBase,'Standing skip is framed, not clipped below the floor');
 assert(top.v-paint.height/2>=shaft.slotTop,'Docked skip remains visible within the opening');
 assert(pose(8).loaded&&!pose(16).loaded,'Ore exits before a clearly empty return');
 assert(pose(30).reserve&&pose(30).loaded&&!pose(38).loaded,'Between charges, a separate stockpile trip keeps the shaft working');
 const previous=pose(10);
 assert(previous.wheelRadians!==top.wheelRadians,'The same axle turns when the cables travel');
 const tipped=pose(12);
 assert(tipped.tilt>0);
 assert(lug(tipped,8,-8)[1]>lug(tipped,-8,-8)[1],'Both rope eyes stay attached when the skip tips');
 assert.deepEqual(lift(at(0,true),true),lift(at(39,true),true),'Stay at a readable still with Reduce Motion');
 let idle=0,longestIdle=0,prior=pose(0);
 for(let i=1;i<=140*40;i++){
  const t=i/40,p=pose(t);
  assert(Math.abs(p.v-prior.v)<2,'No cage jump across machinery phases');
  assert(p.u===shaft.slotX&&p.v<=bottom.v&&p.v>=top.v);
  idle=Math.abs(p.v-prior.v)<.001?idle+1:0;
  longestIdle=Math.max(longestIdle,idle);
  prior=p;
  const state=at(t-9);
  if(state.ore.station==='mine')assert(!payloads(state).some(c=>c.kind==='ore'),'The shaft and generic cargo pass never draw the same ore');
 }
 assert(longestIdle/40<8,'At any point a visitor sees vertical movement within eight seconds');
 assert.deepEqual(pose(8),pose(8+cadence),'Repeat without drift');
 console.log('Mine lift: registered slot, paired moving ropes, attached load, three trips, empty returns and reduced motion passed.');
}finally{rmSync(temp,{recursive:true,force:true});}
