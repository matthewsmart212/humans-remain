import sharp from 'sharp';
import {crop,svg} from './pack.mjs';

const line='#1b1013';
const path=(d,colour='none',ink=line,w=4,options='')=>
 `<path d="${d}" fill="${colour}" stroke="${ink}" stroke-width="${w}" ${options}/>`;
const pen=(d,ink,w,opacity=1)=>path(d,'none',ink,w,`opacity="${opacity}"`);
const stitch=(d,ink='#ffc585',opacity=.78)=>path(d,'none',ink,1.6,`stroke-dasharray="4 5" opacity="${opacity}"`);
const group=([x,y,a=0,sx=1,sy=1],content)=>
 `<g transform="translate(${x} ${y}) rotate(${a}) scale(${sx} ${sy})">${content}</g>`;
const circle=(cx,cy,r,c,ink='none',w=0)=>
 `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${c}" stroke="${ink}" stroke-width="${w}"/>`;
const defs=`<defs>
 <linearGradient id="brass" x1=".26" y1="0" x2=".7" y2="1">
  <stop stop-color="#ad6731"/><stop offset=".19" stop-color="#ffd98b"/>
  <stop offset=".37" stop-color="#b86b32"/><stop offset=".63" stop-color="#754121"/>
  <stop offset=".82" stop-color="#e39a46"/><stop offset="1" stop-color="#794324"/>
 </linearGradient>
 <radialGradient id="linen" cx=".46" cy=".17" r=".77">
  <stop stop-color="#fffae4"/><stop offset=".37" stop-color="#f5dfbb"/>
  <stop offset=".68" stop-color="#d6ab86"/><stop offset="1" stop-color="#896055"/>
 </radialGradient>
 <linearGradient id="silk" x1=".28" y1="0" x2=".6" y2="1">
  <stop stop-color="#a3d1aa"/><stop offset=".18" stop-color="#449788"/>
  <stop offset=".55" stop-color="#25655c"/><stop offset=".85" stop-color="#133d3e"/>
  <stop offset="1" stop-color="#326965"/>
 </linearGradient>
 <radialGradient id="enamel" cx=".38" cy=".14" r=".93">
  <stop stop-color="#f7653c"/><stop offset=".52" stop-color="#bd3926"/>
  <stop offset=".84" stop-color="#8e221b"/><stop offset="1" stop-color="#4f1717"/>
 </radialGradient>
</defs>`;
const brass='url(#brass)',silk='url(#silk)';

// A doubled linen strip. The upper and lower hems bend in perspective,
// then converge in the teal tie at the rear of the head.
const wraps={
 down:{
  edge:'M27 104 Q37 74 54 68 Q139 26 226 67 Q248 76 256 105 Q257 117 251 125 Q213 97 143 93 Q74 96 33 125 Q28 119 27 104Z',
  top:'M37 100 Q52 70 99 62 Q196 38 245 93',
  lower:'M36 118 Q137 59 247 117',
  fold:'M37 108 Q85 77 151 74 M244 98 Q221 77 183 73',
  pin:[142,69,-5,1,.92]},
 'down-right':{
  edge:'M29 118 Q26 102 34 89 C79 87 131 30 214 42 Q250 45 253 78 Q254 93 250 97 C193 56 110 113 42 132 Q32 129 29 118Z',
  top:'M36 96 C104 78 189 13 246 67',
  lower:'M44 123 C130 94 203 43 248 87',
  fold:'M243 74 Q186 55 112 89 M45 107 Q85 93 111 79',
  pin:[195,60,-11,.86,.94]},
 right:{
  edge:'M31 89 Q81 99 181 59 Q213 43 232 51 Q245 55 248 91 Q196 87 119 114 Q75 128 36 121Z',
  top:'M37 96 C115 107 208 42 230 57',
  lower:'M40 115 Q61 123 164 94 Q212 82 244 84',
  fold:'M35 107 Q85 113 151 85 M126 99 Q207 60 238 71',
  pin:[234,67,-3,.58,.97],tie:[43,105,15,.54,.87]},
 'up-right':{
  edge:'M34 76 Q45 77 77 84 L89 91 Q155 94 241 62 Q255 77 245 94 Q175 121 94 118 L80 112 Q52 113 35 106 Q29 97 34 76Z',
  top:'M40 84 Q120 109 239 69',
  lower:'M41 100 Q132 133 242 85',
  fold:'M73 99 Q128 103 186 91 M164 102 Q201 88 234 80',
  tie:[85,102,13,.92,.96]},
 up:{
  edge:'M31 74 Q82 90 127 92 L137 95 Q189 94 250 74 Q258 93 246 105 Q188 124 157 122 L140 118 Q85 124 34 104 Q24 91 31 74Z',
  top:'M40 83 Q151 112 243 83',
  lower:'M40 99 Q144 134 240 99',
  fold:'M38 91 Q62 92 139 112 M148 114 Q208 94 242 91',
  tie:[144,109,-5]}
};
function rosette(){
 return circle(0,6,32,'#49251b','#1b1013',3)+
  circle(0,1,32,brass,line,4)+circle(0,1,27,'url(#enamel)','#66211d',2.1)+
  pen('M-23 -18 Q-9 -33 7 -27 M11 30 L16 27','#fff0bc',2)+
  path('M-7 -19 H7 V-6 H20 V8 H7 V21 H-7 V8 H-20 V-6 H-7Z','url(#linen)','#6b201c',2.7)+
  pen('M-4 -16 H4 M-17 -3 H-6','#fff8dd',2.7)+
  pen('M-18 -13 L-15 -16 M15 16 L18 13','#f58a57',2.2);
}
function tie(){
 return path('M-10 -9 C-18 3 -39 6 -46 40 L-31 31 L-24 42 Q-8 26 -4 2Z',silk,line,4)+
  path('M0 0 Q25 13 25 54 L36 41 L52 45 Q44 8 11 -9Z',silk,line,4)+
  pen('M-35 24 Q-21 6 -11 5 M10 6 Q23 17 27 37','#9bc4a5',2.3,.8)+
  stitch('M17 0 Q38 10 45 39 M-10 10 Q-13 20 -23 33','#b0d6b2')+
  path('M-19 -10 Q-11 -23 7 -16 Q22 -11 18 5 Q8 21 -10 16 Q-24 14 -19 -10Z',silk,line,4)+
  pen('M-13 -9 Q-3 -20 10 -9','#c1dbb7',2.4)+pen('M-8 10 Q4 8 12 -1','#16373b',3)+
  pen('M-12 3 Q-3 5 7 -9','#6eb69b',2.3,.9)+pen('M-12 6 Q-5 8 4 0','#185554',2.4,.73);
}
function headband(view){
 const {edge,top,lower,fold,pin,tie:knot}=wraps[view];
 const cloth=path(edge,'url(#linen)')+pen(top,'#fffde0',3,.83)+pen(lower,'#296b63',4)+
  stitch(lower,'#bbe2bb')+pen(fold,'#996751',2.9,.63)+
  group([0,-2.4],pen(fold,'#fff6d4',2.3,.73))+(knot?group(knot,tie()):'');
 return {cloth,fittings:pin?group(pin,rosette()):''};
}

// Use the original wool weave without transferring the hood's lighting.
// Paint the enamel pin and brass rim afterwards to keep them polished.
async function woolGrain(){
 const material=await crop('hunter-v1/idle-v1/up.webp',88,44,103,55);
 const grey=sharp(material).removeAlpha().greyscale();
 const fine=await grey.clone().raw().toBuffer(),coarse=await grey.blur(5).raw().toBuffer();
 return fine.map((v,i)=>Math.max(0,Math.min(255,128+v-coarse[i])));
}
let weave;
export async function fieldWrap(view){
 const {cloth,fittings}=headband(view);
 const plate=content=>svg(283,436,defs+'<g stroke-linecap="round" stroke-linejoin="round">'+content+'</g>');
 const {data,info}=await sharp(plate(cloth)).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const grain=await (weave??=woolGrain());
 const reflect=(n,w)=>Math.abs((n%(2*w-1))-(w-1));
 for(let y=0;y<info.height;y++)for(let x=0;x<info.width;x++){
  const i=(y*info.width+x)*4;
  if(!data[i+3])continue;
  const u=reflect(x+Math.round(y*.1),103),v=reflect(y+Math.round(x*.08),55);
  const value=.3*data[i]+.56*data[i+1]+.14*data[i+2];
  const strength=Math.min(1,Math.max(0,(value-18)/44),Math.max(0,(255-value)/60));
  const delta=(grain[v*103+u]-128)*strength*.52;
  for(let c=0;c<3;c++)data[i+c]=Math.round(Math.min(255,Math.max(0,data[i+c]+delta)));
 }
 const all=await sharp(data,{raw:info}).composite([{input:plate(fittings)}]).png().toBuffer();
 const shade=await sharp(all).linear([0,0,0,.43],[27,10,9,0]).blur(1.3).png().toBuffer();
 return sharp(plate('')).composite([{input:shade,left:0,top:5},{input:all}]).png().toBuffer();
}
