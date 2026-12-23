#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';

const modules=['authored-world','imported-art','world-assets','world-layout','wind-peaks','wind-landscape','wind-art','wind-contacts','wind-range','wind-renderer','wind-summit','wind-line','wind-bell','wind-ascent','wind-pass-ground','yard-approach','puddle-motion','puddle-renderer'];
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

// Exercise the drawable geometry even without a GPU. A walkable rim
// must reveal the floor under the local survivor, and keep unrelated
// placements and other biomes free of the stock stair treatment.
const imgs=Object.fromEntries(Object.values(g.requiredImages(layout.items.map(p=>p.assetId))).map(url=>[g.assetImageKey(url),url]));
const seen=[],rotations=[],stack=[];
const brush={
 globalAlpha:1,
 save(){stack.push(this.globalAlpha)},
 restore(){assert(stack.length);this.globalAlpha=stack.pop()},
 translate(){},scale(){},transform(){},rotate(r){rotations.push(r)},
 createRadialGradient(){return {addColorStop(){}}},fillRect(){},
 drawImage(url,...rect){seen.push({url,opacity:this.globalAlpha,rect})},
 drawDepotShadow(url){seen.push({url,opacity:this.globalAlpha})},
};
function range(x,y){
 seen.length=0;
 g.drawWindRange(brush,imgs,{x:x-900,y:y-420,width:1800,height:840,scale:1},{x,y});
 assert.equal(stack.length,0);
 return seen.slice();
}
assert(!range(1717,1347).length,'No distant mountain draws at camp');
assert(range(-2770,-12905).some(d=>d.url===g.WIND_DIVIDE),'View past the bell');
assert(range(-3610,-9560).some(d=>d.opacity<.3),'Reveal the near western shelf');
const rows=new Set(),steps=layout.items.filter(p=>p.assetId==='wind-steps'&&p.id.startsWith('wind-ridge-'));
assert.equal(steps.length,12);
const skia={...brush,drawTexturedMesh(url,mesh){seen.push({url,mesh})}};
// Sample the middle of every cut, taking its placement and rake into account.
function trailDistance(x,y){
 let distance=Infinity;
 for(let i=1;i<g.windPassTrail.length;i++){
  const [a,b]=g.windPassTrail[i-1],dx=g.windPassTrail[i][0]-a,dy=g.windPassTrail[i][1]-b;
  const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)));
  distance=Math.min(distance,Math.hypot(a+dx*t-x,b+dy*t-y));
 }
 return distance;
}
for(const p of steps){
 const angle=(((p.rotation??0)+540)%360-180)*.7*Math.PI/180;
 const d=trailDistance(p.x+61*p.scale*Math.sin(angle),p.y-61*p.scale*Math.cos(angle));
 const offsets=Array.from({length:181},(_,i)=>g.windTreadOffset([p],imgs,{
  x:p.x+i*p.scale*Math.sin(angle),y:p.y-i*p.scale*Math.cos(angle),
 }));
 assert(offsets.some(d=>d>1)&&offsets.some(d=>d< -1),'Rise and settle on each flight');
 assert(offsets.every((d,i)=>Math.abs(d)<4&&(!i||Math.abs(d-offsets[i-1])<1.4)),'Smooth stair traversal');
 assert.equal(g.windTreadOffset([p],imgs,{x:p.x+300,y:p.y}),0);
 assert.equal(g.windTreadOffset([p],{},{x:p.x,y:p.y-68}),0);
 assert(d<22,'Trail misses '+p.id+' by '+d);
 seen.length=0;
 assert(!g.hasWindCut({...p,id:'editor-copy'},imgs));
 assert(!g.drawWindCut(brush,p,{}),'Use original art until the sheet arrives');
 assert(g.drawWindCut(brush,p,{[g.assetImageKey(g.WIND_CUTS)]:g.WIND_CUTS}));
 const {url,rect}=seen.at(-1);
 assert.equal(url,g.WIND_CUTS);
 const [,sy,sw,sh,x,y,w,h]=rect;
 assert.equal(sw,832);assert.equal(sh,172);
 rows.add(sy);
 assert(x<0&&y<0&&x+w>0&&y+h>0,'Steps cross their placement anchor');
 seen.length=0;
 assert(g.drawWindCut(skia,p,imgs));
 const strata=seen.filter(d=>d.url===g.WIND_CUTS);
 assert.equal(strata.length,2,'Bedrock beneath the treads');
 const bed=strata[0].mesh;
 assert(bed.uv.every(({x,y})=>(x<=264||x>=482)&&y>=sy&&y<=sy+sh),'Use the two flanks, never duplicate a tread');
 assert(bed.indices.every(i=>i>=0&&i<bed.positions.length));
 assert(bed.positions.every(({x})=>Math.abs(x)>70),'Leave a gap through the shelf');
 for(const sign of [-1,1])assert(bed.positions.some(({x},i)=>x*sign>300&&bed.colors[i][3]>.1),'Carry stone beyond both banks');
 const cut=seen.indexOf(strata[1]);
 assert.equal(seen.slice(0,cut).filter(d=>d.url===g.WIND_VERGE).length,2,'Uphill banks');
 assert.equal(seen.slice(cut+1).filter(d=>d.url===g.WIND_ACCENTS).length,2,'Downhill scree');
 const {mesh}=seen[cut];
 assert(mesh.uv.every(({y})=>y>=sy&&y<=sy+sh),'Stay inside the climate row');
 const alpha=mesh.colors.map(c=>c[3]);
 assert(mesh.positions.some(({x},i)=>Math.abs(x)<.02&&alpha[i]===1),'Clear tread');
 assert(mesh.positions.every(({x},i)=>Math.abs(x)<.42||alpha[i]<.2),'Feather both ends');
 assert(mesh.positions.every(({x,y},i)=>Math.abs(x)<.2||y<-.05||alpha[i]<.3),'Bury the lower edge');
 seen.length=0;
 g.drawWindCut(skia,p,imgs);
 assert.equal(seen.find(d=>d.url===g.WIND_CUTS).mesh,bed);
 assert.equal(seen[cut].mesh,mesh,'Reuse the same mesh across frames');
 assert.equal(stack.length,0);
 assert.equal(skia.globalAlpha,1);
}
assert.deepEqual([...rows].sort((a,b)=>a-b),[0,172,344]);
const climb={x:-3540,y:-13340,width:3100,height:9980,scale:1};
seen.length=0;
g.drawWindAscent(skia,imgs,{...climb,y:0});
assert.equal(seen.length,0,'No mountain paths in camp');
g.drawWindAscent(skia,imgs,climb);
const beds=seen.splice(0);
assert(beds.length>=14);
for(const {mesh,url} of beds){
 assert.equal(url,g.WIND_SLAB);
 assert(mesh.immutable&&mesh.uv.every(({x,y})=>x>=0&&x<=650&&y>=0&&y<=153));
 assert(mesh.indices.every(i=>i>=0&&i<mesh.positions.length));
 assert(mesh.colors.every(c=>c[3]>=0&&c[3]<1),'Let the ground show through');
}
g.drawWindAscent(skia,imgs,climb);
for(const [i,bed] of beds.entries())assert.equal(seen[i].mesh,bed.mesh,'Reuse paving across frames');
assert.equal(stack.length,0);
const bell=layout.items.find(p=>p.id==='wind-bell');
assert(trailDistance(bell.x,bell.y+45*bell.scale)<8,'Finish at the bell');
assert.equal(g.windLookAhead(bell.x,bell.y),0);
assert.equal(g.windLookAhead(0,-8650),0);
for(const [x,y] of g.windPassTrail){
 assert(Math.abs(g.windLookAhead(x,y))<84,'Keep trail bends in frame');
 assert(Math.abs(g.windLookAhead(x,y-1)-g.windLookAhead(x,y+1))<2,'Continuous camera on the bends');
}
const pump=layout.items.find(p=>p.id==='wind-pump');
function shadow(phase,running){
 seen.length=0;rotations.length=0;
 const world={tick:1200,phase,weather:{fog:0,rain:0},progression:{windPass:{pump:running}}};
 g.windContacts(brush,pump,imgs,g.placementBounds(pump),world,1.6)();
 assert.equal(stack.length,0);
 return seen.map(d=>d.url);
}
assert(shadow('day',true).includes(g.WIND_ROTOR));
assert.deepEqual(rotations,[g.windRotorAngle(1.6)]);
shadow('day',false);
assert(!rotations.length);
assert(!shadow('night',true).length);
console.log('PASS mountain visibility, all twelve stair crossings and day/night sail contact');

// Trace each layer at the summit. Only airborne snow, fog and birds
// move while standing still. Walking reveals the gap behind the spurs.
let origin;
const scenery={...skia,beginPath(){},arc(){},moveTo(){},lineTo(){},quadraticCurveTo(){},closePath(){},fill(){},stroke(){},
 translate(x,y){origin=[x,y]},
 drawTexturedMesh(url,mesh){seen.push({url,mesh,origin,opacity:this.globalAlpha})}
};
function summit(time,night=0,dx=0){
 seen.length=0;rotations.length=0;
 g.drawSummit(scenery,g.WIND_DIVIDE,{x:-3670+dx,y:-13411,width:1800,height:840,scale:1},time,night,0,
  {massif:g.WIND_MASSIF,spur:g.WIND_SPUR,gorge:g.WIND_GORGE});
 assert.equal(stack.length,0);
 assert.equal(scenery.globalAlpha,1);
 const layers=seen.filter(d=>d.mesh);
 return {layers,angles:rotations.slice(),
  rocks:layers.filter(d=>d.url!==g.WIND_DIVIDE),
  mist:layers.filter(d=>d.url===g.WIND_DIVIDE&&d.mesh.uv[0].x>0).map(d=>d.origin)};
}
const day=summit(19),later=summit(20),moon=summit(19,1),moved=summit(19,0,100);
assert.deepEqual(day.rocks.map(d=>d.url),[g.WIND_GORGE,g.WIND_SPUR,g.WIND_MASSIF]);
assert.deepEqual(day.rocks,later.rocks);
assert(day.mist.length>=10);
assert.notDeepEqual(day.mist,later.mist);
assert.notDeepEqual(day.angles,later.angles);
assert(moon.mist.length>=10&&moon.mist.length===day.mist.length);
assert.deepEqual(summit(0),summit(0),'A frozen animation clock must reproduce the same scene');
const travel=i=>moved.rocks[i].origin[0]-day.rocks[i].origin[0];
assert(travel(0)>travel(2)&&travel(2)>0,'Different parallax on the valley and the near summit');
for(const {url,mesh,opacity} of day.layers){
 const [w,h]=g.imageDimensions[url];
 assert(mesh.uv.every(({x,y})=>x>=0&&x<=w&&y>=0&&y<=h));
 assert(mesh.indices.every(i=>i>=0&&i<mesh.positions.length));
 assert(opacity>0&&opacity<=1);
 assert(mesh.positions.every(({y},i)=>y<1||mesh.colors[i][3]<.05),'Blend the lower edge into the shelf');
 assert(later.layers.some(d=>d.mesh===mesh),'Reuse immutable summit meshes');
}
const cairn=layout.items.find(p=>p.assetId==='wind-cairn');
function pennant(time,reducedMotion=false){
 seen.length=0;
 g.drawWindFixture(skia,{weather:{reducedMotion}},cairn,g.placementBounds(cairn),'flag',imgs,time);
 assert.equal(stack.length,0);
 return seen[0];
}
const cloth=pennant(1).mesh,flutter=pennant(2).mesh;
assert.notDeepEqual(cloth.positions,flutter.positions);
assert.deepEqual(cloth.uv,flutter.uv);
assert(cloth.indices.every(i=>i>=0&&i<cloth.positions.length));
for(const [i,{x,y}] of cloth.uv.entries()){
 if(x<=.58*190||y>=.55*163)assert.deepEqual(cloth.positions[i],flutter.positions[i],'Keep cairn and pole anchored');
}
assert.deepEqual(pennant(1,true),pennant(2,true));
const socket=layout.items.find(p=>p.id==='wind-bench');
const signal={tick:0,fire:{},player:{x:0,y:0},weather:{},progression:{windPass:{answered:true}}};
g.ringWindBell(signal,true);
function delivery(t,reducedMotion=false){
 seen.length=0;rotations.length=0;
 signal.tick=t*60;signal.weather.reducedMotion=reducedMotion;
 g.drawRescueLine(scenery,signal,socket,'kit','wood');
 assert.equal(stack.length,0);
 return {carrying:seen.some(d=>d.url==='kit'),angles:rotations.slice()};
}
assert(!delivery(3.5).carrying);
assert(delivery(4.3).carrying);
assert(Math.abs(delivery(g.LINE_SECONDS-.001).angles.at(-1)-delivery(g.LINE_SECONDS+.001).angles.at(-1))<.001,'Smooth arrival at the bench');
assert.deepEqual(delivery(4.3,true),delivery(6,true));
console.log('PASS layered summit, drifting mist, ravens, parallax, pinned pennants, sling arrival and reduced motion');

// The shelter, pump and bell are layered paintings. Tint only the timber
// and its moving parts. Frost, lamps and the cable load keep their colour.
const finishes=[],tints=[];
const materials={...scenery,filter:'none',ellipse(){},
 save(){tints.push(this.filter);brush.save.call(this)},
 restore(){this.filter=tints.pop();brush.restore.call(this)},
 drawImage(url){finishes.push([url,this.filter])},
 drawTexturedMesh(url){finishes.push([url,this.filter])},
};
const oak=g.windTimberFilter;
assert(g.vergeGradeIndex.has(oak),'Register the timber filter for Skia');
signal.weather.reducedMotion=false;
Object.assign(signal.progression.windPass,{pump:true,tank:true});
for(const p of [pump,bell,socket,...['tent','tank','spring'].map(id=>layout.items.find(p=>p.id==='wind-'+id))]){
 finishes.length=0;
 const image=g.ASSET_BY_ID.get(p.assetId).image;
 g.drawWindFixture(materials,signal,p,g.placementBounds(p),image,imgs,2);
 assert(finishes.some(([url])=>url===image),'Missing painting for '+p.id);
 if(p===pump)assert(finishes.some(([url])=>url===g.WIND_ROTOR));
 for(const [url,filter] of finishes)assert.equal(filter,url===image||url===g.WIND_ROTOR?oak:'none',p.id+' '+url);
 assert.equal(materials.filter,'none');
 assert.equal(stack.length,0);
}
console.log('PASS weathered timbers, moving pump sails and untinted overlays');
