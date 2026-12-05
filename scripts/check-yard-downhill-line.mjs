import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';

const temp=mkdtempSync(join(tmpdir(),'yard-downhill-line-'));
try{
 const modules=['robot-yard-downhill-line','robot-yard-ingot-casting','robot-yard-works-cycle','depot-space','robot-yard-reference'];
 const gameFile=join(temp,'game.cjs');
 await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n'),
  resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:gameFile});
 const g=createRequire(import.meta.url)(gameFile);
 const {yardDownhillIngotAt:ingot,yardDownhillLineAt:line,yardDownhillBeltAt:belt,sampleYardDownhillBelt:sample}=g;
 const near=(actual,expected,epsilon=1e-6)=>assert(Math.abs(actual-expected)<epsilon,`${actual} ≠ ${expected}`);
 const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
 const epsilon=1e-5;
 const center=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
 const d=g.yardDownhillDeck;
 assert.deepEqual(g.yardDownhillTopPin,center(d.headFar,d.headNear));
 assert.deepEqual(g.yardDownhillBottomPin,center(d.tailFar,d.tailNear));
 assert.deepEqual(g.yardDownhillTablePin,g.refPin(669.92,518.44));
 assert.deepEqual(sample(0).pin,g.yardDownhillTopPin);
 assert(distance(sample(g.yardDownhillBeltLength).pin,g.yardDownhillBottomPin)<epsilon);
 near(g.yardDownhillBeltWorldSpeed,g.yardDownhillBeltSpeed*g.yardUnit);

 const stations=g.yardDownhillStations;
 assert(stations.length>=12,'Trace the painted frame along its length rather than interpolating four corners');
 assert(stations[0].distance<g.yardDownhillBoardDistance,'Tread wraps ahead of the handoff point');
 for(let i=0;i<stations.length;i++){
  const s=stations[i],rails=g.sampleYardDownhillRails(s.distance);
  near(distance(s.far,rails.far),0);
  near(distance(s.near,rails.near),0);
  if(i>0){
   assert(s.distance>stations[i-1].distance);
   const between=g.sampleYardDownhillRails((s.distance+stations[i-1].distance)/2);
   near(distance(between.center,center(between.far,between.near)),0);
  }
 }
 near(g.yardDownhillShiftTravel,belt(g.yardDownhillBeltStopAge).travelled);

 const actualCast=g.yardIngotCastingAt({time:30.999});
 assert(actualCast.pockets.every(x=>x.solid===1));
 for(const [kind,index,start,end,table] of [['plates',0,35,42.5,43.85],['actuator',1,36.6,44.1,45.7]]){
  const release=g.yardDownhillReleaseAge[kind];
  const from=g.yardIngotCastPins[index];
  assert.deepEqual(ingot(kind,31).pin,from);
  assert.equal(ingot(kind,31-epsilon).owner,'casting');
  assert(!ingot(kind,31-epsilon).visible);
  assert.equal(ingot(kind,31).owner,'ejector');
  assert(ingot(kind,31).visible);
  assert(!g.yardIngotCastingAt({time:31}).pockets[index].solid,'Cast stage yields at the same frame');
  assert.equal(ingot(kind,start).owner,'belt');
  assert.equal(ingot(kind,end).owner,'table-slide');
  assert.equal(ingot(kind,table).owner,'table');
  assert.equal(ingot(kind,release).owner,'worker');
  assert(!ingot(kind,release).visible);
  assert.deepEqual(ingot(kind,release).pin,g.yardDownhillReceivePins[kind]);
  for(const time of [31,start,end,table,release]){
   assert(distance(ingot(kind,time-epsilon).pin,ingot(kind,time+epsilon).pin)<.001,
    kind+' is exactly continuous through ownership seam at '+time);
  }
  let previous=null;
  for(let frame=0;frame<g.yardWorksCadenceSeconds*60;frame++){
   const age=frame/60,p=ingot(kind,age);
   assert.equal(p.material,'ingot');
   assert.equal(p.heat,0,'Fully cooled conveyor never turns molten');
   assert.deepEqual(p.world,g.yardPoint(...p.pin));
   if(p.owner==='belt'){
    assert(belt(age).active);
    assert(distance(p.pin,sample(p.beltDistance).pin)<epsilon,'Shared physical belt centerline');
    const rail=g.sampleYardDownhillRails(g.yardDownhillBoardDistance+p.beltDistance);
    assert(distance(p.pin,center(rail.far,rail.near))<epsilon,'Cargo is centered between the painted rail lips');
    if(previous?.owner==='belt'){
     near(p.beltDistance-previous.beltDistance,g.yardDownhillBeltSpeed/60);
     near(p.beltDistance-previous.beltDistance,belt(age).travelled-belt(age-1/60).travelled);
    }
   }else assert.equal(p.beltDistance,null);
   previous=p;
  }
 }
 assert(g.yardDownhillReleaseAge.plates<g.yardDownhillReleaseAge.actuator);
 for(let i=35*60;i<44.4*60;i++){
  const age=i/60,{belt:slats,ingots:{plates,actuator}}=line(age);
  assert(slats.slatOffset>=0&&slats.slatOffset<g.yardDownhillSlatSpacing);
  if(plates.owner==='belt'&&actuator.owner==='belt')
   near(plates.beltDistance-actuator.beltDistance,1.6*g.yardDownhillBeltSpeed);
  if(plates.visible&&actuator.visible)assert(distance(plates.pin,actuator.pin)>=9.2,
   'The two tokens never stack or share one slat');
 }
 assert.equal(belt(40,true).travelled,0);
 assert.equal(belt(40,true).active,false);
 assert.equal(belt(40,true).speed,0);
 const still=line(40,true);
 assert.deepEqual(still.ingots,line(40).ingots,'Reduced belt animation preserves authoritative token positions');
 console.log('Downhill cast-to-buffer line: precise pins, timed handoffs, constant slat speed, token spacing and no hot-metal rendering passed.');
}finally{rmSync(temp,{recursive:true,force:true})}
