import sharp from 'sharp';
import {svg,mask} from './pack.mjs';

// Change only the portion inside the hood. The gear stays planted above
// the brow, and the atlas does not carry 32 copies of identical wool.
export async function expression(source,view,piece){
 const window=piece!=='blink'
  ?'M62 148 Q90 100 141 80 Q191 98 222 149 L218 201 Q143 231 65 202Z'
  :view==='down'?'M91 148 L132 145 L189 141 L197 196 H91Z'
  :view==='down-right'?'M137 141 L226 136 L226 188 L137 191Z'
  :'M201 147 L229 141 V193 H201Z';
 return mask(source,window);
}

// Register the original eyelids over the resting face. Switching entire
// paintings for a blink also moved the eyebrow, chin and goggles for a frame.
// [x, y, radius x, radius y, tilt, original lid x/y, half-width]
const eyes={
 down:[[108.5,168,9.6,19,0],[177.5,168,9.6,19,0]],
 'down-right':[[158.5,163,8.1,18,0,160,177,16],[217,160,6.7,18,0,218,177,11]],
 right:[[216.5,169,6.7,18.6,.06,213,165,12]]
};
export async function closedEyes(source,view,blink){
 const pair=eyes[view];
 const lids=blink?await sharp(blink).ensureAlpha().raw().toBuffer():null;
 const {data:pixels,info:{width,height}}=await sharp(source).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 let lines='';
 for(const [x,y,a,b,tilt,u0,v0,r] of pair){
  // Continue the local skin shading across the eyelid. On oblique faces
  // the hair or opposite silhouette can be only a few pixels from an eye.
  const at=(i,j)=>4*(j*width+i);
  const samples=[];
  for(let j=Math.round(y-b-3);j<y+b+4;j++)for(let i=Math.round(x-a-4);i<x+a+4;i++){
   const k=at(i,j);
   if(pixels[k]>239&&pixels[k+1]>110&&pixels[k+3]>235)samples.push([i,j,k]);
  }
  const tones=Buffer.from(pixels);
  for(let j=Math.floor(y-b-1.6);j<=y+b+1.6;j++){
   const centre=x-(j-y)*tilt;
   for(let i=Math.floor(centre-a-3);i<=centre+a+3;i++){
    const dx=(i-centre)/(a+1.8),dy=(j-y)/(b+1.35);
    const distance=Math.hypot(dx,dy);
    if(distance>1.07)continue;
    const k=at(i,j),weight=[0,0,0];
    let total=0;
    for(const [u,v,z] of samples){
     const q=1/(2+(u-i)**2+(v-j)**2)**1.6;
     for(let c=0;c<3;c++)weight[c]+=q*tones[z+c];
     total+=q;
    }
    if(!total)throw Error('Missing face paint');
    const alpha=tones[k]<180?1:Math.min(1,(1.07-distance)*4);
    for(let c=0;c<3;c++)pixels[k+c]=Math.round((1-alpha)*tones[k+c]+alpha*weight[c]/total);
   }
  }
  if(lids){
   for(let j=-5;j<=5;j++)for(let i=-r;i<=r;i++){
    const src=at(u0+i,v0+j),dest=at(Math.round(x)+i,y+j);
    const ink=Math.max(0,Math.min(1,(210-lids[src])/166));
    for(let c=0;c<3;c++)pixels[dest+c]=Math.round(pixels[dest+c]*(1-ink)+lids[src+c]*ink);
   }
  }else lines+=`<path d="M${x-a} ${y+1} q${a} ${a*.55} ${a*2} 0" stroke="#2a150f" fill="none" stroke-linecap="round" stroke-width="${Math.max(2,a*.42)}"/>`;
 }
 const input=await sharp(pixels,{raw:{width,height,channels:4}}).composite([{input:svg(width,height,lines)}]).png().toBuffer();
 return input;
}
