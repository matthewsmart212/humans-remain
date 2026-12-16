// The dark-haired alternate from the original Engineer sheets. Register the
// whole silhouette to the neck in Hunter's standing frame (283 × 436).
// Each tuple is the fitted width, top, centre and jaw/hair contour.
import sharp from 'sharp';
import {crop,directions,mask,layer,svg} from './pack.mjs';

const tousled=[
 [262,0,141,'M0 149H96Q103 159 125 155Q145 180 193 162L207 152L230 156H314V0H0Z'],
 [267,0,143,'M0 154H106L118 159L137 158Q178 185 212 154L225 146H314V0H0Z'],
 [264,1,142,'M0 157H108L120 160L129 157L141 158L154 154Q184 173 213 152L226 143H314V0H0Z'],
 [263,0,141,'M0 148H100L117 157L131 157L140 161H165L177 157Q206 165 218 144H314V0H0Z'],
 [261,0,141,'M0 147H99L112 156L121 155L135 164L150 161L163 161L181 157L197 161L211 149H314V0H0Z'],
];
// Coordinates on the original paintings. The blink is baked into an
// entire replacement frame with exactly the open head's alpha and pivot.
const closed=[[[143,146,6.2,10],[185,145,6.1,10]],[[161,148,6.2,10],[201.5,141,5.1,10]],[[196.5,134.7,6.5,11.65]]];
export async function blink(input,sockets){
 const {data,info}=await sharp(input).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const pixel=(x,y)=>(y*info.width+x)*4;
 let ink='';
 for(const [cx,cy,w,h] of sockets){
  // Interpolate between nearby cheek tones to retain the original lighting.
  const samples=[];
  for(let y=Math.floor(cy-h-5);y<=cy+h+5;y++)for(let x=Math.floor(cx-w-5);x<=cx+w+5;x++){
   const k=pixel(x,y);
   // Sample the perimeter. Exclude sparkles and the antialiased pupil.
   if(Math.hypot((x-cx)/w,(y-cy)/h)>1.08&&data[k]>202&&data[k+1]>112&&data[k+3]===255)
    samples.push([x,y,[data[k],data[k+1],data[k+2]]]);
  }
  if(!samples.length)throw Error('No cheek samples '+cx+','+cy);
  for(let y=Math.floor(cy-h-2);y<=cy+h+2;y++)for(let x=Math.floor(cx-w-2);x<=cx+w+2;x++){
   const distance=Math.hypot((x-cx)/(w+1),(y-cy)/(h+1));
   if(distance>=1.19)continue;
   let weight=0;
   const rgb=[0,0,0];
   for(const [u,v,paint] of samples){
    const q=1/(1+(x-u)**2+(y-v)**2)**1.5;
    weight+=q;
    for(let c=0;c<3;c++)rgb[c]+=q*paint[c];
   }
   const k=pixel(x,y);
   const mix=.5+.5*Math.cos(Math.PI*Math.max(0,(distance-.99)/.2));
   for(let c=0;c<3;c++)data[k+c]=Math.round(mix*rgb[c]/weight+(1-mix)*data[k+c]);
  }
  ink+='<path d="M'+(cx-w)+' '+cy+'q'+w+' 4 '+(2*w)+' 0" stroke="#26110e" stroke-width="2.75" fill="none" stroke-linecap="round"/>';
 }
 return sharp(data,{raw:info}).composite([{input:svg(info.width,info.height,ink)}]).png().toBuffer();
}

export async function alternateHead(view){
 const i=directions.indexOf(view);
 const sheet=i<3?'front':'rear';
 let original=await crop('engineer-v2/'+sheet+'.webp',0,[0,1,2,1,0][i]*314,314,314);
 if(i===3)original=await sharp(original).flop().png().toBuffer();
 const [width,top,centre,path]=tousled[i];
 const {data,info}=await sharp(await mask(original,path)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 for(let k=0;k<data.length;k+=4){
  if(data[k+3]>244)data[k+3]=255;
 }
 const face=await sharp(data,{raw:info}).png().toBuffer();
 const trimmed=await sharp(face).trim({threshold:3}).png().toBuffer();
 const {width:sw,height:sh}=await sharp(trimmed).metadata();
 const frame=async input=>{
  // Remove the faint compression halo above the original tousled peaks.
  // Its varying height makes diagonal turns appear to dip at walking scale.
  const halo=[1,3,1,2,1][i];
  const art=await sharp(input).extract({left:0,top:halo,width:sw,height:sh-halo}).resize(width,220-top,{fit:'fill'}).png().toBuffer();
  return layer(svg(283,436,''),{input:art,left:centre-Math.round(width/2),top});
 };
 const head=await frame(trimmed);
 if(i>2)return {head};
 const shut=await sharp(await blink(face,closed[i])).trim({threshold:3}).png().toBuffer();
 const size=await sharp(shut).metadata();
 if(size.width!==sw||size.height!==sh)throw Error('Blink changed the hairline');
 return {head,blink:await frame(shut)};
}
