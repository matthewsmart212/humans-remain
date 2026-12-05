// Preserve the factory-reference survey and reintroduce only material-scale
// detail. The inputs are immutable revisions so running this twice is safe.
// Run from repo root: node scripts/restore-yard-earth-detail.mjs
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import sharp from 'sharp';

const original=process.env.YARD_DETAIL_REVISION??'b5320d0';
const reference=process.env.YARD_LAYOUT_REVISION??'52bef01';
const destination='public/survival/reclamation-robot-yard/';
const frames=JSON.parse(readFileSync('src/robot-yard-floor-pages.json','utf8')).earth;
const atlas='art-source/railworks/walking-materials.webp';
const edge=656,period=560;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const fade=(a,b,n)=>{const t=clamp((n-a)/(b-a),0,1);return t*t*(3-2*t)};
const mix=(a,b,t)=>a+(b-a)*t;
const mod=(n,m)=>((n%m)+m)%m;
const rgbLum=(r,g,b)=>r*.2126+g*.7152+b*.0722;
const blob=(ref,path)=>execFileSync('git',['show',ref+':'+path],{maxBuffer:8*1024*1024});

function luma(data,channels){
 const result=Buffer.alloc(data.length/channels);
 for(let j=0;j<result.length;j++){
  const i=j*channels;
  result[j]=Math.round(rgbLum(data[i],data[i+1],data[i+2]));
 }
 return result;
}
function blur(data,width,height,sigma){
 return sharp(data,{raw:{width,height,channels:1}}).blur(sigma).toColourspace('b-w').raw().toBuffer();
}
async function material(left,top){
 const {data}=await sharp(atlas).extract({left,top,width:edge,height:edge}).removeAlpha().raw().toBuffer({resolveWithObject:true});
 const l=luma(data,3);
 const b=await blur(l,edge,edge,8);
 return Float32Array.from(l,(v,i)=>clamp(v-b[i],-39,31));
}
const [gravel,earth]=await Promise.all([material(1590,54),material(56,824)]);
function materialSample(src,x,y){
 const u=mod(Math.floor(x),period),v=mod(Math.floor(y),period);
 const tx=fade(0,edge-period,u),ty=fade(0,edge-period,v);
 const uu=Math.min(edge-1,u+period),vv=Math.min(edge-1,v+period);
 return mix(mix(src[vv*edge+uu],src[vv*edge+u],tx),mix(src[v*edge+uu],src[v*edge+u],tx),ty);
}
async function restore([col,row,gx,gy]){
 const path=destination+'yard-floor-earth-'+col+'-'+row+'.webp';
 const prior=blob(original,path),base=blob(reference,path);
 // The reference treatment never touched these three tiny northern edges.
 if(prior.equals(base))return;
 const [{data,info},{data:old,info:oldInfo}]=await Promise.all([base,prior].map(source=>sharp(source).ensureAlpha().raw().toBuffer({resolveWithObject:true})));
 const {width,height}=info;
 if(width!==oldInfo.width||height!==oldInfo.height)throw Error('Unregistered detail source '+path);
 const baseLuma=luma(data,4),oldLuma=luma(old,4);
 const [baseSoft,oldSoft]=await Promise.all([blur(baseLuma,width,height,2.2),blur(oldLuma,width,height,3.1)]);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=y*width+x,j=i*4,a=data[j+3];
  if(a<128)continue;
  const baseTone=baseLuma[i],existingEdge=baseTone-baseSoft[i];
  const [or,og,ob]=[old[j],old[j+1],old[j+2]];
  const oldVisible=fade(175,248,old[j+3]);
  // Skip the bright ochre plant strokes of the old painted yard. Borrow
  // no old colour, outlines, paving joints or low-frequency composition.
  const oldPlant=fade(11,30,og-ob)*fade(88,133,oldLuma[i]);
  const oldInset=fade(0,10,Math.min(x,y,width-1-x,height-1-y));
  const registered=clamp(oldLuma[i]-oldSoft[i],-11,11)*oldVisible*(1-oldPlant)*oldInset;
  const u=col*1024+x-gx,v=row*1024+y-gy;
  // World-space sampling is continuous over every page gutter. The gentle
  // coordinate warp avoids an obvious repeat at normal walking scale.
  const flow=24*Math.sin(v*.00173+u*.0011),cross=31*Math.sin(u*.00143-v*.00093);
  const d1=materialSample(gravel,u*.94+flow,v*.81+cross);
  const d2=materialSample(earth,u*.77-cross+221,v*.73+flow+83);
  const patch=.37+.19*Math.sin(u*.00461+v*.0032)+.16*Math.sin(v*.0063-u*.00187);
  const strength=fade(27,62,baseTone)*(1-.40*fade(5,16,Math.abs(existingEdge)));
  const contrast=clamp((d1*patch+d2*(1-patch))*.43+registered*.56+clamp(existingEdge,-12,12)*.78,-17,17);
  const delta=contrast*strength*fade(128,246,a);
  for(let c=0;c<3;c++)data[j+c]=clamp(Math.round(data[j+c]+delta),0,255);
 }
 const output=await sharp(data,{raw:{width,height,channels:4}}).webp({quality:89,alphaQuality:100,effort:5,smartSubsample:true}).toBuffer();
 const decoded=await sharp(output).ensureAlpha().raw().toBuffer();
 for(let i=3;i<data.length;i+=4)if(data[i]!==decoded[i])throw Error('Earth alpha changed '+path);
 writeFileSync(path,output);
 console.log(path.split('/').at(-1),Math.round(output.length/1024)+' KiB');
}
for(const frame of frames.pages)await restore(frame);
