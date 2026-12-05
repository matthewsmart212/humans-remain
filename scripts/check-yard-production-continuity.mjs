import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';

const dir=mkdtempSync(join(tmpdir(),'yard-production-continuity-'));
try{
 const out=join(dir,'game.cjs');
 const modules=['depot-space','robot-yard-dispatch-crew','robot-yard-export-dock','robot-yard-gantry-operations',
  'robot-yard-rail-operations','robot-yard-works-art','robot-yard-works-cycle','robot-yard-works-freight',
  'robot-yard-works-residents','robot-yard-reference','robot-yard-fixtures','robot-yard-ground','robot-yard-apron-art','yard-shell-art',
  'studio-play','survival-engine','authored-world','imported-art'];
 await build({stdin:{contents:modules.map(n=>"export * from './src/"+n+"';").join('\n'),resolveDir:process.cwd()},
  bundle:true,outfile:out,platform:'node',format:'cjs'});
 const g=createRequire(import.meta.url)(out),U=g.yardUnit;
 const snapshot=JSON.parse(readFileSync('native/assets/world-snapshot.json','utf8'));
 g.installImportedArt(snapshot.records);
 const world=g.createCampPlaySession(g.prepareAuthoredWorld(snapshot.layout),undefined,'survival');
 const near=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
 const p=(at,width=1,height=1)=>({x:at.x-width/2,y:at.y-height/2,width,height});
 const previous=new Map();
 let previousCart,afterUnloading=false,returns=false,previousPlate,prior=null;
 const owned=new Set();
 for(let i=0;i<=g.yardWorksCadenceSeconds*60;i++){
  const secs=i/60,shift=g.yardWorksAt(secs),cargo=g.yardWorksPayloads(shift);
  const active=new Map(cargo.flatMap(c=>c.haul?[[c.haul.walker.id,c.haul]]:[]));
  const cart=g.yardEmptyDispatchCart(shift.time,false),usingCart=active.get(cart.walker.id);
  const at=usingCart??cart;
  const bed=g.yardPoint(...at.bed),ground=g.yardPoint(at.bed[0],at.bed[1]+5.1);
  assert(!g.worldBlocked(world,ground.x,ground.y,30),'The loaded or returning cart stays in the clear lane');
  if(previousCart)assert(near(bed,previousCart)<8,'Cart stays present from loading through return');
  previousCart=bed;
  if(!usingCart&&shift.time>18&&shift.time<19){
   assert(Math.abs(at.bed[1]-(627-5.1))<.001,'Empty cart remains parked under the unloading grip');
   afterUnloading=true;
  }
  if(!usingCart&&cart.walker.moving){returns=true;assert(at.bed[1]<627-5.1+.001)}
  const crew=[...g.yardDispatchCrew(shift.time,false),cart.walker].map(r=>active.get(r.id)?.walker??r);
  assert.deepEqual(crew.map(r=>r.id).sort(),[...g.yardDispatchCrewIds].sort(),'Four consistent dispatch roles in every frame');
  const nearby=[...g.yardWorksResidentsAt(secs),...g.yardWorksPickupCrewAt(shift,cargo).map(r=>r.walker)];
  for(const r of crew){
   assert(!g.worldBlocked(world,r.x,r.y,22),r.id+' clips a fixture at '+secs);
   const last=previous.get(r.id);
   if(last)assert(near(last,r)<8,r.id+' pops stages at '+secs);
   previous.set(r.id,r);
   for(const b of [...nearby,...crew])if(b!==r)assert(near(r,b)>=39,r.id+' overlaps '+b.id+' at '+secs);
   if(active.has(r.id))owned.add(r.id);
  }
  for(const c of cargo.filter(c=>c.material==='finished')){
   const dimensions=c.kind==='plates'?g.yardFinishedPlate:g.yardFinishedHousing;
   assert.equal(c.width,dimensions.width);assert.equal(c.height,dimensions.height);
  }
  const shiftPlate=shift.products[0];
  const plate=cargo.find(c=>c.kind==='plates');
  if(plate){
   const visual=g.yardPoint(...(plate.artPin??plate.pin));
   if(previousPlate&&shiftPlate.station!=='plates-line'&&prior!=='plates-line')assert(near(visual,previousPlate)<7,'Plate must not jump on transit');
   previousPlate=visual;
  }else previousPlate=undefined;
  prior=shiftPlate.station;
 }
 assert(returns&&afterUnloading&&owned.size===4);
 const box=g.yardExportDockBounds,east=g.yardPoint(g.yardExportDock.edgeU,0).x;
 assert(box.x+box.width<east,'All export art is safely west of the edge');
 assert(g.yardOverlaps(box,p(g.yardExportDock.bin)));
 const foot={x:g.yardExportDock.bin.x-2*U,y:g.yardExportDock.bin.y+17*U};
 assert(g.robotYardBlocked(foot.x,foot.y,19),'Walking cannot pass through the bin’s planted legs');
 assert(!g.worldBlocked(world,...Object.values(g.yardPoint(1490,1125)),19),'The exterior inspection approach stays clear');
 const far=p(g.yardPoint(420,240));
 const close=p(g.yardPoint(1080,600));
 assert.equal(g.robotYardGroundVisible(close)[g.yardApronGravelKey],g.yardApronGravelUrl);
 assert(!g.robotYardGroundVisible(far)[g.yardApronGravelKey],'Unrelated yard terrain does not load the new ground cover');
 const poses=[];
 for(let t=150;t<156;t+=.025){
  const gPose=g.yardGantryPoseAt(t),plate=g.yardWorksFreightAt(t);
  if(gPose.externalDischarge)assert(plate.owner==='wagon','Plate waits until the heavy bogie clears the shared chute');
  if(plate.owner==='unload'){assert.equal(plate.opacity,1,'Plate sinks behind the receiver lip rather than fading in the open');poses.push(plate);}
 }
 assert(poses.length>60&&poses.at(-1).paintAt.y>g.yardExportDock.lipY,'Plate physically clears the apron and descends behind the painted receiving lip');
 console.log('Production continuity: permanent dispatch roles, parked and returning cart, part dimensions, landward dock, sequential unloading and local terrain streaming passed.');
}finally{rmSync(dir,{force:true,recursive:true})}
