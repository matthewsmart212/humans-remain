import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {build} from 'esbuild';
import sharp from 'sharp';

const require=createRequire(import.meta.url),temporary=mkdtempSync(join(tmpdir(),'depot-shaft-'));
const args=process.argv.slice(2).filter(arg=>arg!=='--film');
const output=resolve(args[0]||'.qa/depot-shaft');mkdirSync(output,{recursive:true});
let adapter,font,typeface;
const decoded=[];
try{
 const file=join(temporary,'shaft.cjs');
 await build({stdin:{contents:['depot-shaft','depot-shaft-renderer','depot-shaft-water','scene-terrain','scene-collision','survival-engine','world-layout','player-map','skia-adapter'].map(id=>`export * from './src/${id}';`).join('\n')+"\nexport {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';",resolveDir:process.cwd()},bundle:true,outfile:file,platform:'node',format:'cjs',logLevel:'error'});
 const game=require(file),scene=game.DEPOT_SHAFT_SCENE;
 const centre=portal=>portal.area.reduce((p,[x,y])=>({x:p.x+x/portal.area.length,y:p.y+y/portal.area.length}),{x:0,y:0});
 const start=centre(scene.portals[0]),end=centre(scene.portals[1]);
 const length=Math.hypot(end.x-start.x,end.y-start.y),original=Math.hypot(1410-155,257-885);
 assert(length/original>3&&length/original<3.3,'Shaft is approximately three times the original walking distance');
 for(let step=0;step<=600;step++){
  const t=step/600,x=start.x+(end.x-start.x)*t,y=start.y+(end.y-start.y)*t;
  assert(!game.sceneBlocked(scene,x,y,19),`Continuous walkable shaft at progress ${t}`);
 }
 for(const spawn of Object.values(scene.spawns))assert(!game.sceneBlocked(scene,spawn.x,spawn.y,19),'Both spawn landings are walkable');
 for(const drain of game.DEPOT_SHAFT_DRAINS)for(const time of [0,.2,1,10,30]){
  assert.deepEqual(game.depotShaftJetPoint(drain,0,time,1),drain.mouth,'Every jet remains attached to its surveyed pipe lip');
  const impact=game.depotShaftJetPoint(drain,1,time,1);
  assert(Math.hypot(impact.x-drain.impact.x,impact.y-drain.impact.y)<.01,'The jet lands in its painted impact pool');
 }
 assert.equal(new Set(game.DEPOT_SHAFT_BEATS.map(beat=>beat.label)).size,8,'Wall maintenance markers distinguish every repeated bay');
 const kit=await require('canvaskit-wasm')({locateFile:name=>join(dirname(require.resolve('canvaskit-wasm')),name)}),skia=game.JsiSkApi(kit);
 adapter=game.createSkiaAdapter(skia);
 const fontData=skia.Data.fromBytes(readFileSync('public/fonts/barlow-condensed-black.ttf'));
 try{typeface=skia.Typeface.MakeFreeTypeFaceFromData(fontData);assert(typeface,'The shipped sign lettering face decodes')}finally{fontData.dispose()}
 font=skia.Font(typeface,18);
 const images={};
 for(const [key,url] of Object.entries({[scene.terrain.key]:scene.terrain.url,...scene.images})){
  const data=skia.Data.fromBytes(readFileSync(join('public',url)));
  try{images[key]=skia.Image.MakeImageFromEncoded(data);assert(images[key],url);decoded.push(images[key])}finally{data.dispose()}
 }
 const world=game.createWorld(game.emptyLayout());world.scene=scene;world.tick=120;world.gateMotions={};
 const map=game.playerMapScene(world);
 assert.equal(map.images.length,scene.terrain.tiles.length);
 assert(map.images.every(item=>item.crop&&item.width===item.crop[2]&&item.height===item.crop[3]),'Map sections keep the same crop and scale as the floor');
 const waterCosts=[];
 const capture=(name,view,tick,reduced=false,scale=1)=>{
  world.tick=tick;world.weather={...world.weather,reducedMotion:reduced};
  const width=Math.round(view.width*scale),height=Math.round(view.height*scale),surface=skia.Surface.Make(width,height);
  const ctx=new adapter.SkiaContext(surface.getCanvas(),width,height,font);
  try{
   ctx.fillStyle=scene.background;ctx.fillRect(0,0,width,height);ctx.scale(scale,scale);ctx.translate(-view.x,-view.y);
   game.drawSceneTerrain(ctx,images,scene,view);
   const before=performance.now();game.drawDepotShaftLife(ctx,world,images,view);waterCosts.push(performance.now()-before);
   surface.flush();const image=surface.makeImageSnapshot();
   try{const bytes=Buffer.from(image.encodeToBytes());writeFileSync(join(output,name+'.png'),bytes);return bytes}finally{image.dispose()}
  }finally{ctx.dispose();surface.dispose()}
 };
 const view={x:600,y:1500,width:1000,height:650};
 const first=capture('water-first',view,120),next=capture('water-next',view,160);
 assert(!first.equals(next),'Water and lamp visuals change with time');
 assert(capture('reduced-first',view,120,true).equals(capture('reduced-next',view,160,true)),'Reduced motion keeps the tunnel steady');
 capture('west-stairs',{x:0,y:1710,width:1000,height:650},120);
 capture('east-ladder',{x:3236,y:0,width:1000,height:650},120);
 const phone={x:330,y:1510,width:480,height:864},phoneScale=590/480;
 const phoneFirst=capture('phone-water-first',phone,120,false,phoneScale),phoneNext=capture('phone-water-next',phone,145,false,phoneScale);
 const difference=async(area)=>{
  const [a,b]=await Promise.all([sharp(phoneFirst).extract(area).ensureAlpha().raw().toBuffer(),sharp(phoneNext).extract(area).ensureAlpha().raw().toBuffer()]);
  let changed=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>35)changed++;
  return changed;
 };
 const focusDrain=game.DEPOT_SHAFT_DRAINS[1],worldY=game.DEPOT_SHAFT_SECTIONS[0].y;
 const streamPixels=await difference({left:Math.floor((focusDrain.mouth.x-phone.x)*phoneScale)-10,top:Math.floor((focusDrain.mouth.y+worldY-phone.y)*phoneScale),width:25,height:57});
 const splashPixels=await difference({left:Math.floor((focusDrain.impact.x-phone.x)*phoneScale)-27,top:Math.floor((focusDrain.impact.y+worldY-phone.y)*phoneScale)-10,width:62,height:32});
 assert(streamPixels>45,'Falling water visibly moves at phone scale');
 assert(splashPixels>45,'Impact spray and rings visibly move at phone scale');
 if(process.argv.includes('--film')){
  mkdirSync(join(output,'frames'),{recursive:true});
  for(let i=0;i<36;i++)capture('frames/water-'+String(i).padStart(3,'0'),phone,120+i*60/18,false,phoneScale);
 }
 const sorted=waterCosts.slice(3).sort((a,b)=>a-b);
 const report={lengthRatio:length/original,walkingSamples:601,sections:map.images.length,streamPixels,splashPixels,waterOverlayMedianMs:sorted[Math.floor(sorted.length*.5)],waterOverlayP95Ms:sorted[Math.floor(sorted.length*.95)],renderer:'Shared production Skia adapter / software CanvasKit'};
 writeFileSync(join(output,'checks.json'),JSON.stringify(report,null,2)+'\n');
 console.log('PASS depot shaft: continuous 3× floor, mapped crops, moving water/lights, reduced motion; captures in '+output);
}finally{
 for(const image of decoded)image.dispose();font?.dispose();typeface?.dispose();adapter?.disposeLighting();rmSync(temporary,{recursive:true,force:true});
}
