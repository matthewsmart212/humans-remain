// Rebuild the field guide reel locally. Use the same poses and simulation as
// the viewer. Frames go directly to ffmpeg and never touch the game bundle.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
import {tmpdir} from 'node:os';
import {build} from 'esbuild';
const target=process.argv[2]??'docs/qa/creature-motion/media/encounters.mp4';
const width=960,height=540,title=52;
const shots=[
 // Actor, action, compass index, frames at 60 Hz, twilight, magnification
 ['rabbit','Run',3,68,false,1.26],['chicken','Peck',5,68,false,1.26],
 ['doe','Run',1,72,false,1.23],['stag','Rush',2,82,false,1.22],
 ['wolf','Lunge',6,84,false,1.32],['boar','Charge',2,88,false,1.29],
 ['scrap-walker','Punch',6,60,false,1.40],['skitter','Beam',2,76,true,1.24],
 ['scrap-hound','Pounce',6,84,false,1.13],['scrap-bomber','Detonate',2,154,true,1.13],
 ['iron-brute','Grapple',6,156,false,1.17],['iron-brute','Leap',2,74,false,1.09],
 ['yardkeeper','Press',6,134,false,1.12],['scrap-walker','Fall',5,68,false,1.20],
 ['patch','Run',3,84,false,1.13],
];
const tmp=mkdtempSync(join(tmpdir(),'creature-review-'));
const require=createRequire(import.meta.url);
try{
 const outfile=join(tmp,'stage.cjs');
 await build({stdin:{contents:`export * from './scripts/creature-proof/clearing';
  export {createSkiaAdapter} from './src/skia-adapter';
  export {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia'`,resolveDir:process.cwd()},
  platform:'node',bundle:true,format:'cjs',outfile});
 const g=require(outfile);
 const kit=await require('canvaskit-wasm')({locateFile:f=>join(dirname(require.resolve('canvaskit-wasm')),f)});
 const skia=g.JsiSkApi(kit),adapter=g.createSkiaAdapter(skia);
 const surface=skia.Surface.Make(width,height),canvas=surface.getCanvas(),font=skia.Font(undefined,16);
 const ctx=new adapter.SkiaContext(canvas,width,height,font);
 const imgs={},images=new Map();
 function load(sources){
  for(const [key,url] of Object.entries(sources)){
   if(!images.has(url)){
    const data=skia.Data.fromBytes(readFileSync('public'+url)),image=skia.Image.MakeImageFromEncoded(data);
    data.dispose();if(!image)throw Error('Missing '+url);images.set(url,image);
   }
   imgs[key]=images.get(url);
  }
 }
 load(g.baseArt);
 let frame=0;
 const label=(text,x,y,size,color,rule)=>`drawtext=fontfile=public/fonts/barlow-condensed-black.ttf:text='${text}':x=${x}:y=${y}:fontsize=${size}:fontcolor=${color}${rule}`;
 const filters=[label('HUMANS REMAIN   /   FIELD GUIDE',22,16,23,'0xBCD1BC','')];
 for(const [id,action,,ticks] of shots){
  const name=g.cast.find(c=>c.id===id).name;
  filters.push(label((name+'   ·   '+action).toUpperCase(),'w-tw-22',13,29,'0xFFD289',`:enable='between(n,${frame},${frame+ticks/2-1})'`));
  frame+=ticks/2;
 }
 const proc=spawn('ffmpeg',['-loglevel','error','-y','-f','rawvideo','-pixel_format','rgba','-video_size',width+'x'+height,'-framerate','30','-i','-','-vf',filters.join(','),'-c:v','libx264','-threads','2','-preset','fast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',target],{stdio:['pipe','ignore','inherit']});
 const done=once(proc,'close');
 for(const [id,action,angle,ticks,night,zoom] of shots){
  load(g.artFor(id));const s=g.scene(id,action,angle);
  for(let f=0;f<ticks;f+=2){
   s.step();s.step();
   ctx.save();ctx.translate(0,title);
   g.paint(ctx,imgs,s,width,height-title,night,zoom);
   ctx.restore();ctx.fillStyle='#102a26';ctx.fillRect(0,0,width,title);
   ctx.fillStyle='#b59156';ctx.fillRect(0,title-2,width,2);
   surface.flush();
   const image=surface.makeImageSnapshot(),pixels=Buffer.from(image.readPixels());
   image.dispose();ctx.dispose();
   if(!proc.stdin.write(pixels))await once(proc.stdin,'drain');
  }
  console.log(id,action,s.frame,s.w.player.hp);
 }
 proc.stdin.end();if((await done)[0])throw Error('Video encoding failed');
 for(const image of images.values())image.dispose();
 adapter.disposeLighting();font.dispose();surface.dispose();
 console.log(frame,'frames at 30 fps',target);
}finally{rmSync(tmp,{recursive:true,force:true})}
