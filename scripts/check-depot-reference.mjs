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

// The shell collision is at ground level. Tall pier artwork can still hide a
// rail in this oblique view, so also sample the two rails and sleeper ends against its alpha.
export async function checkDepotRailOpening(mainLine){
 const shell=await read(join(assets,'yard-overview.webp'));
 let stations=0;
 for(let i=1;i<mainLine.length;i++){
  const [x,y]=mainLine[i-1],[u,v]=mainLine[i];
  if(x<1290||x>1450||y>940)continue;
  const dx=u-x,dy=(v-y)/.60,length=Math.hypot(dx,dy);
  for(let step=1;step<=8;step++){
   for(const offset of [-19,-11,0,11,19]){
    const px=Math.round(x+step/8*dx+offset*dy/length);
    const py=Math.round(y+step/8*(v-y)-offset*.60*dx/length);
    const alpha=shell.data[4*(py*shell.info.width+px)+3];
    assert(alpha<32,'Rail and sleeper ends clear the painted east pillars at '+[px,py]);
   }
   stations++;
  }
 }
 assert(stations>30,'The main line passes through the surveyed east opening');
}

export async function checkDepotReferenceViews(directory){
 const [art,live,ground,bare]=await Promise.all([join(assets,'yard-overview.webp'),join(directory,'district-overview.png'),join(directory,'world-ground.png'),join(directory,'yard-without-floor.png')].map(read));
 for(const image of [art,live,ground,bare])assert.deepEqual([image.info.width,image.info.height],[1536,1024],'Cameras align to the approved layout');
 for(const [name,x,y] of [['upper deck',751,180],['middle deck',815,359],['main stair',520,500],['front gate',747,963],['back wall',689,43],['side wall',1451,466]]){
  assert(art.data[4*(y*1536+x)+3]>240,name+' is painted at the registered position');
  assert(diff(rgb(live,x,y),rgb(ground,x,y))>20,name+' appears over the world ground');
 }
 for(const [name,x,y] of [['outside the left perimeter',12,690],['south of the rail approach',1504,947]]){
  assert.equal(art.data[4*(1536*y+x)+3],0,name+' should use transparent pixels');
  for(let yy=y-3;yy<=y+3;yy++)for(let xx=x-3;xx<=x+3;xx++){
   assert(diff(rgb(live,xx,yy),rgb(ground,xx,yy))<=4,name+' keeps the actual world terrain visible');
  }
 }
 // The overview maps one pixel to one survey unit. The first frame shows the
 // normal world floor, the second retains the yard shell, rails and fixtures.
 function compare(reference,left,top,width,height){
  let same=0,total=0,count=0;
  for(let y=top;y<top+height;y+=2)for(let x=left;x<left+width;x+=2){
   const difference=diff(rgb(live,x,y),rgb(reference,x,y));
   if(difference<=3)same++;
   total+=difference;
   count++;
  }
  return {matching:same/count,mean:total/count};
 }
 for(const [label,x,y,width,height] of [
  ['north of the engine house',590,520,85,56],['central apron',748,812,108,82],
  ['east side of the lower yard',1317,690,70,65],
 ]){
  assert(compare(bare,x,y,width,height).matching<.4,label+' displays the new yard surface');
 }
 for(const [name,x,y,width,height] of [
  ['upper terrace',680,160,60,52],['middle terrace',740,350,90,45],
 ]){
  assert(compare(bare,x,y,width,height).mean>6,name+' displays the stone paving');
 }
 for(const [name,x,y,width,height] of [
  ['outside the east wall',1480,925,42,50],['outside the west wall',0,735,28,100],
  ['front gate',725,957,55,18],['back wall',683,42,16,5],
 ]){
  assert(compare(bare,x,y,width,height).mean<1,name+' keeps the registered world and wall artwork');
 }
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
