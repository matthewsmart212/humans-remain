import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';

const tmp=mkdtempSync(join(tmpdir(),'yard-works-haul-'));
try{
 const modules=['robot-yard-works-art','robot-yard-works-cycle','depot-space','survival-engine','studio-play','authored-world','imported-art'];
 const gameFile=join(tmp,'game.cjs');
 await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n'),
  resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:gameFile});
 const g=createRequire(import.meta.url)(gameFile);
 const snapshot=JSON.parse(readFileSync('native/assets/world-snapshot.json','utf8'));
 g.installImportedArt(snapshot.records);
 const w=g.createCampPlaySession(g.prepareAuthoredWorld(snapshot.layout),g.yardPoint(700,570),'survival');
 const seen=new Map(),prior=new Map();
 const span=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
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
  for(let i=0;i<crew.length;i++)for(let j=i+1;j<crew.length;j++)assert(
   Math.hypot(crew[i].x-crew[j].x,crew[i].y-crew[j].y)>=39,
   crew[i].id+' overlaps '+crew[j].id+' at '+frame/60+'s');
  for(const c of goods){
   if(!c.haul)continue;
   const h=c.haul,id=h.walker.id,last=prior.get(id),count=seen.get(id)??0,p=c.pin;
   assert.equal(c.mount,undefined,'Hauler serves as sole draw path; no old loose cargo cart');
   assert(!g.worldBlocked(w,h.walker.x,h.walker.y,22),id+' feet cross scenery at '+frame/60+' seconds');
   if(h.bed){
    const ground=g.yardPoint(h.bed[0],h.bed[1]+5.1);
    assert(!g.worldBlocked(w,ground.x,ground.y,30),'cart physically remains in the open packing lane');
    assert(h.bed[0]>=1072,'The cart clears the gantry on its visible east side');
    assert(span(h.fist,h.handle)<.7,'walker gauntlet holds the painted cart handle');
    if(h.walker.moving)assert(span(h.bed,p)<1e-6,'part rides on the cart bed while its wheels move');
   }else if(h.walker.moving){
    assert(span(h.fist,p)<3,'carried part remains in the Walker’s actual gauntlet while its feet move');
   }
   if(last?.frame===frame-1){
    assert(span(last.pin,p)<2.2,id+' part jumps on a consecutive tick');
    if(h.walker.moving&&last.moving)assert(h.walker.walkDistance>=last.walkDistance);
   }
   seen.set(id,count+1);
   prior.set(id,{frame,pin:p,moving:h.walker.moving,walkDistance:h.walker.walkDistance});
  }
 }
 for(const id of ['plates-cast','housing-cast','plates-machine','housing-machine','plates-calibration',
  'housing-calibration','housing-archive','plates-dispatch-sort-pickup','plates-dispatch-stock-carry','plates-dispatch-ground','plates-dispatch-upper']){
  assert((seen.get('works-hauler-'+id)??0)>80,id+' takes several visible strides');
 }
 console.log('Visible carried goods, occupied cart, single payload ownership, exact grip, feet and cart clearance passed across all works frames.');
}finally{rmSync(tmp,{recursive:true,force:true})}
