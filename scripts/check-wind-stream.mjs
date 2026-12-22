#!/usr/bin/env node
// Scenery request pressure, not frame timing. Real camera, placement queries,
// retention and asset dimensions. Each simulated load completes before the next
// 250ms request. No terrain, creatures, yard machinery or GPU allocations.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,statSync} from 'node:fs';
import {build} from 'esbuild';
import sharp from 'sharp';

const read=file=>JSON.parse(readFileSync(file,'utf8'));
const source=read(process.argv[2]??'native/assets/world-snapshot.json');
const modules=['authored-world','depot-space','editor-image-sources','gameplay-artwork','imported-art',
 'placed-world-renderer','studio-play','wind-art','wind-pass-ground','wind-range','outdoor-terrain',
 'world-assets','world-layout','layout-views'];
const {outputFiles}=await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n'),resolveDir:process.cwd()},
 write:false,bundle:true,platform:'node',format:'esm',logLevel:'error'});
const game=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
game.installImportedArt(source.records);
const layout=game.prepareAuthoredWorld(source.layout);
assert.equal(layout.windPassVersion,6);
const before={...layout,windPassVersion:undefined,items:layout.items.filter(p=>!p.id.startsWith('wind-'))};
const world=game.createCampPlaySession(layout,undefined,'survival');
const main=game.windPassTrail,outer=game.returnTrail,garden=game.foldTrail;
const visit=id=>{
 const p=layout.items.find(p=>p.id==='wind-'+id);
 return [p.x,p.y+45*p.scale];
};
for(const [x,y] of [...garden,...main,...outer,[-960,-6655],[-912,-7000],[-1160,-8240],...['pump','tank','tent','spring','bench','bell'].map(visit)]){
 const pose={...world,player:{...world.player,x,y}};
 for(const zoom of [1,.7]){
  const c=game.editorCamera(980,565,pose,{playing:true,follow:true,zoom},1,0,false);
  if(y< -6400)for(const a of [c.x+1,c.x+980/c.scale-1])for(const b of [c.y+1,c.y+565/c.scale-1])
   assert(game.OUTDOOR_FOOTPRINT.contains(a,b),'Walking camera stays on painted ground at '+[x,y,zoom]);
  assert(x>=c.x&&x<c.x+980/c.scale&&y>=c.y&&y<c.y+565/c.scale);
 }
}
const harness=game.WIND_HARNESS;
const ridgeUrls=new Set(['tooth','rampart','scarp','spruce','fir','steps'].map(id=>'/survival/wind-pass-v1/'+id+'.webp'));
ridgeUrls.add(harness);
const additions=[game.WIND_GORGE,game.WIND_ACCENTS];
const basinUrls=new Set([game.WIND_VERGE,game.WIND_WALL,game.ASSET_BY_ID.get('wind-pools').image]);
const relief=[game.WIND_MASSIF,game.WIND_SPUR,game.WIND_CUTS,game.WIND_DIVIDE];
assert.equal(new Set(relief).size,4,'The two mountain faces, trail cuts and divide have distinct textures');
// Each new outcrop replaces a painted face, preserving the corresponding
// footprint even for an editor's mirrored version.
for(const [rock,variant] of [['tooth','fell'],['rampart','buttress'],['scarp','crown']]){
 const original=game.ASSET_BY_ID.get('wind-'+rock),next=game.ASSET_BY_ID.get('wind-'+variant);
 const geometry=a=>[a.width,a.height,a.sortPoint,a.collision];
 assert.deepEqual(geometry(next),geometry(original),variant+' must preserve the rock contact and sort order');
 for(let i=0;i<2;i++)assert(Math.abs(original.anchor[i]/original.crop[2+i]-next.anchor[i]/next.crop[2+i])<1e-12,'Moved anchor on '+variant);
 basinUrls.add(next.image);
}
assert.equal(basinUrls.size,6);
const windUrls=new Set([...basinUrls,...additions,...relief,...game.windAssets.map(a=>a.image),game.WIND_ROTOR,game.WIND_LAMP,harness]);
const summitIds=new Set(['wind-bench','wind-bell']);
for(const id of summitIds)assert.equal(game.requiredImages([id])[game.assetImageKey(harness)],harness,id+' streams the harness');
assert(!Object.values(game.requiredImages(layout.items.map(p=>p.assetId).filter(id=>!summitIds.has(id)))).includes(harness),
 'Only the bench and bell request the harness in the world');
const recentUrls=game.streamSceneryUrls;
for(const url of windUrls)assert(recentUrls.has(url),url+' gets off-thread decode and reuse');
const redirects=Object.assign({},...readdirSync('server').filter(n=>n.endsWith('-redirects.json')).map(n=>read('server/'+n)));
const sizes=new Map();
async function measure(url){
 if(!sizes.has(url)){
  const file=url.startsWith('/api/asset-files/')?'native/assets/world/'+url.split('/').at(-1)+'.png':'public'+(redirects[url]??url);
  const {width,height}=await sharp(file).metadata();
  const encoded=statSync(file).size,rgba=width*height*4;
  if(windUrls.has(url))assert.deepEqual(game.imageDimensions[url],[width,height],url+' registration');
  sizes.set(url,{encoded,rgba});
 }
 return sizes.get(url);
}
function totals(urls){
 let encoded=0,rgba=0;
 for(const url of urls){const image=sizes.get(url);encoded+=image.encoded;rgba+=image.rgba}
 return {requests:urls.length,encoded,rgba};
}
const all=l=>Object.values(game.requiredImages(l.items.map(p=>p.assetId),l.terrainImage));
const oldUrls=new Set(all(before)),added=[...new Set(all(layout))].filter(url=>!oldUrls.has(url));
for(const url of [...ridgeUrls,...basinUrls,...additions,...relief])assert(windUrls.has(url)&&added.includes(url),url+' must be placed and registered');
await Promise.all([...new Set([...added,...windUrls])].map(measure));
const original=totals([...windUrls].filter(url=>!ridgeUrls.has(url)&&!additions.includes(url)&&!basinUrls.has(url)&&!relief.includes(url))),ridge=totals([...ridgeUrls]);
const MiB=1024*1024;
const mountains=totals(relief);
assert(mountains.encoded<=600*1024&&mountains.rgba<=5.25*MiB,'Mountain faces, trail cuts and divide exceed their texture budget');
console.log('Mountain faces, trail cuts and divide',mountains);
const basin=totals([...basinUrls]);
assert(basin.encoded<=540*1024&&basin.rgba<=4.5*MiB,'V5 crags, verge and spring exceed their streaming budget');
console.log('V5 crags, verge and spring',basin);
const finishes=totals(additions);
assert(finishes.encoded<128*1024&&finishes.rgba<MiB,'Keep cliff backdrop and all four ground vignettes under 1 MiB decoded');
console.log('V4 landscape',finishes);
assert(original.encoded<MiB&&original.rgba<8*MiB,'Original Wind Pass art must fit half the recent-scenery byte allowance');
assert(ridge.encoded<640*1024&&ridge.rgba<4.5*MiB,'Alpine set and harness exceed the additional texture budget');
console.log('Added to full layout including native warm set',totals(added),'original Wind Pass',original,'alpine and harness',ridge);
assert.deepEqual(game.editorEntryArtwork(layout,1650),game.editorEntryArtwork(before,1650),'No extra mobile startup images');
assert.deepEqual(game.nearbyPlacedArtwork(world),game.nearbyPlacedArtwork({...world,layout:before}),'No extra Play prefetch at spawn');
for(const set of [game.EDITOR_ENTRY_IMAGES,game.EDITOR_IMAGE_SOURCES,game.PLAYER_MOVEMENT_IMAGES,game.gameplayImageSources(world)]){
 assert(Object.values(set).every(url=>!windUrls.has(url)),'No Wind Pass images pinned globally');
}
const portrait={width:390,height:844,zoom:1},landscape={width:844,height:390,zoom:1};
// The cut shoulders protrude beyond the step sprite. A narrow camera
// entering from either side should see them before reaching the treads.
const cuts=game.requiredImages(['wind-steps']);
const stairs=layout.items.filter(p=>p.assetId==='wind-steps'&&p.id.startsWith('wind-ridge-'));
assert(stairs.length>0);
for(const p of stairs){
 assert(game.hasWindCut(p,cuts),'Missing cut on '+p.id);
 for(const dx of [-480,480]){
  const [x,y]=game.placementPoint(p,p.x+dx*p.scale,p.y-30*p.scale);
  assert(game.visiblePlacements(layout,{x,y,width:1,height:1}).includes(p),'Cut shoulder clipped on '+p.id);
 }
}
function sources(l,x,y,{width,height,zoom}){
 const w={...world,layout:l,player:{...world.player,x,y}};
 const view=game.editorCamera(width,height,w,{follow:true,playing:true,zoom},1,0);
 return game.nearbyPlacedArtwork(w,true,{...view,width:width/view.scale,height:height/view.scale});
}
const yard=[[716,1170],[716,1013],[745,825],[747,685],[747,520],[760,245],[1365,735],[1620,1038]].map(([x,y])=>{
 const p=game.yardPoint(x,y);return [p.x,p.y];
});
for(const camera of [portrait,landscape,{...landscape,zoom:.7},{...portrait,zoom:.7}]){
 for(const [x,y] of [[1620,1050],[-1510,6410],[6950,7490],[-5460,-3000],...yard])
  assert.deepEqual(sources(layout,x,y,camera),sources(before,x,y,camera),'Existing placement requests changed at '+[x,y]);
 // A save can resume on either edge without streaming the approach first.
 // Check the current camera request alone, independent of recently held art.
 for(const [x,y] of [...main,...outer,...garden,[-1080,-8080],[-3120,-10230],visit('bell')]){
  if(y> -5600)continue;
  const visible=new Set(Object.values(sources(layout,x,y,camera)));
  assert(visible.has(game.WIND_SPUR),'Missing mountain spur at '+[x,y]);
  if(y<=-6400)assert(visible.has(game.WIND_MASSIF),'Missing mountain face at '+[x,y]);
  if(y<=-11600)assert(visible.has(game.WIND_DIVIDE),'Missing summit divide at '+[x,y]);
  if(visible.has(game.ASSET_BY_ID.get('wind-steps').image))assert(visible.has(game.WIND_CUTS),'Missing trail cut at '+[x,y]);
 }
}
const approach=[[-500,-2500],[-1440,-3470],[-1480,-4070],[-2130,-4470],visit('cart'),visit('lunch'),[-2440,-6400]];
// Walk the actual ruts north, detouring to the interaction points, then
// return via the high ledge and lower garden. Repeat from the same woodland
// approach without resetting the live cache between trips.
const reverse=points=>points.slice().reverse();
const stops=['pump','tank','tent','spring','bench'].map(visit);
const north=main.filter(([,y])=>y<approach.at(-1)[1]).flatMap((at,i,route)=>{
 const site=stops.find(([,y])=>y<=at[1]&&y>(route[i+1]?.[1]??-Infinity));
 if(site===stops[0])return [at,site,visit('supply'),at];
 return site?[at,site,at]:[at];
});
// The marked trail now includes the last flight. Retrace that section
// to the return fork instead of doing a second bench-to-bell detour.
const fork=main.findIndex(([x,y])=>x===outer.at(-1)[0]&&y===outer.at(-1)[1]);
assert(fork>0&&fork<main.length-1);
const summit=[...main.slice(fork),visit('bell')];
const gardenFork=garden.findIndex(([x,y])=>x===outer[0][0]&&y===outer[0][1]);
assert(gardenFork>0);
const trip=[...approach,...north,visit('bell'),...reverse(summit),...reverse(outer),...reverse(garden.slice(0,gardenFork+1)),...reverse(approach)];
assert(stops.every(at=>trip.includes(at)),'Full excursion reaches every interaction');
const pumpRun=main.filter(([,y])=>y<=-5670&&y>=-7510);
const benchRun=[...main.filter(([,y])=>y<=-11010),visit('bell')];
async function sample(camera,l){
 const held=new Map();
 let loads=[],now=0;
 // Same 1.5s grace, 20s offscreen allowance, 16 MiB ceiling as mobile WebGL.
 const stream=new game.GameplayArtwork(async batch=>{
  for(const [key,url] of Object.entries(batch)){
   assert(!held.has(key));
   await measure(url);
   loads.push(url);held.set(key,url);
  }
 },keys=>keys.forEach(key=>held.delete(key)),new Set([...Object.keys(game.EDITOR_ENTRY_IMAGES),...Object.keys(game.PLAYER_MOVEMENT_IMAGES)]),1500,{
  maxBytes:16*1024*1024,keepMs:20000,bytes:key=>{
   const url=held.get(key);
   return key.startsWith('placed:')&&recentUrls.has(url)?sizes.get(url).rgba:undefined;
  },
 });
 async function sampleAt(x,y){
  loads=[];
  await stream.update(sources(l,x,y,camera),now);
  now+=250;
 }
 async function pass(points){
  const requests=[],start=now;
  let burst=0,windBurst=0,peakResident=0,largestBatch=[],largestWindBatch=[];
  for(let i=1;i<points.length;i++){
   const [x,y]=points[i-1],[u,v]=points[i],samples=Math.max(1,Math.ceil(Math.hypot(u-x,v-y)/(285*.25)));
   for(let j=1;j<=samples;j++){
    await sampleAt(x+(u-x)*j/samples,y+(v-y)*j/samples);
    requests.push(...loads);
    const bytes=totals(loads).rgba;
    if(bytes>burst){burst=bytes;largestBatch=loads.map(url=>url.split('/').at(-1))}
    const parts=loads.filter(url=>windUrls.has(url)),windSize=totals(parts).rgba;
    if(windSize>windBurst){windBurst=windSize;largestWindBatch=parts.map(url=>url.split('/').at(-1))}
    peakResident=Math.max(peakResident,totals([...held.values()]).rgba);
   }
  }
  const wind=requests.filter(url=>windUrls.has(url));
  return {durationMs:now-start,...totals(requests),burst,peakResident,largestBatch,windBurst,largestWindBatch,windBytes:totals(wind).rgba,windLoads:wind.map(url=>url.split('/').at(-1))};
 }
 await sampleAt(...approach[0]);
 assert(!loads.some(url=>windUrls.has(url)),'Frontier art loaded before woodland approach');
 if(l===before){
  const baseline=await pass(trip);
  stream.dispose();
  return baseline;
 }
 const cold=await pass(trip),repeat=await pass(trip);
 // The complete walk exceeds retention time. Check hot re-entry separately
 // by walking far enough to unload each end of the trail from the live view.
 async function reenter(route,parts){
  const [x,y]=route[0],away=Object.values(sources(l,x,y,camera));
  await pass(route);
  const here=Object.values(sources(l,...route.at(-1),camera));
  for(const name of parts){
   const url=[...windUrls].find(url=>url.endsWith('/'+name+'.webp'));
   assert(here.includes(url)&&!away.includes(url),name+' must leave the live query during the excursion');
  }
  // Stand clear for two seconds, longer than the ordinary 1.5s grace.
  const hot=await pass([...reverse(route),...Array(8).fill(route[0]),...route]);
  assert.equal(hot.windLoads.length,0,'Nearby loop must reuse new artwork at '+parts.join(', ')+' reloaded '+hot.windLoads.join(', '));
  return hot;
 }
 await pass([...approach.slice(0,-1),pumpRun[0]]);
 const hotPump=await reenter(pumpRun,['pump','rotor']);
 await pass(main.slice(main.indexOf(pumpRun.at(-1)),main.indexOf(benchRun[0])+1));
 const hotSummit=await reenter(benchRun,['bench','bell','rescue-harness-v1']);
 stream.dispose();
 return {cold,repeat,hotPump,hotSummit};
}
for(const camera of [landscape,portrait]){
 const baseline=await sample(camera,before),result=await sample(camera,layout);
 console.log(JSON.stringify({camera,baseline,...result}));
 for(const run of [result.cold,result.repeat]){
  assert(run.windBurst<4*MiB,'Keep the Wind Pass burst below 4 MiB for '+run.largestWindBatch.join(', '));
  assert(run.burst<=baseline.burst,'No increase over the existing woodland scenery burst');
 }
 assert(result.repeat.windBytes<=result.cold.windBytes,'Repeat trip stays within the cold decode total');
 assert.deepEqual(new Set(result.cold.windLoads),new Set([...windUrls].map(url=>url.split('/').at(-1))));
}
console.log('PASS unchanged placement requests at startup, Stillwater, outposts, Yard and East Relay');
