// Two hand-painted heads from the original Engineer sheets. Register the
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
const bun=[
 [260,1,141,'M0 151H50L63 159L60 147Q105 161 144 146L141 159L155 155L166 150H200V0H0Z'],
 [262,2,142,'M0 151H70L75 145L81 145L93 159L92 147Q124 155 146 146L144 157L163 148H200V0H0Z'],
 [261,1,141,'M0 151H83L86 150L107 154L120 158L119 148Q142 154 156 141H200V0H0Z'],
 [259,2,141,'M0 149H63L69 145L83 149L91 151L97 148L115 147L125 143L139 154L135 144L158 135H200V0H0Z'],
 [260,2,141,'M0 144H56L71 149L69 142L90 143L98 146L108 143L128 141L127 147L145 140H200V0H0Z']
];
// Coordinates on the original paintings. The blink is baked into an
// entire replacement frame with exactly the open head's alpha and pivot.
const closed=[
 [[[143,146,6.2,10],[185,145,6.1,10]],[[161,148,6.2,10],[201.5,141,5.1,10]],[[196.5,134.7,6.5,11.65]]],
 [[[80.5,121.5,5.8,11.8],[124.5,121,6,11.7]],[[116.5,119.5,5.1,12],[150.5,117.5,3.9,11.7]],[[146,118,4.8,12]]],
];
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

export async function engineerHead(view,alternate){
 const i=directions.indexOf(view);
 let original;
 if(alternate){
  const heading=['south','southeast','east','northeast','north'][i];
  original=await crop('engineer-v2/walk-'+heading+'.webp',0,0,200,294);
 }else{
  const sheet=i<3?'front':'rear';
  original=await crop('engineer-v2/'+sheet+'.webp',0,[0,1,2,1,0][i]*314,314,314);
  if(i===3)original=await sharp(original).flop().png().toBuffer();
 }
 const [width,top,centre,path]=(alternate?bun:tousled)[i];
 const {data,info}=await sharp(await mask(original,path)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 for(let k=0;k<data.length;k+=4){
  if(data[k+3]>244)data[k+3]=255;
  // Match the warm front painting through the turn. The original east
  // sheet leans olive and the rear sheets cast a red light on the bun.
  if(!alternate||i<2)continue;
  const red=data[k],green=data[k+1],blue=data[k+2];
  const amount=Math.max(0,Math.min(1,(red-green)/26,(230-red)/24,(red-20)/24));
  const shift=(channel,target)=>Math.round(channel+(target-channel)*amount);
  data[k+1]=shift(green,green*.2+.8*(red*.59+2));
  data[k+2]=shift(blue,blue*.21+.79*(red*.32+7));
 }
 let face=await sharp(data,{raw:info}).png().toBuffer();
 // Continue the top contour across the flat crop of the southeast bun.
 if(alternate&&i===1)face=await layer(face,svg(200,294,
  '<path d="M46 9Q58 -3 79 3Q85 5 90 10L75 7L64 6L55 8Z" fill="#974e29"/>'+
  '<path d="M45 10Q62 -7 87 7" stroke="#281311" stroke-width="2.8" stroke-linecap="round" fill="none"/>'+
  '<path d="M53 7Q63 2 74 5L66 5L64 7Z" fill="#e39659"/>'));

 const trimmed=await sharp(face).trim({threshold:3}).png().toBuffer();
 const {width:sw,height:sh}=await sharp(trimmed).metadata();
 const frame=async input=>{
  // Remove the faint compression halo above the original tousled peaks.
  // Its varying height makes diagonal turns appear to dip at walking scale.
  const halo=alternate?0:[1,3,1,2,1][i];
  const art=await sharp(input).extract({left:0,top:halo,width:sw,height:sh-halo}).resize(width,220-top,{fit:'fill'}).png().toBuffer();
  return layer(svg(283,436,''),{input:art,left:centre-Math.round(width/2),top});
 };
 const head=await frame(trimmed);
 if(i>2)return {head};
 const shut=await sharp(await blink(face,closed[+alternate][i])).trim({threshold:3}).png().toBuffer();
 const size=await sharp(shut).metadata();
 if(size.width!==sw||size.height!==sh)throw Error('Blink changed the hairline');
 return {head,blink:await frame(shut)};
}
