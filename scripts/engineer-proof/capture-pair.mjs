// From the repository root with hydrated artwork and a read-only copy of the published world
// node scripts/engineer-proof/capture-pair.mjs record hunter .qa/pair published.json
// node scripts/engineer-proof/capture-pair.mjs record engineer .qa/pair published.json
// Replace record with probe for a selection of 19 native-resolution stills.
// The two raw streams start at tick 815, sample every other tick and end at 1645.
// For one six-second site, pass a role and append site oak, mine, farm or workshop.
// node scripts/engineer-proof/capture-pair.mjs probe medic .qa/farm published.json site farm
// Site TICKS are relative to the clip. See ../crew-proof/sites.mjs for the four-panel version.
import {sites,playSite,siteSamples,siteTicks} from '../crew-proof/site-routes.mjs';
import {createRequire} from 'node:module';
import {mkdirSync,readFileSync,writeFileSync,readdirSync,writeSync,openSync,closeSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,join,resolve} from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(process.cwd()+'/package.json');
const {build}=require('esbuild');
const [mode='probe',role='hunter',base='.qa/pair',world='published.json',variant,siteId]=process.argv.slice(2);
// The crew comparison keeps the camera at Play scale and includes the pickup.
const site=variant==='site'?sites[siteId]:undefined;
if(variant==='site')assert(site,'Expected site oak, mine, farm or workshop');
const crew=variant==='crew',ticks=site?siteTicks:crew?864:832;
assert(['hunter','engineer','survivor','medic'].includes(role));
const output=resolve(base,role);
mkdirSync(output,{recursive:true});
const started=Date.now();
const log=(...msg)=>console.error(Math.round((Date.now()-started)/1000)+'s',...msg);
const modules=['studio-play','survival-engine','authored-world','imported-art','loot-chest',
 'field-kit','quick-items','camp-materials','camp-restoration','camp-repair-site',
 'expedition-inventory','camp-smithy','warehouse-storage','run-progression',
 'tree-chopping','patch-quest','placement-contact','outdoor-terrain',
 'scene-travel','run-save','camp-furnace','furnace-menu','survival-cycle','foraging',
 'world-layout','field-art','field-pose','actor-ground-shadow','terrain-renderer','play-interaction',
 'player-gear','terrain-art-streams','world-master-plan','camp-lighting','world-assets',
 'world-ground','world-road-pilot','editor-image-sources','gameplay-artwork',
 'weather-model','placed-world-renderer','skia-adapter','worker-renderer','rock-mining'];
if(site)modules.push('building-repair','camp-storage','camp-levels');
const file=join(output,'renderer.cjs');
const upperBytes=readFileSync('public/survival/field-motion/upper.webp');
const cuts=readFileSync('src/field-upper.json');
writeFileSync(join(output,'upper.webp'),upperBytes);writeFileSync(join(output,'field-upper.json'),cuts);
await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n')+
  "\nexport {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';",resolveDir:process.cwd()},bundle:true,outfile:file,platform:'node',format:'cjs',logLevel:'error'});
assert(readFileSync('src/field-upper.json').equals(cuts),'Source sheet changed during load');
const m=require(file);
const bytes=readFileSync(world),saved=JSON.parse(bytes);
const worldHash=createHash('sha256').update(bytes).digest('hex');
let seed=50;
Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
m.installImportedArt(saved.records);
const layout=m.prepareAuthoredWorld(saved.layout);
const w=m.createCampPlaySession(layout,undefined,'survival'),player=w.player;
w.survivorRole=role;
if(role==='engineer'&&variant==='alternate')w.engineerStyle={head:'bun',palette:'rust'};
w.outdoorReady=new Set(m.OUTDOOR_TILES.map(tile=>tile.key));
const controller=new m.FieldKitController(),travel=new m.SceneTravel(w,{pin(){},ready:()=>true});
const xy=p=>[Math.round(p.x),Math.round(p.y)].join(',');
const distance=p=>m.distance(player,p);
const action=()=>controller.sample(w).action;
const events=[],trace=[];
function mark(name,...detail){
 const frame={name,tick:w.tick,seconds:m.timeOf(w),x:player.x,y:player.y,direction:player.direction,detail};
 events.push(frame);log(name,w.tick,xy(player),player.direction,...detail);
}
let capture;
function step(input={x:0,y:0},sprint=false){
 m.stepCampPlaySession(w,input,sprint,controller.holdingAttack);
 travel.tick(m.STEP);
 assert(!travel.busy&&travel.current===w&&w.phase!=='over'&&player.hp>0);
 if(w.tick>=first&&w.tick-first<ticks){
  // FieldKitHUD refreshes the world target every 100 ms during play.
  if(site&&(w.tick-first)%6===0)controller.sample(w);
  const pose=m.fieldPose(w);
  trace.push([w.tick,player.x,player.y,player.direction,player.moving,player.sprinting,
   player.walkDistance,pose.hand,pose.off,pose.pitch,pose.item,pose.stride.sprite.crop]);
 }
 if(capture)capture();
}
function wait(n){for(let i=0;i<n;i++)step()}
function steer(point,sprint=false){
 const d=distance(point)||1;
 step({x:(point.x-player.x)/d,y:(point.y-player.y)/d},sprint);
}
function walk(target,radius,run=true){
 const route=m.pathTo(player,target,w,20000,24);
 assert(route.length||distance(target)<=80,'No route from '+xy(player)+' to '+xy(target));
 for(const point of [...route,target]){
  let last=Infinity,stuck=0;
  while(distance(target)>radius&&distance(point)>4){
   const d=distance(point);
   stuck=d>last-.2?stuck+1:0;
   assert(stuck<9,'Blocked at '+xy(player)+' walking to '+xy(target));
   last=d;
   steer(point,run&&d>16);
  }
  if(distance(target)<=radius)break;
 }
 step();
}
function press(prefix){
 const a=action();
 assert(a.key.startsWith(prefix),xy(player)+' wanted '+prefix+', got '+a.key+' / '+a.description);
 assert(controller.press(w,a),a.description);
}
function tap(prefix){press(prefix);controller.release();step()}
function close(){w.stationPanel=undefined;step()}
function equip(item){assert(m.selectQuickItem(w,item),'Select '+item)}
function play(){
 mark('Fresh Survival',worldHash);
 assert.equal(m.packWeight(w),0);assert.equal(w.progression.campLevel,0);
 const chest=m.campLootChest(w);
 walk({x:chest.x,y:chest.y+65},15);
 tap('rare-chest:');
 for(let i=0;i<240&&!w.stationPanel;i++)step();
 assert.equal(w.stationPanel,'rare-cache');
 assert.equal(m.takeAllLootChestRewards(w),3);assert.equal(m.takeAllLootChestRewards(w),0);
 assert(m.readPatchNote(w));
 for(const id of ['woodenAxe','woodenPickaxe','repairHammer'])assert.equal(w.gear.bag[id],1);
 close();
 mark('Claimed starter tools and read P-04 note',w.gear.bag);
 if(site&&siteId!=='oak'){
  const begin=offset=>{first=w.tick+offset};
  playSite(siteId,{m,w,controller,begin,mark,steer,step,wait,action,press,tap,equip});
 }else oakRoute();
 if(site){
  assert(w.tick<first+ticks,'Result fell outside the recorded interval');
  wait(first+ticks-1-w.tick);
 }
 assert.equal(trace.length,ticks);
 writeFileSync(join(output,'trace.json'),JSON.stringify(trace));
 writeFileSync(join(output,'events.json'),JSON.stringify(events,null,2));
}
function oakRoute(){
 const oak=w.layout.items.find(p=>p.id==='camp-outskirts-v1-west-near-tree-1');
 assert(oak&&m.TREE_ART.has(oak.assetId),'oak');
 const contact=m.placementContact(oak,{x:oak.x-150,y:oak.y});
 const target={x:contact.x-54,y:contact.y+6};
 mark('Target oak',oak.id,m.placementBounds(oak),contact,target);
 const input=(direction,amount=1)=>{
  const theta=m.DIRECTION_ANGLES[direction];return {x:amount*Math.cos(theta),y:amount*Math.sin(theta)};
 };
 function move(direction,ticks,strength=1,fast=false){
  mark(fast?'Sprint':'Walk',direction,ticks);
  for(let i=0;i<ticks;i++){
   const before={...player};
   step(input(direction,strength),fast);
   const v=distance(before);
   assert(player.direction===direction&&player.moving&&player.sprinting===fast&&v>strength*4,
    [w.tick,xy(player),v,'blocked',direction,player.direction,player.sprinting,player.stamina].join(' '));
  }
 }
 walk({x:-1243,y:2140},7);
 step(input('down',.25));wait(100);
 mark('Begin');
 const routeStart=w.tick+1;
 if(!site)first=routeStart;
 wait(29);
 for(const d of ['down-right','right']){
  mark('Turn',d);step(input(d,.21));wait(13);
 }
 for(const d of ['right','up-right','up','up-left','left','down-left','down','down-right']){
  move(d,['right','up-right','left','down-left'].includes(d)?42:30,.805);
 }
 const aim={x:target.x-27,y:target.y},turnX=aim.x-(player.y-aim.y);
 function to(d,end){
  const n=w.tick;
  while(end()>3){step(input(d),true);assert(player.sprinting&&w.tick<n+110,'sprint '+d+' '+w.tick+' '+xy(player));}
  log('duration',d,w.tick-n);
 }
 mark('Sprint','right');
 to('right',()=>turnX-player.x);
 mark('Sprint','up-right');
 to('up-right',()=>player.y-aim.y);
 mark('Finish','right');
 while(distance(target)>4){assert(player.x<=target.x+4,xy(player));steer(target);}
 step();wait(24);mark('Stop',action().key);
 equip('woodenAxe');mark('Quick slot axe');
 if(site)first=w.tick+17; // Ten ticks before the held cut.
 wait(27);
 const hit=action();
 assert.equal(hit.target?.treeId,oak.id,'No target at '+xy(player)+' action '+hit.key);
 mark('Strike oak');press('cut');
 const drop=()=>w.loot.find(l=>l.sourceTreeId===oak.id&&l.kind==='pallets'&&l.amount>0);
 let prev;
 for(let i=0;!drop()&&i<540;i++){
  step();
  const hp=w.treeChops?.[oak.id]?.hp;
  if(hp!==prev){mark('Contact',hp,w.axeSwing?.cut);prev=hp}
 }
 controller.release();
 assert.equal(events.filter(s=>s.name==='Contact').length,8);
 const logs=drop();assert(logs,'No logs');
 mark('Drop',xy(logs),logs.amount);wait(55);
 mark('End',w.tick-routeStart+1);
 assert.equal(w.tick-routeStart+1,833);
 assert.equal(m.withinActionReach(w,logs),true);tap('pickup:'+logs.id);
 assert.equal(m.itemCount(w,'pallets'),4);
 mark('Collected',m.itemCount(w,'pallets'));
 if(crew)wait(30);
}
let first=Infinity;
if(mode==='route'){play();process.exit(0)}
const kit=await require('canvaskit-wasm')({locateFile:n=>join(dirname(require.resolve('canvaskit-wasm')),n)});
kit.setDecodeCacheLimitBytes(720*1024*1024);
const skia=m.JsiSkApi(kit),adapter=m.createSkiaAdapter(skia);
const data=skia.Data.fromBytes(readFileSync('public/fonts/barlow-condensed-black.ttf'));
const typeface=skia.Typeface.MakeFreeTypeFaceFromData(data);assert(typeface);data.dispose();
const font=skia.Font(typeface,18);
const redirects=Object.assign({},...readdirSync('server').filter(n=>n.endsWith('-redirects.json')).map(n=>JSON.parse(readFileSync(join('server',n)))));
const decoded=new Map(),keys=new Map();
const sources={...m.EDITOR_ENTRY_IMAGES,...m.playerMovementImagesForRole(w.survivorRole),...m.WORLD_GROUND_MATERIAL_SOURCES,...m.editorTerrainDetail(layout.terrainImage),...m.ROAD_PILOT_IMAGES,
 ...Object.fromEntries(m.OUTDOOR_SOURCE_TILES.map(t=>[t.key,t.image])),...m.requiredImages(layout.items.map(p=>p.assetId),layout.terrainImage,{animationFrames:false}),
 ...m.gameplayImageSources(w),...m.EDITOR_IMAGE_SOURCES,...m.FIELD_MOTION_IMAGES};
const images=new Proxy({}, {get(_,key){
 const url=sources[key];if(typeof url!=='string')return;
 const asset=redirects[url]||url;
 let image=decoded.get(asset);
 if(!image){
  const bytes=key==='fieldUpper'?upperBytes:readFileSync(join('public',asset));
  assert(!bytes.subarray(0,43).toString().startsWith('version https://git-lfs.github.com/'),'Hydrate Git LFS artwork '+asset);
  const data=skia.Data.fromBytes(bytes);
  try{image=skia.Image.MakeImageFromEncoded(data)}finally{data.dispose()}
  assert(image,'Decode '+asset); if(!/^homeGround|^world-ground:/.test(String(key))){let flat=image.makeNonTextureImage();image.dispose();image=flat;} decoded.set(asset,image);
 }
 keys.set(image,key);return image;
}});
const fullWidth=1600,fullHeight=900;
const [width,height,feet]=site?[478,256,182]:crew?[380,412,262]:[704,646,394];
const left=(fullWidth-width)/2,top=fullHeight*.53-feet;
const view={x:0,y:0,zoom:1,playing:true,fullZoom:false,follow:true,grid:false,collision:false,selected:null,ghost:null,placingSpawn:false};
const [cx,cy]=site?.center??[0,0];
const bounds=site?{x:cx-1250,y:cy-760,width:2500,height:1520,scale:1}:{x:-2200,y:1190,width:2490,height:1530,scale:1};
const streams=m.createTerrainArtStreams(async assets=>{Object.assign(sources,assets)},keys=>{for(const key of keys)delete sources[key]});
streams.camp.update(bounds,1);streams.rivers.update(bounds,1);await streams.settled();
const surface=skia.Surface.Make(width,height),canvas=surface.getCanvas();
const ctx=new adapter.SkiaContext(canvas,fullWidth,fullHeight,font);
ctx.requestCampArtwork=()=>{};ctx.requestRiverArtwork=()=>{};
// Cache static ground and rocks at their original world positions. All
// moving material, interactions, outlines, foliage and actors stay live.
const paint=skia.Paint();
const tiles=new Map();
function plate(key,bounds,render){
 if(tiles.has(key))return tiles.get(key);
 const {x,y,width,height}=bounds;
 const layer=skia.Surface.Make(width,height),back=layer.getCanvas();
 const painter=new adapter.SkiaContext(back,width,height,font,true);
 painter.requestCampArtwork=()=>{};painter.requestRiverArtwork=()=>{};
 back.clear(skia.Color('#00000000'));back.translate(-x,-y);
 render(painter);layer.flush();
 const result={art:layer.makeImageSnapshot(),dst:skia.XYWHRect(x,y,width,height),src:skia.XYWHRect(0,0,width,height)};
 painter.dispose();layer.dispose();tiles.set(key,result);return result;
}
function replay(plate){canvas.drawImageRectOptions(plate.art,plate.src,plate.dst,1,0,paint)}
if(mode!=='original'){
 const ground=site?{x:cx-780,y:cy-540,width:1560,height:1080,scale:1}:{x:-1736,y:1300,width:1580,height:1220,scale:1};
 const terrain=plate('terrain',ground,painter=>m.drawHomeTerrain(painter,images,w.layout.terrainImage,w.layout.terrainBorder,ground));
 ctx.drawTerrainTile=()=>{};
 ctx.requestCampArtwork=()=>{
  assert(player.x-width/2>ground.x&&player.x+width/2<ground.x+ground.width&&player.y-feet>ground.y&&player.y+height-feet<ground.y+ground.height);
  replay(terrain);
 };
 const rock=ctx.drawRockSurface.bind(ctx);
 ctx.drawRockSurface=(image,crop,b,material,loose)=>{
  const mat=canvas.getTotalMatrix().get();
  if(mat[0]!==1||mat[4]!==1||mat[1]!==0||mat[3]!==0)return rock(image,crop,b,material,loose);
  const clip={x:Math.floor(b.x-b.width*.1)-5,y:Math.floor(b.y)-5,width:Math.ceil(b.width*1.21)+10,height:Math.ceil(b.height*1.12)+10};
  const key=JSON.stringify([keys.get(image),crop,b,material,loose,ctx.filter,ctx.globalAlpha]);
  replay(plate(key,clip,c=>{
   c.filter=ctx.filter;c.globalAlpha=ctx.globalAlpha;
   c.drawRockSurface(image,crop,b,material,loose);
  }));
 };
}
const preview=process.env.TICKS?.split(',').map(Number)||(site?siteSamples:[825,849,865,901,941,971,1001,1035,1075,1119,1145,1181,1237,1281,1321,1341,1431,1593,1641]);
const record=mode==='record';
let count=0;
const raw=record?openSync(join(output,'harvest.rgba'),'w'):null;
capture=()=>{
 const sample=site?w.tick-first:w.tick;
 if(record&&(w.tick<first||w.tick-first>=ticks||(w.tick-first)%2))return;
 if(!record&&!preview.includes(sample))return;
 const t=performance.now();
 const camera=m.editorCamera(fullWidth,fullHeight,w,view,1);
 assert(Math.abs(camera.scale-1)<.0001);
 if(crew||site){
  assert(Math.abs(player.x-camera.x-left-width/2)<1&&Math.abs(player.y-camera.y-top-feet)<1,'Play camera left the actor at tick '+w.tick);
 }
 ctx.save();ctx.translate(-left,-top);ctx.riverTime=w.tick/60;
 m.drawWorldEditor(ctx,{},images,w,view);
 ctx.restore();surface.flush();
 const shot=surface.makeImageSnapshot();
 const elapsed=performance.now()-t;
 if(preview.includes(sample))writeFileSync(join(output,'sample-'+sample+'.png'),shot.encodeToBytes());
 if(record){
  const pix=shot.readPixels();
  assert.equal(pix.byteLength,width*height*4);const buf=Buffer.from(pix.buffer,pix.byteOffset,pix.byteLength);
  for(let n=0;n<buf.length;){const v=writeSync(raw,buf,n,buf.length-n);assert(v>0);n+=v}
  if(count%30===0)log('recorded frames',count,'tick',w.tick,'frame ms',Math.round(elapsed));
 }
 shot.dispose();count++;
 if(preview.includes(sample)){
  log('capture',w.tick,xy(player),'cache MB',Math.round(kit.getDecodeCacheUsedBytes()/1e6),'time ms',Math.round(elapsed),'visible',decoded.size,'images');
 }
};
play();
if(record){closeSync(raw);assert.equal(count,ticks/2)}log('captured',count);
if(crew||site)writeFileSync(join(output,'capture.json'),JSON.stringify({width:fullWidth,height:fullHeight,zoom:1,crop:[left,top,width,height],first,ticks,frames:count,...(site?{site:siteId,role}:{})}));
paint.dispose();for(const plate of tiles.values())plate.art.dispose();ctx.dispose();surface.dispose();font.dispose();typeface.dispose();streams.dispose();adapter.disposeLighting();
for(const image of decoded.values())image.dispose();
