import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';

const require=createRequire(import.meta.url);
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'camp-life-'));
try{
 for(const install of ['node_modules','native/node_modules']){
  const sdk=path.resolve(install,'@shopify/react-native-skia');
  const modules=['skia-adapter','authored-world','imported-art','studio-play','camp-restoration','camp-lanterns',
   'placed-world-renderer','world-layout','world-assets','camp-life','camp-furnace','camp-lighting'];
  const file=path.join(temp,install==='node_modules'?'web.cjs':'native.cjs');
  await build({stdin:{contents:modules.map(m=>"export * from './src/"+m+"';").join('\n')+`export {JsiSkApi} from '${sdk}/lib/module/skia/web/JsiSkia.js';`,resolveDir:process.cwd()},
   platform:'node',format:'cjs',bundle:true,outfile:file});
  const m=require(file),saved=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json'));
  const local=createRequire(path.join(sdk,'package.json'));
  const kit=await local('canvaskit-wasm')({locateFile:f=>path.join(path.dirname(local.resolve('canvaskit-wasm')),f)});
  const skia=m.JsiSkApi(kit),adapter=m.createSkiaAdapter(skia),font=skia.Font(undefined,14);
  const surface=skia.Surface.Make(480,480);
  function pixels(){
   surface.flush();
   const shot=surface.makeImageSnapshot();
   try{return Buffer.from(shot.readPixels())}finally{shot.dispose()}
  }
  m.installImportedArt(saved.records);
  const layout=m.prepareAuthoredWorld(saved.layout),w=m.createCampPlaySession(layout,undefined,'survival');
  w.weather={reducedMotion:false,rain:0};w.nightAmount=0;
  const buildings=Object.fromEntries(m.campBuildingPlacements(layout).map(({id,placement})=>[id,placement]));
  const view={x:-1000,y:-1000,width:5000,height:5000,scale:1};
  const images=new Proxy({},{get:()=>({})});
  // Strip off pre-existing paintings. Changes between frames can only come
  // from the new effects. Record cloth pins separately from the light passes.
  function frame(id,tick){
   const ctx=new adapter.SkiaContext(surface.getCanvas(),480,480,font);
   ctx.clearRect(0,0,480,480);ctx.save();
   const pins=[];
   ctx.drawImage=()=>{};
   ctx.drawTexturedMesh=(_,mesh)=>pins.push(structuredClone(mesh.positions));
   const p=buildings[id],b=m.placementBounds(p);
   const scale=296/Math.max(b.width,b.height);
   ctx.translate(72,110);ctx.scale(scale,scale);ctx.translate(-b.x,-b.y);
   const one={...w,tick,layout:{...layout,items:[p]}};
   for(const part of m.placedDrawables(ctx,images,one,true,view).sort(m.compareWorldDrawables))part.draw();
   ctx.restore();ctx.dispose();
   const data=pixels();
   return {mesh:pins[0],hash:data.some(x=>x)?createHash('sha256').update(data).digest('hex'):null};
  }
  assert.equal(m.withLanterns(w,[]).length,0);
  for(const id of m.CAMP_BUILDING_IDS)assert.deepEqual(frame(id,30),frame(id,120),id+' ruin stays still');
  Object.assign(w.progression,{campLevel:4,hqHp:240,hqMax:240,restoredBuildings:[...m.CAMP_BUILDING_IDS],furnaceRestored:true,buildingHp:{}});
  assert.equal(frame('furnace',30).hash,null);
  Object.assign(m.furnaceState(w,buildings.furnace.id),{fuel:60,queue:[{id:1,recipe:'iron',remaining:60}]});
  w.camp.hearth.fuel=0;assert.deepEqual(frame('fire',30),frame('fire',120),'Cold pit retains only its contact shadow');w.camp.hearth.fuel=120;
  const lights=m.withLanterns(w,m.campLights(w));
  assert(lights.length>10&&lights.length<=m.MAX_NIGHT_LIGHTS);
  const state=JSON.stringify([w.progression,w.ironworks,w.camp,buildings]);
  for(const id of m.CAMP_BUILDING_IDS){
   const start=frame(id,28),later=frame(id,136);
   assert(start.hash&&start.hash!==later.hash,id+' moves');
   if(['headquarters','bunker','treatment','workshop'].includes(id)){
    assert.notDeepEqual(start.mesh,later.mesh,id+' cloth moves');
    assert.deepEqual(start.mesh.slice(0,14),later.mesh.slice(0,14),id+' top stays pinned');
   }
   w.weather.reducedMotion=true;
   assert.deepEqual(frame(id,28),frame(id,136),id+' reduced motion');
   w.weather.reducedMotion=false;
  }
  assert.equal(JSON.stringify([w.progression,w.ironworks,w.camp,buildings]),state);
  w.tick+=792;assert.deepEqual(m.withLanterns(w,m.campLights(w)),lights,'Stable night field');
  w.progression.buildingHp.workshop=0;
  assert.equal(m.withLanterns(w,m.campLights(w)).length,lights.length-2);
  assert.equal(frame('workshop',10).hash,null);
  w.weather.rain=1;assert.equal(frame('garden',28).hash,null);
  w.weather.rain=0;w.nightAmount=1;assert.equal(frame('garden',28).hash,null);
  const ctx=new adapter.SkiaContext(surface.getCanvas(),480,480,font);ctx.clearRect(0,0,480,480);ctx.scale(.15,.15);
  const empty=()=>!pixels().some(x=>x);
  m.drawCampFireflies(ctx,w,{...view,x:8000});assert(empty());
  m.drawCampFireflies(ctx,w,view);assert(!empty());ctx.clearRect(0,0,4000,4000);
  w.scene={id:'indoor'};assert.deepEqual(m.withLanterns(w,[]),[]);
  m.drawCampLeaves(ctx,w,view);m.drawCampFireflies(ctx,w,view);assert(empty());
  delete w.scene;w.weather.reducedMotion=true;
  m.drawCampLeaves(ctx,w,view);m.drawCampFireflies(ctx,w,view);assert(empty());
  ctx.dispose();surface.dispose();font.dispose();adapter.disposeLighting();
  console.log(install,'PASS: nine repaired/ruined facilities, cloth anchors, fuel, damage, stable night lights, weather, interiors and reduced motion');
 }
}finally{fs.rmSync(temp,{recursive:true,force:true})}
