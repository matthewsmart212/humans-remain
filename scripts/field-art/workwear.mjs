// The five jacket panels share the shoulder sockets, belt height and hand
// masks of hunter.mjs. Fit the hardware to those panels in the source frame.
// A pocket turned away from us narrows, and vanishes behind its owner.
import sharp from 'sharp';
import {crop,svg} from './pack.mjs';

const ink='#271415',glint='#fff1c1',edge='#592a1b';
const paints={
 rust:['6a2622','b54627','de7041','c2532e','71261d'],
 blue:['213042','405872','728fa3','526f89','202e3b'],
 teal:['173737','1f655e','50a492','298174','194544'],
 lining:['412520','83422a','b97648','713824','3f211c'],
 hide:['331e1d','522d22','835138','5e3728','3a1d16'],
 harness:['4d2618','935034','ca8451','935431','602e1f'],
 ivory:['865134','dda775','fff0c4','f5c694','ae7145'],
 strap:['743418','db8953','b96536','7d4024'],
 metal:['4f4d55','f2e2bf','918d89','c4bcaf','5c4d43'],
 brass:['6c3821','ffdc8e','bc7039','edac54','80442b'],
 gauze:['9a7563','dfc8a0','fff5d7','eedebe','ae8267'],
 amber:['a43c18','f8b931','ffc64a','ed9726','a3491b'],
 oxblood:['5d1d1a','a13023','df5c37','96291e','491518']
};
const across=['rust','blue','teal','lining','hide','harness','ivory','gauze'];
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
const cross=path('M-6 -17 H6 V-6 H17 V6 H6 V17 H-6 V6 H-17 V-6 H-6Z','ivory','#571f17',2)+line('M-4 -15 H4 M-14 -4 H-7',glint);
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

function rucksack(view){
 // Carry the rolled blanket below the shearling. The head can turn without
 // hiding the compass or the saddle straps.
 const sack=path('M-58 -38 Q-55 -48 -28 -48 H35 Q57 -48 60 -32 L67 28 Q68 48 55 49 Q0 60 -53 50 Q-67 49 -65 36Z','lining',ink,5)+
  path('M-46 -37 L42 -44 Q51 -41 54 30 Q52 41 46 42 Q3 54 -45 42 Q-53 42 -56 33Z','harness',edge,3)+
  path('M-52 -39 L52 -36 L55 0 Q4 20 -55 2Z','strap')+line('M-49 -24 L-49 -3 Q1 10 50 -4','#f8b45d')+
  seams('M-46 29 L-42 37 Q0 47 45 35 L48 25')+
  path('M-58 -52 Q-7 -56 52 -54 Q71 -40 60 -20 Q5 -11 -59 -20 Q-72 -31 -58 -52Z','blue')+
  fold('M-59 -35 Q-41 -33 -27 -40 L-31 -34 L22 -37 L28 -29 Q45 -29 57 -35 L54 -26 Q7 -17 -56 -25Z','#20324b')+
  line('M-49 -43 Q-15 -47 39 -45','#a7c5c9',3)+line('M-52 -27 Q0 -23 49 -27','#263244',4)+
  [-35,35].map(x=>place(x,0,x>0?-1:2,1,1,
   path('M-7 -57 L6 -55 L8 23 L0 32 L-7 23 Z','hide',ink,3)+line('M-3 -54 L-2 21','#cb7b49')+
   place(0,4,0,.8,.83,buckle)+button(0,19,2.5))).join('')+
  path('M0 -19 L21 2 L0 22 L-21 2Z','hide',ink,2.5)+path('M0 -14 L4 -2 L16 1 L4 5 L0 17 L-4 5 L-16 1 L-4 -2Z','brass',edge,1.5);
 if(view==='up')return place(0,296,0,1.02,.99,sack);
 if(view==='up-right')return place(-29,296,-4,.9,.95,sack);
 // Side gusset and the end of the bedroll.
 const side=path('M-25 -34 Q-3 -48 23 -37 L22 43 Q-21 57 -30 37Z','harness')+
  line('M-20 -27 L-25 31 Q-18 42 13 39','#e49856',2.5)+place(-5,12,-4,.86,.97,pouch)+
  path('M-30 -58 Q-19 -71 17 -63 Q32 -55 22 -28 L-19 -29 Q-37 -35 -30 -58Z','blue')+
  line('M8 -62 Q22 -49 9 -29',ink,11)+line('M8 -62 Q22 -49 9 -29','#b46e42',6)+
  path('M-33 -40 Q-37 -64 -17 -64 Q3 -63 1 -43 Q-2 -24 -22 -28 Q-32 -29 -33 -40Z','blue',ink,3)+
  line('M-25 -56 Q-9 -64 -5 -48 Q-3 -36 -16 -34 Q-30 -34 -27 -47 Q-24 -55 -15 -51 Q-11 -49 -13 -43 Q-18 -40 -20 -45','#283341',3);
 return view==='right'?place(-79,296,6,1,.93,side):place(-71,295,5,.76,.88,side);
}

function trail(a,view){
 const {mid,span,side,rear}=a;
 const shell=path('M-47 211 L46 211 Q73 227 65 269 L62 289 L65 332 Q36 345 6 342 L0 334 L-8 342 Q-41 347 -65 333 L-62 300 Q-77 239 -47 211Z','rust',ink,5)+
  fold('M-63 236 Q-41 283 -9 274 L-36 285 L-25 311 L-46 314 L-41 330 L-61 323Z','#641912')+
  fold('M54 241 Q47 267 29 271 L49 279 L34 310 L60 309Z','#701f1c')+
  line('M-61 322 Q-4 340 60 320',ink,4)+line('M-59 328 Q-7 343 58 326','#ffb771',3);
 const front=place(mid,0,0,span,1,
  path('M-35 214 L38 216 L13 328 H-13Z','hide')+
  path('M-34 220 L-11 256 L-12 332 L-28 330 L-26 275 Z','ivory',edge,3)+
  path('M38 220 L12 255 L13 331 L34 329 L28 277Z','ivory',edge,3)+
  line('M-10 266 L11 266 M-8 280 L7 280','#2e211d',3));
 let jacket=shell+(rear?'':front)+belt;
 if(!rear){
  if(!side)jacket+=place(mid,306,0,span,1,buckle);
  jacket+=strap(side?'M18 232 Q41 270 49 309':mid?'M53 230 Q21 267 -34 307':'M39 226 L-46 314');
  jacket+=side?place(42,319,2,.82,.93,pouch):
   place(mid?-32:-43,320,9,1.13,1.12,pouch)+place(mid?48:44,316,-8,.68,.7,pocket);
 }
 if(view==='down')return jacket;
 const pack=rucksack(view);
 // At the front quarter the scarf lies over the roll, under the near arm.
 if(view==='down-right')return pack+jacket+place(-24,0,0,.9,1,scarfEnd);
 return side?pack+jacket:jacket+pack;
}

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

function clinic(a){
 const {mid,span,side,rear}=a;
 const coat=path('M-47 208 H46 Q64 240 59 285 L76 343 Q39 356 8 352 L0 343 L-9 353 Q-38 356 -74 342 L-58 286 Q-64 220 -47 208Z','teal',ink,5)+
  fold('M-54 239 L-36 279 L-43 286 L-27 292 L-43 340 L-64 334 L-54 315 Z','#113432')+
  line('M-68 334 Q-8 355 68 334','#efcf93',6)+line('M-68 327 Q-8 348 67 327','#25413a',2.5);
 const front=path('M-32 214 L37 214 L19 276 H-10 Z','ivory',ink,3)+
  path('M-45 228 L-24 219 L7 273 L-24 265 L-19 256 L-39 253 Z','teal',ink,3)+
  path('M37 220 L49 235 L31 254 L36 264 L11 273Z','teal',ink,3)+line('M12 269 V341','#193f37',3)+
  [277,298,318].map(y=>button(3,y,4.6)).join('');
 const satchel=path('M-26 -14 L-21 -25 L22 -24 L25 -15Z','ivory',ink,3)+
  path('M-28 -18 L22 -19 Q31 -19 31 -10 L29 17 Q29 27 20 27 H-21 Q-29 27 -29 20Z','oxblood')+
  seams('M-23 -12 H24 V20 H-22Z')+place(0,4,0,.88,.88,cross);
 if(rear)return coat+belt+strap('M-33 233 L54 311')+place(mid?57:54,322,-6,.64,1,satchel);
 return coat+place(mid,0,0,span,1,front)+
  strap(side?'M21 224 L53 300':mid?'M53 221 Q35 255 -29 308':'M44 223 L-35 307')+
  place(side?51:mid?-24:-41,322,side?3:8,side?.78:1,1,satchel);
}

// The clasp and wrap stay on the shoulder. Cut only the loose end for the
// moving layer, with a generous overlap under the collar at full stride.
function scarf({x}){
 const wrap=path('M-62 205 Q-8 220 66 203 Q78 219 69 234 Q60 244 39 247 Q11 263 -15 258 Q-62 251 -72 234 Q-74 222 -62 205Z','amber')+
  fold('M-67 221 Q-24 244 66 219 Q45 237 23 240 L36 245 Q10 246 -13 253 Q-42 249 -67 234Z','#8c3518')+
  line('M-60 226 Q-8 246 46 224 M-60 239 Q-33 250 -16 249','#ffe384',3)+
  line('M-12 252 Q13 246 39 239 M31 243 L59 235','#a8421c',2.6)+
  seams('M-5 254 Q21 248 47 241');
 const pin=path('M-13 -7 Q-1 -19 15 -8 L10 9 Q-8 17 -15 4Z','amber',ink,3)+
  line('M-8 -5 L3 5','#ffeb91',3)+button(0,-1,6);
 return wrap+place(95-x,241,12,1,1,pin);
}

const scarfEnd=path('M-43 233 Q-46 263 -70 274 Q-86 282 -88 310 L-75 304 L-64 311 Q-57 293 -40 282 Q-23 271 -21 238Z','amber')+
 fold('M-40 244 Q-44 273 -69 283 L-59 281 L-79 299 Q-73 281 -66 278 Q-48 272 -40 244Z','#98351b')+
 line('M-31 250 Q-32 273 -53 281 M-83 295 Q-74 293 -62 300','#fff0a6',3)+
 line('M-80 289 Q-69 288 -58 295','#8c2f16',3);

function scarfTail(view){
 if(view==='right')return place(-14,0,0,1.26,1,scarfEnd);
 if(view==='up-right')return place(-6,0,0,1.12,1,scarfEnd);
 if(view==='up')return scarfEnd;
}

// The mantle's folded face is light linen. Teal braid follows the hem
// around the body and the crest narrows as the wearer turns away.
function clinicMantle(view){
 const crease=fold('M-61 257 L-45 259 L-63 304 L-48 302 L-38 291 L-39 308 L-71 311 Z','#7d533d')+
  fold('M28 257 L54 256 L66 311 L36 310 L53 302 Z','#79543c')+
  line('M-51 300 L-39 270 M-44 293 L-41 288 M31 268 L37 292','#fff2c4',3);
 const binding=d=>line(d,'#183d38',8)+line(d,'teal',4);
 const crest='<circle r="24" fill="url(#oxblood)" stroke="'+ink+'" stroke-width="3"/>'+
  line('M-19 -6 Q-15 -19 -2 -20','#ffb286',2.5)+cross;
 if(view==='up')return path('M-51 236 H52 Q74 277 82 321 Q23 348 -82 321 Q-78 273 -51 236Z','gauze',ink,4)+
  crease+binding('M-77 313 Q0 346 78 314')+place(0,295,0,1.05,1.05,crest);
 if(view==='up-right')return path('M-71 239 H20 Q36 279 30 322 Q-28 349 -92 318 Q-87 272 -71 239Z','gauze')+
  place(-30,0,0,.74,1,crease)+binding('M-85 311 Q-33 337 24 315')+place(-35,295,0,.85,1.03,crest);
 if(view==='right')return path('M-52 238 H-11 L-34 327 Q-74 324 -95 315 Q-66 269 -52 238Z','gauze')+
  fold('M-54 249 L-33 249 L-47 308 L-75 316 L-57 278 L-66 284Z','#805c42')+
  line('M-65 296 L-49 263',glint,3)+binding('M-87 309 Q-69 316 -39 317');
}

function collar(role,a){
 const {rear,side,mid,span}=a;
 if(role==='survivor'){
  const fur=path('M-79 224 Q-40 196 47 207 L75 226 Q90 229 85 242 L89 247 L81 251 Q80 261 67 257 Q59 264 50 254 Q37 260 30 256 L16 260 Q-3 259 -20 255 Q-30 262 -43 255 Q-60 264 -66 257 Q-82 259 -81 251 L-91 247 L-86 239Z','ivory',ink,4)+
   fold('M-72 230 Q-50 212 -29 209 Q0 215 33 209 Q58 218 71 229 L59 227 L43 234 L38 230 L30 237 Q13 239 8 234 L-4 239 L-17 234 L-24 237 L-31 229 L-50 233 L-56 228Z','#74381b')+
   line('M-73 239 Q-68 235 -63 238 Q-55 232 -48 236 M28 244 Q41 234 46 239 L58 237 M-37 244 Q-25 238 -20 243',glint,3.5)+
   line('M-74 248 Q-66 252 -63 245 M67 243 Q62 250 56 249 M-27 250 L-21 253 L-14 251','#c18552',2.8);
  return fur+(rear?'':place(mid,2,0,span,1,
   path('M-51 237 Q-32 239 -23 250 Q-20 260 -13 262 L-15 273 Q-24 278 -29 268 Q-38 270 -39 264 Q-48 258 -51 249 M50 232 Q18 238 8 262 Q6 271 16 270 L24 265 Q34 268 36 259 L49 250','ivory',edge,3)+
   line('M-43 246 L-31 252 L-21 264 M40 239 Q29 245 20 259',glint,3)))+scarf(a);
 }
 if(role==='engineer'){
  const neck=path('M-59 216 Q-13 195 55 211 Q75 217 81 244 L67 249 L53 242 L34 246 L13 249 Q-11 250 -36 242 L-72 249 L-82 246Z','blue')+
   fold('M-59 218 Q5 246 64 220 L49 236 Q-7 248 -65 233Z','#14212b')+
   line('M-67 230 Q-40 243 -19 239 M24 240 Q39 239 57 230','#9cb2bb',2.5);
  return neck+(rear?'':place(mid,0,0,span,1,
   path('M-44 229 L-15 261 L0 246 L19 261 L47 225Z','blue',ink,3)+
   line('M-27 242 L-14 255 L-4 247 M5 246 L18 255 L30 240','#acd4d4')));
 }
 const wrap=path('M-68 218 Q-2 195 68 218 L83 249 Q79 260 56 260 Q7 267 -69 257 Q-84 253 -84 247Z','gauze')+
  fold('M-61 219 Q0 235 61 217 Q43 241 26 242 L43 229 Q0 238 -21 233 L-15 240 L-37 232 L-35 240Z','#634335')+
  line('M-78 244 Q-4 265 78 246','teal',6)+line('M-69 238 Q-10 252 63 240','#977350',2);
 const clasp='<circle r="13" fill="url(#brass)" stroke="'+ink+'" stroke-width="3"/>'+
  '<circle r="9" fill="url(#teal)" stroke="'+ink+'" stroke-width="2"/>'+line('M-5 -3 L2 -6',glint,3);
 return wrap+(rear||side?'':place(mid,240,0,span,1,clasp));
}

function arm(role,piece){
 const cloth=role==='survivor'?'rust':role==='engineer'?'blue':'ivory';
 if(piece==='cuff')return path('M187 277 Q232 257 262 258 L271 309 L194 328Z',role==='engineer'?'ivory':'hide')+
   line('M198 295 Q217 283 247 279',role==='engineer'?glint:'#b07746',3)+
   (role==='engineer'?line('M201 301 Q225 289 252 286','#b87c53',3):button(223,293,4));
 return path('M165 232 L235 209 L278 297 L202 329Z',cloth)+
  fold('M188 241 L239 240 L221 253 L206 253 L212 264 L202 259 L219 304 L192 291Z',ink)+
  line('M220 250 Q230 260 229 270 M207 265 Q215 259 227 263',role==='engineer'?'#95aebb':role==='medic'?glint:'#ec995c',3)+
  line('M197 291 Q227 278 247 276',edge,3)+
  (role==='medic'?place(221,267,-17,1,1,
   path('M-36 -7 Q-2 -11 36 -7 V5 Q0 2 -36 6Z','teal',ink,2.5)+line('M-20 -5 H2',glint,2)):'');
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

export async function crewWear(role,view,piece,source,rust=false){
 if(piece==='sleeve'||piece==='cuff')return sleeve(source,await brocade(arm(role,piece),rust));
 const a=angles[view];
 let shape;
 if(piece==='cape'){
  if(role==='medic')shape=clinicMantle(view);
  if(role==='survivor')shape=scarfTail(view);
 }else if(piece==='collar'){
  const liner=path('M-44 216 Q5 182 54 208 L50 229 Q-3 242 -43 227Z','hide');
  shape=liner+collar(role,a);
 }else if(piece==='body'){
  shape=role==='survivor'?trail(a,view):role==='engineer'?smith(a):clinic(a);
 }
 if(!shape)return;
 return (await brocade(move('translate('+a.x+' 0)',shape),rust)).png().toBuffer();
}
