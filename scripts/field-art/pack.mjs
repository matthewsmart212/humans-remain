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
 let {data,info}=await sharp(input).trim({threshold:1}).png().toBuffer({resolveWithObject:true});
 const [kx,ky]=Array.isArray(scale)?scale:[scale,scale];
 const x=-(origin[0]+info.trimOffsetLeft)*kx,y=-(origin[1]+info.trimOffsetTop)*ky;
 const {width,height}=info;
 const dest=[x,y,width*kx,height*ky].map(round);
 // The broad cloth panels, especially the Medic's two layers of cape, can
 // use three source pixels per play pixel. Keep exact original positions,
 // unscaled face paintings, hands, sleeves and the approved Hunter cuts.
 if(!name.startsWith('hunter/')&&/\/(body|cape|collar)$/.test(name)){
  ({data,info}=await sharp(data).resize(Math.ceil(width*.8),Math.ceil(height*.8),{fit:'fill'})
   .png().toBuffer({resolveWithObject:true}));
 }
 parts.push({name,input:data,width:info.width,height:info.height,dest});
}
export async function pack(){
 await mkdir(output,{recursive:true});
 // Bottom-left rectangle packing. Keep every maximal free rectangle so
 // smaller cuffs can fill the gaps between coats. Two transparent pixels
 // surround every cut, even at the outer edges of the mobile texture.
 let free=[{x:0,y:0,w:2048,h:2048}],height=0;
 const entries={},layers=[];
 for(const cut of parts.sort((a,b)=>b.width*b.height-a.width*a.height)){
  const w=cut.width+4,h=cut.height+4;
  const slot=free.filter(r=>r.w>=w&&r.h>=h).sort((a,b)=>a.y-b.y||a.x-b.x)[0];
  if(!slot)throw Error('Upper atlas exceeds 2048 at '+cut.name);
  const {x,y}=slot,right=x+w,bottom=y+h;
  entries[cut.name]=[x+2,y+2,cut.width,cut.height,...cut.dest];
  layers.push({input:cut.input,left:x+2,top:y+2});
  height=Math.max(height,bottom);
  const spans=[];
  for(const r of free){
   const end=r.x+r.w,base=r.y+r.h;
   if(x>=end||y>=base||right<=r.x||bottom<=r.y){spans.push(r);continue}
   if(r.x<x)spans.push({...r,w:x-r.x});
   if(r.y<y)spans.push({...r,h:y-r.y});
   if(end>right)spans.push({...r,x:right,w:end-right});
   if(base>bottom)spans.push({...r,y:bottom,h:base-bottom});
  }
  // Drop enclosed rectangles. Break ties so one identical rectangle survives.
  free=spans.filter((a,i)=>!spans.some((b,j)=>
   (i<j||a.w<b.w||a.h<b.h)&&a.x>=b.x&&a.y>=b.y&&a.x+a.w<=b.x+b.w&&a.y+a.h<=b.y+b.h));
 }
 const file=output+'/upper.webp';
 await sharp({create:{width:2048,height,channels:4,background:'#0000'}}).composite(layers).webp({lossless:true}).toFile(file);
 await writeFile('src/field-upper.json','{\n'+Object.keys(entries).sort().map(key=>'  '+JSON.stringify(key)+': '+JSON.stringify(entries[key])).join(',\n')+'\n}\n');
 console.log(`${parts.length} cuts • 2048 × ${height} • ${file}`);
}
