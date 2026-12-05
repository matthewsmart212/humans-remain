// Real shared-Skia art proof. Optionally pass a directory for rendered frames.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {build} from 'esbuild';

const dir=mkdtempSync(join(tmpdir(),'yard-fabrication-art-'));
const require=createRequire(import.meta.url);
try{
 const file=join(dir,'probe.cjs');
 await build({stdin:{resolveDir:process.cwd(),contents:[
  'robot-yard-fabrication-art','robot-yard-fabrication-cycle','robot-yard-fixtures',
  'depot-space','yard-resident-art','skia-adapter',
 ].map(name=>'export * from "./src/'+name+'";').join('\n')+
 '\nexport {JsiSkApi} from "@shopify/react-native-skia/lib/module/skia/web/JsiSkia";'},
 bundle:true,platform:'node',format:'cjs',outfile:file,logLevel:'error'});
 const g=require(file);
 const view={...g.yardPoint(685,630),width:250*g.yardUnit,height:160*g.yardUnit,scale:1};
 assert(!Object.keys(g.visibleFactoryYardImageSources({x:0,y:0,width:1,height:1})).length);
 assert(g.visibleFactoryYardImageSources(view)['robot-yard:factory-handcart']);
 assert(g.visibleFactoryYardImageSources(view).yardResidentWalker);
 for(const t of [0,35,47,55])assert(!g.factorySlagAt(t).length,'No sparks outside the contact period');
 const welds=Array.from({length:240},(_,i)=>40+i/60).filter(t=>g.factorySlagAt(t).length);
 assert(welds.length>40,'The contact visibly emits individual sparks');
 const t=welds.filter(t=>t>41&&t<42).sort((a,b)=>g.factoryShiftAt(b).weldStrength-g.factoryShiftAt(a).weldStrength)[0];
 assert.deepEqual(g.factorySlagAt(t),g.factorySlagAt(t),'Particle ballistics are deterministic');
 for(const s of g.factorySlagAt(t)){
  assert(Math.abs(s.x)<17&&Math.abs(s.y)<16,'Spark stays local to the seam');
  assert(s.alpha>0&&s.alpha<=1,'Finite controlled brightness');
 }
 assert(!g.factorySlagAt(t,true).length,'Reduced motion uses no streaks or flashes');
 assert(g.factoryYardDrawables({}, {},view,t).length===1,'Arc drawable sits at the working jig');
 assert(!g.factoryYardDrawables({}, {},view,t,true).length);
 const kit=await require('canvaskit-wasm')({locateFile:name=>join(dirname(require.resolve('canvaskit-wasm')),name)});
 const skia=g.JsiSkApi(kit),adapter=g.createSkiaAdapter(skia),images={};
 function read(url) {
  const bytes=skia.Data.fromBytes(readFileSync('public'+url));
  try{const image=skia.Image.MakeImageFromEncoded(bytes);assert(image,'Decode '+url);return image;}
  finally{bytes.dispose();}
 }
 for(const [key,url] of Object.entries({...g.factoryYardImageSources,...g.residentImageSources}))images[key]=read(url);
 const staticFixtures=g.robotYardFixtures.filter(f=>['fabrication-shed','fabrication-jig'].includes(f.id));
 assert.equal(staticFixtures.length,2,'The stage includes independent painted shed and jig assets');
 for(const f of staticFixtures)images[f.key]=read(f.url);
 const out=process.argv[2];if(out)mkdirSync(out,{recursive:true});
 try{
  for(const [label,sec,reduced] of [['empty',35,false],['welding',t,false],['loaded-cart',48,false],['handoff',51.8,false],['reduced',t,true]]){
   const w=760,h=490,surface=skia.Surface.Make(w,h),ctx=new adapter.SkiaContext(surface.getCanvas(),w,h,undefined);
   try{
    ctx.fillStyle='#423b32';ctx.fillRect(0,0,w,h);
    ctx.translate(17,15);ctx.scale(2.8/g.yardUnit,2.8/g.yardUnit);ctx.translate(-view.x,-view.y);
    const dynamics=g.factoryYardDrawables(ctx,images,view,sec,reduced);
    assert(dynamics.length>=(label==='welding'?3:2),'Frames include real painted cart and resident');
    const scenery=staticFixtures.map(f=>({y:f.depth,draw:()=>ctx.drawImage(images[f.key],
     f.bounds.x,f.bounds.y,f.bounds.width,f.bounds.height)}));
    [...scenery,...dynamics].sort((a,b)=>a.y-b.y).forEach(d=>d.draw());
    surface.flush();
    const shot=surface.makeImageSnapshot();
    try{assert(shot);if(out)writeFileSync(join(out,label+'.png'),shot.encodeToBytes());}finally{shot.dispose();}
   }finally{ctx.dispose();surface.dispose();}
  }
 }finally{Object.values(images).forEach(image=>image.dispose());adapter.disposeLighting();}
 console.log('Fabrication art: actual shed and jig pixels, resident, cart, local weld and reduced motion passed.');
}finally{rmSync(dir,{recursive:true,force:true})}
