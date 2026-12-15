// Five full paintings from the original Scrap Runner. Register the visible
// silhouette, not the outer edges of the source sheet's transparent gutters.
import sharp from 'sharp';
import {crop,directions,layer,mask,svg} from './pack.mjs';
import {blink} from './engineer-head.mjs';

// Source window, jaw/nape cut in that window, and eye sockets for the
// alternate whole-head blink. Only the front three paintings show eyes.
const cuts=[
 [[56,15,200,161],
  'M0 127H24Q26 145 52 142C70 167 130 167 149 141Q158 142 166 135H200V0H0Z',
  [[78,131,7.65,13.1],[128.7,129,7.95,13.1]]],
 [[59,320,203,161],
  'M0 139H31L34 151L49 146Q58 154 73 149C98 168 152 159 162 132L171 124H203V0H0Z',
  [[113.6,134.6,7.65,13.1],[153.1,120.3,6.8,13.3]]],
 [[56,629,198,161],
  'M0 148H40L40 153Q49 155 62 151L62 159Q74 158 87 150Q97 157 110 153Q141 163 158 146H198V0H0Z',
  [[157.4,123,6.55,13.9]]],
 [[61,931,197,164],
  'M0 144H44L45 154L63 149Q75 167 84 158L103 157L104 163Q114 162 127 148Q135 151 139 148Q150 148 157 143H197V0H0Z'],
 [[111,22,194,162],
  'M0 132H28Q32 141 45 142Q56 154 66 151Q77 159 86 159L84 153Q94 160 108 159L106 154Q116 157 122 154L138 142Q154 143 160 134H194V0H0Z']
];

// The first warm skin pixels, followed by the pigment ramp for the original
// shadows, midtones and reflected light in the tousled locks.
const skinStarts=[78,77,81,115,115];
const indigo=[
 [0,0,0,0],[16,13,10,19],[31,23,22,37],[48,34,35,56],[64,49,51,79],
 [109,100,107,145],[143,140,141,164],[170,214,153,116],[204,255,197,130],[255,255,239,215]
];
const tones=Array.from({length:256},(_,n)=>{
 const j=Math.max(1,indigo.findIndex(([l])=>l>=n));
 const a=indigo[j-1],b=indigo[j];
 return [1,2,3].map(c=>Math.round(a[c]+(b[c]-a[c])*(n-a[0])/(b[0]-a[0])));
});

// The part, projected width and height, rake, and contour to remove the
// old crown. The windblown tips turn away from us after the profile.
const crowns=[
 [119,51,1,1,0,'M0 9H43Q60 25 92 17L111 19Q123 28 132 33L148 16H200V0H0Z'],
 [136,52,.94,1,-6,'M0 9H48Q65 16 87 16L123 18Q138 29 146 33L159 11H203V0H0Z'],
 [143,47,.70,.89,-17,'M0 3H86Q112 9 130 19L141 22L147 32L159 11H198V0H0Z'],
 [121,44,-.62,.84,20,'M0 4H78Q101 8 118 24L128 16L145 10L169 19L175 38L168 44L187 52H197V0H0Z'],
 [106,54,-.92,1.06,6,'M0 3H80Q97 10 102 28L122 17H194V0H0Z']
];
function crown(i,w,h){
 const [x,y,sx,sy,tilt]=crowns[i];
 return svg(w,h,`<defs>
  <linearGradient id="steel" x2=".1" y2="1">
   <stop stop-color="#151121"/><stop offset=".24" stop-color="#343555"/>
   <stop offset=".51" stop-color="#2e314b"/><stop offset=".83" stop-color="#202039"/><stop offset="1" stop-color="#100c17"/>
  </linearGradient>
  <linearGradient id="light" x2="1" y2=".1">
   <stop stop-color="#504966"/><stop offset=".42" stop-color="#7e849a"/><stop offset="1" stop-color="#dc986f"/>
  </linearGradient>
 </defs>
 <g transform="translate(${x} ${y}) skewX(${tilt}) scale(${sx} ${sy})" stroke-linejoin="round">
  <g stroke="#09070e" stroke-width="3" fill="url(#steel)">
   <path d="M-1 -1Q-1 -21 -28 -45Q0 -45 6 -24Q11 -9 -1 -1Z"/>
   <path d="M0 0C-11 -24 -41 -10 -65 -27Q-78 -35 -83 -47C-50 -36 -26 -55 -9 -26Q-1 -16 0 0Z"/>
   <path d="M-2 -2C-23 -28 -47 -26 -68 -18Q-77 -15 -92 -22Q-80 0 -51 -6C-30 -11 -17 -14 -2 -2Z"/>
  </g>
  <path d="M-81 -44Q-73 -29 -44 -30C-29 -30 -17 -24 -4 -9Q-22 -25 -40 -24Q-71 -25 -81 -44" fill="#0a0714" opacity=".38"/>
  <path d="M-70 -41Q-50 -40 -37 -40C-24 -38 -18 -35 -11 -25Q-23 -34 -33 -33L-30 -35Q-58 -36 -70 -41M-17 -41Q3 -37 4 -20L0 -27L0 -23Q-3 -36 -17 -41" fill="url(#light)"/>
  <path d="M-83 -17L-76 -16L-78 -15Q-65 -15 -49 -20L-50 -18L-40 -19L-44 -16L-36 -16Q-59 -14 -66 -11L-64 -13Q-77 -11 -83 -17M-22 -15L-15 -13L-8 -8Z" fill="#656885" opacity=".72"/>
  <path d="M-37 -39Q-22 -37 -17 -32L-25 -35L-23 -33Z" fill="#c2b7ba"/>
  <path d="M-70 -36Q-53 -30 -44 -34L-43 -32L-38 -33L-47 -30Q-62 -31 -70 -36M-75 -10L-64 -8L-55 -10L-57 -8Q-70 -6 -75 -10" fill="#565679" opacity=".42"/>
  <path d="M-48 -38L-30 -37L-33 -36L-27 -35L-39 -35Z M-16 -40Q-4 -36 1 -27L-5 -32L-5 -31Z" fill="#f6bd81" opacity=".7"/>
  <path d="M-70 -15L-55 -18L-60 -16L-58 -15L-65 -15L-65 -14Z" fill="#a09cb7" opacity=".58"/>
  <path d="M-13 -13Q-2 -6 0 -1Q-7 -9 -13 -13" fill="#eca878"/>
 </g>`);
}

// A linen plaster across the bridge of the nose. It foreshortens to a
// sliver in profile and stays on the bridge through the mirrored views.
const plaster=[
 [103,139,1,1,0],[136.5,137,.84,1,-13],[153.6,141.8,.30,.62,-15]
];
function dressing(i,w,h){
 const [x,y,sx,sy,a]=plaster[i];
 return svg(w,h,`<g transform="translate(${x} ${y}) rotate(${a}) scale(${sx} ${sy})">
  <rect x="-13" y="-4" width="26" height="11" rx="3" fill="#a2441a" opacity=".46"/>
  <rect x="-13" y="-5" width="26" height="10" rx="2.8" fill="#efd4a0" stroke="#733419" stroke-width="1.5"/>
  <path d="M-12 -1Q-12 -4 -10 -4L11 -4L-6 -2Z" fill="#fffce1"/>
  <path d="M-12 2L12 1Q12 4 10 4H-10Q-12 4 -12 2" fill="#d69860"/>
  <path d="M-5 -4H5V3L-5 4Z" fill="#fff3cd"/>
  <path d="M-9 0h.2M9 0h.2" stroke="#965533" stroke-width="2" stroke-linecap="round"/>
 </g>`);
}

export async function survivorHead(view){
 const i=directions.indexOf(view);
 const [rect,outline,eyes]=cuts[i];
 const sheet=i<4?'a':'b';
 const src=await crop('scrap-runner/motion-'+sheet+'-v1.webp',...rect);
 const {data,info}=await sharp(await mask(src,outline)).raw().toBuffer({resolveWithObject:true});
 for(let k=0;k<data.length;k+=4){
  if(data[k+3]>244)data[k+3]=255;
  const r=data[k],g=data[k+1],b=data[k+2];
  const y=Math.floor(k/4/info.width);
  const skin=Math.min(1,Math.max(0,(y-skinStarts[i])/9))*Math.min(1,Math.max(0,(r-b-60)/39));
  const tone=tones[Math.round(.3*r+.5*g+.2*b)];
  for(let c=0;c<3;c++)data[k+c]=Math.round(data[k+c]*skin+tone[c]*(1-skin));
 }
 // Continue the dark ink across the nape where the original cream coat
 // meets a curled lock. Keep the exact transparency of the cut.
 const contour=crowns[i][5];
 const edge=svg(info.width,info.height,`<path d="${outline} ${contour}" fill="none" stroke="#120d0e" stroke-width="3.6" stroke-linejoin="round"/>`);
 const cut=svg(info.width,info.height,`<path d="${contour}"/>`);
 const crest=await sharp(crown(i,info.width,info.height)).blur(.45).png().toBuffer();
 const face=await sharp(data,{raw:info}).composite([
  {input:edge,blend:'atop'},{input:cut,blend:'dest-out'},{input:crest}
 ]).png().toBuffer();
 // Fit both frames to the same 50% alpha contour. Keep the crown two
 // source pixels below the top of Hunter’s standing frame.
 const frame=async input=>{
  const art=eyes?await layer(input,dressing(i,info.width,info.height)):input;
  const head=await sharp(art).trim({threshold:126}).resize(258,218,{fit:'fill'}).png().toBuffer();
  return layer(svg(283,436,''),{input:head,left:13,top:2});
 };
 const head=await frame(face);
 if(!eyes)return {head};
 return {head,blink:await frame(await blink(face,eyes))};
}
