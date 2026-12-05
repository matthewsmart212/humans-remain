// Physical pose/clock regression. Pass a directory to inspect real shared-Skia frames.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {build} from 'esbuild';
const dir=mkdtempSync(join(tmpdir(),'yard-gantry-test-'));
const require=createRequire(import.meta.url);
try{
 const file=join(dir,'game.cjs');
 await build({stdin:{resolveDir:process.cwd(),contents:[
  'export * from "./src/robot-yard-gantry-operations";',
  'export * from "./src/robot-yard-rail-operations";',
  'export * from "./src/robot-yard-fabrication-cycle";',
  'export * from "./src/robot-yard-fixtures";',
  'export * from "./src/depot-space";',
  'export * from "./src/skia-adapter";',
  'export {JsiSkApi} from "@shopify/react-native-skia/lib/module/skia/web/JsiSkia";',
 ].join('\n')},bundle:true,platform:'node',format:'cjs',outfile:file,logLevel:'error'});
 const g=require(file);
 const p=t=>g.yardGantryPoseAt(t);
 assert.deepEqual(p(0),p(58),'Operations repeat with the train clock');
 assert.deepEqual(p(40),p(-18),'Negative clocks are normalized');
 assert.deepEqual(g.yardGantryPoseAt(0,true),g.yardGantryPoseAt(40,true),'Reduced motion shows a parked hoist');
 const load=p(3.15),lift=p(4.75),transfer=p(7.25),set=p(9.75);
 assert(lift.freight.y<load.freight.y-35*g.yardUnit,'Separate freight visibly rises off cradle');
 assert(transfer.freight.x>lift.freight.x+14*g.yardUnit,'Suspended freight follows traverse');
 assert(set.freight.y>transfer.freight.y+29*g.yardUnit,'Freight lowers onto the flatbed');
 assert.deepEqual(set.freight,g.yardRailOperationAt(9.75).cargoAnchor);
 for(const t of [13,16,22,28.9,29,31]){
  const rail=g.yardRailOperationAt(t),pose=p(t);
  assert.deepEqual(pose.freight,rail.cargoAnchor,'Departing wagon carries the same detached cargo');
  assert.equal(pose.freightDepth,rail.cargoDepth,'Cargo sorts from the rail wheel contact');
 }
 assert(p(34).freight.x>p(31).freight.x+12*g.yardUnit,'The stopped wagon discharges onto a visible outdoor receiving skid');
 assert(p(34).freight.y>p(31).freight.y+13*g.yardUnit,'Cargo moves down from the wagon rather than fading on it');
 assert(p(35).externalDischarge&&p(35).freightOpacity===1,'Outdoor cargo remains opaque until concealed by the casing');
 assert(!p(37.75).freight,'Cargo has entered the casing before the wagon returns');
 assert(p(38).freightClipX>p(38).freight.x+15.5*g.yardUnit,'Next cargo starts fully occluded behind shop mouth');
 for(const t of [38,39,40,42,44.9,46,49,52,54,57.999]){
  const upstream=g.factoryShiftAt(t);
  assert(upstream.cargo,'A replacement assembly progresses through the physical factory chain');
  assert.deepEqual(p(t).freight,{x:upstream.cargo.x,y:upstream.cargo.y},'The renderer holds only the authoritative assembly');
  assert.equal(p(t).freightDepth,upstream.cargo.depth);
 }
 assert.deepEqual(p(57.999).freight,p(58).freight,'The settled cradle and next crane shift meet at the exact anchor');
 for(let t=2.25;t<9.65;t+=.025){
  const pose=p(t);
  assert(Number.isFinite(pose.hook.y)&&pose.hook.y>pose.trolley.y,'The hanging grab never rises above the hoist');
  assert(Math.abs(pose.hook.x-pose.freight.x)<.00001,'Moving grab stays over its payload');
 }
 const fx=g.robotYardFixtures.find(f=>f.id==='overhead-gantry');
 const view={...fx.bounds,scale:1.5};
 assert(g.yardGantryDrawables({}, {}, view,4.8).length>=3);
 const rail=g.yardRailOperationAt(25);
 const outside={x:rail.cargoAnchor.x-35*g.yardUnit,y:rail.cargoAnchor.y-40*g.yardUnit,width:70*g.yardUnit,height:45*g.yardUnit};
 assert.equal(g.yardGantryDrawables({}, {},outside,25).length,1,'Along the approach, draw only the cargo');
 const dock=g.yardRailOperationAt(29).cargoAnchor;
 const outerView={x:dock.x-25*g.yardUnit,y:dock.y-30*g.yardUnit,width:100*g.yardUnit,height:100*g.yardUnit};
 assert.equal(g.yardGantryDrawables({}, {},outerView,34).length,3,'Dock view includes receiving machine and cargo during unloading');
 const out=process.argv[2];
 if(out){
  mkdirSync(out,{recursive:true});
  const kit=await require('canvaskit-wasm')({locateFile:name=>join(dirname(require.resolve('canvaskit-wasm')),name)});
  const skia=g.JsiSkApi(kit),adapter=g.createSkiaAdapter(skia);
  function read(asset){
   const data=skia.Data.fromBytes(readFileSync(join('public',asset)));
   try{return skia.Image.MakeImageFromEncoded(data)}finally{data.dispose()}
  }
  const image=read(fx.url),cargo=read(g.yardGantryImageSources['robot-yard:engine-bogie']);
  assert(image&&cargo);
  const railImages=Object.fromEntries(Object.entries(g.yardRailOperationSources).map(([key,url])=>[key,read(url)]));
  const hoistImages=Object.fromEntries(Object.entries(g.yardGantryImageSources).filter(([key])=>key.includes(':gantry-')).map(([key,url])=>[key,read(url)]));
  assert.equal(Object.values(hoistImages).filter(Boolean).length,4,'Four painted hoist parts decode in Skia');
  const machineImages={...railImages,...hoistImages,'robot-yard:gantry':image,'robot-yard:engine-bogie':cargo};
  for(const t of [0,3.6,4.75,6,8.5,9.75,12.5,14.5]){
   const scale=2/g.yardUnit,width=540,height=475,surface=skia.Surface.Make(width,height);
   const ctx=new adapter.SkiaContext(surface.getCanvas(),width,height,undefined);
   try{
    ctx.fillStyle='#aaa18e';ctx.fillRect(0,0,width,height);
    ctx.translate(30,35);ctx.scale(scale,scale);ctx.translate(-fx.bounds.x,-fx.bounds.y);
    const b=fx.bounds;
    g.drawYardGantryContacts(ctx,view,t);
    const draws=g.yardGantryDrawables(ctx,machineImages,view,t);
    draws.push({y:fx.depth,draw:()=>g.clipYardGantryStructure(ctx,b,()=>ctx.drawImage(image,b.x,b.y,b.width,b.height))});
    draws.sort((a,b)=>a.y-b.y).forEach(f=>f.draw());
    surface.flush();
    const shot=surface.makeImageSnapshot();
    try{writeFileSync(join(out,t+'.png'),shot.encodeToBytes())}finally{shot.dispose()}
   }finally{ctx.dispose();surface.dispose()}
  }
  for(const t of [30,32.8,34,35.6,36.8,39]){
   const scale=3/g.yardUnit,width=400,height=250,surface=skia.Surface.Make(width,height);
   const ctx=new adapter.SkiaContext(surface.getCanvas(),width,height,undefined);
   try{
    ctx.fillStyle='#aaa18e';ctx.fillRect(0,0,width,height);
    ctx.translate(120,52);ctx.scale(scale,scale);ctx.translate(-dock.x,-dock.y);
    const draws=g.yardRailOperationDrawables(ctx,railImages,outerView,t);
    draws.push(...g.yardGantryDrawables(ctx,machineImages,outerView,t));
    draws.sort((a,b)=>a.y-b.y).forEach(f=>f.draw());
    surface.flush();
    const shot=surface.makeImageSnapshot();
    try{writeFileSync(join(out,'outside-'+t+'.png'),shot.encodeToBytes())}finally{shot.dispose()}
   }finally{ctx.dispose();surface.dispose()}
  }
  [...Object.values(railImages),...Object.values(hoistImages)].forEach(i=>i.dispose());
  image.dispose();cargo.dispose();
 }
 console.log('Gantry transfer, rest position, wagon hand-off, outbound coverage and reload passed.');
}finally{rmSync(dir,{recursive:true,force:true})}
