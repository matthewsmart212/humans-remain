// Exercise the production native module lookup, decode queue and Picture
// recorder without an editor connection or the full authored terrain.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import os from 'node:os';
import path from 'node:path';
import {build} from 'esbuild';

const require=createRequire(import.meta.url);
const sdk=path.resolve('native/node_modules/@shopify/react-native-skia');
const nativeRequire=createRequire(path.join(sdk,'package.json'));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'native-creatures-'));
const file=path.join(tmp,'model.cjs');
const output=process.argv.find(a=>a.startsWith('--output='))?.slice(9)||'.qa/native-creatures';
const originalFetch=globalThis.fetch,originalRAF=globalThis.requestAnimationFrame;
const decoded=new Set(),requests=[],checks=[];
let renderer;
try{
 const aliases={
  '@shopify/react-native-skia':'export const Skia=globalThis.__creatureSkia;',
  'react-native':'export const PixelRatio={get:()=>2};',
  'expo-asset':`export const Asset={
    fromModule:uri=>({uri,localUri:uri,downloadAsync:async()=>{}}),
    fromURI:uri=>globalThis.__rejectRemote(uri)
  };`,
 };
 const modules=['world-layout','studio-play','play-spawns','gameplay-artwork','camp-predators',
  'predator-art','predator-motion','restoration-guardian','robot-yard-rooms','yardkeeper-sprites'];
 await build({stdin:{contents:modules.map(n=>"export * from './src/"+n+"';").join('\n')+
  "\nexport * from './native/game-renderer';\nexport {JsiSkApi} from "+JSON.stringify(path.join(sdk,'lib/module/skia/web/JsiSkia.js'))+';',
  resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:file,plugins:[{name:'native-platform',setup(b){
   b.onResolve({filter:/^(@shopify\/react-native-skia|react-native|expo-asset)$/},a=>({path:a.path,namespace:'test'}));
   b.onLoad({filter:/.*/,namespace:'test'},a=>({contents:aliases[a.path],loader:'js'}));
   b.onLoad({filter:/\.(webp|png|jpg|ttf)$/},a=>({contents:'module.exports='+JSON.stringify(a.path)+';',loader:'js'}));
  }}]});
 const kit=await nativeRequire('canvaskit-wasm')({locateFile:f=>path.join(path.dirname(nativeRequire.resolve('canvaskit-wasm')),f)});
 globalThis.__rejectRemote=uri=>{requests.push(uri);throw Error('Unbundled artwork '+uri)};
 globalThis.fetch=async uri=>globalThis.__rejectRemote(uri);
 globalThis.requestAnimationFrame=fn=>setImmediate(()=>fn(performance.now()));
 const api=require(file).JsiSkApi(kit);
 globalThis.__creatureSkia={...api,Data:{fromBytes:bytes=>api.Data.fromBytes(bytes),fromURI:async uri=>{
  assert(path.isAbsolute(uri)&&fs.existsSync(uri),'Expected packaged art: '+uri);
  decoded.add(uri);return api.Data.fromBytes(fs.readFileSync(uri));
 }},Surface:{Make:(w,h)=>api.Surface.Make(w,h),MakeOffscreen:(w,h)=>api.Surface.Make(w,h)}};
 delete require.cache[require.resolve(file)];
 const m=require(file),view={...m.PLAY_VIEW,follow:false,hideFoliage:true};
 renderer=await m.createNativeRenderer(view);
 fs.mkdirSync(output,{recursive:true});
 const sizes=[[390,844],[844,390]];
 const world=m.createCampPlaySession(m.emptyLayout(),undefined,'survival');
 Object.assign(world,{tick:600,animals:[],enemies:[],effects:[],loot:[],layout:m.emptyLayout(),yardResidents:[]});
 const hall=m.robotYardRooms.find(r=>r.id===m.RESTORATION_HALL_ID);
 // No placed objects, outdoor tile streaming or unrelated terrain to mask
 // missing pixels. The original Hall geometry is used for the guardian.
 world.scene={...hall,id:'creature-test',walkable:[[0,0],[3800,0],[3800,2200],[0,2200]],blockers:[],foreground:[],portals:[]};
 Object.assign(world.player,{x:1850,y:1150,direction:'right',equipped:null});
 function paint(width,height,name){
  const picture=renderer.draw(world,width,height),surface=api.Surface.Make(width,height);
  try{
   surface.getCanvas().drawPicture(picture);surface.flush();
   const shot=surface.makeImageSnapshot();
   try{
    if(name)fs.writeFileSync(path.join(output,name+'-'+width+'x'+height+'.png'),shot.encodeToBytes());
    return Buffer.from(shot.readPixels());
   }finally{shot.dispose()}
  }finally{surface.dispose();picture.dispose()}
 }
 function changed(a,b){
  let n=0;
  for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>45)n++;
  return n;
 }
 // Holding simulation time still isolates the selected atlas from sparks,
 // shadows and health bars. Check both page selection and a second pose.
 async function check(name,key,actor,advance){
  Object.assign(view,{x:actor.x,y:actor.y-(key==='predatorStride'?42:115)});
  const url=m.gameplayImageSources(world)[key];assert(url,name+' requested by gameplay');
  const fallback=sizes.map(([w,h])=>paint(w,h));
  await renderer.warmImages({[key]:url});
  assert(decoded.has(path.resolve('public'+url)),'Local module decoded for '+key);
  const initial=sizes.map(([w,h])=>paint(w,h,name));
  advance();
  for(const [i,[width,height]]of sizes.entries()){
   const atlasPixels=changed(fallback[i],initial[i]);
   const motionPixels=changed(initial[i],paint(width,height,name+'-next'));
   const minimum=name==='yardkeeper'?2000:100;
   assert(atlasPixels>minimum,name+' atlas must change the fallback at '+width+'x'+height);
   assert(motionPixels>minimum,name+' must animate at '+width+'x'+height);
   checks.push({name,key,width,height,atlasPixels,motionPixels});
  }
  renderer.releaseImages([key]);
 }
 for(const kind of ['wolf','boar']){
  world.animals=[];
  assert.equal(m.spawnPlayCreature(world,kind,1).spawned,1);
  const a=world.animals[0],p=a.predator;
  a.moving=true;Object.assign(p,{direction:'left',state:'pursue',stride:.18});
  const base=m.predatorView(kind,p.direction).key;
  const sources=m.spawnImages(kind);
  await renderer.warmImages({[base]:sources[base]});
  assert.equal(m.predatorExtraFrame(p,10,m.predatorAnimalFrame(world,a)),4);
  await check(kind,'predatorStride',a,()=>{
   p.stride=.68;assert.equal(m.predatorExtraFrame(p,10,m.predatorAnimalFrame(world,a)),6);
  });
  renderer.releaseImages([base]);
 }
 world.animals=[];world.scene=hall;
 // The player is on the west gallery, clear of the exit's outdoor
 // terrain prefetch radius. The camera stays with the guard.
 Object.assign(world.player,{x:770,y:485});
 world.patchQuest={...world.patchQuest,scannerLoaned:true,servoClaimed:false};
 m.prepareHallGuardian(world);
 const guard=world.enemies.find(e=>e.depot==='yardkeeper');assert(guard);
 Object.assign(guard.brute,{direction:'down',angle:Math.PI/2});
 assert.equal(m.yardkeeperRow(guard,10),0);
 await check('yardkeeper','depotYardkeeper',guard,()=>{
  Object.assign(guard.brute,{phase:'melee-windup',since:9.64});
  assert.equal(m.yardkeeperRow(guard,10),2);
 });
 // Let the native loader finish any automatically queued fallback art.
 for(let i=0;i<1000;i++){
  await new Promise(resolve=>setImmediate(resolve));
  const {active,queued,warming}=renderer.textureStats().artwork;
  if(!active&&!queued&&!warming)break;
  assert(i<999,'Native artwork queue did not settle');
 }
 assert.deepEqual(requests,[],'Rendering unexpectedly used a network fallback');
 const report={passed:true,renderer:'Production native Skia via CanvasKit',physicalIPhoneTested:false,networkRequests:requests.length,
  packagedArt:[...decoded].map(f=>path.relative('public',f)),checks};
 fs.writeFileSync(path.join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify(report));
}finally{
 renderer?.dispose();globalThis.fetch=originalFetch;globalThis.requestAnimationFrame=originalRAF;
 delete globalThis.__rejectRemote;delete globalThis.__creatureSkia;
 fs.rmSync(tmp,{recursive:true,force:true});
}
