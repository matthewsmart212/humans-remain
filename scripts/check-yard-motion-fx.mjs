import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';

const dir=mkdtempSync(join(tmpdir(),'yard-motion-fx-'));
try {
 const file=join(dir,'test.cjs');
 await build({stdin:{contents:['robot-yard-motion-fx','robot-yard-works-cycle','robot-yard-reference','robot-yard-downhill-line','robot-yard-mine-lift','depot-space']
  .map(name=>`export * from './src/${name}';`).join('\n'),resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:file});
 const g=createRequire(import.meta.url)(file),duration=g.yardWorksCadenceSeconds;
 const kinds=new Map();
 const full={...g.yardPoint(0,0),width:1536*g.yardUnit,height:1024*g.yardUnit};
 // Canvas audit: sampled paths and highlighted plume extents stay inside
 // their culling rectangle even where side jets flare beyond the fixture.
 const ctxFor=(b)=>{
  let matrix=[1,1,0,0], stack=[];
  const box=(x,y,w=0,h=0)=>{
   const [sx,sy,tx,ty]=matrix,left=x*sx+tx,right=(x+w)*sx+tx,top=y*sy+ty,bottom=(y+h)*sy+ty;
   const slack=.01*g.yardUnit;
   assert(left>=b.x-slack&&right<=b.x+b.width+slack, `particle crosses bounds x: ${left}..${right} outside ${b.x}..${b.x+b.width}`);
   assert(top>=b.y-slack&&bottom<=b.y+b.height+slack,`particle crosses bounds y: ${top}..${bottom} outside ${b.y}..${b.y+b.height}`);
  };
  return {
   lineWidth:1,save:()=>stack.push(matrix),restore:()=>{matrix=stack.pop()},
   translate:(x,y)=>{matrix=[matrix[0],matrix[1],matrix[2]+matrix[0]*x,matrix[3]+matrix[1]*y]},
   scale:(x,y)=>{matrix=[matrix[0]*x,matrix[1]*y,matrix[2],matrix[3]]},
   createRadialGradient:()=>({addColorStop:()=>{}}),fillRect:box,beginPath:()=>{},fill:()=>{},stroke:()=>{},
   moveTo:(x,y)=>box(x,y),lineTo:(x,y)=>box(x,y),
   ellipse:(x,y,r,s)=>box(x-r,y-s,2*r,2*s),
  };
 };
 let max=0;
 for(let frame=0;frame<duration*60;frame++){
  const scene=g.yardWorksAt(frame/60),fx=g.yardWorksMotionFxAt(scene,false);
  assert.equal(g.yardWorksMotionFxAt(scene,true).length,0,'Reduced motion suppresses momentary light and particles');
  max=Math.max(max,fx.length);
  for(const p of fx){
   assert(p.age>=0&&p.age<1.05);
   if(p.kind==='press-impact'||p.kind==='press-vent'){
    assert(scene.stations['plates-line'].active);
    assert(scene.stations['plates-line'].progress>=.33&&scene.stations['plates-line'].progress<.42);
   }
   if(p.kind==='lathe-cut'){
    assert(scene.stations['actuator-line'].active);
    assert(scene.stations['actuator-line'].progress>.33&&scene.stations['actuator-line'].progress<.41);
    assert(Math.abs(p.pin[0]-g.lowerActuatorBed[0])<2);
    assert(Math.abs(p.pin[1]-g.lowerActuatorBed[1])<2);
   }
   if(p.kind==='press-impact'){
    assert(Math.abs(p.pin[0]-g.lowerPlateBed[0])<2);
    assert(Math.abs(p.pin[1]-g.lowerPlateBed[1])<2);
   }
   if(p.kind==='ingot-impact'){
    const toe=g.sampleYardDownhillBelt(g.yardDownhillBeltLength).pin;
    assert.deepEqual(p.pin,toe);
    const product=p.seed===150?'plates':'actuator';
    assert.equal(g.yardDownhillIngotAt(product,scene.time).owner,'table-slide','Dust starts as the bar leaves the actual belt');
    assert((scene.time>=42.5&&scene.time<42.80001)||(scene.time>=44.1&&scene.time<44.40001));
   }
   if(p.kind==='ore-impact'){
    assert([12.8,35.11,57.11].some(start=>scene.time>=start&&scene.time<start+.81));
    if(p.seed!==120){
     const skip=g.yardMineLiftAt(scene);
     assert(skip.reserve&&skip.tipTravel>.40,'Reserve ore dust waits for the visible skip to tip');
    }
   }
   const seen=kinds.get(p.kind)??new Set();
   seen.add(p.seed);kinds.set(p.kind,seen);
  }
  assert.equal(g.yardWorksMotionFxDrawables({},full,scene,false).length,fx.length);
  if(fx.length)for(const p of fx){
   const draw=g.yardWorksMotionFxDrawables(ctxFor(p.bounds),full,scene,false)
    .find(d=>d.bounds===p.bounds);
   // Overlapping lathe pulses share bounds and are audited on growing and fading frames.
   draw.draw();
  }
  assert.equal(g.yardWorksMotionFxDrawables({}, {...full,x:full.x+full.width*2},scene,false).length,0,'Cull offscreen pulses before paint');
 }
 assert.deepEqual(Object.fromEntries([...kinds].map(([k,v])=>[k,v.size])),{
  'ore-impact':3,'ingot-impact':2,'press-impact':1,'press-vent':1,'lathe-cut':5,
 });
 assert(max<=3,'No particle pileup: at most three independent puffs/spark bursts per render');
 console.log('Industrial FX: exact contact pins, timed impacts and cutting, culling, bounded concurrency and reduced motion passed throughout the shift.');
}finally{rmSync(dir,{recursive:true,force:true})}
