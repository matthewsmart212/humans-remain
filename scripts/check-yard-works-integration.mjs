import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {build} from 'esbuild';

const tmp=mkdtempSync(join(tmpdir(),'works-integration-'));
try{
 const modules=['robot-yard-fixtures','robot-yard-works-art','robot-yard-works-freight','robot-yard-works-cycle','robot-yard-works-lighting','robot-yard-rail-operations','depot-space'];
 const out=join(tmp,'game.cjs');
 await build({stdin:{contents:modules.map(m=>"export * from './src/"+m+"';").join('\n'),resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:out});
 const {visibleYardWorksLightField,yardPoint,yardWorksPayloads,yardWorksFreightAt,yardWorksAt,yardRailOperationAt,yardUnit,yardWorksImageSources,
  robotYardFixtures,yardWorksCadenceSeconds,yardRailCycleSeconds}=createRequire(import.meta.url)(out);
 const atlas=JSON.parse(readFileSync('src/robot-yard-overview.json','utf8'));
 const bundle=readFileSync('native/bundled-art.ts','utf8');
 for(const item of robotYardFixtures){
  assert(atlas[item.key]?.length===4,item.key+' has a loading fallback');
  assert(bundle.includes('"'+item.url+'"'),item.url+' is explicitly bundled on native');
 }
 for(const url of Object.values(yardWorksImageSources)){
  assert(bundle.includes('"'+url+'"'),url+' is explicitly bundled on native');
  assert(existsSync('public'+url),url+' exists');
 }
 const sample=t=>yardWorksPayloads(yardWorksAt(t));
 let encountered=Object.fromEntries(['ore','plates','housing'].map(k=>[k,new Set()]));
 for(let frame=0;frame<yardWorksCadenceSeconds*60;frame++){
  const t=frame/60,payloads=sample(t),p=yardWorksAt(t);
  assert.equal(new Set(payloads.map(item=>item.kind)).size,payloads.length,'One visible world object per material state');
  for(const cargo of payloads){
   assert(cargo.pin.every(Number.isFinite));
   encountered[cargo.kind].add(cargo.mount??'loose');
   if(cargo.mount==='cage'){
    assert(cargo.clip&&cargo.depth>=309,'Carrier and part are clipped in front of the back of the lift');
    assert(cargo.pin[0]>835&&cargo.pin[0]<848);
   }
  }
  if(p.products[0].station==='external')assert(!payloads.some(o=>o.kind==='plates'),'The plate token has transferred to rail');
 }
 assert(encountered.ore.has('loose')&&encountered.plates.has('cage')&&encountered.housing.has('cart'));
 const freightTimes={handoff:0,wagon:0,unload:0,none:0};
 const departureCount=35;let consumed=0;
 for(let cycle=0;cycle<departureCount;cycle++){
  const start=cycle*yardRailCycleSeconds;
  const pickup=yardWorksFreightAt(start+4);
  if(pickup.owner==='handoff')consumed++;
  for(let n=0;n<58*12;n++){
   const t=start+n/12,f=yardWorksFreightAt(t),rail=yardRailOperationAt(t);
   freightTimes[f.owner]++;
   assert([f.at.x,f.at.y,f.depth,f.opacity].every(Number.isFinite));
   if(rail.phase==='return')assert.equal(f.owner,'none','Returning wagon must be visibly empty');
   if(f.owner==='wagon'){
    assert(Math.hypot(f.at.x-rail.cargoAnchor.x,f.at.y-rail.cargoAnchor.y)<25*yardUnit,'Secured cargo follows wagon deck, not camera');
   }
  }
 }
 assert(consumed>0&&consumed<departureCount,'Freight collection depends on completed stock, not on every train');
 assert(freightTimes.handoff&&freightTimes.wagon&&freightTimes.unload);
 const mineLight=visibleYardWorksLightField({...yardPoint(920,422),width:950,height:650});
 assert(mineLight?.length>7,'The operating yard has registered fixed light pools');
 assert.equal(visibleYardWorksLightField({...yardPoint(970,455),width:950,height:650}),mineLight,'No light mask rebuild as the player crosses the yard');
 assert.equal(visibleYardWorksLightField({...yardPoint(-2500,-2500),width:950,height:650}),undefined,'Do not light the forest outside the factory');
 assert.deepEqual(yardWorksFreightAt(9,true),yardWorksFreightAt(108,true),'Reduced-motion freeze is stable');
 console.log('Works artwork and atlas, single cargo ownership, caged transfers, rail pickup and empty return passed.');
}finally{rmSync(tmp,{recursive:true,force:true})}
