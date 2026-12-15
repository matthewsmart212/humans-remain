// Optional browser proof from the game root. Requires hydrated art, Playwright
// Chromium (or CHROMIUM_PATH), and FFmpeg for record mode. No network or save.
// node scripts/crew-proof/stillwater/web.mjs record world.json .qa/lake hunter day
// node scripts/crew-proof/stillwater/web.mjs record world.json .qa/lake medic night
// node scripts/crew-proof/stillwater/web.mjs probe world.json .qa/lake engineer day
// node scripts/crew-proof/stillwater/web.mjs probe world.json .qa/lake survivor night
// node scripts/crew-proof/stillwater/compose.mjs world.json .qa/lake
// A final optional argument selects a baseline or replay for comparison.
import {createRequire} from 'node:module';
import {existsSync,mkdirSync,readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {spawn,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {dirname,join,resolve,sep} from 'node:path';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const [mode,file,out,role,light,variant='final']=process.argv.slice(2);
assert(file&&out&&['record','probe'].includes(mode)&&['hunter','medic','survivor','engineer'].includes(role)&&
 ['day','night'].includes(light)&&['final','baseline','replay'].includes(variant),
 'Expected record or probe, world JSON, output directory, role, day or night and optionally baseline or replay');
const require=createRequire(import.meta.url);
const {build}=require('esbuild'),{chromium}=require('playwright');
const output=resolve(out,[variant,role,light].join('-'));
const record=mode==='record',fps=20;
if(record)execFileSync('ffmpeg',['-version']);
else assert(!existsSync(join(output,'play.mp4')),'Use the replay suffix to probe an existing recording');
mkdirSync(output,{recursive:true});
const started=Date.now();
const log=(...msg)=>console.log(Math.round((Date.now()-started)/1000)+'s',...msg);
const modules=['studio-play','survival-engine','world-layout','field-art','field-pose','actor-ground-shadow','terrain-renderer','play-interaction',
 'player-gear','terrain-art-streams','world-master-plan','camp-lighting','world-assets',
 'world-ground','world-road-pilot','editor-image-sources','gameplay-artwork','expedition-inventory',
 'weather-model','placed-world-renderer','skia-adapter','worker-renderer','field-kit','quick-items','authored-world','imported-art',
 'player-presentation','fishing','fishing-renderer','fishing-site-geometry','fishing-site-art','fishing-catalog','outdoor-terrain','scene-travel','survival-cycle'];
modules.push('web-world-surface');
const contents=modules.map(id=>"export * from './src/"+id+"';").join('\n')+
  "\nexport {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';"+
  "\nexport {JsiSkSurface} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkSurface';";
const cfg=await build({stdin:{contents,resolveDir:process.cwd()},globalName:'api',write:false,bundle:true,platform:'browser',format:'iife',logLevel:'error',define:{'process.env.NODE_ENV':'"production"'}});
const world=readFileSync(file),worldHash=createHash('sha256').update(world).digest('hex');
const artHash=createHash('sha256').update(readFileSync('public/survival/field-motion/upper.webp'))
 .update(readFileSync('public/survival/field-motion/stride.webp')).digest('hex');
const bundleHash=createHash('sha256').update(cfg.outputFiles[0].contents).digest('hex');
const commit=execFileSync('git',['rev-parse','HEAD']).toString().trim();
const dirty=execFileSync('git',['status','--porcelain','--','src','public']).toString().trimEnd().split('\n').filter(Boolean);
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const stream=record?spawn('ffmpeg',['-v','error','-y','-xerror','-f','image2pipe','-framerate',String(fps),'-vcodec','png','-i','-',
 '-vf','scale=out_color_matrix=bt709','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-threads','2',
 '-c:v','libx264','-preset','veryfast','-crf','14','-pix_fmt','yuv420p','-movflags','+faststart',join(output,'play.mp4')],{stdio:['pipe','ignore','inherit']}):null;
const closed=stream&&once(stream,'close');
const redirects=Object.assign({},...readdirSync('server').filter(n=>n.endsWith('-redirects.json')).map(n=>JSON.parse(readFileSync(join('server',n)))));
try{
 // Serve only local files through intercepted requests. The page posts PNGs
 // to the same handler, which streams each movie frame straight to FFmpeg.
 const page=await browser.newPage({viewport:{width:1600,height:900},deviceScaleFactor:1});
 const errors=[];
 const bin=dirname(require.resolve('canvaskit-wasm'));
 page.on('console',msg=>log(msg.text().slice(0,255)));
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),path=decodeURI(url.pathname);

  if(url.hostname!=='dock.test')return route.abort();
  if(path==='/')return route.fulfill({contentType:'text/html',body:'<canvas width="652" height="430"></canvas><script src="/canvaskit.js"></script><script src="/game.js"></script>'});
  if(path==='/game.js')return route.fulfill({contentType:'text/javascript',body:Buffer.from(cfg.outputFiles[0].contents)});
  if(path==='/world')return route.fulfill({contentType:'application/json',body:world});
  if(path==='/canvaskit.js'||path==='/canvaskit.wasm')return route.fulfill({contentType:path.endsWith('wasm')?'application/wasm':'text/javascript',path:join(bin,path)});
  if(path==='/image'){
   const bytes=request.postDataBuffer(),tag=url.searchParams.get('tag');
   if(tag){assert(/^[a-z0-9-]+$/.test(tag));writeFileSync(join(output,tag+'.png'),bytes)}
   if(url.searchParams.get('frame')==='1'&&!stream.stdin.write(bytes))await once(stream.stdin,'drain');
   return route.fulfill({status:204});
  }
  const target=join(process.cwd(),'public',redirects[path]||path);
  assert(target.startsWith(resolve('public')+sep));
  if(!existsSync(target))return route.fulfill({status:404});
  return route.fulfill({path:target});
 });
 await page.goto('http://dock.test/',{timeout:60000});
 const report=await page.evaluate(async ({role,light,record,fps,worldHash,commit})=>{
  const m=window.api,kit=await window.CanvasKitInit({locateFile:n=>'/'+n}),saved=await (await fetch('/world')).json();
  const log=(...args)=>console.log(...args),assert=(ok,message='assertion')=>{if(!ok)throw new Error(message)};
  assert.equal=(actual,expected)=>assert(actual===expected,actual+' != '+expected);
  // Seed simulation choices only. Reach the authored dock with ordinary
  // movement and let the clock run at spawn to get the night comparison.
  let seed=50;
  Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  m.installImportedArt(saved.records);
  const layout=m.prepareAuthoredWorld(saved.layout);
  const pier=m.fishingPiers(layout)[0];assert(pier,'Authored Stillwater pier is missing');
  const dock=m.fishingPierPoint(pier,...m.FISHING_PIER_ENTRY);
  const w=m.createCampPlaySession(layout,undefined,'survival'),p=w.player;
  w.survivorRole=role;
  w.outdoorReady=new Set(m.OUTDOOR_TILES.map(tile=>tile.key));
  const tackle=m.fishingTackleTargets(w)[0];
  const controller=new m.FieldKitController(),travel=new m.SceneTravel(w,{pin(){},ready:()=>true});
  const xy=p=>[Math.round(p.x),Math.round(p.y)].join(',');
  const distance=a=>m.distance(p,a);
  const action=()=>controller.sample(w).action;
  const events=[],trace=[];
  function mark(name,...detail){
   const frame={name,tick:w.tick,seconds:m.timeOf(w),x:p.x,y:p.y,direction:p.direction,detail};
   events.push(frame);log(name,w.tick,xy(p),p.direction,...detail);
  }
  let previous;
  function step(input={x:0,y:0},sprint=false){
   previous=m.samplePlayer(w);
   m.stepCampPlaySession(w,input,sprint,controller.holdingAttack);travel.tick(m.STEP);
   assert(!travel.busy&&travel.current===w&&w.phase!=='over'&&p.hp>0);
  }
  function steer(point,sprint=false){
   const d=distance(point)||1;
   step({x:(point.x-p.x)/d,y:(point.y-p.y)/d},sprint);
  }
  function walk(target,radius=5,run=true){
   const started=w.tick;
   const route=m.pathTo(p,target,w,180000,19);
   log('route',xy(p),xy(target),route.length);
   assert(route.length||distance(target)<=80,'No route from '+xy(p)+' to '+xy(target));
   for(const point of [...route,target]){
    let last=Infinity,stuck=0;
    while(distance(target)>radius&&distance(point)>4){
     const d=distance(point);
     stuck=d>last-.2?stuck+1:0;
     assert(stuck<9&&w.tick-started<6000,'Blocked at '+xy(p)+' walking to '+xy(target));
     last=d;
     steer(point,run&&d>16);
    }
    if(distance(target)<=radius)break;
   }
   step();
  }
  function press(prefix){
   const a=action();
   assert(a.key.startsWith(prefix),xy(p)+' wanted '+prefix+', got '+a.key+' / '+a.description);
   assert(controller.press(w,a),a.description);
  }
  let origin=-1,seen=new Set();
  const elapsed=()=>w.tick-origin;
  async function frame(tag){
   const s=w.fishingSession,phase=s?.phase,pose=m.fieldPose(w);
   if(phase&&!seen.has(phase)){seen.add(phase);mark(phase,s.species,xy(s.target),s.fightBehavior)}
   if(tag)mark(tag,action().key);
   trace.push([elapsed(),p.x,p.y,p.direction,pose.hand,pose.stride.sprite.crop,phase,s?.fightBehavior,s?.tension,s?.distance,s?.holding]);
   await capture(tag);
  }
  async function wait(n,tag){
   for(let i=0;i<n;i++){step();await frame(i===n-1?tag:null)}
  }
  async function play(){
   mark('Fresh Survival',worldHash);
   if(light==='night')for(let i=0;i<10050;i++)step();
   walk(dock,8);
   mark('dock',action().key,m.cycleStatus(w));
   walk({x:tackle.x+24,y:tackle.y+30},4,false);
   origin=w.tick;
   assert(!w.gear.bag.fishingRod);
   await frame('01-box');await wait(14);
   press('fishing-tackle:');controller.release();
   assert.equal(w.fishing.bait,10);assert.equal(w.gear.bag.fishingRod,1);assert.equal(p.equipped,'fishingRod');
   await wait(4,'02-pickup');await wait(14,'03-equipped');
   const stand={x:-1912,y:6658};
   for(let i=0;i<32&&distance(stand)>4;i++){steer(stand);await frame()}
   assert(distance(stand)<=4);
   await wait(24,'04-stand');
   press('fishing:');
   await wait(9,'05-wind');await wait(51,'06-aim');controller.release();
   assert.equal(w.fishingSession.phase,'casting');
   await wait(10,'07-throw');await wait(12,'08-arc');await wait(19,'09-splash');await wait(22,'10-settle');
   const until=async phase=>{for(let i=0;i<400&&w.fishingSession?.phase!==phase;i++)await wait(1);assert.equal(w.fishingSession?.phase,phase)};
   await until('nibble');await wait(12,'11-nibble');
   await until('bite');await wait(15,'12-bite');
   press('fishing:');controller.release();assert.equal(w.fishingSession.phase,'reeling');
   // Use the actual hold and release controls. Ease when the line
   // tightens or the fish turns, and pull again once tension falls.
   let moves=new Set(),pulls=0;
   for(let i=0;i<2000&&w.fishingSession?.phase==='reeling';i++){
    const s=w.fishingSession,ease=s.fightBehavior==='warning'||s.fightBehavior==='surge'||s.tension>.68;
    if(s.holding&&ease)controller.release();
    else if(!s.holding&&!ease&&s.tension<.60){press('fishing:');pulls++}
    let tag;
    if(i===16)tag='13-reel';
    if(!moves.has(s.fightBehavior)&&(m.timeOf(w)-s.behaviorSince)>.37){
     moves.add(s.fightBehavior);
     if(s.fightBehavior==='warning')tag='14-warning';
     if(s.fightBehavior==='surge')tag='15-surge';
    }
    if(!moves.has('near')&&s.distance/s.initialDistance<.15){tag='16-near';moves.add('near')}
    await wait(1,tag);
   }
   controller.release();assert.equal(w.fishingSession?.phase,'landing');
   await wait(9,'17-land');await wait(14,'17-draw');await wait(27,'18-air');await wait(14,'18-hoist');
   for(let i=0;i<120&&w.fishingSession;i++)await wait(1);
   assert.equal(w.fishing.kept,1);assert.equal(w.fishing.bait,9);
   const receipt=m.fishingCatchReceipt(w);
   assert(receipt);
   mark('Caught',receipt.catch.name,receipt.catch.kg,receipt.rewardLabel,pulls,w.fishing);
   await wait(6,'19-catch');await wait(27,'20-bagged');

   return {worldHash,role,light,clock:m.cycleStatus(w),commit,first:origin,ticks:elapsed(),receipt,events,trace,count};
  }
  const skia=m.JsiSkApi(kit),adapter=m.createSkiaAdapter(skia);
  const bytes=async path=>{
   const response=await fetch(path);
   assert(response.ok,'Missing local artwork '+path);
   return skia.Data.fromBytes(new Uint8Array(await response.arrayBuffer()));
  };
  const data=await bytes('/fonts/barlow-condensed-black.ttf');
  const typeface=skia.Typeface.MakeFreeTypeFaceFromData(data);assert(typeface);data.dispose();
  const font=skia.Font(typeface,18);
  const sources={...m.EDITOR_ENTRY_IMAGES,...m.playerMovementImagesForRole(w.survivorRole),...m.WORLD_GROUND_MATERIAL_SOURCES,...m.editorTerrainDetail(layout.terrainImage),...m.ROAD_PILOT_IMAGES,
   ...Object.fromEntries(m.OUTDOOR_SOURCE_TILES.map(t=>[t.key,t.image])),...m.requiredImages(layout.items.map(p=>p.assetId),layout.terrainImage,{animationFrames:false}),
   ...m.gameplayImageSources(w),...m.EDITOR_IMAGE_SOURCES,...m.FIELD_MOTION_IMAGES};

  // Crop the WebGL backing surface, preserving the game's regular
  // follow camera at one world unit per CSS pixel.
  const fullWidth=1600,fullHeight=900;
  const width=652,height=430,feet=246,actorX=462;
  const left=fullWidth/2-actorX,top=fullHeight*.53-feet;
  const view={x:0,y:0,zoom:1,playing:true,fullZoom:false,follow:true,grid:false,collision:false,selected:null,ghost:null,placingSpawn:false};
  const bounds={x:-2800,y:6020,width:1880,height:1230,scale:1};
  const streams=m.createTerrainArtStreams(async assets=>{Object.assign(sources,assets)},keys=>{for(const key of keys)delete sources[key]});
  streams.camp.update(bounds,1);streams.rivers.update(bounds,1);await streams.settled();

  const canvas=document.querySelector('canvas'),host=m.createWebWorldSurface(kit,canvas),raw=host.ensure();
  assert(raw&&host.stats().backend==='webgl','No WebGL');
  assert.equal(canvas.width,width);assert.equal(canvas.height,height);
  const surface=new m.JsiSkSurface(kit,raw);
  const ctx=new adapter.SkiaContext(surface.getCanvas(),fullWidth,fullHeight,font);
  ctx.pixelRatio=1;ctx.requestCampArtwork=()=>{};ctx.requestRiverArtwork=()=>{};
  const decoded=new Map(),needed=new Set();
  const images=new Proxy({}, {get(_,key){const path=sources[key];if(typeof path!=='string')return;
  if(!decoded.has(path))needed.add(path);return decoded.get(path)}});
  async function warm(){
   const paths=[...needed];needed.clear();
   for(const path of paths){
    const data=await bytes(path),image=skia.Image.MakeImageFromEncoded(data);assert(image,'Missing art '+path);data.dispose();decoded.set(path,image);
   }
  }
  Object.values(m.FIELD_MOTION_IMAGES).forEach(path=>needed.add(path));
  await warm();
  let count=0;
  async function capture(tag){
   const movie=record&&elapsed()%(60/fps)===0;
   if(!tag&&!movie)return;
   const t=performance.now();
   const shown=m.presentPlayer(w,previous,.5),camera=m.editorCamera(fullWidth,fullHeight,shown,view,1);
   assert(Math.abs(camera.scale-1)<.0001);
   assert(Math.abs(shown.player.x-camera.x-left-actorX)<1&&Math.abs(shown.player.y-camera.y-top-feet)<1);
   Object.assign(sources,m.gameplayImageSources(w));
   let tries=0;
   do {
    if(needed.size)await warm();
    ctx.save();ctx.translate(-left,-top);ctx.riverTime=w.tick/60;
    m.drawWorldEditor(ctx,{},images,shown,view);ctx.restore();
    assert(++tries<=8,'Preload did not converge');
   }while(needed.size);
   surface.flush();
   const image=await new Promise(r=>canvas.toBlob(r,'image/png'));
   assert(image.size>20000,'Blank frame '+image.size);
   const response=await fetch('/image?tag='+(tag||'')+'&frame='+Number(movie),{method:'POST',body:image});assert(response.ok);
   if(movie)count++;
   if(tag||count%60===0)log('render',tag??'reel',count,'ms',Math.round(performance.now()-t),'images',decoded.size);
  }
  return await play();
 },{role,light,record,fps,worldHash,commit});
 assert.deepEqual(errors,[]);
 if(stream){stream.stdin.end();const [code]=await closed;assert.equal(code,0);assert.equal(report.count,Math.floor(report.ticks/(60/fps))+1)}
 assert.equal(report.clock.night,light==='night');
 writeFileSync(join(output,'play.json'),JSON.stringify({...report,bundleHash,artHash,dirty}));
 log('DONE',report.count,report.receipt.rewardLabel);
}finally{
 if(stream&&!stream.stdin.writableEnded)stream.stdin.end();
 await browser.close();
}
