// The charging route uses actual registered Skia materials at walking scale.
// Pass an output directory for the four comparison frames.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {build} from 'esbuild';
const dir=mkdtempSync(join(tmpdir(),'yard-ore-conveyor-'));
const require=createRequire(import.meta.url);
try{
 const file=join(dir,'game.cjs');
 await build({stdin:{resolveDir:process.cwd(),contents:[
  'robot-yard-ore-conveyor','robot-yard-works-cycle','robot-yard-mine-lift',
  'robot-yard-reference','depot-space','skia-adapter',
 ].map(name=>'export * from "./src/'+name+'";').join('\n')+
 '\nexport {JsiSkApi} from "@shopify/react-native-skia/lib/module/skia/web/JsiSkia";'},
 bundle:true,platform:'node',format:'cjs',outfile:file,logLevel:'error'});
 const g=require(file);
 const shift=t=>g.yardWorksAt(t-g.yardWorksPhaseOffsetSeconds),at=t=>g.yardOreConveyorAt(shift(t));
 assert.deepEqual(g.oreConveyorPoint(0),g.oreConveyorIntake);
 assert.deepEqual(g.oreConveyorPoint(g.oreConveyorLength),g.oreConveyorDischarge);
 assert(!at(11.99).ore,'The new belt does not show cargo while it is still in the skip');
 assert.deepEqual(at(12).ore.pin,g.mineSkipContact(g.yardMineLiftAt(shift(12)),9,-15));
 assert.equal(at(12.5).ore.stage,'fall');
 assert.equal(at(14).ore.stage,'slats');
 assert.equal(at(18).ore.stage,'slats');
 for(let local=13.3;local<19;local+=.02){
  const {travel,ore}=at(local);
  assert(ore&&ore.stage==='slats');
  assert.equal(ore.beltDistance,travel,'The centre rides the same advancing slat as the texture');
  assert.deepEqual(ore.pin,g.oreConveyorPoint(travel));
  assert(at(local+.015).travel>travel);
 }
 assert.equal(at(19).ore.stage,'feed');
 assert.deepEqual(at(19).ore.pin,g.oreConveyorDischarge,'No seam in the furnace handoff');
 assert(!at(22).ore);
 assert.deepEqual(g.yardOreConveyorAt(shift(16),true),{travel:0});
 const view={...g.yardPoint(640,340),width:351*g.yardUnit,height:208*g.yardUnit,scale:.72};
 const keys=g.visibleYardOreConveyorSources(view);
 assert.equal(Object.keys(keys).length,7);
 assert.equal(Object.keys(g.visibleYardOreConveyorSources({x:0,y:0,width:5,height:5})).length,0);
 const built=Object.fromEntries(Object.keys(keys).map(key=>[key,{}]));
 const order=g.yardOreConveyorDrawables({},built,view,shift(17),17);
 assert(order.slice(3).every(p=>p.y>order[0].y&&p.y>order[1].y),'Each pan rides above the same painted frame');
 assert.equal(g.yardOrePansAt(13.05).length,0);
 assert.equal(g.yardOrePansAt(17.2).length,3);
 assert.equal(g.yardOrePansAt(22).length,0);
 for(let time=13.25;time<21.95;time+=.01){
  const previous=g.yardOrePansAt(time-.01);
  for(const pan of g.yardOrePansAt(time)){
   const old=previous.find(p=>p.index===pan.index);
   if(old)assert(pan.distance>old.distance&&pan.distance-old.distance<.35);
  }
 }
 const kit=await require('canvaskit-wasm')({locateFile:name=>join(dirname(require.resolve('canvaskit-wasm')),name)});
 const skia=g.JsiSkApi(kit),adapter=g.createSkiaAdapter(skia),images={};
 function open(url) {
  const data=skia.Data.fromBytes(readFileSync('public'+url));
  try{const image=skia.Image.MakeImageFromEncoded(data);assert(image,'Decode '+url);return image;}
  finally{data.dispose();}
 }
 for(const [key,url] of Object.entries(keys))images[key]=open(url);
 const f=g.referenceFoundry,m=g.referenceMine,c=g.referenceChute,root='/survival/reclamation-robot-yard/';
 const scene=[
  [f,open(root+'ref-foundry.webp')],
  [m,open(root+'ref-mine.webp')],
  [c,open(root+'ref-covered-chute.webp')],
 ];
 const out=process.argv[2];if(out)mkdirSync(out,{recursive:true});
 try{
  for(const [label,sec,reduced] of [['fall',12.55,false],['rising',16,false],['charge',19.75,false],['parked',16,true]]){
   const w=1100,h=610,surface=skia.Surface.Make(w,h),ctx=new adapter.SkiaContext(surface.getCanvas(),w,h,undefined);
   try{
    ctx.fillStyle='#65574a';ctx.fillRect(0,0,w,h);
    ctx.translate(18,8);ctx.scale(3.05/g.yardUnit,3.05/g.yardUnit);ctx.translate(-view.x,-view.y);
    for(const [b,image] of scene){
     const p=g.yardPoint(b.x,b.y);
     ctx.drawImage(image,p.x,p.y,b.width*g.yardUnit,b.height*g.yardUnit);
    }
    const draws=g.yardOreConveyorDrawables(ctx,images,view,shift(sec),sec,reduced);
    assert(draws.length>=(reduced?3:4));
    draws.sort((a,b)=>a.y-b.y).forEach(d=>d.draw());
    surface.flush();
    const shot=surface.makeImageSnapshot();
    try{assert(shot);if(out)writeFileSync(join(out,label+'.png'),shot.encodeToBytes());}finally{shot.dispose();}
   }finally{ctx.dispose();surface.dispose();}
  }
 }finally{Object.values(images).forEach(image=>image.dispose());scene.forEach(([,image])=>image.dispose());adapter.disposeLighting();}
 console.log('Mine to furnace: actual skip lip, registered moving slats, occluded charge, and reduced-motion Skia drawing passed.');
}finally{rmSync(dir,{recursive:true,force:true})}
