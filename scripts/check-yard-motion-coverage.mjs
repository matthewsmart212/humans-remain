import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';

const temp=mkdtempSync(join(tmpdir(),'yard-motion-coverage-'));
try{
 const modules=['depot-space','robot-yard-reference','robot-yard-fixtures','robot-yard-pivot-arm','robot-yard-gantry-operations',
  'robot-yard-service-shunt','robot-yard-works-art','robot-yard-works-cycle','yard-shell-art'];
 const outfile=join(temp,'game.cjs');
 await build({stdin:{contents:modules.map(m=>"export * from './src/"+m+"';").join('\n'),resolveDir:process.cwd()},
  bundle:true,outfile,platform:'node',format:'cjs'});
 const g=createRequire(import.meta.url)(outfile);
 const fixtures=g.robotYardFixtures;
 const pivot=fixtures.find(f=>f.id==='crane-service-arm').bounds;
 const view=(point,width=1,height=1)=>({x:point.x-width/2,y:point.y-height/2,width,height});
 const same=(a,b)=>assert(Math.hypot(a[0]-b[0],a[1]-b[1])<.001);
 assert.deepEqual(g.yardPivotArmBounds(pivot,16.6,true),pivot);
 const sweep=g.yardPivotArmBounds(pivot,16.6);
 assert(sweep.x+sweep.width>pivot.x+pivot.width,'working arm extends beyond the idle fixture sprite');
 const edge=view({x:sweep.x+sweep.width-1,y:pivot.y+1});
 assert(g.yardOverlaps(edge,sweep)&&!g.yardOverlaps(edge,pivot),'panning past the edge must retain the working arm');
 const wide={...g.yardPoint(100,240),width:1600*g.yardUnit,height:1000*g.yardUnit};
 const sprites={'robot-yard:traction-hood':{}};
 for(let frame=0;frame<58*60;frame++){
  const t=frame/60,runner=g.yardGantryDrawables({},sprites,wide,t).find(b=>b.y===g.yardPoint(0,731).y);
  assert(runner,'runner remains attached and has a registered viewport box');
  const b=runner.bounds;
  assert(g.yardGantryDrawables({},sprites,view({x:b.x+b.width/2,y:b.y+b.height/2}),t).some(a=>a.y===runner.y));
  for(const [x,y] of [[b.x+1,b.y+1],[b.x+b.width-1,b.y+1]])
   assert(g.yardGantryDrawables({},sprites,view({x,y}),t).some(a=>a.y===runner.y),'gantry runner stays visible at either viewport edge');
 }
 for(const t of [0,2,5,9.5,11,19,24,28,33,41,50]){
  const [shunt]=g.yardReferenceShunterDrawables({},sprites,wide,t,false);
  const b=shunt.bounds;
  assert(g.yardReferenceShunterDrawables({},sprites,view({x:b.x+1,y:b.y+1}),t,false).length===1);
 }
 for(const [kind,a,b,bed,id] of [
  ['plates',45,67,g.lowerPlateBed,'lower-plates-press'],
  ['housing',46.9,74,g.lowerActuatorBed,'lower-actuator-cell'],
 ]){
  const depth=fixtures.find(f=>f.id===id).depth;
  const get=(p)=>g.yardWorksPayloads(g.yardWorksAt(a+(b-a)*p-9)).find(c=>c.kind===kind);
  const before=get(.333),after=get(.353);
  assert.equal(before.material,'ingot');assert.equal(after.material,'finished');
  for(const p of [before,after]){
   same(p.artPin,bed);
   assert(g.yardPoint(0,p.depth).y>depth,'fixture must not occlude its seated workpiece');
   const cradle=g.yardPoint(...p.artPin);assert(g.yardOverlaps(view(cradle),p.clip),'workpiece is seated within the open mouth');
  }
  for(const x of [.262,.31,.40,.447]){
   const p=get(x-.00001),q=get(x+.00001);
   const before=p.artPin??p.pin,after=q.artPin??q.pin;
   assert(Math.hypot(before[0]-after[0],before[1]-after[1])<.3,'tool transfer stays continuous at '+x);
  }
 }
 console.log('Yard motion coverage: pivot sweep, gantry and locomotive camera edges, and both visible, continuous tool transfers passed.');
}finally{rmSync(temp,{recursive:true,force:true})}
