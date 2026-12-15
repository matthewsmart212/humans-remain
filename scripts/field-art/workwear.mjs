// The five jacket panels share the shoulder sockets, belt height and hand
// masks of hunter.mjs. Fit the hardware to those panels in the source frame.
// A pocket turned away from us narrows, and vanishes behind its owner.
import sharp from 'sharp';
import {crop,svg} from './pack.mjs';

const ink='#271415',glint='#fff1c1',edge='#592a1b';
const paints={
 rust:['6a2622','b54627','de7041','c2532e','71261d'],
 blue:['213042','405872','728fa3','526f89','202e3b'],
 lining:['412520','83422a','b97648','713824','3f211c'],
 hide:['331e1d','522d22','835138','5e3728','3a1d16'],
 harness:['4d2618','935034','ca8451','935431','602e1f'],
 ivory:['865134','dda775','fff0c4','f5c694','ae7145'],
 strap:['743418','db8953','b96536','7d4024'],
 metal:['4f4d55','f2e2bf','918d89','c4bcaf','5c4d43'],
 brass:['6c3821','ffdc8e','bc7039','edac54','80442b'],
};
const across=['rust','blue','lining','hide','harness','ivory'];
const defs=Object.entries(paints).map(([id,stops])=>{
 const axis=across.includes(id)?'x2="1" y2=".15"':'x2=".18" y2="1"';
 const gradient=stops.map((hex,i)=>'<stop offset="'+i/(stops.length-1)+'" stop-color="#'+hex+'"/>').join('');
 return '<linearGradient id="'+id+'" '+axis+'>'+gradient+'</linearGradient>';
}).join('');
const paint=c=>paints[c]?'url(#'+c+')':c;
const path=(d,fill,stroke=ink,width=4)=>`<path d="${d}" fill="${paint(fill)}" stroke="${paint(stroke)}" stroke-width="${width}"/>`;
const line=(d,stroke,width=2)=>path(d,'none',stroke,width);
const fold=(d,colour,alpha=.45)=>`<g opacity="${alpha}">${path(d,colour,'none')}</g>`;
const button=(x,y,r=5)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="url(#brass)" stroke="${ink}" stroke-width="2"/>`+
 `<circle cx="${x-1}" cy="${y-r*.4}" r="${r*.37}" fill="${glint}"/>`;
const move=(transform,content)=>`<g transform="${transform}">${content}</g>`;
const place=(x,y,angle,sx,sy,content)=>move(`translate(${x} ${y}) rotate(${angle}) scale(${sx} ${sy})`,content);
const seams=d=>`<path d="${d}" stroke="#f6bd74" stroke-width="1.9" stroke-dasharray="4 5" fill="none"/>`;
const buckle=path('M-13 -11 H13 V11 H-13 Z','brass',ink,3)+path('M-7 -6 H7 V6 H-7Z','hide',edge,1.5)+line('M2 0 H11',glint,3);
const strap=d=>line(d,ink,25)+line(d,'strap',18)+line(d,'#763d24',12)+seams(d);
const wrench=path('M-6 22 V-9 Q-23 -19 -10 -34 L-7 -35 L-7 -24 L0 -20 L7 -24 L7 -35 Q23 -25 7 -9 V22Z','metal',ink,4)+
 line('M-13 -30 Q-16 -23 -11 -17 L-3 -12 V14 M10 -31 Q15 -24 11 -17',glint,2);
const pouch=path('M-19 -14 L15 -17 L20 -13 L21 17 Q13 26 -15 22 L-21 18Z','harness')+
 path('M-21 -15 Q-6 -19 19 -17 L20 -4 Q5 1 -21 -2Z','strap',ink,3)+
 line('M-17 -14 L13 -15 M-17 6 V15 L-10 19','#f3b060')+button(1,-3,4);
const belt=path('M-59 288 Q-2 299 60 287 L64 310 Q-2 324 -62 310Z','hide')+
 line('M-55 292 Q-3 303 56 292','#d79362')+line('M-57 305 Q-8 317 59 305','#391c17',4);
const pocket=path('M-19 -12 H19 V9 L1 16 L-19 9 Z','hide',ink,3)+seams('M-14 -7 V6 L0 11 L14 6 V-7');

// The same warm, directional light as the original plate. Add subtle
// irregular weave from the back of the Hunter's hood after inking.
let grain;
async function brocade(panel,rust){
 if(rust)panel=panel.replaceAll('#blue','#rust').replaceAll('#14212b','#602119').replaceAll('#17252d','#62271c').replaceAll('#9cb2bb','#ffc28c').replaceAll('#acd4d4','#ffd09c').replaceAll('#7898b2','#ffae75').replaceAll('#95aebb','#fba370');
 const {data,info}=await sharp(svg(283,436,`<defs>${defs}</defs><g stroke-linecap="round" stroke-linejoin="round">${panel}</g>`))
  .ensureAlpha().raw().toBuffer({resolveWithObject:true});
 grain??=crop('hunter-v1/idle-v1/up.webp',98,38,84,51).then(async source=>{
  const light=await sharp(source).greyscale().raw().toBuffer();
  const soft=await sharp(source).blur(4).greyscale().raw().toBuffer();
  return light.map((c,i)=>Math.max(0,Math.min(255,128+c-soft[i])));
 });
 const wool=await grain;
 for(let y=192;y<380;y++)for(let x=20;x<270;x++){
  const k=(y*283+x)*4;
  if(!data[k+3])continue;
  const v=wool[Math.abs(y%100-50)*84+Math.abs(x%166-83)]-128;
  for(let c=0;c<3;c++){
   const n=data[k+c];
   data[k+c]=Math.max(0,Math.min(255,n+v*.91*Math.min(1,n/105)));
  }
 }
 return sharp(data,{raw:info});
}

const angles={
 down:{x:141,mid:0,span:1},
 'down-right':{x:151,mid:26,span:.76},
 right:{x:149,mid:53,span:.25,side:true},
 'up-right':{x:138,mid:-25,span:.77,rear:true},
 up:{x:141,mid:0,span:1,rear:true}
};

function smith(a){
 const {mid,span,side,rear}=a;
 const shirt=path('M-56 218 Q-5 203 52 213 L66 250 L60 284 L64 334 Q2 350 -64 334 L-60 296 L-64 246 Z','blue',ink,5)+
  fold('M48 229 Q42 264 17 264 L36 274 L8 293 H54 L61 252Z','#17252d')+
  line('M-54 251 Q-44 274 -35 276 M-50 278 L-39 285','#7898b2',3);
 const apron=path('M-39 255 Q-1 251 38 255 L46 281 L56 288 L63 341 Q52 355 9 355 L2 343 L-5 356 Q-38 356 -60 342 L-54 285 L-41 278 Z','lining')+
  line('M-37 260 Q-3 257 35 260 M-52 338 L-42 345 M9 349 Q39 349 55 340','#da955a',2.5)+
  seams('M-35 267 H35 M-53 334 L-47 310 M51 335 L47 310')+
  [-32,32].map(x=>place(x,0,0,1,1,path('M-11 213 H9 L7 266 L0 274 L-8 266 Z','hide',ink,3)+button(0,262,6))).join('')+
  place(1,327,0,1.35,1.12,pocket);
 const harness=strap('M-38 217 L43 302')+strap('M43 217 L-42 302')+place(0,260,2,1,1,buckle);
 const leather=place(mid,0,0,span,1,rear?harness:apron);
 const kit=place(0,-2,rear?-17:-3,1,1.05,wrench)+place(0,19,0,.96,.98,pouch);
 const [toolX,gearX]=side?[44,-42]:rear?[mid?-58:-46,mid?15:39]:[mid?42:31,mid?-16:-41];
 return shirt+leather+belt+place(mid,303,-1,span,1,rear?place(0,17,0,1.3,1.1,pouch):buckle)+
  place(toolX,308,(rear?-1:1)*-5,side?.84:1,1,kit)+place(gearX,320,7,.87,1,pouch);
}

function collar({rear,mid,span}){
 const neck=path('M-59 216 Q-13 195 55 211 Q75 217 81 244 L67 249 L53 242 L34 246 L13 249 Q-11 250 -36 242 L-72 249 L-82 246Z','blue')+
  fold('M-59 218 Q5 246 64 220 L49 236 Q-7 248 -65 233Z','#14212b')+
  line('M-67 230 Q-40 243 -19 239 M24 240 Q39 239 57 230','#9cb2bb',2.5);
 return neck+(rear?'':place(mid,0,0,span,1,
  path('M-44 229 L-15 261 L0 246 L19 261 L47 225Z','blue',ink,3)+
  line('M-27 242 L-14 255 L-4 247 M5 246 L18 255 L30 240','#acd4d4')));
}

function arm(piece){
 if(piece==='cuff')return path('M187 277 Q232 257 262 258 L271 309 L194 328Z','ivory')+
  line('M198 295 Q217 283 247 279',glint,3)+line('M201 301 Q225 289 252 286','#b87c53',3);
 return path('M165 232 L235 209 L278 297 L202 329Z','blue')+
  fold('M188 241 L239 240 L221 253 L206 253 L212 264 L202 259 L219 304 L192 291Z',ink)+
  line('M220 250 Q230 260 229 270 M207 265 Q215 259 227 263','#95aebb',3)+
  line('M197 291 Q227 278 247 276',edge,3);
}

async function sleeve(source,panel){
 const {data,info}=await sharp(source).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const stride=info.width*4;
 // Close pinholes between the Hunter's fur and the old shoulder, then ink
 // just inside the outer contour to preserve the glove and sleeve overlap.
 for(let row=3;row<data.length;row+=stride){
  let left=row,right=row+stride-4;
  while(left<right&&data[left]<255)left+=4;
  while(right>left&&data[right]<255)right-=4;
  for(let j=left;j<right;j+=4)data[j]=255;
 }
 const neighbours=[-12,12,-3*stride,3*stride,-2*stride-8,-2*stride+8,2*stride-8,2*stride+8];
 const fabric=await panel.raw().toBuffer(),stroke=[38,20,18];
 for(let i=0;i<data.length;i+=4)if(data[i+3]){
  const alpha=Math.min(...neighbours.map(j=>data[i+j+3]))/255;
  for(let c=0;c<3;c++){
   data[i+c]=Math.round((1-alpha)*stroke[c]+alpha*fabric[i+c]);
  }
 }
 return sharp(data,{raw:info}).png().toBuffer();
}

export async function workwear(view,piece,source,rust){
 if(piece==='sleeve'||piece==='cuff')return sleeve(source,await brocade(arm(piece),rust));
 const a=angles[view];
 const liner=path('M-44 216 Q5 182 54 208 L50 229 Q-3 242 -43 227Z','hide');
 const shape=piece==='collar'?liner+collar(a):smith(a);
 return (await brocade(move('translate('+a.x+' 0)',shape),rust)).png().toBuffer();
}
