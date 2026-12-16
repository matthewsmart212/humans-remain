// Record a repeatable camp sandbox encounter using the ordinary game camera.
// Crop the 1600 x 900 render at 1x. The simulation advances at 60 Hz and
// every second frame goes to ffmpeg. No save or map writes.
import {createRequire} from 'node:module';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawn as command} from 'node:child_process';
import {once} from 'node:events';
import {build} from 'esbuild';
import assert from 'node:assert/strict';

const require=createRequire(import.meta.url);
const world=process.argv[2]||'.qa/published.json';
const target=process.argv[3]||'docs/qa/creature-motion/media/camp.mp4';
const seconds=process.argv[4]===undefined?704/60:Number(process.argv[4]);
assert(seconds>0&&seconds<=704/60);
const modules=['studio-play','play-spawns','studio-combat','survival-engine','authored-world','imported-art',
 'outdoor-terrain','world-layout','field-art','terrain-renderer','terrain-art-streams','world-assets',
 'world-ground','world-road-pilot','editor-image-sources','gameplay-artwork','placed-world-renderer','skia-adapter'];
const tmp=mkdtempSync(join(tmpdir(),'hr-creature-camp-'));
const file=join(tmp,'camp.cjs');
let m;
try{
await build({stdin:{contents:modules.map(id=>"export * from './src/"+id+"';").join('\n')+
  "\nexport {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';",resolveDir:process.cwd()},bundle:true,outfile:file,platform:'node',format:'cjs',logLevel:'error'});
 m=require(file);
}finally{rmSync(tmp,{recursive:true,force:true})}
const saved=JSON.parse(readFileSync(world));
let seed=50;
Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
m.installImportedArt(saved.records);
const layout=m.prepareAuthoredWorld(saved.layout);
const w=m.createCampPlaySession(layout),player=w.player;
w.survivorRole='hunter';
w.outdoorReady=new Set(m.OUTDOOR_TILES.map(tile=>tile.key));

const spawn=kind=>{
 const result=m.spawnPlayCreature(w,kind,1);
 assert.equal(result.spawned,1,result.message);
};
w.animals=[];w.enemies=[];w.loot=[];
player.direction='right';spawn('doe');spawn('chicken');spawn('rabbit');
const cx=player.x,cy=player.y;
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
 ...m.gameplayImageSources(w),...m.spawnImages("all-robots"),...m.EDITOR_IMAGE_SOURCES,...m.FIELD_MOTION_IMAGES};
const images=new Proxy({}, {get(_,key){
 const url=sources[key];if(typeof url!=='string')return;
 const asset=redirects[url]||url;
 let image=decoded.get(asset);
 if(!image){
  const bytes=readFileSync(join('public',asset));
  assert(!bytes.subarray(0,43).toString().startsWith('version https://git-lfs.github.com/'),'Hydrate Git LFS artwork '+asset);
  const data=skia.Data.fromBytes(bytes);
  try{image=skia.Image.MakeImageFromEncoded(data)}finally{data.dispose()}
  assert(image,'Decode '+asset); if(!/^homeGround|^world-ground:/.test(String(key))){let flat=image.makeNonTextureImage();image.dispose();image=flat;} decoded.set(asset,image);
 }
 keys.set(image,key);return image;
}});
const fullWidth=1600,fullHeight=900;

const width=848,height=478,feet=289;
const left=(fullWidth-width)/2,top=fullHeight*.53-feet;
const view={x:0,y:0,zoom:1,playing:true,fullZoom:false,follow:true,grid:false,collision:false,selected:null,ghost:null,placingSpawn:false};
const bounds={x:cx-1240,y:cy-1100,width:2520,height:2110,scale:1};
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
{
 const ground={x:cx-1030,y:cy-870,width:2060,height:1740,scale:1};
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

const rec=command('ffmpeg',['-loglevel','error','-y','-f','rawvideo','-pixel_format','rgba','-video_size',width+'x'+height,
 '-framerate','30','-i','-','-c:v','libx264','-threads','2','-preset','fast','-crf','16','-pix_fmt','yuv420p',
 '-movflags','+faststart',target],{stdio:['pipe','ignore','inherit']});
const done=once(rec,'close');
for(let i=0;i<Math.round(seconds*60);i++){
 if(i===111){player.direction='right';spawn('wolf')}
 if(i===250){m.clearPlaySpawns(w);player.direction='left';spawn('scrap-walker')}
 if(i===380){m.clearPlaySpawns(w);player.direction='right';spawn('skitter')}
 if(i===490){m.clearPlaySpawns(w);player.direction='left';spawn('scrap-hound')}
 const input=i<54?{x:1,y:0}:i<97?{x:-1,y:0}:i>=253&&i<265?{x:-1,y:0}:{x:0,y:0};
 if(i===179)m.dodgePlayer(w,{x:0,y:-1});
 if(i===328)m.dodgePlayer(w,{x:0,y:1});
 if(i===555)m.dodgePlayer(w,{x:0,y:-1});
 m.stepCampPlaySession(w,input,false,i>=180&&i<240||i>=297&&i<375);
 if(i%2)continue;
 const camera=m.editorCamera(fullWidth,fullHeight,w,view,1);
 assert(Math.abs(camera.scale-1)<.0001);
 ctx.save();ctx.translate(-left,-top);ctx.riverTime=w.tick/60;
 m.drawWorldEditor(ctx,{},images,w,view);
 ctx.restore();surface.flush();const shot=surface.makeImageSnapshot();
 const pixels=Buffer.from(shot.readPixels());
 shot.dispose();ctx.dispose();
 if(!rec.stdin.write(pixels))await once(rec.stdin,'drain');
}
rec.stdin.end();
assert.equal((await done)[0],0);
for(const image of decoded.values())image.dispose();
for(const p of tiles.values())p.art.dispose();
paint.dispose();adapter.disposeLighting();font.dispose();typeface.dispose();surface.dispose();
console.log('Recorded camp encounters',target);
