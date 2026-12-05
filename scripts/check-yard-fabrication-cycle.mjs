// Based on real collision and track geometry, not a planner mock.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';

const temp=mkdtempSync(join(tmpdir(),'yard-fabrication-cycle-'));
try{
 const modules=['robot-yard-fabrication-cycle','robot-yard-rail-operations','robot-yard-track','depot-space',
  'survival-engine','studio-play','authored-world','imported-art'];
 const gameFile=join(temp,'game.cjs');
 await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n'),
  resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:gameFile});
 const game=createRequire(import.meta.url)(gameFile);
 const snapshot=JSON.parse(readFileSync('native/assets/world-snapshot.json','utf8'));
 game.installImportedArt(snapshot.records);
 const world=game.createCampPlaySession(game.prepareAuthoredWorld(snapshot.layout),game.yardPoint(700,570),'survival');
 const origin=game.yardPoint(0,0),unit=game.yardUnit;
 const pose=game.factoryShiftAt;
 const phaseSamples=[[-1,'reset'],[1,'reset'],[15,'idle'],[38.8,'feed'],[40.8,'weld'],[44.5,'load-cart'],[46,'haul'],
  [52,'deposit'],[55,'reset']];
 for(const [t,phase] of phaseSamples)assert.equal(pose(t).phase,phase,`shift at ${t}s`);
 const xy=q=>({x:q.x,y:q.y});
 const span=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
 const near=(a,b,limit,message)=>assert(span(a,b)<=limit,`${message}: ${span(a,b).toFixed(2)}`);
 const seam=realSeconds=>assert.deepEqual(pose(realSeconds),pose(realSeconds+58),'Repeatable frame state when revisiting the mapped scene');
 seam(1);seam(44.25);seam(59);
 for(const t of [38,40,44.2,45,51,53])assert(pose(t).cargo,'One part follows preparation through the entire cycle');
 assert(!pose(37.99).cargo&&!pose(58).cargo,'Fabrication yields sole part ownership to downstream works');
 const raw=pose(38).cargo,emerging=pose(39).cargo,exposed=pose(39.999).cargo;
 assert(raw.x+15.5*unit<raw.clipX,'The part begins concealed inside the lathe');
 assert(emerging.x-15.5*unit<emerging.clipX&&emerging.x+15.5*unit>emerging.clipX,'Progressive spatial reveal at the exit lip');
 assert(exposed.x-15.5*unit>exposed.clipX&&!pose(40).cargo.clipX,'No clipping remains after the part clears onto the jig');
 assert.equal(pose(41).cargo.owner,'jig');
 assert.equal(pose(48).cargo.owner,'cart');
 assert.equal(pose(56).cargo.owner,'cradle');
 assert(pose(41).weldStrength>0&&pose(48).weldStrength===0,'Sparks are tied to the weld, not random decoration');
 const stage=pose(57.99).cargo;
 assert.deepEqual(xy(stage),{x:game.factoryCradlePoint.x,y:game.factoryCradlePoint.y-4*unit});
 assert.equal(stage.depth,game.factoryCradlePoint.y+3*unit,'Exact handoff depth to the loading hook');
 for(const t of [40,44.2,45,51,53])near(pose(t-.001).cargo,pose(t+.001).cargo,.1,'No pop at the transition');
 near(pose(57.999).cart,pose(58.001).cart,1,'No cart teleport across cycle wrap');
 near(pose(57.999).porter,pose(58.001).porter,1,'No worker teleport across cycle wrap');
 assert(span(pose(2).cart,pose(55.4).cart)>180,'The cart physically comes back empty');
 assert(!pose(22,true).cart.moving&&!pose(46,true).porter.moving&&!pose(42,true).weldStrength,'Static reduced motion presentation');

 function survey(p){return [(p.x-origin.x)/unit,(p.y-origin.y)/unit]}
 function nearestTrack([x,y]){
  let closest=Infinity;
  for(const line of game.yardRailSurvey)for(let i=1;i<line.length;i++){
   const [ax,ay]=line[i-1],[bx,by]=line[i],dx=bx-ax,dy=by-ay;
   const k=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)));
   closest=Math.min(closest,Math.hypot(x-ax-k*dx,y-ay-k*dy));
  }
  return closest;
 }
 const issues=[];
 for(let f=0;f<58*60;f++){
  const t=f/60,{cart,porter}=pose(t);
  if(game.worldBlocked(world,cart.x,cart.y,7.2*unit))issues.push([`cart clearance at ${t}`,survey(cart)]);
  if(game.worldBlocked(world,porter.x,porter.y,22))issues.push([`porter clearance at ${t}`,survey(porter)]);
  if(nearestTrack(survey(cart))<=14)issues.push([`cart rail clearance at ${t}`,survey(cart)]);
  if(nearestTrack(survey(porter))<=10)issues.push([`porter rail clearance at ${t}`,survey(porter)]);
 }
 assert.equal(issues.length,0,JSON.stringify(issues.filter((_,i)=>i%20===0).slice(0,30)));
 console.log('Fabrication handoffs, empty return, and one full 58-second world clearance pass.');
}finally{rmSync(temp,{recursive:true,force:true})}
