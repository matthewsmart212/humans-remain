// The copper-haired walking character and the short-haired Engineer used to
// alternate depending on speed. Preserve both paintings as separate people.
import sharp from 'sharp';
import {directions,part,layer,mask,crop,svg} from './pack.mjs';
import {portrait} from './portraits.mjs';

const views=[
 {source:'south',head:'M0 0H200V159H145L134 152L104 154L74 149L57 160H0Z',
  wrap:'M36 66 Q56 24 103 26 C137 24 158 43 165 72 L160 86 Q107 65 41 89Z',
  fold:'M43 65 Q85 30 157 61 M46 79 Q80 62 157 76',
  band:'M40 74 Q87 37 162 69',badge:[105,48,0,1],
  body:'M79 139 L123 140 L145 174 L149 220 L129 241 L77 238 L54 226 L70 177Z',
  bag:[80,211,6],strap:'M135 155Q98 196 74 203'},
 {source:'southeast',head:'M0 0 H200 V143 L150 150 L119 153 L94 151 L77 162 L48 156 H0Z',
  wrap:'M60 83 Q83 24 121 24 Q153 20 174 59 L172 74 Q118 53 68 101Z',
  fold:'M69 82 Q102 38 164 50 M74 91 Q121 55 165 68',
  band:'M64 90 Q108 37 172 61',badge:[131,45,-11,.94],
  body:'M76 143 L135 143 L152 186 L154 229 L112 238 L77 238 L65 173Z',
  bag:[100,211,4],strap:'M141 154Q130 181 97 202'},
 {source:'east',head:'M0 0 H200 V143 L147 151 L119 153 L115 161 L80 148 L53 150 H0Z',
  wrap:'M56 84 Q136 2 168 55 L173 74 C138 62 102 84 60 100Z',
  fold:'M66 83 Q120 38 157 49 M71 91 Q134 59 156 70',
  band:'M59 93 Q127 40 170 64',badge:[146,55,8,.68],
  body:'M85 141 L125 141 L146 180 L144 227 L134 235 L72 236 L66 183Z',
  bag:[96,212,0],strap:'M126 158Q118 182 88 205'},
 {source:'northeast',head:'M0 0 H200 V138 L151 157 L137 145 L110 154 L86 154 L63 143 H0Z',
  wrap:'M58 89 Q107 69 129 28 Q144 17 173 54 L176 77 L163 78 L143 66 Q103 91 63 100Z',
  fold:'M81 86 Q139 59 147 48 M132 64 Q154 55 171 71',
  band:'M66 93 Q121 72 146 49',badge:[159,54,36,.44],
  body:'M68 141 L126 144 L144 182 L143 229 L126 240 L70 235 L59 206Z',
  bag:[91,210,-6],strap:'M79 150Q74 189 115 208'},
 {source:'north',head:'M0 0 H200 V143 L122 143 L103 152 L79 142 H0Z',
  wrap:'M37 56 Q85 81 157 62 L159 83 Q91 100 34 77Z',
  fold:'M42 70 Q80 86 150 73',band:'M40 73 Q89 96 153 78',
  body:'M68 138 H133 L142 167 L150 227 L118 231 L89 237 L53 230 L63 178Z',
  bag:[126,211,-7],strap:'M67 148Q89 187 132 206'}
];

const defs=`<defs>
 <linearGradient id="cloth" x1="0" x2=".19" y1="0" y2="1">
  <stop stop-color="#67988a"/><stop offset=".18" stop-color="#427770"/><stop offset=".46" stop-color="#275e5d"/>
  <stop offset=".74" stop-color="#214342"/><stop offset="1" stop-color="#163231"/>
 </linearGradient>
 <linearGradient id="trim" x1="0" y1="0" x2="1" y2=".7">
  <stop stop-color="#693921"/><stop offset=".28" stop-color="#e2ac66"/>
  <stop offset=".68" stop-color="#996431"/><stop offset="1" stop-color="#57321b"/>
 </linearGradient>
 <linearGradient id="linen" x1="0" y1="0" x2=".3" y2="1">
  <stop stop-color="#fff5d2"/><stop offset=".5" stop-color="#ffe5b5"/><stop offset="1" stop-color="#d2a774"/>
 </linearGradient>
</defs>`;

const cross=`<path d="M-5 -14 L5 -14 V-5 H14 V5 H5 V14 H-5 V5 H-14 V-5 H-5Z" fill="url(#linen)" stroke="#24140e" stroke-width="1.6"/>
 <path d="M-3 -12 H3 M-12 -3 H-4 M7 -3 H11" stroke="#ffffeb" stroke-width="1.5"/>`;

function headWrap(view){
 const {wrap,fold,band,badge}=view;
 const pin=badge?`<g transform="translate(${badge[0]} ${badge[1]}) rotate(${badge[2]}) scale(${badge[3]} 1)">
  <circle cy="2" r="22" fill="#271610"/>
  <circle r="21" fill="url(#trim)" stroke="#23130c" stroke-width="2.7"/>
  <circle r="17.5" fill="url(#cloth)" stroke="#563c22" stroke-width="1.2"/>
  <path d="M-18 -5 Q-15 -17 -2 -19" stroke="#ffe7a1" stroke-width="1.4"/>${cross}</g>`:'';
 return svg(200,294,`${defs}<g stroke-linejoin="round" stroke-linecap="round" fill="none">
  <path d="${wrap}" transform="translate(0 2)" stroke="#28120b" stroke-width="4"/>
  <path d="${wrap}" fill="url(#cloth)" stroke="#24130e" stroke-width="2.8"/>
  <path d="${fold}" stroke="#afd4b5" opacity=".4" stroke-width="2"/>
  <path d="${band}" stroke="#122926" stroke-width="4"/>
  <path d="${band}" stroke="#d5a266" stroke-width="1.7" stroke-dasharray="4 3"/>
  ${pin}</g>`);
}
function satchel(view){
 const [x,y,tilt]=view.bag;
 return svg(200,294,`${defs}<g stroke-linejoin="round">
  <path d="${view.strap}" stroke="#20110e" stroke-width="14" fill="none"/>
  <path d="${view.strap}" stroke="url(#trim)" stroke-width="9" fill="none"/>
  <path d="${view.strap}" stroke="#432919" stroke-width="2" stroke-dasharray="4 3" fill="none"/>
  <g transform="translate(${x} ${y}) rotate(${tilt})">
   <rect x="-27" y="-18" width="54" height="49" rx="8" fill="url(#trim)" stroke="#21130e" stroke-width="4"/>
   <rect x="-21" y="-11" width="42" height="37" rx="4" fill="url(#cloth)" stroke="#372213" stroke-width="2.5"/>
   <path d="M-26 3 V-15 Q-26 -22 -19 -22 H21 Q26 -22 26 -14 V5 Q-1 17 -26 3Z" fill="url(#cloth)" stroke="#271710" stroke-width="3"/>
   <path d="M-24 -14 Q-23 -20 -16 -19 H17" stroke="#9eb697" stroke-width="2" fill="none"/>
   <path d="M-22 1 Q1 13 23 1" stroke="#ffc685" stroke-width="1.4" stroke-dasharray="3 3" fill="none"/>
   <g transform="translate(0 -6) scale(.77)">${cross}</g>
   <rect x="-5" y="9" width="10" height="12" rx="2" fill="url(#trim)" stroke="#23130e" stroke-width="2"/>
   <circle cy="14" r="2" fill="#ffe7a4"/>
  </g></g>`);
}

// Keep the folds and shading of the rolled-sleeve clothes. Tint just the apron.
async function apron(back,v,i){
 const fabric=await sharp(back).recomb([[.08,.30,.07],[.22,.42,.27],[.16,.37,.37]]).png().toBuffer();
 const area=i===2?'M71 174 H138 V234 H66Z':'M54 174 H146 V239 H53Z';
 const leather=await mask(back,'M62 197 H144 V211 H62Z');
 const panel=await mask(fabric,area);
 const strap=await mask(satchel(v),v.body);
 // The folded sides come from the same work coat's back panel, clear
 // of the Engineer's spanners. Fit the strap under the rolled shirt.
 const pocket=svg(200,294,`${defs}<g transform="translate(${i===0?130:134} 205) rotate(-6)">
  <rect x="-11" y="-12" width="22" height="36" rx="4" fill="url(#trim)" stroke="#271810" stroke-width="2.5"/>
  <rect x="-9" y="-21" width="17" height="26" rx="4" fill="url(#linen)" stroke="#22170d" stroke-width="2.3"/>
  <path d="M-8 -15 L7 -17 M-9 -11 L7 -12 M-8 -8 L7 -8 M-8 -3 L7 -5" fill="none" stroke="#ae7650" stroke-width="1.7"/>
  <path d="M-12 0 Q0 -6 11 0 V12 Q3 17 -12 11Z" fill="url(#trim)" stroke="#281409" stroke-width="2.3"/>
  <circle cy="7" r="2.6" fill="#f7c672" stroke="#59361e" stroke-width="1.5"/>
 </g>`);
 return layer(panel,leather,strap,...(i<2?[pocket]:[]));
}

// Carry a little of the mottled weave of the Hunter's hood into the band.
// Apply grain before packing so it stays under the light and dark piping.
async function cloth(view){
 const weave=await crop('hunter-v1/idle-v1/up.webp',40,75,200,102);
 const texture=await sharp(weave).greyscale().toColourspace('srgb').linear(1.4,-35).png().toBuffer();
 const band=headWrap(view);
 const textured=await layer(band,{input:texture,top:0,left:0,blend:'soft-light'});
 return layer(textured,{input:band,blend:'dest-in'});
}

export async function medic(){
 const frames=[];
 for(const v of views)frames.push(await crop('engineer-v2/walk-'+v.source+'.webp',0,0,200,294));
 for(const [i,view] of directions.entries()){
  const v=views[i],f=frames[i],prefix='medic/'+view+'/';
  const hair=await sharp(f).linear([[1,1,1,1],[.99,.97,.95,1],[1.05,.91,.94,1],[1.14,1.11,1.02,1],[1.08,1.09,1,1]][i],[0,0,0,0]).png().toBuffer();
  const face=await layer(hair,await cloth(v));
  const outfit=await layer(f,await apron(frames[4],v,i));
  const base=[102,292];
  await part(prefix+'head',face,base,[.434,.421],v.head);
  const body=await mask(outfit,v.body,3);
  const bag=await mask(satchel(v),'M30 184H170 V257H30Z');
  const jacket=await layer(body,bag);
  await part(prefix+'body',jacket,[102,288],[.412,.435]);
  if(i===0)await portrait('medic',await layer(face,await mask(await apron(frames[4],v,i),v.body)));
 }
 const source=frames[0];
 await part('medic/sleeve',source,[142,169],[.424,.417],'M131 162 Q141 147 152 167 L160 183 L134 192Z',3);
 await part('medic/cuff',source,[147,187],.428,'M134 187 Q146 175 154 175 Q163 177 164 196 Q156 203 143 206Z',3);
 await part('medic/hand',source,[157,215],.411,'M142 204 Q155 203 163 195 Q179 219 163 229 L150 229Z',3);
 await part('medic/grip',frames[1],[78,219],.421,'M60 205 Q77 196 93 206 Q103 232 82 236 Q56 236 60 205Z',3);
}
