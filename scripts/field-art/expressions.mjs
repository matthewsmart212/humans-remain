// Additional closed-eye cels for the idle portraits that lack a painted blink.
// [x, y, horizontal radius, vertical radius, tilt] in trimmed head coordinates.
// The hooded three-quarter and profile views already have original blink cels.
import sharp from 'sharp';
import {svg} from './pack.mjs';

const eyes={
 'hunter/down':[[95.5,168,9.6,19,0],[164.5,168,9.6,19,0]],
 'survivor/down':[[78.5,131,7.8,12.8,.03],[129,129,7.4,13.1,.05]],
 'survivor/down-right':[[114,133,7.2,12.8,.01],[154.8,119,6.3,12.8,.13]],
 'survivor/right':[[156,123,5.9,13.6,.15]],
 'engineer/down':[[72.7,125,6.6,11.2,0],[115.2,123,6.7,11.8,.02]],
 'engineer/down-right':[[91,126,7.3,11.1,.03],[131.7,118,5.9,11.2,.08]],
 'engineer/right':[[129,110,6.7,11.9,.01]],
 'medic/down':[[66.7,109,6.6,12,0],[110.7,109,6.6,12,0]],
 'medic/down-right':[[101,114,5.9,12,0],[135.5,112,4.7,11,0]],
 'medic/right':[[130.5,113,4.9,11.1,0]]
};

export async function blinkCel(part){
 const key=part.name.replace(/\/head$/,'');
 const pair=eyes[key];
 if(!pair)return;
 const {width,height}=part;
 const pixels=await sharp(part.input).ensureAlpha().raw().toBuffer();
 let lines='';
 for(const [x,y,a,b,tilt] of pair){
  // Continue the local skin shading across the eyelid. On oblique faces
  // the hair or opposite silhouette can be only a few pixels from an eye.
  const at=(i,j)=>4*(j*width+i);
  const samples=[];
  for(let j=Math.round(y-b-3);j<y+b+4;j++)for(let i=Math.round(x-a-4);i<x+a+4;i++){
   const k=at(i,j);
   if(pixels[k]>(key.startsWith('engineer')?210:239)&&pixels[k+1]>110&&pixels[k+3]>235)samples.push([i,j,k]);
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
    if(!total)throw Error('Missing face paint on '+part.name);
    const alpha=tones[k]<180?1:Math.min(1,(1.07-distance)*4);
    for(let c=0;c<3;c++)pixels[k+c]=Math.round((1-alpha)*tones[k+c]+alpha*weight[c]/total);
   }
  }
  lines+=`<path d="M${x-a} ${y+1} q${a} ${a*.55} ${a*2} 0" stroke="#2a150f" fill="none" stroke-linecap="round" stroke-width="${Math.max(2,a*.42)}"/>`;
 }
 const input=await sharp(pixels,{raw:{width,height,channels:4}}).composite([{input:svg(width,height,lines)}]).png().toBuffer();
 return {...part,name:key+'/blink',input};
}
