// The full route test walks both trails. Here, test approach faces on
// their flanks, including trees, fruit and boulders that pre-date the outcrops.
import assert from 'node:assert/strict';
import {startSoloRoute} from './solo-route.mjs';

const {camp:w,m}=await startSoloRoute({extraModules:['foraging','rock-mining','tree-chopping','wind-art']});
const alpine=new Set(m.windTrees.map(tree=>tree.id));
const resources=w.layout.items.filter(p=>p.id.startsWith('wind-'));
const clear=(a,b)=>m.lineClear(a,b,w);
const blocked=()=>m.worldBlocked(w,w.player.x,w.player.y,19);
const rocks=new Set();
function hasFace(p,radius,contact){
 for(let r=24;r<=radius;r+=16)for(let i=0;i<32;i++){
  const angle=Math.PI*i/16;
  w.player.x=p.x+Math.cos(angle)*r;
  w.player.y=p.y+Math.sin(angle)*r;
  if(!blocked()&&contact(angle+Math.PI))return true;
 }
 return false;
}
let timber=0,fruit=0,fell=0;
for(const p of resources){
 if(p.assetId.includes('forage_')){
  assert(hasFace(p,170,()=>m.nearbyForageTargets(w).some(t=>t.placement===p)),'No gathering face on '+p.id);
  fruit++;
 }
 if(m.MINEABLE_ROCKS.has(p.assetId)){
  assert(hasFace(p,264,angle=>m.nearbyMineableRock(w,angle)?.placement===p),'No mining face on '+p.id);
  rocks.add(p.id);
 }
 if(!m.TREE_ART.has(p.assetId))continue;
 const root=m.treeRoot(p);
 let reached=false;
 for(let r=48;r<=164&&!reached;r+=10)for(let i=0;i<32&&!reached;i++){
  const angle=Math.PI/2+Math.PI*i/16;
  w.player.x=root.x+Math.cos(angle)*r;
  w.player.y=root.y+Math.sin(angle)*r;
  if(blocked()||!m.treeStrikePoint(p,w.player,angle+Math.PI,131,1,clear))continue;
  const swing=()=>m.chopTree(w,angle+Math.PI,131,1,40,clear);
  w.treeChops={};
  if(!swing()||!w.treeChops[p.id])continue;
  reached=true;
  if(!alpine.has(p.assetId))continue;
  assert(w.treeChops[p.id].hp>0);
  for(let n=0;n<3&&w.treeChops[p.id].hp>0;n++){w.tick+=60;swing()}
  assert.equal(w.treeChops[p.id].hp,0);
  const drops=w.loot.filter(l=>l.sourceTreeId===p.id);
  assert.equal(drops.length,1);
  assert.equal(drops[0].appearance,'logs');
  w.tick+=1800;
  const growth=m.treeGrowthScale(w,m.activeTreeChop(w,p.id));
  assert(growth>0&&growth<1);
  w.tick+=1800;
  assert.equal(m.activeTreeChop(w,p.id),undefined);
  fell++;
 }
 assert(reached,'No axe contact on '+p.id);
 timber++;
}
assert(fruit>=24&&timber>=120&&fell>=40&&rocks.size>=35);
assert(rocks.has('wind-grove-3626-10770'),'Missing moss boulder behind the bivouac');
console.log('PASS',{timber,fruit,fell,rocks:rocks.size});
