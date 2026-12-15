#!/usr/bin/env node
// Build the common lower-body sheet directly from the registered Hunter paintings.
// Run from the project root. --check verifies both checked-in outputs without writing.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {build} from 'esbuild';
import sharp from 'sharp';

const source=await build({
 stdin:{contents:"export * from './src/hunter-sprites';export * from './src/field-art';",resolveDir:process.cwd()},
 bundle:true,platform:'node',format:'esm',write:false,
});
const {HUNTER_ART,HUNTER_IMAGE_SOURCES,hunterIdleSprite,FIELD_MOTION_IMAGES}=await import('data:text/javascript;base64,'+Buffer.from(source.outputFiles[0].text).toString('base64'));
const atlasPath='public'+FIELD_MOTION_IMAGES.fieldStride,framesPath='src/field-stride-frames.json';
const width=204,height=124,cols=10,rows=16,anchor=[102,104],scale=.4;
const sheet=Buffer.alloc(width*height*cols*rows*4);
const frames={width,height,cols,anchor,scale,views:{}};
let next=0;

// First contact of the canonical right foot, measured on each painted sheet.
// Preserve chronological ordering, including all poses around the wrap.
const contacts={
 down:{walk:3,run:1},
 'down-right':{walk:6,run:11},
 right:{walk:15,run:9},
 'up-right':{walk:17,run:3},
 up:{walk:11,run:6},
};

// Bottom of the lowest occluder in world units above the pivot. The rear hem
// hangs lower than the pouch. Keep an uninterrupted strip of leather below it.
function cutHeight(view,gait,i){
 if(view==='up')return gait==='run'?15:12;
 if(view==='up-right')return gait==='idle'||gait==='run'&&i<2?11:15;
 if(view==='right')return gait==='idle'?12:gait==='run'?15:17;
 if(view==='down-right')return gait==='idle'?14:gait==='walk'&&i>=4&&i<=10?12:gait==='run'?17:16;
 return gait==='run'?14:15;
}

const mix=(a,b,t)=>a+(b-a)*t;
const clamp=(x,low,high)=>Math.min(high,Math.max(low,x));
const round=x=>Math.round(x*100)/100;
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;

// Read one registered source pixel by world coordinate. The original sprint
// drawings have independent scales along each axis and real airborne frames.
function painting(pixels,sprite){
 const [sx,sy,sw,sh]=sprite.crop,[ax,ay]=sprite.anchor;
 const dx=1/(sprite.scaleX??sprite.scale),dy=1/sprite.scale;
 return (x,y)=>{
  const u=Math.floor(x*dx+ax),v=Math.floor(y*dy+ay);
  return u<0||v<0||u>=sw||v>=sh?-1:((sy+v)*pixels.info.width+sx+u)*4;
 };
}

// Follow the painted waist beneath the hood. Search a small neighbourhood for
// the best texture match, excluding arms, soles and the outside of the cape.
function bodyMotion(pixels,poses,gait){
 if(gait==='idle')return [[0,0]];
 const {data}=pixels,ref=poses[0];
 const raw=poses.map(read=>{
  let best=Infinity,motion=[0,0];
  for(let j=-12;j<=12;j++)for(let i=-8;i<=8;i++){
   const dx=i*.5,dy=j*.5;
   let error=(dx*dx+dy*dy)*7;
   for(let y=-52;y<=-32;y+=1)for(let x=-10;x<=10;x+=1){
    const a=ref(x,y),b=read(x+dx,y+dy);
    error+=Math.min(60,Math.abs(data[a]-data[b]));
   }
   if(error<best){best=error;motion=[dy,dx]}
  }
  return motion;
 });
 // Circular filtering keeps the wrap as smooth as an interior pair of frames.
 const center=[0,1].map(k=>mean(raw.map(pair=>pair[k])));
 const limits=[gait==='walk'?1.5:2.6,1.6];
 return raw.map((pair,i)=>pair.map((v,k)=>{
  const a=raw[(i+raw.length-1)%raw.length][k],b=raw[(i+1)%raw.length][k];
  return round(clamp((a+2*v+b)/4-center[k],-limits[k],limits[k]));
 }));
}

// The extended toe rises above the top of a bent calf in side views.
// Each profile gives its inner edge, base height, incline and upper limit.
function toeLimit(view,gait,i){
 if(view==='right'&&gait==='run'&&[1,2,3,4,7,8,9,10].includes(i))return [18,15,1.25,28];
 if(view==='right'&&gait==='walk'&&[4,5,6,7,14,15,16].includes(i))return [18,17,.65,22];
 if(view==='up-right'&&gait==='run'&&[2,3,4,5,11,12,13].includes(i))return [16,15,.95,24];
 if(view==='up-right'&&gait==='walk'&&[0,1,2,14,15,16,17].includes(i))return [16,15,.75,18];
 if(view==='down-right'&&gait==='run'&&[3,4,5,11,12,13].includes(i))return [18,17,.75,22];
 if(view==='down-right'&&gait==='walk'&&[12,13,14,15,16,17,18].includes(i))return [20,16,.8,21];
}

// Keep the original separation, planted soles and lift. The old cloak hides
// the top of the trousers. Carry leather inward under the new hem, softening
// the grain and darkening the fabric as it enters the waist shadow.
async function lowerBody(pixels,read,cut,toe){
 const {data}=pixels;
 const density=2/scale,W=width*2,H=height*2,buffer=Buffer.alloc(W*H*4);
 const opaque=(x,z)=>{const k=read(x,-z);return k>=0&&data[k+3]>127};
 // Stop at the first clear pixel above each toe. On a high kick, the tip
 // of the old cape can be only a few pixels above that outer edge.
 const toeHeights=Array.from({length:W},(_,j)=>{
  const x=(j+.5-W/2)/density;
  if(!toe||x<toe[0])return cut;
  const peak=Math.min(toe[3],toe[1]+(x-toe[0])*toe[2]);
  let z=cut;
  while(z<peak&&opaque(x,z))z+=1/density;
  return z;
 });
 const spans=[];
 for(let j=0;j<W;j++){
  const x=(j+.5-W/2)/density;
  if(!opaque(x,cut))continue;
  if(!spans.length||x-spans.at(-1)[1]>.4)spans.push([x,x]);
  else spans.at(-1)[1]=x;
 }
 const legs=spans.filter(([left,right])=>right-left>3.5);
 assert(legs.length===1||legs.length===2,'Expected one or two visible trouser sections: '+JSON.stringify(legs));
 const top=32;
 for(let row=0;row<H;row++){
  const z=(anchor[1]*2-row-.5)/density;
  if(z>top)continue;
  const t=clamp((z-cut)/(top-cut),0,1);
  const strips=legs.map(([left,right],i)=>{
   const l=mix(left,i?-1:-14,t),r=mix(right,i===legs.length-1?14:1,t);
   return {l,r,left,right};
  });
  for(let j=0;j<W;j++){
   const x=(j+.5-W/2)/density,k=(row*W+j)*4;
   const px=read(x,-z);
   if(z>toeHeights[j]){
    const strip=strips.find(s=>x>=s.l&&x<=s.r);
    if(!strip)continue;
    const {left,right,l,r}=strip;
    const u=mix(left,right,(x-l)/(r-l));
    if(toe&&u>toe[0]+.5&&px>=0&&data[px+3]<128)continue;
    const edge=clamp(Math.min(x-l,r-x)/1.4,.28,1);
    const shadow=1-.69*Math.min(1,t*2.3);
    const blend=clamp((z-cut)/1.6,0,1);
    const radius=Math.min(3,(z-cut)*.65);
    let red=0,green=0,blue=0,n=0;
    for(let s=-3;s<=3;s++){
     const sample=read(clamp(u+radius*s/3,left,right),-cut);
     if(sample<0||data[sample+3]<128)continue;
     red+=data[sample];green+=data[sample+1];blue+=data[sample+2];n++;
    }
    if(!n)continue;
    const soften=(sum,c)=>Math.round(shadow*edge*(px>=0&&data[px+3]>127?mix(data[px+c],sum/n,blend):sum/n));
    buffer[k]=soften(red,0);buffer[k+1]=soften(green,1);buffer[k+2]=soften(blue,2);
    buffer[k+3]=255;
    continue;
   }
   if(px<0||!data[px+3])continue;
   for(let c=0;c<4;c++)buffer[k+c]=data[px+c];
  }
 }
 // A disconnected tip of the original cloak can dip below the cut line.
 // Retain only painted areas connected to a trouser top.
 const queue=[],keep=new Uint8Array(W*H);
 const visit=p=>{if(!keep[p]&&buffer[p*4+3]>=128){keep[p]=1;queue.push(p)}};
 const root=Math.round(anchor[1]*2-density*(top-1));
 for(let x=1;x<W-1;x++)visit(root*W+x);
 for(let n=0;n<queue.length;n++){
  const k=queue[n];
  visit(k-1);visit(k+1);visit(k-W);visit(k+W);
 }
 for(let k=0;k<keep.length;k++){
  if(keep[k])continue;
  const fringe=keep[k-1]||keep[k+1]||keep[k-W]||keep[k+W];
  if(!fringe)buffer[k*4+3]=0;
 }
 return sharp(buffer,{raw:{width:W,height:H,channels:4}}).resize(width,height).raw().toBuffer();
}

for(const [view,contact] of Object.entries(contacts)){
 const groups=frames.views[view]={};
 for(const gait of ['idle','walk','run']){
  const art=gait==='idle'?[hunterIdleSprite(view,0,HUNTER_IMAGE_SOURCES)]:HUNTER_ART[view][gait];
  const url=HUNTER_IMAGE_SOURCES[art[0].sheet];
  const pixels=await sharp('public'+url).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  const poses=art.map(sprite=>painting(pixels,sprite));
  const motion=bodyMotion(pixels,poses,gait);
  groups[gait]={start:next,motion:[]};
  for(let i=0;i<poses.length;i++){
   const id=(i+(contact[gait]??0))%poses.length;
   const raw=await lowerBody(pixels,poses[id],cutHeight(view,gait,id),toeLimit(view,gait,id));
   const left=next%cols*width,top=Math.floor(next/cols)*height;
   for(let y=0;y<height;y++)raw.copy(sheet,((top+y)*cols*width+left)*4,y*width*4,(y+1)*width*4);
   groups[gait].motion.push(motion[id]);
   next++;
  }
 }
}
assert.equal(next,159,'5 planted poses, 88 walk poses, 66 sprint poses');
const atlas=await sharp(sheet,{raw:{width:width*cols,height:height*rows,channels:4}}).webp({lossless:true,effort:4}).toBuffer();
for(const [file,bytes] of [[atlasPath,atlas],[framesPath,Buffer.from(JSON.stringify(frames)+'\n')]]){
 if(process.argv.includes('--check'))assert(readFileSync(file).equals(bytes),'Rebuild '+file+' with node scripts/build-field-stride.mjs');
 else{mkdirSync(dirname(file),{recursive:true});writeFileSync(file,bytes)}
}
console.log(next+' field poses, '+width*cols+' × '+height*rows+', '+Math.round(atlas.length/1024)+' KiB lossless');
