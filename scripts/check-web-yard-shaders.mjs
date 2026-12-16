// Optional Playwright/WebGL check. Count new program links during the approach.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {build} from 'esbuild';
const {chromium}=createRequire(import.meta.url)('playwright');
const contents=['web-yard-shaders','web-world-surface','terrace-hall','robot-yard-rooms','skia-adapter','patch-art','depot-space']
 .map(id=>"export * from './src/"+id+"';").join('\n')+
 ['JsiSkia','JsiSkSurface','JsiSkImage'].map(id=>"export * from '@shopify/react-native-skia/lib/module/skia/web/"+id+"';").join('\n');
const bundle=await build({stdin:{contents,resolveDir:process.cwd()},bundle:true,write:false,globalName:'game',
 define:{'process.env.NODE_ENV':'"production"',__DEV__:'false'}});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({deviceScaleFactor:2});
 await page.route('http://127.0.0.1/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'});
  if(path.startsWith('/survival/'))return route.fulfill({path:'public'+path});
  if(path==='/canvaskit.wasm')return route.fulfill({path:'node_modules/canvaskit-wasm/bin/full/canvaskit.wasm'});
  return route.abort();
 });
 await page.goto('http://127.0.0.1/');
 await page.addScriptTag({path:'node_modules/canvaskit-wasm/bin/full/canvaskit.js'});
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 const results=await page.evaluate(async()=>{
  const kit=window.CanvasKit=await CanvasKitInit({locateFile:()=>'/canvaskit.wasm'}),skia=game.JsiSkApi(kit);
  const hall=game.robotYardRooms.find(s=>s.id===game.RESTORATION_HALL_ID);
  const world=Object.freeze({weather:{reducedMotion:false},patchQuest:{servoClaimed:false},depotRaid:{defeated:[]}});
  async function trial(warm,portrait){
   const element=document.createElement('canvas');
   element.style.cssText=portrait?'width:430px;height:932px':'width:932px;height:430px';
   document.body.appendChild(element);
   const host=game.createWebWorldSurface(kit,element),raw=host.ensure();
   if(host.stats().backend!=='webgl')throw Error('WebGL is required for the shader check.');
   const surface=new game.JsiSkSurface(kit,raw),canvas=surface.getCanvas();
   const gl=element.getContext('webgl2')||element.getContext('webgl');
   const link=gl.linkProgram.bind(gl);
   let links=0;
   gl.linkProgram=program=>{links++;link(program)};
   const {width,height}=element,scale=Math.max(width/1800,height/900);
   const adapter=game.createSkiaAdapter(skia),font=skia.Font();
   async function texture(url){
    const bitmap=await createImageBitmap(await (await fetch(url)).blob(),{premultiplyAlpha:'premultiply'});
    try{return new game.JsiSkImage(kit,raw.makeImageFromTextureSource(bitmap,undefined,true))}
    finally{bitmap.close()}
   }
   // Exercise both a streamed browser texture and the startup atlas fallback.
   const sample=portrait
    ?new game.JsiSkImage(kit,kit.MakeImageFromEncoded(await (await fetch('/survival/field-motion/upper.webp')).arrayBuffer()))
    :await texture('/survival/trees-v2/oak.webp');
   const depth=raw.getCanvas().getSaveCount();
   if(warm&&!game.warmYardShaders(surface,adapter.SkiaContext,font,sample,world))throw Error('No warm pass');
   if(raw.getCanvas().getSaveCount()!==depth)throw Error('Canvas state leaked');
   sample.dispose();
   const images={terraceHallView:await texture(hall.terrain.url),terraceHallRig:await texture(hall.images.hallMachinery),
    terraceHallServo:await texture(game.PATCH_SCENERY_IMAGE)};
   const prepared=links;
   // Bring the doorway in from the top, including the shadows, moving arms and servo.
   for(const top of [226,221,214,209,193,178,175,170,154,139,122,104,65]){
    canvas.clear(skia.Color('#ddd'));
    canvas.save();
    const ctx=new adapter.SkiaContext(canvas,width,height,font);
    ctx.translate(width/2,0);
    ctx.scale(scale*game.yardUnit,scale*game.yardUnit);
    ctx.translate(-758,-top);
    game.drawHallView(ctx,images,world,759,1.6+(226-top)/240,0);
    canvas.restore();surface.flush();ctx.dispose();
   }
   const approach=links-prepared;
   const pixels=new Uint8Array(width*height*4);
   gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   let hash=0;
   for(const byte of pixels)hash=(Math.imul(hash,31)+byte)>>>0;
   if(!pixels.some((byte,i)=>i%4!==3&&byte>0&&byte<180))throw Error('The Hall was not drawn');
   for(const image of Object.values(images))image.dispose();
   adapter.disposeLighting();font.dispose();host.dispose();element.remove();
   return {prepared,approach,hash};
  }
  const output=[];
  for(const portrait of [false,true])output.push({portrait,cold:await trial(false,portrait),warm:await trial(true,portrait)});
  return output;
 });
 for(const {cold,warm} of results){
  assert(warm.prepared>0&&cold.approach>0,'GL shader links must be observable');
  assert(warm.approach<cold.approach/2,'Most programs should already be linked');
  assert.equal(warm.hash,cold.hash,'The displayed Hall view must be unchanged');
 }
 console.log(results);
}finally{await browser.close()}
