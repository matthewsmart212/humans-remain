#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';

const modules=['authored-world','imported-art','world-assets','world-layout','wind-peaks','wind-landscape','puddle-motion','puddle-renderer'];
const {outputFiles}=await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n'),resolveDir:process.cwd()},
 bundle:true,write:false,platform:'node',format:'esm',logLevel:'silent'});
const g=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
const input=JSON.parse(readFileSync(process.argv[2]??'native/assets/world-snapshot.json','utf8'));
g.installImportedArt(input.records);
const layout=g.prepareAuthoredWorld(input.layout),basin=layout.items.find(p=>p.id==='wind-basin-pools');
assert(basin&&!basin.solid&&!g.placementBodies(basin).length);
const a=g.ASSET_BY_ID.get(basin.assetId),{water,islands}=a.puddle;
function area(vertices){
 return vertices.reduce((sum,[x,y],i)=>{const [u,v]=vertices[(i+1)%vertices.length];return sum+x*v-u*y},0);
}
assert(area(water)>0&&islands.length===6&&islands.every(r=>area(r)<0),'Clip each dry island out of the water');
const wet=[[128,138],[290,217],[461,97],[146,174],[346,133]];
const dry=[[137,206],[202,180],[250,162],[286,146],[385,169],[505,114],[37,44],[700,400]];
for(const transform of [{},{flipX:true,scale:1.4},{rotation:79,flipY:true,scale:.67},{rotation:185,flipX:true,flipY:true}]){
 const p={...basin,...transform},b=g.placementBounds(p);
 const world=([x,y])=>g.placementPoint(p,b.x+x/640*b.width,b.y+y/300*b.height);
 for(const samples of [wet,dry])for(const point of samples){
  assert.equal(g.pointInPuddle(p,...world(point)),samples===wet,'Unexpected boot contact at '+point);
 }
}
// The right boot crosses a wet strip from dry ground. A short movement on
// an island cannot create a second ripple. Transient effects expire.
const b=g.placementBounds(basin);
function step(x,y){
 const player={x:b.x+x-10,y:b.y+y+4,hp:100,walkDistance:0,moving:true};
 const w={layout,player,weather:{reducedMotion:true}};
 g.stepPuddles(w,1/60);player.x+=2;player.walkDistance+=2;g.stepPuddles(w,1/60);
 return w;
}
const w=step(128,138);
assert.equal(w.puddleMotion.effects.length,1);
assert.equal(w.puddleMotion.effects[0].placementId,basin.id);
assert.equal(step(202,180).puddleMotion.effects.length,0);
g.stepPuddles(w,1.2);assert.equal(w.puddleMotion.effects.length,0);
const peaks=layout.items.filter(p=>g.windCrag(p.assetId));
assert.equal(new Set(peaks.map(p=>p.assetId)).size,6);
for(const p of peaks){
 if(p.assetId==='wind-fell')assert(p.y> -8600,'Moss below the high snow line');
 const box=g.placementBounds(p),x=p.x;
 const alpha=y=>g.windCover(p,box,{x,y});
 assert.equal(alpha(box.y-25),1);
 assert(alpha(box.y+box.height*.55)<.35);
 assert.equal(alpha(p.y+10),1);
 for(const u of [.1,.3,.6,.9]){
  assert(Math.abs(g.windSkyline(p,u)-g.windSkyline({...p,flipX:!p.flipX},1-u))<1e-6);
 }
}
console.log('PASS',peaks.length,'crags, mirrored sight lines, spring contact, dry islands, clip winding and ripple lifetime');
