// Signal Office semaphore: shared rail authority and optional actual Skia sprite QA.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {build} from 'esbuild';

const dir=mkdtempSync(join(tmpdir(),'yard-dispatch-proof-'));
const require=createRequire(import.meta.url);
try{
 const file=join(dir,'game.cjs');
 await build({stdin:{resolveDir:process.cwd(),contents:[
  'robot-yard-works-dispatch','robot-yard-fixtures','depot-space','skia-adapter',
 ].map(name=>'export * from "./src/'+name+'";').join('\n')+
 '\nexport {JsiSkApi} from "@shopify/react-native-skia/lib/module/skia/web/JsiSkia";'},
 bundle:true,platform:'node',format:'cjs',outfile:file,logLevel:'error'});
 const g=require(file),pose=g.yardWorksDispatchAt;
 assert.equal(pose(5).aspect,'hold');
 assert.equal(pose(35).aspect,'hold');
 assert.equal(pose(12.5).aspect,'outbound','Arm starts setting the route before the wagon moves');
 assert.equal(pose(20).aspect,'outbound');
 assert.equal(pose(37).aspect,'hold');
 assert.equal(pose(45).aspect,'inbound');
 assert(pose(20).angle<pose(5).angle);
 assert.equal(pose(20,true).aspect,'hold');
 assert.equal(pose(45,true).angle,pose(5,true).angle);
 for(let t=0;t<116;t+=1/60)assert(Math.abs(pose(t+.011).angle-pose(t).angle)<.025,'Blade stays smoothly pinned');
 const out=process.argv[2];
 if(out){
  mkdirSync(out,{recursive:true});
  const kit=await require('canvaskit-wasm')({locateFile:name=>join(dirname(require.resolve('canvaskit-wasm')),name)});
  const skia=g.JsiSkApi(kit),adapter=g.createSkiaAdapter(skia);
  const fixture=g.robotYardFixtures.find(f=>f.id==='dispatch-office');
  assert(fixture);
  const bytes=skia.Data.fromBytes(readFileSync('public'+fixture.url));
  const image=skia.Image.MakeImageFromEncoded(bytes);bytes.dispose();assert(image);
  try{
   for(const [name,t,reduced] of [['hold',5,false],['clear',20,false],['return',45,false],
    ['settled',20,true]]){
    const width=788,height=585,surface=skia.Surface.Make(width,height);
    const ctx=new adapter.SkiaContext(surface.getCanvas(),width,height,undefined);
    try{
     ctx.fillStyle='#756b5f';ctx.fillRect(0,0,width,height);
     const b=fixture.bounds;
     ctx.translate(26,31);ctx.scale(3.1/g.yardUnit,3.1/g.yardUnit);ctx.translate(-b.x,-b.y);
     g.drawYardWorksDispatch(ctx,b,t,reduced,()=>ctx.drawImage(image,b.x,b.y,b.width,b.height));
     surface.flush();const shot=surface.makeImageSnapshot();
     try{writeFileSync(join(out,name+'.png'),shot.encodeToBytes());}finally{shot.dispose();}
    }finally{ctx.dispose();surface.dispose();}
   }
  }finally{image.dispose();adapter.disposeLighting();}
 }
 console.log('Yard dispatch: route aspects, blend continuity and reduced-motion stop passed.');
}finally{rmSync(dir,{recursive:true,force:true})}
