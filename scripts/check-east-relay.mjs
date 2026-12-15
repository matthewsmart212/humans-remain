#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';

const modules=['world-layout','imported-art','authored-world','east-relay','studio-play','survival-engine','depot-space'];
const result=await build({stdin:{contents:modules.map(m=>"export * from './src/"+m+"';").join('\n'),
 resolveDir:process.cwd()},platform:'node',format:'esm',bundle:true,write:false});
const g=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'));
const data=JSON.parse(readFileSync(process.argv[2]??'native/assets/world-snapshot.json','utf8'));
g.installImportedArt(data.records);
const layout=g.prepareAuthoredWorld(data.layout);
assert.equal(layout.eastRelayVersion,1);
assert.equal(g.placeEastRelay(layout),layout);
const {layout:saved,errors}=g.validateLayout(layout);
assert.deepEqual(errors,[]);
const house=saved.items.find(p=>p.id===g.EAST_RELAY_ID);
const step=g.eastRelaySite(saved);
assert.ok(house&&step);
const run=g.createCampPlaySession(saved,undefined,'survival');
assert.equal(g.worldBlocked(run,house.x,house.y-24),true);
assert.equal(g.worldBlocked(run,step.x,step.y),false);
for(let v=1055;v<=1100;v+=5)for(let u=1595;u<=1625;u+=5){
 const {x,y}=g.yardPoint(u,v);
 assert.ok(!g.worldBlocked(run,x,y),'Clear walk from track to step');
}
const removed={...saved,items:saved.items.filter(p=>p!==house)};
assert.equal(g.eastRelaySite(g.prepareAuthoredWorld(removed)),undefined,'Respect an editor deletion');
const moved={...saved,items:saved.items.map(p=>p!==house?p:{...p,x:p.x+150,flipX:true})};
const movedHouse=moved.items.find(p=>p.id===house.id);
assert.deepEqual(g.eastRelaySite(moved),g.placementArtPoint(movedHouse,.45,1.055));
const occupied={...removed,eastRelayVersion:undefined,items:[...removed.items,{...house,id:'custom'}]};
assert.equal(g.placeEastRelay(occupied),occupied,'Preserve an owner build');
assert.equal(g.relayLights(saved,{x:0,y:0,width:4000,height:4000}).length,0);
assert.equal(g.relayLights(saved,{...step,width:200,height:200}).length,4);
console.log('East relay foundations, route, light culling, layout round trip and editor changes passed',step);
