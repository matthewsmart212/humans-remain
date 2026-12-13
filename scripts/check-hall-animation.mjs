// Render the real Hall sprites through the shared Skia adapter in Node.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join} from 'node:path';
import {build} from 'esbuild';

const require=createRequire(import.meta.url),temp=mkdtempSync(join(tmpdir(),'hall-animation-'));
const loaded=[];
let adapter,surface,font;
try{
 const modules=['terrace-hall','robot-yard-rooms','skia-adapter','patch-art','survival-engine'];
 const outfile=join(temp,'game.cjs');
 const contents=modules.map(id=>"export * from './src/"+id+"';").join('\n')+
  "\nexport {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';";
 await build({stdin:{contents,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile});
 const g=require(outfile);
 const kit=await require('canvaskit-wasm')({locateFile:name=>join(dirname(require.resolve('canvaskit-wasm')),name)});
 const skia=g.JsiSkApi(kit);
 adapter=g.createSkiaAdapter(skia);
 const scene=g.robotYardRooms.find(s=>s.id===g.RESTORATION_HALL_ID);
 function decode(url){
  const data=skia.Data.fromBytes(readFileSync(join('public',url)));
  try{
   const image=skia.Image.MakeImageFromEncoded(data);
   assert(image,'Decode '+url);loaded.push(image);return image;
  }finally{data.dispose()}
 }
 const room=decode(scene.terrain.url),rig=decode(scene.images.hallMachinery),part=decode(g.PATCH_SCENERY_IMAGE);
 const images={[scene.terrain.key]:room,hallMachinery:rig,hallTraining:decode(scene.images.hallTraining),
  patchScenery:part,terraceHallView:room,terraceHallRig:rig,terraceHallServo:part};
 const width=1586,height=992;
 assert.equal(room.width(),width);assert.equal(room.height(),height);
 surface=skia.Surface.Make(width,height);font=skia.Font();
 const canvas=surface.getCanvas();
 const w={scene,weather:{reducedMotion:false},patchQuest:{servoClaimed:false},depotRaid:{defeated:[]}};
 const view={x:0,y:0,width:scene.width,height:scene.height};
 function frame(t,exterior=false){
  w.tick=Math.round(t/g.STEP);
  canvas.save();canvas.clear(skia.Color('#080808'));
  const ctx=new adapter.SkiaContext(canvas,width,height,font);
  try{
   if(exterior){
    ctx.scale(8,8);ctx.translate(-655,-120);
    g.drawHallView(ctx,images,w,759,t,.7);
   }else{
    ctx.drawImage(room,0,0,width,height);
    ctx.scale(1/g.hallScale,1/g.hallScale);
    const draws=[];
    g.addHallBench(ctx,images,w,draws,view);
    draws.sort((a,b)=>a.y-b.y).forEach(d=>d.draw());
   }
   surface.flush();
   const snapshot=surface.makeImageSnapshot();
   try{const pixels=snapshot.readPixels();return new Uint32Array(pixels.buffer,pixels.byteOffset,pixels.byteLength/4).slice()}
   finally{snapshot.dispose()}
  }finally{canvas.restore();ctx.dispose()}
 }
 function changes(a,b,x,y,dx,dy){
  let count=0;
  for(let j=y;j<y+dy;j++)for(let i=x;i<x+dx;i++)if(a[j*width+i]!==b[j*width+i])count++;
  return count;
 }
 const idle=frame(0),working=frame(2.5);
 assert.equal(idle.length,width*height);
 assert(changes(idle,working,148,330,135,158)>500,'Hoist travel');
 assert(changes(idle,working,590,200,405,120)>2500,'Arm travel and inspection beam');
 assert(changes(idle,working,1190,395,230,163)>1500,'Harness and gait');
 assert(changes(idle,working,1422,428,37,58)>60,'Water falling from the pipe');
 assert(changes(idle,working,600,540,375,250)===0,'Fight floor stays clear');
 assert(changes(frame(0,true),frame(2.5,true),0,0,width,height)>300,'Animation visible through the door');
 w.weather.reducedMotion=true;
 const quiet=frame(0);
 assert.equal(changes(quiet,frame(4.25),0,0,width,height),0,'Reduced motion');
 w.depotRaid.defeated.push('yardkeeper');
 const unlocked=frame(0);
 assert(changes(quiet,unlocked,775,383,40,40)>150,'Interlock lamp changes');
 w.patchQuest.servoClaimed=true;
 const empty=frame(0);
 assert(changes(unlocked,empty,770,326,48,46)>500,'W-6 disappears on pickup');
 const hidden=[];
 g.addHallBench(null,images,w,hidden,{x:0,y:scene.height-100,width:100,height:100});
 assert.equal(hidden.length,0,'Skip off-screen animations');
 console.log('Hall animation passed for both views, water, hoist, bridge, W-6 status, culling and reduced motion.');
}finally{
 for(const image of loaded)image.dispose();
 surface?.dispose();font?.dispose();adapter?.disposeLighting();
 rmSync(temp,{recursive:true,force:true});
}
