// node scripts/pack-robot-yard-overview.mjs  (after changing fixture artwork or sizes)
import {build} from 'esbuild';
import {writeFile} from 'node:fs/promises';
import sharp from 'sharp';

const {outputFiles}=await build({
 stdin:{contents:"export {robotYardFixtures} from './src/robot-yard-fixtures'; export {yardUnit} from './src/depot-space';",resolveDir:process.cwd()},
 bundle:true,platform:'node',format:'esm',write:false,
});
const {robotYardFixtures,yardUnit}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const sizes=new Map();
for(const {key,url,bounds} of robotYardFixtures){
 const width=Math.ceil(1.8*bounds.width/yardUnit),height=Math.ceil(1.8*bounds.height/yardUnit);
 const previous=sizes.get(key);
 if(!previous||previous.width<width)sizes.set(key,{key,url,width,height});
}
const atlasWidth=1536,gutter=3,frames={},layers=[];
let x=gutter,y=gutter,rowHeight=0;
for(const {key,url,width,height} of [...sizes.values()].sort((a,b)=>b.height-a.height||a.key.localeCompare(b.key))){
 if(width+2*gutter>atlasWidth)throw Error('Overview frame too wide: '+key);
 if(x+width+gutter>atlasWidth){x=gutter;y+=rowHeight+gutter*2;rowHeight=0}
 const input=await sharp('public'+url).resize(width,height,{fit:'fill'}).png().toBuffer();
 layers.push({input,left:x,top:y});
 frames[key]=[x,y,width,height];
 x+=width+gutter*2;rowHeight=Math.max(rowHeight,height);
}
await sharp({create:{width:atlasWidth,height:y+rowHeight+gutter,channels:4,background:'#00000000'}})
 .composite(layers).webp({quality:86,alphaQuality:100}).toFile('public/survival/reclamation-robot-yard/fixtures-overview.webp');
await writeFile('src/robot-yard-overview.json',JSON.stringify(frames,null,1)+'\n');
