// Each sheet has three views across the top and two at the lower left.
// Work in the illustrator's coordinates to keep all the hand-painted edges.
// Only the finished 2K atlas and the portraits are shipped with the game.
import sharp from 'sharp';
import {directions,svg,layer} from './pack.mjs';
import {blink} from './engineer-head.mjs';

const cache=new Map();
export function plate(role){
 if(!cache.has(role))cache.set(role,decode(role));
 return cache.get(role);
}
async function decode(role){
 const {data,info}=await sharp('scripts/field-art/models/'+role+'.png')
  .ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const {width,height}=info;
 if(width!==1254||height!==1254)throw Error('Unexpected model sheet '+role);
 // White paper seen between the inked locks must stay transparent. Only
 // neutral tones are paper. Keep the warm highlights on brass and linen.
 for(let i=0;i<data.length;i+=4){
  const high=Math.max(data[i],data[i+1],data[i+2]),low=Math.min(data[i],data[i+1],data[i+2]);
  if(low<24||high-low>Math.min(56,low*.52))continue;
  const alpha=Math.max(0,Math.min(1,(235-low)/207));
  data[i+3]=Math.round(255*alpha);
  for(let c=0;c<3;c++)data[i+c]=Math.max(0,data[i+c]-low+17);
 }
 return {data,info};
}

// Intersect the painting with a custom seam. Seams in a given view share
// the same origin, so the parts fit back together at the collar and waist.
export async function panel(role,index,path){
 const {data,info}=await plate(role);
 const left=(index%3)*418,top=index<3?0:603,width=418,height=600;
 const cut=svg(width,height,`<path transform="translate(${-left} ${-top})" d="${path}"/>`);
 return sharp(data,{raw:info}).extract({left,top,width,height})
  .composite([{input:cut,blend:'dest-in'}]).png().toBuffer();
}

const hair={
 survivor:[
  ['M0 246L138 236Q152 261 208 265Q281 269 301 234L360 234H418V0H0Z',[[187,213,10.9,20.2],[262,213,11,19.9]]],
  ['M418 217L515 220L544 225L562 249L587 248Q612 268 661 265Q704 267 723 241H836V0H418Z',[[644,213,10.6,20.2],[704.5,213,8.6,19.6]]],
  ['M836 234L937 232L958 229Q994 229 1005 256L1015 262L1042 255Q1071 266 1101 265L1160 266H1254V0H836Z',[[1119.5,213,8.4,20.5]]],
  ['M0 842L109 848L176 844L219 844Q255 844 263 870L299 874L365 874H418V603H0Z'],
  ['M418 853L525 857Q554 852 598 856L653 855L706 859H836V603H418Z']
 ],
 engineer:[
  ['M0 280H152L161 272L172 265Q188 261 194 261Q240 269 280 261L309 262L316 282H418V0H0Z',[[196,213,11.3,20.6],[279,211,11.1,20.3]]],
  ['M418 275L572 275L594 261L611 274L635 277L628 257Q697 272 735 239L746 234L731 279H836V0H418Z',[[658,211,11.1,20.4],[727,207,8.7,20.6]]],
  ['M836 289H998L1014 265L1041 252L1060 252L1080 274L1099 285L1101 264L1170 257H1254V0H836Z',[[1141,207.5,6.8,19.4]]],
  ['M0 913H155L174 899L184 888L213 892Q251 887 278 887L301 913H418V603H0Z'],
  ['M418 899L528 900L553 881Q628 895 665 887L691 890L707 911H836V603H418Z']
 ],
 medic:[
  ['M0 264L140 258L166 259Q189 279 237 279Q282 279 302 255L323 264H418V0H0Z',[[202.5,225,11.3,20],[278.4,224.6,11.4,20.3]]],
  ['M418 260H567L594 261Q636 282 677 274Q710 271 730 256H836V0H418Z',[[645,222,11.8,20.5],[709.5,219.5,8.8,19.3]]],
  ['M836 264L934 267L968 269L1003 265L1040 265Q1080 277 1115 273L1163 265H1254V0H836Z',[[1118.5,218,8.5,20.1]]],
  ['M0 876H139L147 877L169 880Q216 864 261 866Q309 877 344 855H418V603H0Z'],
  ['M418 864H508L534 865L556 863L621 874L666 867L713 864L759 878H836V603H418Z']
 ]
};

// Trim the ink, never the white cell. The crown and jaw have the same
// height on every turn. Loose curls can hang a few pixels over the collar.
export async function paintedHead(role,view){
 const index=directions.indexOf(view),[path,sockets]=hair[role][index];
 const input=await panel(role,index,path);
 const {data,info}=await sharp(input).trim({threshold:25}).png().toBuffer({resolveWithObject:true});
 const ox=index%3*418-info.trimOffsetLeft,oy=(index<3?0:603)-info.trimOffsetTop;
 const width=role==='engineer'?264:260,height=role==='engineer'?224:218;
 const frame=async src=>{
  const head=await sharp(src).resize(width,height,{fit:'fill'}).png().toBuffer();
  return layer(svg(283,436,''),{input:head,left:Math.round((283-width)/2),top:2});
 };
 const head=await frame(data);
 if(!sockets)return {head};
 const lids=await blink(data,sockets.map(([x,y,w,h])=>[x-ox,y-oy,w,h]));
 return {head,blink:await frame(lids)};
}
