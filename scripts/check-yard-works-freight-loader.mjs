// Prove the Walker actually owns and supports the queued export plate.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {build} from 'esbuild';
const tmp=mkdtempSync(join(tmpdir(),'works-freight-loader-'));
try{
 const names=['robot-yard-works-freight','robot-yard-rail-operations','depot-space','studio-play','authored-world','imported-art','survival-engine','walker-sprites'];
 const out=join(tmp,'game.cjs');
 await build({stdin:{contents:names.map(n=>"export * from './src/"+n+"';").join('\n'),resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:out});
 const g=createRequire(import.meta.url)(out),U=g.yardUnit;
 const snapshot=JSON.parse(readFileSync('native/assets/world-snapshot.json','utf8'));
 g.installImportedArt(snapshot.records);
 const w=g.createCampPlaySession(g.prepareAuthoredWorld(snapshot.layout),undefined,'survival');
 const exact=(a,b,epsilon=1e-7)=>assert(Math.hypot(a.x-b.x,a.y-b.y)<=epsilon);
 const position=(time)=>g.yardWorksFreightAt(time);
 let loaded=0, empty=0;
 for(let cycle=0;cycle<18;cycle++){
  const start=cycle*g.yardRailCycleSeconds;
  const active=position(start+4).owner==='handoff';
  if(active){
   loaded++;
   assert(position(start+1.198).queued,'A finished part waits at the staging mark');
   assert(!position(start+1.200001).queued,'Pickup consumes that queued plate exactly once');
   exact(position(start+1.200001).at,g.worksFreightStaging);
   for(let i=0;i<13*60;i++){
    const t=i/60,p=position(start+t),r=p.loader.worker;
    assert(!g.worldBlocked(w,r.x,r.y,22),'The loader shoe contact remains on clear floor');
    if(t>2.65&&t<6.75){
     assert(p.loader.gripping&&p.owner==='handoff'&&r.moving,'Walker, raised grip and walking gait carry the same plate');
     const fist=g.walkerFistOffset(r.direction,5);
     exact({x:r.x+fist.x,y:r.y+fist.y},p.loader.hold);
     exact(p.at,p.loader.part);
    }
   }
   const landed=position(start+8.21),rail=g.yardRailOperationAt(start+8.21);
   assert.equal(landed.owner,'wagon');
   assert(!landed.loader.gripping,'The Walker releases the secured plate');
   exact(landed.at,{x:rail.cargoAnchor.x+rail.wagon.tx*22*U,y:rail.cargoAnchor.y+rail.wagon.ty*22*U-2*U});
   exact(position(start+8.2-1e-5).at,landed.at,1e-6);
   assert.equal(position(start+49).owner,'none','The returning wagon remains empty');
  }else{
   empty++;
   assert(!position(start+4).loader.gripping,'No pretend lifting when no finished plate is queued');
   assert.equal(position(start+21).owner,'none','Wagon can leave without a plate');
  }
 }
 assert(loaded>0&&empty>0);
 assert.deepEqual(g.yardWorksFreightAt(14,true),g.yardWorksFreightAt(102,true));
 console.log('Rail export loader grips a single plate, clears all fixtures, lands on the moving deck anchor and returns empty.');
}finally{rmSync(tmp,{recursive:true,force:true})}
