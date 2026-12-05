import {build} from 'esbuild';import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';import {join} from 'node:path';
const scratch=mkdtempSync(join(tmpdir(),'works-route-')), file=join(scratch,'game.cjs');
try{
const modules=['depot-space','studio-play','survival-engine','authored-world','imported-art','outdoor-terrain','yard-residents'];
await build({stdin:{contents:modules.map(n=>`export * from './src/${n}';`).join('\n'),resolveDir:process.cwd()},outfile:file,platform:'node',bundle:true,format:'cjs'});
const g=createRequire(import.meta.url)(file);
const saved=JSON.parse(readFileSync('native/assets/world-snapshot.json','utf8'));g.installImportedArt(saved.records);
const layout=g.prepareAuthoredWorld(saved.layout),w=g.createCampPlaySession(layout,undefined,'survival');
w.outdoorReady=new Set(g.OUTDOOR_TILES.map(t=>t.key));
const points=[
 ['East gate',1400,901],['Rail service shop',346,709],['Gantry',921,757],
 ['Mine bottom',754,591],['Packing apron',1197,660],['Cooling belt pickup',801,576],['Lower press aisle',845,598],['Freight sorter',1020,586],
 ['East service stair',1005,535],['Electrical service aisle',1128,389],
 ['Ore landing',921,416],['Foundry',915,411],['West bay aisle',582,399],['Press',371,405],['West transit rail',505,406],['Actuator',629,406],
 ['Central stair bottom',740,345],['Central stair top',753,216],['Control office',474,226],
 ['Calibration',1170,236],['Restoration Hall',940,244],['Lower stair bottom',504,625],['Via east gate',1400,901],
];
const block=(p)=>g.worldBlocked(w,p.x,p.y,19);
const distance=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y);
const pins=points.map(([name,u,v])=>({name,...g.yardPoint(u,v)}));
Object.assign(w.player,pins[0]);
for(const p of pins.slice(1)){
 assert(!block(p),p.name+' target blocked');
 // Follow a clear walking aisle instead of letting grid snapping graze a
 // nearby worker on a perfectly straight route between bays.
 const n=Math.ceil(distance(w.player,p)/5)||1;
 const straight=Array.from({length:n+1},(_,i)=>i/n).every(t=>!block({
  x:w.player.x+(p.x-w.player.x)*t,y:w.player.y+(p.y-w.player.y)*t,
 }));
 const path=straight?[]:g.pathTo(w.player,p,w,Infinity,28);
 assert(straight||path.length>0,'not reachable: '+p.name);
 let steps=0;
 for(const q of [...path,p]){
  let attempts=0;const limit=360+Math.ceil(distance(w.player,q)/3);
  while(distance(w.player,q)>12 && attempts++<limit){
   const dx=q.x-w.player.x,dy=q.y-w.player.y,d=Math.hypot(dx,dy);
   g.movePlayer(w,{x:dx/d,y:dy/d});
   w.tick++;g.stepYardResidents(w);steps++;
  }
  assert(distance(w.player,q)<18,p.name+' stopped early '+distance(w.player,q));
 }
 console.log(p.name+' walked, '+steps+' input frames');
}
}finally{rmSync(scratch,{recursive:true,force:true})}
