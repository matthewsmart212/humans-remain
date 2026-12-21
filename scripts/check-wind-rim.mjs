// Render over transparency so an arbitrary valley illustration cannot hide a
// coverage step. Sample both sides of each contact, including opaque ground.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const require=createRequire(import.meta.url),temp=fs.mkdtempSync(path.join(os.tmpdir(),'wind-rim-'));
try{
 const outfile=path.join(temp,'model.cjs');
 await build({stdin:{contents:`
  export {createSkiaAdapter} from './src/skia-adapter';
  export {OUTDOOR_TILES,terrainPaintRegion} from './src/outdoor-terrain';
  export {EAST_TERRAIN_SCALE} from './src/east-approach';
  export {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';
 `,resolveDir:process.cwd()},outfile,platform:'node',format:'cjs',bundle:true});
 const kit=await require('canvaskit-wasm')({locateFile:f=>path.join(path.dirname(require.resolve('canvaskit-wasm')),f)});
 globalThis.CanvasKit=kit;
 const m=require(outfile),skia=m.JsiSkApi(kit),adapter=m.createSkiaAdapter(skia),font=skia.Font(undefined,18);
 const stamp=skia.Surface.MakeOffscreen(4,4);
 stamp.getCanvas().clear(skia.Color('#a27c53'));stamp.flush();
 const image=stamp.makeImageSnapshot(),groundMaterials={brown:image,clear:image,scale:m.EAST_TERRAIN_SCALE};
 const tile=(r,c)=>m.OUTDOOR_TILES.find(t=>t.key==='world-ground:v1:'+r+':'+c);
 const crossings=[[-6,3,'top'],[-6,3,'left'],[-6,4,'right'],[-2,3,'left'],[-2,5,'right']];
 let maximum=0;
 for(const software of [false,true])for(const [row,col,edge] of crossings){
  const top=edge==='top',west=edge==='left';
  const a=tile(row,col),b=top?tile(row,col+1):tile(row+1,col);
  const w=top?300:124,h=top?124:300;
  const left=top?a.x+a.width-240:a.x+(west?0:a.width-w),up=top?a.y:a.y+a.height-240;
  const surface=skia.Surface.MakeOffscreen(w,h),canvas=surface.getCanvas(),ctx=new adapter.SkiaContext(canvas,w,h,font,software);
  canvas.clear(skia.Color('transparent'));ctx.translate(-left,-up);
  for(const t of [a,b])ctx.drawTerrainTile(image,{...m.terrainPaintRegion(t,()=>true),valley:true,groundMaterials});
  surface.flush();
  const snap=surface.makeImageSnapshot(),rgba=snap.readPixels();
  const fade=top?a.fadeTop:west?a.fadeLeft:a.fadeRight;
  let error=0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const distance=top?y+.5:west?x+.5:w-x-.5;
   const expected=255*Math.min(1,distance/fade);
   error=Math.max(error,Math.abs(expected-rgba[(y*w+x)*4+3]));
  }
  snap.dispose();ctx.dispose();surface.dispose();
  assert(error<=2,`${a.key} ${edge} software=${software} alpha error ${error}/255`);
  maximum=Math.max(maximum,error);
 }
 adapter.disposeLighting();font.dispose();image.dispose();stamp.dispose();
 console.log(JSON.stringify({passed:true,crossings:crossings.length,texturePaths:2,maximumAlphaError:maximum}));
}finally{fs.rmSync(temp,{recursive:true,force:true})}
