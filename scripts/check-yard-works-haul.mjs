import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';

const tmp=mkdtempSync(join(tmpdir(),'yard-works-haul-'));
try{
 const modules=['yard-resident-art','robot-yard-works-haul','robot-yard-works-art','robot-yard-works-cycle','robot-yard-ingot-casting','robot-yard-reference','robot-yard-downhill-line','robot-yard-pickup-crew','robot-yard-ingot-art','depot-space','survival-engine','studio-play','authored-world','imported-art'];
 const gameFile=join(tmp,'game.cjs');
 await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n'),
  resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:gameFile});
 const g=createRequire(import.meta.url)(gameFile);
 const snapshot=JSON.parse(readFileSync('native/assets/world-snapshot.json','utf8'));
 g.installImportedArt(snapshot.records);
 const w=g.createCampPlaySession(g.prepareAuthoredWorld(snapshot.layout),g.yardPoint(700,570),'survival');
 const seen=new Map(),prior=new Map();
 const span=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
 const stateAt=age=>g.yardWorksAt(age-g.yardWorksPhaseOffsetSeconds);
 const atAge=(age,kind)=>g.yardWorksPayloads(stateAt(age)).find(c=>c.kind===kind);
 for(const [kind,startAge,finishAge,table,tool] of [
  ['plates',g.yardDownhillReleaseAge.plates,67,g.yardDownhillReceivePins.plates,g.lowerPlateTool],
  ['housing',g.yardDownhillReleaseAge.actuator,74,g.yardDownhillReceivePins.actuator,g.lowerActuatorTool],
 ]){
  assert(!atAge(startAge-.001,kind),'The conveyor remains sole owner until lower-table pickup');
  const released=atAge(startAge,kind);
  assert.equal(released.material,'ingot','Unprocessed material is a solid ingot');
  assert.equal(g.yardWorksPayloadSprite(released),'ingot');
  assert.deepEqual(released.pin,table,'The robot takes the exact cooled ingot from its lower table slot');
  assert(released.haul,'The visibly prepared worker assumes ownership on the same frame');
  assert(span(released.haul.fist,table)<.001,'The painted gauntlet reaches the physical table slot');
  assert.deepEqual([released.width,released.height],[10.4,5.6],'Released billet matches the casting sprite scale');
  const contactAge=startAge+(finishAge-startAge)*g.yardWorksMaterialContact;
  const before=atAge(contactAge-.002,kind),after=atAge(contactAge+.002,kind);
  assert.deepEqual(before.pin,tool,'Machine receives the billet on the registered tool bed');
  assert.deepEqual(after.pin,tool,'Finished part takes over the exact same tool bed position');
  assert.equal(before.material,'ingot');
  assert.equal(after.material,'finished');
  assert.equal(g.yardWorksPayloadSprite(after),kind);
  assert.equal(g.yardWorksToolEngagement(g.yardWorksMaterialContact),1,'Replace the billet only during full physical tool pressure');
  assert.equal(atAge(finishAge+.1,kind).material,'finished','QC receives a completed part, never the raw ingot');
 }
 assert.equal(g.yardWorksImageSources['robot-yard:works-ingot'],g.yardCampIngotWorldImage);
 const pickupIds=Object.values(g.yardPickupCrewIds),previousCrew=new Map();
 for(const kind of g.yardPickupCrewKinds){
  const start=g.yardDownhillReleaseAge[kind],id=g.yardPickupCrewIds[kind];
  const workerAt=t=>g.yardWorksPickupCrewAt(stateAt(t)).find(c=>c.walker.id===id);
  assert(workerAt(start-1).walker.moving&&!workerAt(start-1).haul,'The empty robot approaches before ownership begins');
  assert.equal(workerAt(start-.1).walker.activity,'work','Porter plants feet and reaches to receive a billet');
  assert(workerAt(start+.01).haul,'Same worker holds the first owned cargo frame');
  const reducedA=g.yardWorksPickupCrewAt(stateAt(start),undefined,true);
  assert.deepEqual(reducedA,g.yardWorksPickupCrewAt(stateAt(start+10),undefined,true),'Reduced-motion crew remain in coherent idle poses');
  assert(reducedA.every(x=>!x.haul&&!x.walker.moving));
  const visible=workerAt(start-.1).walker;
  const localView={x:visible.x-30,y:visible.y-90,width:60,height:100};
  const farView={...localView,x:visible.x+100000};
  const sources=g.visibleYardWorksSources(localView);
  assert(sources.yardResidentWalker&&!g.visibleYardWorksSources(farView).yardResidentWalker,'Future pickup image streams at the approaching camera, not far away');
  assert.equal(sources[g.yardResidentCarryKey],g.yardResidentCarryUrl,'Full-body carry artwork streams with the loading station');
  assert(!g.visibleYardWorksSources(farView)[g.yardResidentCarryKey],'Distant terrain does not load the carry atlas');
  const paint=[],atlas={};
  const context=new Proxy({drawImage:(...a)=>paint.push(a)},{get:(o,k)=>o[k]??(()=>{})});
  const posed={...visible,moving:true,walkDistance:31};
  const body=g.drawYardResidentCarry(context,{[g.yardResidentCarryKey]:atlas},posed,false,{dx:0,dy:0});
  assert(body);
  body.draw();
  assert.equal(paint.length,1,'One registered full-body sprite, not slices of two different poses');
  assert.equal(paint[0][0],atlas);
  assert.equal(paint[0][1],192*g.residentGaitFrame(posed,false),'The stride changes the integrated frame, including its feet');
  paint.length=0;
  g.drawYardResidentCarry(context,{[g.yardResidentCarryKey]:atlas},posed,true,{dx:0,dy:0}).draw();
  assert.equal(paint[0][1],0,'Reduced-motion actors choose the planted carry frame');
  const actual=workerAt(start+.01).haul;
  const b=g.residentBounds(actual.walker);
  for(const side of [-1,1]){
   const reach=28*side;
   const forced={...actual,contact:[actual.fist[0]+reach/g.yardUnit,actual.fist[1]-25/g.yardUnit],engagement:1};
   const withBend=g.drawYardResidentCarry(context,{[g.yardResidentCarryKey]:atlas},forced.walker,false,{dx:reach,dy:-25});
   const edgeView={x:side<0?b.x-12:b.x+b.width+4,y:b.y-6,width:8,height:14};
   assert(withBend.bounds.y<b.y-.1,'Carry bounds enclose upward chassis stretch');
   assert.equal(g.drawYardWorksHauler(context,{[g.yardResidentCarryKey]:atlas},edgeView,forced,false).length,
    1,'A bent loader remains drawn when only the upper sprite enters across a camera edge');
  }
  for(const sampleTime of [start-.1,start+.01]){
   const p=workerAt(sampleTime).walker;
   const draws=g.yardWorksDrawables({}, {yardResidentWalker:{}},localView,sampleTime-g.yardWorksPhaseOffsetSeconds,false);
   assert.equal(draws.filter(d=>Math.abs(d.y-p.y)<1e-6&&d.bounds.width>=200).length,1,'The visible porter draws once before and during the carry');
  }
  assert.equal(g.yardWorksDrawables({}, {yardResidentWalker:{}},farView,start-g.yardWorksPhaseOffsetSeconds,false).length,0);
 }
 let lowerPlate;
 for(let frame=0;frame<g.yardWorksCadenceSeconds*60;frame++){
  const shift=g.yardWorksAt(frame/60),payloads=g.yardWorksPayloads(shift);
  const goods=payloads.filter(c=>c.kind!=='ore');
  assert.equal(new Set(goods.map(c=>c.kind)).size,goods.length,'One rendering owner per product even at transfers');
  const plate=goods.find(c=>c.kind==='plates');
  const activeLower=shift.products[0].station==='dispatch'&&shift.products[0].progress>=.62;
  if(activeLower){
   assert(plate,'One continuous dispatch workpiece from sorter through stock');
   if(lowerPlate)assert(span(lowerPlate,plate.pin)<2.3,'No pop when the lower yard plate passes between workers');
   lowerPlate=plate.pin;
  }else lowerPlate=undefined;
  const crew=goods.flatMap(c=>c.haul?[c.haul.walker]:[]);
  const pickupCrew=g.yardWorksPickupCrewAt(shift,goods);
  assert.deepEqual(pickupCrew.map(x=>x.walker.id),pickupIds,'Two stable pickup workers exist through an entire shift');
  for(const {walker:r,haul} of pickupCrew){
   const prior=previousCrew.get(r.id);
   if(prior)assert(Math.hypot(prior.x-r.x,prior.y-r.y)<10,r.id+' teleports at '+frame/60+' seconds');
   assert(!g.worldBlocked(w,r.x,r.y,22),r.id+' passes through a solid floor section at '+frame/60);
   assert.equal(crew.filter(c=>c.id===r.id).length,haul?1:0,'Ambient pose replaces its own haul actor, not a duplicate');
   previousCrew.set(r.id,r);
  }
  const workers=[...pickupCrew.map(c=>c.walker),...crew.filter(r=>!pickupIds.includes(r.id))];
  for(let i=0;i<workers.length;i++)for(let j=i+1;j<workers.length;j++)assert(
   Math.hypot(workers[i].x-workers[j].x,workers[i].y-workers[j].y)>=33,
   workers[i].id+' overlaps '+workers[j].id+' at '+frame/60+'s');
  for(let i=0;i<crew.length;i++)for(let j=i+1;j<crew.length;j++)assert(
   Math.hypot(crew[i].x-crew[j].x,crew[i].y-crew[j].y)>=39,
   crew[i].id+' overlaps '+crew[j].id+' at '+frame/60+'s');
  for(const c of goods){
   const pState=shift.products[c.kind==='plates'?0:1];
   const stage=pState.station;
   assert.equal(c.material,((stage==='plates-line'||stage==='actuator-line')&&
    pState.progress<g.yardWorksMaterialContact)?'ingot':'finished');
   if(!c.haul)continue;
   const h=c.haul,id=h.segment,last=prior.get(id),count=seen.get(id)??0,p=c.pin;
   assert.equal(c.material,id.endsWith('-cast')?'ingot':'finished',
    id+' must never carry the wrong material stage');
   assert.equal(c.mount,undefined,'Hauler serves as sole draw path; no old loose cargo cart');
   assert(!g.worldBlocked(w,h.walker.x,h.walker.y,22),id+' feet cross scenery at '+frame/60+' seconds');
   if(h.bed){
    const ground=g.yardPoint(h.bed[0],h.bed[1]+5.1);
    assert(!g.worldBlocked(w,ground.x,ground.y,30),'cart physically remains in the open packing lane');
    assert(h.bed[0]>=1072,'The cart clears the gantry on its visible east side');
    assert(span(h.fist,h.handle)<.7,'walker gauntlet holds the painted cart handle');
    if(h.walker.moving)assert(span(h.bed,p)<1e-6,'part rides on the cart bed while its wheels move');
   }else if(h.walker.moving){
    assert(span(h.contact,p)<3&&span(h.fist,h.contact)<5,'carried part remains in the Walker’s articulated gauntlet while its feet move');
   }
   if(last?.frame===frame-1){
    assert(span(last.pin,p)<2.2,id+' part jumps on a consecutive tick');
    if(h.walker.moving&&last.moving)assert(h.walker.walkDistance>=last.walkDistance);
   }
   seen.set(id,count+1);
   prior.set(id,{frame,pin:p,moving:h.walker.moving,walkDistance:h.walker.walkDistance});
  }
 }
 for(const id of ['plates-cast','housing-cast','plates-machine','housing-machine',
  'housing-archive','plates-dispatch-sort-pickup','plates-dispatch-stock-carry','plates-dispatch-ground']){
  assert((seen.get(id)??0)>80,id+' takes several visible strides');
 }
 console.log('Persistent pickup two-robot roster, measured gauntlets, no jumps or double-draw, camera culling, reduced motion, part ownership and full-cycle clearance passed.');
}finally{rmSync(tmp,{recursive:true,force:true})}
