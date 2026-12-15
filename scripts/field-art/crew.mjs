// Lead with the original pigment values, not a tint over the whole sprite.
// Shadow, weave, sunlit folds and frayed edges have separate colour stops.
import sharp from 'sharp';
import {svg,layer} from './pack.mjs';
import {equipment} from './insignia.mjs';

const colours={
 survivor:{
  cloth:['110c10','241415','52221c','973c29','c95734','e98e4f','ffcd85','fff2c9'],
  hair:['100b0f','231516','392528','613d36','97634d','ce8755','ffe0ac','ffffe6'],
  lining:['10090e','301815','6d3827','ae6037','d59054','edb472','ffdb9a','fff6d3'],
 },
 engineer:{
  cloth:['0d090b','1e1414','283039','475766','657986','98a1a2','d5be9e','ffeabb'],
  hair:['0e0a0c','21161c','352326','613f39','88593c','d7844c','ffc285','ffdfb2'],
  lining:['0d090a','301714','653115','a8541b','d68125','f8ac3a','ffd66b','fff7be'],
 },
 medic:{
  cloth:['13090b','201617','173537','236560','368579','73b49a','c4d9af','ffffe2'],
  hair:['10070b','2c1514','6c2d1b','b04f25','e47d34','ffb358','ffdc96','fff6cc'],
  lining:['10060a','36181a','753e2d','b06e46','dda572','efcf9d','fff4ce','fffbe0'],
 }
};
const values=[0,28,66,106,140,170,210,255];
function ramp(stops){
 const rgb=stops.map(hex=>Buffer.from(hex,'hex'));
 return Array.from({length:256},(_,n)=>{
  const h=Math.max(1,values.findIndex(v=>n<=v)),a=(n-values[h-1])/(values[h]-values[h-1]);
  return [0,1,2].map(c=>rgb[h-1][c]*(1-a)+rgb[h][c]*a);
 });
}
const leather=ramp(['120c0e','201316','3b2019','633c2c','84503b','aa6d4b','bd825c','f2b778']);
const palette=Object.fromEntries(Object.entries(colours).map(([role,channels])=>
 [role,Object.fromEntries(Object.entries(channels).map(([key,value])=>[key,ramp(value)]))]));

// Paths use the untrimmed 283 x 436 Hunter frame. Black is unmodified paint,
// red is wool, green is the binding, blue is the hair within the hood.
const openings={
 down:'M37 144 Q78 84 142 68 Q204 81 245 143 L254 178 Q234 218 145 228 Q40 222 34 182 Z',
 'down-right':'M70 175 Q96 112 204 56 L239 75 L283 94 L283 216 L167 228 L102 212 Z',
 right:'M141 181 Q160 120 236 59 L283 61 L283 223 L168 232 Z',
 'up-right':'M242 89 L283 80 L283 231 L215 225 L214 197 Q243 145 242 89Z'
};
const borders={
 down:'M11 219 L22 146 L51 96 L79 72 L118 53 L141 47 L165 52 L200 66 L230 94 L265 143 L269 221 Z',
 'down-right':'M80 222 L48 174 Q59 109 141 60 L179 37 L190 23 L217 42 L277 109 L267 221Z',
 right:'M135 219 L116 182 L130 140 L156 99 L181 72 L217 32 L256 60 L283 84 V236Z',
 'up-right':'M193 217 L186 188 L215 122 Q232 49 187 30 L195 16 L250 60 L256 126 L218 241 Z'
};
const coats={
 down:'M129 300 L132 298 L190 299 L197 349 L168 346 L140 352 L128 351Z',
 'down-right':'M161 294 L207 289 L221 334 L206 345 L166 347Z',
 right:'M105 299 H168 L159 352 L100 352Z'
};
const masks=new Map();
function material(view,part){
 const key=view+'/'+part;
 if(masks.has(key))return masks.get(key);
 let layers='';
 const fill=(d,colour)=>{if(d)layers+='<path fill="'+colour+'" d="'+d+'"/>'};
 if(part==='head'){
  fill('M0 0H283V436H0Z','red');
  fill(borders[view],'lime');
  fill(openings[view],'blue');
 }else if(part==='body')fill(coats[view]??coats.down,'red');
 const map=sharp(svg(283,436,layers)).ensureAlpha().raw().toBuffer();
 masks.set(key,map);
 return map;
}

export async function outfit(role,view,part,source){
 const {data,info}=await sharp(source).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const mask=part==='head'||part==='body'?await material(view,part):null;
 const {hair,lining,cloth}=palette[role];
 for(let i=0;i<data.length;i+=4){
  if(!data[i+3])continue;
  const r=data[i],g=data[i+1],b=data[i+2],y=Math.round(.30*r+.59*g+.11*b);
  if(y<22)continue;
  let paint=cloth,amount=1;
  if(part==='head'){
   if(mask[i+2]>128){
    // Keep the warm reflected light on the face and ears.
    if(view!=='up-right'&&y>165&&b<g*.81)continue;
    amount=Math.min(1,Math.max(0,(176-y)/35));
    paint=hair;
   }else if(mask[i+1]>128){
    // The lining is warmer than the wool. Resolve the stitched edge
    // from the paint to keep its ragged silhouette inside the mask.
    paint=(r-g)>.45*(r-b)?lining:cloth;
   }
  }else if(part==='body'){
   if(mask[i]<128){
    if(role!=='medic')continue;
    const x=(i/4)%283,v=Math.floor(i/1132);
    const bag=view==='right'?x>=167&&v>=307:view==='down-right'?x<=161&&v>=300:x<=126&&v>=300;
    if(!bag)continue;
    amount=.9;
   }
  }else if(part==='collar'||part==='cape'){
   // The frayed edge is picked out in lighter thread on the original.
   // Carry its warm lining through the hem without bleaching the folds.
   const h=Math.floor(i/1132);
   if(h>(part==='cape'?315:235)&&y>144){
    const t=Math.min(1,(y-144)/22)*(role==='engineer'?.61:.75);
    for(let c=0;c<3;c++)data[i+c]=Math.round(cloth[y][c]*(1-t)+lining[y][c]*t);
    continue;
   }
  }else if(part==='sleeve'){
   if(role==='medic')paint=lining;
   else amount=.65;
  }else if(part==='cuff'){
   paint=role==='medic'?lining:leather;
  }else if(part==='hand'||part==='grip'){
   if(role==='survivor')continue;
   paint=leather;
  }
  // Preserve the nearly black ink, including its warm reflected edges.
  amount*=Math.min(1,(y-22)/28);
  for(let c=0;c<3;c++)data[i+c]=Math.round(data[i+c]*(1-amount)+paint[y][c]*amount);
 }
 const base=await sharp(data,{raw:info}).png().toBuffer();
 const details=equipment(role,view,part);
 if(!details)return base;
 const {under,top}=details;
 const back=under?await layer(base,{input:under,blend:'atop'}):base;
 return top?layer(back,{input:top,blend:'atop'}):back;
}
