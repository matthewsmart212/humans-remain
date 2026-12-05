import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';

const modules=['depot-space','yard-shell-collision','authored-world','world-layout','imported-art',
 'survival-engine','studio-play','robot-yard-fixtures','robot-yard-track','robot-yard-works-staging',
 'camp-collision','robot-yard-fabrication-cycle'];
const {outputFiles}=await build({
 stdin:{contents:modules.map(id=>`export * from './src/${id}';`).join('\n'),resolveDir:process.cwd()},
 bundle:true,platform:'node',format:'cjs',write:false,logLevel:'error',
});
const moduleBox={exports:{}};
new Function('module','exports',outputFiles[0].text)(moduleBox,moduleBox.exports);
const m=moduleBox.exports;
const snapshot=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json','utf8'));
m.installImportedArt(snapshot.records);
const layout=m.prepareAuthoredWorld(m.validateLayout(snapshot.layout).layout);
const world=m.createCampPlaySession(layout,undefined,'survival');
const point=([u,v])=>m.yardPoint(u,v);
const origin=point([0,0]);
const stagingIds=new Set(m.yardWorksStaging.map(f=>f.id));
const fixtureById=new Map(m.robotYardFixtures.map(f=>[f.id,f]));
assert.equal(stagingIds.size,m.yardWorksStaging.length,'Every staging position is independent');
for(const staged of m.yardWorksStaging){
 const fixture=fixtureById.get(staged.id);
 assert(fixture&&fixture.key==='robot-yard:'+staged.art,'Registered dressing: '+staged.id);
 assert.equal(fixture.footprints.length,staged.body.length);
 for(const body of fixture.footprints){
  assert(m.worldBlocked(world,body.x,body.y,19),staged.id+' has painted contact collision');
  assert(!m.yardShellBlocked(body.x,body.y,19),staged.id+' stands in front of the wall');
  const [u,v]=[(body.x-origin.x)/m.yardUnit,(body.y-origin.y)/m.yardUnit];
  const railDistance=Math.min(...m.yardRailSurvey.flat().map(([x,y])=>Math.hypot(x-u,y-v)));
  assert(railDistance-Math.hypot(body.hw,body.hh)/m.yardUnit>30,staged.id+' remains outside the train envelope');
 }
}
const lanes=[
 ['shop door',[[340,699],[343,687],[343,679]]],
 ['public stair',[[504,625],[505,569],[517,493],[535,420],[542,389]]],
 ['mine service stair',[[1005,535],[1018,502],[1047,470],[1064,448],[1070,407],[1070,385]]],
 ['east gate',[[1400,901],[1354,849],[1281,786]]],
 ['east apron aisle',[[1181,757],[1181,712]]],
 ['fabrication handcart',m.factoryCartSurvey,7],
];
for(const [label,stops,radius=19] of lanes)for(let i=1;i<stops.length;i++){
 const [ax,ay]=stops[i-1], [bx,by]=stops[i];
 for(let j=0;j<=32;j++){
  const t=j/32, {x,y}=point([ax+(bx-ax)*t,ay+(by-ay)*t]);
  assert(!m.worldBlocked(world,x,y,radius),label+' remains available');
 }
}
console.log('Eight curated depot fixtures preserve the train envelope, stairs, entrance and working aisles.');
