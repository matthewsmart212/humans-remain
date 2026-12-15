// Fit all gloves to the original two hand paintings, so the contact point
// never changes when a player puts a glove on or draws an item.
import sharp from 'sharp';
import {svg,layer} from './pack.mjs';

const values=[0,28,66,106,140,170,210,255];
function ramp(stops){
 const rgb=stops.map(hex=>Buffer.from(hex,'hex'));
 return Array.from({length:256},(_,n)=>{
  const h=Math.max(1,values.findIndex(v=>n<=v)),a=(n-values[h-1])/(values[h]-values[h-1]);
  return [0,1,2].map(c=>rgb[h-1][c]*(1-a)+rgb[h][c]*a);
 });
}
const leather=ramp(['120c0e','201316','3b2019','633c2c','84503b','aa6d4b','bd825c','f2b778']);

export async function stitchGloves(part,source){
 const {data,info}=await sharp(source).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 for(let i=0;i<data.length;i+=4){
  if(!data[i+3])continue;
  const y=Math.round(.30*data[i]+.59*data[i+1]+.11*data[i+2]);
  const amount=Math.max(0,Math.min(1,(y-22)/28));
  for(let c=0;c<3;c++)data[i+c]=Math.round(data[i+c]*(1-amount)+leather[y][c]*amount);
 }
 const base=await sharp(data,{raw:info}).png().toBuffer();
 if(part==='hand')return base;
 const lines=`<g stroke-linecap="round" stroke-linejoin="round" fill="none">
   <path d="M194 252 Q207 249 215 258 M197 279 Q201 283 205 283" stroke="#efae64" opacity=".57" stroke-width="2.5"/>
   <path d="M217 259 Q226 270 214 285" stroke="#48251e" stroke-width="2.6"/>
   <path d="M217 261 Q223 271 214 282" stroke="#eab270" stroke-dasharray="2 4" stroke-width="1.6"/>
  </g>`;
 return layer(base,{input:svg(288,400,lines),blend:'atop'});
}
