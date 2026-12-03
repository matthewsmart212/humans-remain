import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const temp=fs.mkdtempSync(path.join(os.tmpdir(),'reclamation-yard-collision-'));
try {
 const modules=['depot-space','yard-shell-collision','authored-world','world-layout','imported-art','survival-engine','studio-play'];
 const outfile=path.join(temp,'model.cjs');
 await build({stdin:{contents:modules.map(name=>`export * from './src/${name}';`).join('\n'),resolveDir:process.cwd()},outfile,bundle:true,platform:'node',format:'cjs',logLevel:'error'});
 const m=createRequire(import.meta.url)(outfile);
 const snapshot=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json','utf8'));
 m.installImportedArt(snapshot.records);
 const layout=m.prepareAuthoredWorld(m.validateLayout(snapshot.layout).layout);
 const world=m.createCampPlaySession(layout,undefined,'survival');
 assert.equal(layout.railworksVersion,5);
 const oldGateSave={...world,gateMotions:{'depot-main':{target:1,amount:1}}};
 const point=([u,v])=>m.yardPoint(u,v);
 function checkWall(uv,label){
  const {x,y}=point(uv);
  for(const w of [world,oldGateSave])assert(m.worldBlocked(w,x,y,19),label+' at '+uv);
 }
 function checkFloor(uv,label){
  const {x,y}=point(uv);
  assert(!m.worldBlocked(world,x,y,19),label+' at '+uv);
 }
 function walkLine(a,b,label,radius=19){
  const length=Math.hypot(a.x-b.x,a.y-b.y),n=Math.max(1,Math.ceil(length/8));
  for(let i=0;i<=n;i++){
   const x=a.x+(b.x-a.x)*i/n,y=a.y+(b.y-a.y)*i/n;
   assert(!m.worldBlocked(world,x,y,radius),label+' blocked at survey '+[(x-point([0,0]).x)/m.yardUnit,(y-point([0,0]).y)/m.yardUnit].map(Math.round));
  }
 }
 const routes=[
  ['Open east entrance',[[1400,901],[1354,849],[1281,786]]],
  ['Wide staircase from outer yard',[[504,625],[505,569],[517,493],[535,420],[542,389]]],
  ['Central upper staircase',[[740,345],[745,309],[751,249],[753,216]]],
  ['Narrow service staircase',[[1005,535],[1018,502],[1047,470],[1064,448],[1070,407],[1070,385]]],
 ];
 for(const [name,uv] of routes){
  const points=uv.map(point);
  for(let i=1;i<points.length;i++)walkLine(points[i-1],points[i],name);
  const start=points[0],target=points.at(-1);
  const nav=m.pathTo(start,target,world,Infinity,19);
  assert(nav.length>0,name+' navigation route exists');
  const path=[start,...nav,target];
  for(let i=1;i<path.length;i++)walkLine(path[i-1],path[i],name+' navigation');
 }
 for(const [name,uv] of [
  ['Front gate faces',[[716,960],[743,976],[781,951],[795,982]]],
  ['Perimeter',[[33,657],[81,501],[399,65],[764,46],[1374,347],[1500,639],[1412,816],[1233,908],[426,958]]],
  ['Lower retaining walls',[[355,447],[713,455],[943,457],[1165,433],[1295,354],[238,353]]],
  ['Upper retaining walls',[[352,263],[605,267],[992,272],[1204,263],[1269,220]]],
  ['Stair cheeks',[[459,523],[577,461],[690,301],[794,304],[1007,495],[1052,490]]],
 ])for(const sample of uv)checkWall(sample,name);
 // The old shop, store cases, railroad buffer and terrace no longer create invisible obstacles.
 for(const sample of [[1074,142],[223,527],[690,542],[901,180],[655,891],[1164,159],[465,305],[399,800]])checkFloor(sample,'Vacated ground');
 const canopy=point([768,0]),inner=point([780,80]),outside=point([760,-40]);
 assert(!m.yardShellContains(canopy.x,canopy.y));
 assert(m.yardShellOverlapsRect(outside.x,outside.y,inner.x,inner.y));
 assert(!m.yardShellOverlapsRect(outside.x-1,outside.y-1,outside.x+1,outside.y+1));
 console.log('Yard shell collisions passed for the perimeter, three staircases, open east entrance, closed gate, retired fixtures and navigation.');
} finally {fs.rmSync(temp,{recursive:true,force:true});}
