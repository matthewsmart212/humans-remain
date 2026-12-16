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
 'placed-world-renderer','studio-play','wind-art','world-assets'];
const {outputFiles}=await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n'),resolveDir:process.cwd()},
 write:false,bundle:true,platform:'node',format:'esm',logLevel:'error'});
const game=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
game.installImportedArt(source.records);
const layout=game.prepareAuthoredWorld(source.layout);
assert.equal(layout.windPassVersion,1);
const before={...layout,windPassVersion:undefined,items:layout.items.filter(p=>!p.id.startsWith('wind-'))};
const world=game.createCampPlaySession(layout,undefined,'survival');
for(const [x,y] of [[-960,-6655],[-912,-7000],[-1160,-8240],[-2750,-7615]]){
 const pose={...world,player:{...world.player,x,y}};
 for(const zoom of [1,.7]){
  const c=game.editorCamera(980,565,pose,{playing:true,follow:true,zoom},1,0,false);
  assert(c.x>=-3854&&c.x+980/c.scale<=-164&&c.y>=-8745,'Walking camera stays on painted ground');
  assert(x>=c.x&&x<c.x+980/c.scale&&y>=c.y&&y<c.y+565/c.scale);
 }
}
const windUrls=new Set([...game.windAssets.map(a=>a.image),game.WIND_ROTOR,game.WIND_LAMP]);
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
await Promise.all([...new Set([...added,...windUrls])].map(measure));
const newArt=totals([...windUrls]);
const MiB=1024*1024;
assert(newArt.encoded<MiB&&newArt.rgba<8*MiB,'New images must fit half the recent-scenery byte allowance');
console.log('Added to full layout including native warm set',totals(added),'of which new art',newArt);
assert.deepEqual(game.editorEntryArtwork(layout,1650),game.editorEntryArtwork(before,1650),'No extra mobile startup images');
assert.deepEqual(game.nearbyPlacedArtwork(world),game.nearbyPlacedArtwork({...world,layout:before}),'No extra Play prefetch at spawn');
for(const set of [game.EDITOR_ENTRY_IMAGES,game.EDITOR_IMAGE_SOURCES,game.PLAYER_MOVEMENT_IMAGES,game.gameplayImageSources(world)]){
 assert(Object.values(set).every(url=>!windUrls.has(url)),'No Wind Pass images pinned globally');
}
const portrait={width:390,height:844,zoom:1},landscape={width:844,height:390,zoom:1};
function sources(l,x,y,{width,height,zoom}){
 const w={...world,layout:l,player:{...world.player,x,y}};
 const view=game.editorCamera(width,height,w,{follow:true,playing:true,zoom},1,0);
 return game.nearbyPlacedArtwork(w,true,{...view,width:width/view.scale,height:height/view.scale});
}
const yard=[[716,1170],[716,1013],[745,825],[747,685],[747,520],[760,245],[1365,735],[1620,1038]].map(([x,y])=>{
 const p=game.yardPoint(x,y);return [p.x,p.y];
});
for(const camera of [portrait,landscape,{...landscape,zoom:.7}]){
 for(const [x,y] of [[1620,1050],[-1510,6410],[6950,7490],[-5460,-3000],...yard])
  assert.deepEqual(sources(layout,x,y,camera),sources(before,x,y,camera),'Existing placement requests changed at '+[x,y]);
}
const approach=[[-500,-2500],[-1440,-3470],[-1480,-4070],[-2130,-4470],[-2660,-4975],[-2510,-4885],[-2440,-6400]];
const loop=[approach.at(-1),[-2160,-6790],[-2750,-7615],[-3090,-7405],[-2280,-7755],
 [-1580,-7430],[-1335,-6955],[-912,-7000],[-960,-6655],[-2160,-6790],approach.at(-1)];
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
  const requests=[];
  let burst=0,windBurst=0,peakResident=0,largestBatch=[];
  for(let i=1;i<points.length;i++){
   const [x,y]=points[i-1],[u,v]=points[i],samples=Math.ceil(Math.hypot(u-x,v-y)/(285*.25));
   for(let j=1;j<=samples;j++){
    await sampleAt(x+(u-x)*j/samples,y+(v-y)*j/samples);
    requests.push(...loads);
    const bytes=totals(loads).rgba;
    if(bytes>burst){burst=bytes;largestBatch=loads.map(url=>url.split('/').at(-1))}
    windBurst=Math.max(windBurst,totals(loads.filter(url=>windUrls.has(url))).rgba);
    peakResident=Math.max(peakResident,totals([...held.values()]).rgba);
   }
  }
  return {...totals(requests),burst,peakResident,largestBatch,windBurst,windLoads:requests.filter(url=>windUrls.has(url)).map(url=>url.split('/').at(-1))};
 }
 await sampleAt(...approach[0]);
 assert(!loads.some(url=>windUrls.has(url)),'Frontier art loaded before woodland approach');
 if(l===before){
  const previousEntry=await pass(approach);
  stream.dispose();
  return previousEntry;
 }
 const entry=await pass(approach),cold=await pass(loop),repeat=await pass(loop);
 stream.dispose();
 return {entry,cold,repeat};
}
for(const camera of [landscape,portrait]){
 const previousEntry=await sample(camera,before),result=await sample(camera,layout);
 console.log(JSON.stringify({camera,previousEntry,...result}));
 assert(Math.max(result.entry.windBurst,result.cold.windBurst)<4*MiB,'Avoid batching half the new artwork allowance');
 assert(result.repeat.windLoads.length===0,'Nearby loop must reuse new artwork');
 assert.deepEqual(new Set([...result.entry.windLoads,...result.cold.windLoads]),new Set([...windUrls].map(url=>url.split('/').at(-1))));
}
console.log('PASS unchanged placement requests at startup, Stillwater, outposts, Yard and East Relay');
