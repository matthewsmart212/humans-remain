import {portrait} from './portraits.mjs';
import {directions,part,mask,layer,crop} from './pack.mjs';

const base=[141.5,432],scale=112/410;
const cuts=[
 {face:'M0 0 H283 V230 H216 L203 219 Q144 207 78 219 L69 229 H0Z',
  collar:'M56 210 Q133 222 220 209 L246 248 Q250 257 226 256 L224 261 L206 258 L203 266 L185 260 L181 267 L144 248 L118 263 L115 258 L91 267 L80 266 L78 258 L48 258 Q34 255 44 243Z',
  body:'M63 230 L202 223 L191 261 L204 311 L200 344 L168 344 L159 351 L144 342 L128 350 L121 353 Q114 366 71 356 Q60 355 62 340 L80 299 L93 297 L90 262Z'},
 {face:'M0 0 H283 V228 L225 225 L211 214 Q179 203 124 214 L86 219 L48 210 H0Z',
  collar:'M54 204 L208 210 L240 252 L237 261 L221 260 L221 268 L209 259 L207 267 L175 249 L145 263 L143 258 Q122 268 112 264 L110 258 L88 261 L91 253 L41 262Z',
  body:'M67 228 L202 229 L219 296 L222 338 L199 337 L191 343 L184 340 L176 347 L165 341 L154 350 Q145 365 94 356 L82 350 L96 310 L107 297 L119 296 L118 265Z'},
 {face:'M0 0 H283 V218 L209 224 L180 220 L143 216 L84 218 L64 211 H0Z',
  collar:'M48 208 L210 207 L218 234 L210 239 L220 267 L204 263 L201 274 L184 267 L175 261 L157 263 L142 261 L130 264 L122 260 L105 268 L100 264 L72 277 L61 273Z',
  body:'M119 226 L198 220 L219 266 Q229 281 231 348 L216 360 L164 362 L154 349 L137 342 L169 318 L178 299 L170 254Z'},
 {face:'M0 0 H283 V227 L224 223 L169 211 L134 222 L81 222 L50 215 H0Z',
  collar:'M57 209 L201 214 L229 239 L228 264 L210 258 L197 264 L187 261 L181 272 L166 272 L161 287 L145 282 L131 298 L120 285 L96 299 L79 281 L65 287 L65 280 L52 284 L54 272 L33 269Z',
  body:'M86 231 L185 239 L210 297 L224 362 L176 365 L146 373 L110 371 L79 344Z'},
 {face:'M0 0 H283 V202 L209 214 L144 203 L81 213 L0 201Z',
  collar:'M46 199 H227 L236 236 L222 242 L218 250 L206 251 L205 263 L183 260 L181 269 L166 265 L153 282 L139 272 L121 282 L108 265 L96 269 L96 262 L79 266 L78 251 L62 249 L62 242 L48 239Z',
  body:'M77 236 H210 L210 333 L194 353 L146 341 L109 351 L81 332Z'}
];
const capes=[
 'M63 256 L219 256 L249 367 L211 350 L172 346 L137 363 L92 349 L61 351 L31 369 L39 302Z',
 'M57 248 L174 250 L180 333 L125 352 L98 370 L86 355 L59 379 L52 344 L18 354 L26 310Z',
 'M82 229 L178 266 L143 335 L121 354 L98 386 L87 358 L77 373 L62 349 L47 364 L39 341 L64 272Z',
 'M82 217 L181 225 L206 349 L187 345 L189 362 L163 354 L149 378 L134 359 L119 375 L107 351 L89 365 L71 345 L56 356 L61 307Z',
 'M72 237 L202 232 L230 360 L206 354 L190 356 L179 350 L171 379 L154 358 L139 379 L124 358 L100 378 L89 349 L72 363 L63 354 L50 364Z'
];

export async function hunter(){
 const frames=await Promise.all(directions.map(d=>crop('hunter-v1/idle-v1/'+d+'.webp',0,0,283,436)));
 const back=frames[4];
 for(const [i,view] of directions.entries()){
  const {face,collar,body}=cuts[i],prefix='hunter/'+view+'/';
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
  await part(prefix+'collar',f,base,scale,collar);
  // Carry the original painted cloak into the parts normally behind the arms.
  // In profile the satchel obscures the tunic. Use matching cloth under the strap.
  let tunic=f;
  if(i===2){
   const leather=await mask(back,'M84 226 H185 L167 357 H82Z');
   tunic=await layer(leather,await mask(f,body));
   await part(prefix+'body',tunic,base,scale,'M88 234 L191 232 L218 273 L229 338 L221 357 L177 361 L143 357 L82 344Z',4);
  }else if(i<2)await part(prefix+'body',f,base,scale,body,4);
  else{
   // The cape lifts on a sprint, revealing the same leather pack and belt.
   await part(prefix+'body',frames[0],base,scale,'M93 238 L191 237 L194 281 L203 344 L177 350 L165 345 L155 349 L143 343 L128 349 L104 358 L72 356 L73 314 L89 293Z',5);
  }
  const cloak=await mask(back,'M62 224 H222 L233 351 L161 352 L139 368 L94 352 L54 358Z');
  const texture=await crop('hunter-v1/idle-v1/up.webp',86,278,107,64);
  const panels=[];
  for(let left=2;left<280;left+=105)for(let top=244;top<=372;top+=61)panels.push({input:texture,left,top});
  const coat=await layer(cloak,...panels,await mask(back,'M87 230 H192 L219 345 L167 327 L136 352 L66 335Z'));
  if(i===4){
   await part(prefix+'cape',back,base,scale,'M78 222 H205 L221 288 L236 333 L233 361 L214 353 L210 356 L190 362 L182 351 L170 379 L153 361 L139 374 L123 361 L97 380 L89 355 L83 350 L68 363 L60 355 L49 364 L51 328 L72 283Z',4);
  }else if(i===3){
   await part(prefix+'cape',f,base,scale,'M76 230 L149 223 L163 282 L179 325 L185 363 L168 353 L158 374 L148 363 L132 389 L117 367 L102 376 L96 395 L76 374 L68 390 L52 375 L50 363 L38 383 L38 345 L18 353 L23 315Z',4);
  }else{
   const hem=await mask(f,i===2?'M88 268 L110 285 L116 352 L99 388 L83 374 L82 351 L60 380 L52 343 L34 345Z':i===1?'M39 311 L60 348 L67 360 L43 381 L24 358 L15 357Z':'M42 346 H55 L46 357Z');
   await part(prefix+'cape',await layer(coat,hem),base,scale,capes[i],7);
  }
 }
 const front=frames[0];
 await portrait('hunter',front);
 await part('hunter/sleeve',front,[210,253],scale,'M188 249 L225 238 Q248 261 253 288 L203 303 L192 272Z',5);
 await part('hunter/cuff',front,[227,288],scale,'M197 292 Q219 278 245 275 Q256 282 256 297 Q226 301 204 312Z',4);
 await part('hunter/hand',front,[234,320],scale,'M207 308 Q228 296 253 295 Q269 315 256 332 Q251 344 226 343 Q211 343 207 308Z',3);
 const fist=await crop('hunter-v1/run-v5/down.webp',0,0,288,400);
 await part('hunter/grip',fist,[204,269],.30,'M180 271 Q183 245 201 244 Q215 242 225 257 Q237 278 216 290 Q207 295 198 287 L192 282 Q179 282 180 271Z',4);
}
