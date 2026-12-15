import sharp from 'sharp';
import {directions,mask,layer,crop,svg} from './pack.mjs';

const base=[141.5,432],scale=112/410;
const cuts=[
 {face:'M0 0 H283 V230 H216 L203 219 Q144 207 78 219 L69 229 H0Z',
  collar:'M67 216 Q139 226 213 214 L239 245 Q247 253 229 252 L227 259 L208 257 L205 265 L187 259 L181 266 L143 247 L116 264 L114 259 L92 266 L90 260 L77 261 L77 256 L61 256 L60 251 L46 252Z',
  body:'M63 230 L202 223 L191 261 L204 311 L200 344 L168 344 L159 351 L144 342 L128 350 L121 353 Q114 366 71 356 Q60 355 62 340 L80 299 L93 297 L90 262Z'},
 {face:'M0 0 H283 V228 L225 225 L211 214 Q179 203 124 214 L86 219 L48 210 H0Z',
  collar:'M67 214 L215 210 L237 255 L222 253 L222 262 L211 257 L209 262 L191 250 L177 243 L154 252 L149 251 L134 262 L130 257 L109 262 L107 253 L88 254 L88 248 L65 251 L66 248 L55 255 L58 248 L43 257Z',
  body:'M67 228 L202 229 L219 296 L222 338 L199 337 L191 343 L184 340 L176 347 L165 341 L154 350 Q145 365 94 356 L82 350 L96 310 L107 297 L119 296 L118 265Z'},
 {face:'M0 0 H283 V218 L209 224 L180 220 L143 216 L84 218 L64 211 H0Z',
  collar:'M76 211 L200 207 L213 225 L204 237 Q212 242 218 263 L203 255 L199 259 L195 271 L189 264 L183 270 L174 258 L163 262 L159 258 L146 261 L144 254 L124 259 L113 264 L110 260 L99 268 L96 266 L81 276 L81 270 L65 273 L84 244Z',
  body:'M173 239 L197 236 Q221 245 226 302 L227 355 L211 361 L179 361 L159 355 L162 342 Q181 331 176 305 L181 259Z'},
 {face:'M0 0 H283 V227 L224 223 L169 211 L134 222 L81 222 L50 215 H0Z',
  collar:'M77 212 L204 213 L215 231 L206 233 L225 257 L210 254 L210 259 L199 258 L185 260 L178 268 L161 269 L149 281 L142 278 L129 290 L122 283 L119 286 L101 294 L92 291 L82 279 L69 284 L68 278 L56 278 L57 268 L41 268 L71 236Z',
  body:'M86 231 L185 239 L210 297 L224 362 L176 365 L146 373 L110 371 L79 344Z'},
 {face:'M0 0 H283 V202 L209 214 L144 203 L81 213 L0 201Z',
  collar:'M71 207 H208 L212 216 L200 218 L227 237 L217 238 L217 245 L205 245 L204 255 L195 256 L192 263 L181 258 L169 275 L158 268 L147 277 L137 269 L125 277 L110 259 L100 264 L96 259 L81 259 L80 249 L66 246 L66 238 L53 235 L79 216Z',
  body:'M77 236 H210 L210 333 L194 353 L146 341 L109 351 L81 332Z'}
];
// Three intact falls of fabric. Follow the painted hem between the boots,
// without including a stationary forearm or tiling a rectangular cloth sample.
const backHem='M93 250 H195 C211 273 225 320 227 352 L205 339 L200 359 L181 346 Q180 362 171 377 L156 357 L146 372 L135 357 L121 376 Q110 364 110 346 L105 349 L103 346 L89 358 L83 335 L59 351 Q60 323 79 289Z';
const quarterHem='M74 251 L150 241 Q181 297 182 363 L164 352 L158 369 L146 355 L141 370 L130 385 L116 359 L104 371 L98 362 L80 383 L72 355 L65 366 L60 359 L43 380 Q38 370 42 334 L24 345 Q27 312 74 251Z';
const profileHem='M92 244 L116 251 Q107 293 125 337 L120 360 L115 357 L111 366 L98 382 Q89 371 92 345 L83 355 L81 344 L60 373 Q53 360 59 333 L42 341 Q48 314 92 244Z';
const capes=[backHem,quarterHem,profileHem,quarterHem,backHem];

// Continue a small patch of uninterrupted painted wool under the moving
// shoulder. It covers the collar shadow and the arm behind the old seam.
// The original outline, creases and entire hem remain in the source layer.
async function mantle(frame,back,view){
 const {data,info}=await sharp(frame).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const wool=await sharp(back).ensureAlpha().raw().toBuffer();
 const side=view==='right',quarter=view==='up-right';
 const limit=side?277:quarter?302:286;
 const centre=side?88:quarter?107:143;
 for(let y=223;y<=limit+10;y++)for(let x=12;x<256;x++){
  const weight=Math.min(1,(limit+10-y)/10);
  const u=144+Math.round((x-centre)*.61);
  const v=286+Math.round((limit+10-y)*.42);
  const k=(y*283+x)*4,p=(v*283+u)*4;
  const shade=.77+.23*Math.max(0,(y-limit+24)/34);
  for(let c=0;c<3;c++)data[k+c]=Math.round(data[k+c]*(1-weight)+wool[p+c]*weight*shade);
 }
 return sharp(data,{raw:info}).png().toBuffer();
}

export async function hunter(part){
 const frames=await Promise.all(directions.map(d=>crop('hunter-v1/idle-v1/'+d+'.webp',0,0,283,436)));
 const back=frames[4],coat=await mantle(back,back,'up');
 const quarter=await mantle(frames[3],back,'up-right');
 const profile=await mantle(frames[2],back,'right');
 for(const [i,view] of directions.entries()){
  const {face,collar,body}=cuts[i],prefix=view+'/';
  const f=frames[i];
  await part(prefix+'head',f,base,scale,face);
  if(i<3){
   if(!i)for(const [n,j] of [6,10,15,19].entries()){
    const lift=await crop("hunter-v1/idle-v1/down.webp",j%8*283,Math.floor(j/8)*436,283,436);
    await part(prefix+"look"+(n+1),lift,base,scale,face);
   }
   const index=[26,44,27][i];
   const alt=await crop('hunter-v1/idle-v1/'+view+'.webp',index%8*283,Math.floor(index/8)*436,283,436);
   await part(prefix+(i?'blink':'look5'),alt,base,scale,face);
  }
  await part(prefix+'collar',f,base,scale,collar,3.5);
  // Carry the original painted cloak into the parts normally behind the arms.
  // In profile the satchel obscures the tunic. Use matching cloth under the strap.
  if(i===2){
   // Set the unobstructed front tunic under the side satchel. Do not
   // carry the front bag (or the static hand) through the arm swing.
   const panel=await sharp(frames[0]).extract({left:126,top:239,width:62,height:112})
    .resize(80,112,{fit:'fill'}).png().toBuffer();
   const tunic=await layer(svg(283,436,''),{input:panel,left:104,top:239},await mask(f,body));
   await part(prefix+'body',tunic,base,scale,'M119 246 L196 239 C222 259 228 315 227 354 L215 360 L169 361 L157 340 L149 346 L137 339 L125 348 L115 339 L107 343 L105 307Z',4);
  }else if(i<2)await part(prefix+'body',f,base,scale,body,4);
  else{
   // The cape lifts on a sprint, revealing the same leather pack and belt.
   await part(prefix+'body',frames[0],base,scale,'M93 238 L191 237 L194 281 L203 344 L177 350 L165 345 L155 349 L143 343 L128 349 L104 358 L72 356 L73 314 L89 293Z',5);
  }
  const cloth=[coat,quarter,profile,quarter,coat][i];
  await part(prefix+'cape',cloth,base,scale,capes[i],5);
 }
 const front=frames[0];
 await part('sleeve',front,[210,253],scale,'M188 249 L225 238 Q248 261 253 288 L203 303 L192 272Z',5);
 await part('cuff',front,[227,288],scale,'M197 292 Q219 278 245 275 Q256 282 256 297 Q226 301 204 312Z',4);
 await part('hand',front,[234,320],scale,'M207 308 Q228 296 253 295 Q269 315 256 332 Q251 344 226 343 Q211 343 207 308Z',3);
 const fist=await crop('hunter-v1/run-v5/down.webp',0,0,288,400);
 await part('grip',fist,[204,269],.30,'M180 271 Q183 245 201 244 Q215 242 225 257 Q237 278 216 290 Q207 295 198 287 L192 282 Q179 282 180 271Z',4);
 return front;
}
