#!/usr/bin/env node
// Reduce the existing paintings once. Drawing a 1536px haft in 36px with a
// single bilinear sample made its highlights crawl with every step and turn.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {build} from 'esbuild';
import sharp from 'sharp';

const code=await build({stdin:{contents:`
 export {AXE_IMAGE_SOURCES} from './src/axe-renderer';
 export {KNIFE_IMAGES} from './src/knives';
 export {MINING_IMAGES} from './src/pickaxes';
 export {REPAIR_HAMMER_IMAGES} from './src/repair-hammer';
 export {SPEAR_IMAGES} from './src/spears';
 export {SWORD_IMAGES} from './src/swords';
 export {BOW_IMAGES} from './src/bow-art';
 export {FIELD_GEAR_IMAGES} from './src/field-gear';
`,resolveDir:process.cwd()},platform:'node',format:'esm',bundle:true,write:false});
const artSources=await import('data:text/javascript;base64,'+Buffer.from(code.outputFiles[0].text).toString('base64'));
const redirects=JSON.parse(readFileSync('server/lossless-artwork-redirects.json','utf8'));
const {FIELD_GEAR_IMAGES,AXE_IMAGE_SOURCES,BOW_IMAGES,KNIFE_IMAGES,MINING_IMAGES,REPAIR_HAMMER_IMAGES,SPEAR_IMAGES,SWORD_IMAGES}=artSources;
// The camp axe has a separate pack icon with an entirely different grip.
const paintings={...AXE_IMAGE_SOURCES,...BOW_IMAGES,...KNIFE_IMAGES,...MINING_IMAGES,
 ...REPAIR_HAMMER_IMAGES,...SPEAR_IMAGES,...SWORD_IMAGES,torch:'/survival/equipment/torch-v1.png'};
// Keep the transparent border and aspect of each painting. Their registered
// grips use the whole figure, even when the visible art occupies a thin strip.
const widths={woodenAxe:96,campAxe:96,woodenPickaxe:96,metalPickaxe:96,
 woodenKnife:64,scrapKnife:64,woodenSword:160,metalSword:160,
 woodenSpear:224,metalSpear:224,repairHammer:96,torch:96,bowArrow:180};
let full=0,filtered=0,compressed=0;
for(const [id,url] of Object.entries(FIELD_GEAR_IMAGES)){
 const source=paintings[id];
 assert.notEqual(source,url);
 const art=sharp('public'+(redirects[source]??source));
 const {width,height,hasAlpha}=await art.metadata();
 assert(hasAlpha,source);
 // The bow has three fixed pixel cuts around its animated string. Smooth
 // the grain in place, preserving the coordinates of both nock tips.
 if(id==='bowCarry'){
  assert.deepEqual([width,height],[127,512]);
  art.blur(1.15);
 }else{
  if(id!=='torch'&&id!=='bowArrow')assert.equal(width*3,height*2,id+' preserves the 2:3 grip frame');
  assert(widths[id]>0&&widths[id]<width,id);
  art.resize(widths[id],null,{kernel:'lanczos3'});
 }
 const {data,info}=await art.webp({lossless:true,effort:5}).toBuffer({resolveWithObject:true});
 full+=width*height*4;filtered+=info.width*info.height*4;compressed+=data.length;
 const file='public'+url;
 if(process.argv.includes('--check'))assert(readFileSync(file).equals(data),'Rebuild '+file+' with node scripts/build-field-gear.mjs');
 else{mkdirSync(dirname(file),{recursive:true});writeFileSync(file,data)}
}
assert(filtered<2*1024*1024,'Keep the full carried set below 2 MiB decoded');
console.log(Object.keys(FIELD_GEAR_IMAGES).length,'field images. Decoded RGBA bytes',full,'→',filtered,'WebP bytes',compressed);
