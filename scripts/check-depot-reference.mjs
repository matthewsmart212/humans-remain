// Verify the registered live yard, the boundary with the surrounding terrain, and the packed wall artwork.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import sharp from 'sharp';

const assets='public/survival/reclamation-walls-v1';
const read=(source)=>sharp(source).ensureAlpha().raw().toBuffer({resolveWithObject:true});
const rgb=(pixels,x,y)=>pixels.data.subarray(4*(y*pixels.info.width+x),4*(y*pixels.info.width+x)+3);
const diff=(a,b)=>Math.abs(a[0]-b[0])+Math.abs(a[1]-b[1])+Math.abs(a[2]-b[2]);

export async function checkDepotReferenceViews(directory){
 const [art,live,ground,fallback]=await Promise.all([join(assets,'yard-overview.webp'),join(directory,'district-overview.png'),join(directory,'world-ground.png'),join(directory,'district-without-lower-surface.png')].map(read));
 for(const image of [art,live,ground,fallback])assert.deepEqual([image.info.width,image.info.height],[1536,1024],'Cameras align to the approved layout');
 for(const [name,x,y] of [['upper deck',751,180],['lower deck',815,359],['main stair',520,500],['front gate',747,963],['back wall',689,43],['side wall',1451,466]]){
  assert(art.data[4*(y*1536+x)+3]>240,name+' is painted at the registered position');
  assert(diff(rgb(live,x,y),rgb(ground,x,y))>20,name+' appears over the world ground');
 }
 let pavingDifference=0,samples=0;
 for(let y=780;y<810;y+=3)for(let x=560;x<620;x+=3){
  pavingDifference+=diff(rgb(live,x,y),rgb(ground,x,y));
  samples++;
 }
 assert(pavingDifference/samples>20,'Yard paving appears across the lower court');
 for(const [name,x,y] of [['outside the left perimeter',12,690],['outside the east opening',1490,878]]){
  assert.equal(art.data[4*(1536*y+x)+3],0,name+' should use transparent pixels');
  for(let yy=y-3;yy<=y+3;yy++)for(let xx=x-3;xx<=x+3;xx++){
   assert(diff(rgb(live,xx,yy),rgb(ground,xx,yy))<=4,name+' keeps the actual world terrain visible');
  }
 }
 // The overview is registered one-to-one with the yard survey. Compare the
 // actual rendered pixels to the same frame with only the surface suppressed.
 function surfaceDifference(left,top,width,height){
  let total=0,count=0;
  for(let y=top;y<top+height;y+=3)for(let x=left;x<left+width;x+=3){
   total+=diff(rgb(live,x,y),rgb(fallback,x,y));
   count++;
  }
  return total/count;
 }
 assert(surfaceDifference(620,750,225,100)>8,'The registered surface changes the open lower apron');
 for(const [name,x,y,width,height] of [
  ['upper terrace',560,145,170,80],['middle terrace',620,333,230,65],
  ['outside the east wall',1450,855,80,90],['outside the west wall',0,735,28,100],
 ]){
  assert(surfaceDifference(x,y,width,height)<1,name+' retains the existing ground');
 }
 const colours=new Set();
 for(let y=600;y<800;y+=3)for(let x=680;x<980;x+=3)colours.add(rgb(live,x,y).join(','));
 assert(colours.size>250,'The lower courtyard retains texture at overview scale');
 // Compare each 5× tile in its own 384×512 survey cell, accounting for transparent trims and sampling gutters.
 const manifest=JSON.parse(readFileSync('src/yard-shell-tiles.json','utf8'));
 assert.equal(manifest.tiles.length,8);
 for(const [index,tile] of manifest.tiles.entries()){
  const col=index%4,row=Math.floor(index/4);
  const input=await sharp(join(assets,tile.filename)).extract({left:tile.sourceX,top:tile.sourceY,width:tile.width,height:tile.height}).png().toBuffer();
  const padded=await sharp({create:{width:1920,height:2560,channels:4,background:{r:0,g:0,b:0,alpha:0}}})
   .composite([{input,left:tile.x-col*1920,top:tile.y-row*2560}]).png().toBuffer();
  const small=await sharp(padded).resize(384,512).ensureAlpha().raw().toBuffer();
  let alphaError=0,colourError=0,ink=0;
  for(let y=0;y<512;y++)for(let x=0;x<384;x++){
   const i=4*(y*384+x),j=4*((y+row*512)*1536+x+col*384);
   alphaError+=Math.abs(small[i+3]-art.data[j+3]);
   if(small[i+3]<240||art.data[j+3]<240)continue;
   colourError+=diff(small.subarray(i,i+3),art.data.subarray(j,j+3));ink++;
  }
  assert(ink>1000&&alphaError/(384*512)<2&&colourError/(3*ink)<10,tile.filename+' detail or alpha is misregistered');
 }
 console.log('Yard reference verified against both terrain passes and all eight registered detail textures.');
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 await checkDepotReferenceViews(resolve(process.argv[2]||'.qa/depot-render'));
}
