// Register cuts once at build time. All paths are in the source artist's pixels.
// Gameplay needs only ordinary atlas draws, including on the native Skia adapter.
import sharp from 'sharp';
import {writeFile,mkdir} from 'node:fs/promises';

export const directions=['down','down-right','right','up-right','up'];
export const output='public/survival/field-motion';
export async function crop(file,left,top,width,height){
 return sharp('public/survival/'+file).ensureAlpha().extract({left,top,width,height}).png().toBuffer();
}
export function svg(width,height,content){
 return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${content}</svg>`);
}
export async function layer(base,...layers){
 return sharp(base).composite(layers.map(input=>Buffer.isBuffer(input)?{input}:input)).png().toBuffer();
}
export async function mask(art,path,outline=0){
 const {width,height}=await sharp(art).metadata();
 const shape=(style)=>svg(width,height,`<path d="${path}" stroke-linejoin="round" ${style}/>`);
 const cut=await layer(art,{input:shape('fill="white"'),blend:'dest-in'});
 if(!outline)return cut;
 return layer(shape(`stroke="#24140f" fill="none" stroke-width="${outline}"`),cut);
}
const parts=[];
const round=v=>Math.round(v*1000)/1000;
// Store a source rectangle followed by its exact world-space destination.
// The sleeve and palm have their own joint pivots. All other parts share the sole pivot.
export async function part(name,input,origin,scale){
 const {data,info}=await sharp(input).trim({threshold:1}).png().toBuffer({resolveWithObject:true});
 const [kx,ky]=Array.isArray(scale)?scale:[scale,scale];
 const x=-(origin[0]+info.trimOffsetLeft)*kx,y=-(origin[1]+info.trimOffsetTop)*ky;
 parts.push({name,input:data,width:info.width,height:info.height,dest:[x,y,info.width*kx,info.height*ky].map(round)});
}
export async function pack(){
 await mkdir(output,{recursive:true});
 // Fill unused shelf ends with shorter pieces. Leave two pixels of transparent
 // padding on every side, including the outer edge of the atlas.
 let totalHeight=0;
 const shelves=[];
 const entries={},layers=[];
 for(const {name,input,width,height,dest} of parts.sort((a,b)=>b.height-a.height)){
  let row=shelves.find(r=>r.x+width+2<=2048);
  if(!row){row={x:2,y:totalHeight+2};shelves.push(row);totalHeight+=height+4}
  const {x,y}=row;
  entries[name]=[x,y,width,height,...dest];
  layers.push({input,left:x,top:y});
  row.x+=width+4;
 }
 const height=totalHeight;
 if(height>2048)throw new Error(`Upper atlas too large (${height})`);
 const file=output+'/upper.webp';
 await sharp({create:{width:2048,height,channels:4,background:'#0000'}}).composite(layers).webp({lossless:true}).toFile(file);
 await writeFile('src/field-upper.json','{\n'+Object.keys(entries).sort().map(key=>'  '+JSON.stringify(key)+': '+JSON.stringify(entries[key])).join(',\n')+'\n}\n');
 console.log(`${parts.length} cuts • 2048 × ${height} • ${file}`);
}
