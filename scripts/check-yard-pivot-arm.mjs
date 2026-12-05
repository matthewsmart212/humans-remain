// Motion continuity, accessible idle, and optional Skia asset proof.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {build} from 'esbuild';
const dir=mkdtempSync(join(tmpdir(),'yard-pivot-arm-'));
const require=createRequire(import.meta.url);
try{
 const file=join(dir,'probe.cjs');
 await build({stdin:{resolveDir:process.cwd(),contents:
 'export * from "./src/robot-yard-pivot-arm";\n'
 +'export * from "./src/skia-adapter";\n'
 +'export {JsiSkApi} from "@shopify/react-native-skia/lib/module/skia/web/JsiSkia";'},
 bundle:true,platform:'node',format:'cjs',outfile:file,logLevel:'error'});
 const g=require(file);
 assert.equal(g.yardPivotAngleAt(0),0);
 assert.equal(g.yardPivotAngleAt(16,true),0);
 assert(g.yardPivotAngleAt(16)>.17);
 assert(g.yardPivotAngleAt(18)<g.yardPivotAngleAt(16));
 assert.equal(g.yardPivotAngleAt(16),g.yardPivotAngleAt(74));
 for(let n=1;n<=3480;n++)
  assert(Math.abs(g.yardPivotAngleAt(n/60)-g.yardPivotAngleAt((n-1)/60))<.009,'No visible snap between 60 Hz frames');
 const kit=await require('canvaskit-wasm')({locateFile:name=>join(dirname(require.resolve('canvaskit-wasm')),name)});
 const skia=g.JsiSkApi(kit),adapter=g.createSkiaAdapter(skia);
 const bytes=skia.Data.fromBytes(readFileSync('public/survival/reclamation-robot-yard/pivot-machine.webp'));
 const image=skia.Image.MakeImageFromEncoded(bytes);bytes.dispose();assert(image);
 const out=process.argv[2];if(out)mkdirSync(out,{recursive:true});
 try{
  for(const t of [0,13.4,15.5,17.7,20.4,23]){
   const surface=skia.Surface.Make(460,460);
   const ctx=new adapter.SkiaContext(surface.getCanvas(),460,460,undefined);
   try{
    const b={x:35,y:22,width:377,height:400};
    ctx.fillStyle='#685746';ctx.fillRect(0,0,460,460);
    g.drawYardPivotArm(ctx,b,t,false,()=>ctx.drawImage(image,b.x,b.y,b.width,b.height));
    surface.flush();
    const shot=surface.makeImageSnapshot();
    try{if(out)writeFileSync(join(out,t+'.png'),shot.encodeToBytes());}finally{shot.dispose()}
   }finally{ctx.dispose();surface.dispose()}
  }
 }finally{image.dispose()}
 console.log('Pivot arm cycle, reduced motion, and Skia rendering pass.');
}finally{rmSync(dir,{recursive:true,force:true})}
