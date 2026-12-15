import {portrait} from './portraits.mjs';
// The five painted canonical views share the Hunter's shoulder and hip sockets.
// Use the reverse quarter from Engineer rear row 1. Front row 3 faces forward.
import sharp from 'sharp';
import {directions,part,mask,layer,crop} from './pack.mjs';

const engineerViews=[
 {head:'M0 0 H314 V155 H210 Q166 182 116 158 L0 164Z',
  body:'M109 155 H199 L207 177 L196 184 L196 196 Q211 196 207 218 L213 244 L176 249 L161 246 L146 250 L106 247 L109 222 L119 201 L123 180Z'},
 {head:'M0 0 H314 V143 L213 144 Q176 183 125 160 L93 153 H0Z',
  body:'M104 153 L192 151 L202 183 L196 196 Q210 201 204 212 L213 237 L184 243 L162 244 L120 250 L111 244 L120 212 L128 198 L137 178Z'},
 {head:'M0 0 H314 V155 H200 Q172 171 151 158 L133 159 L126 165 H0Z',
  body:'M142 152 L185 155 L192 181 L195 220 L194 240 L173 246 L131 246 L99 243 L99 208 Q90 193 105 184 L124 184Z',
  exposed:'M99 177 L126 181 L135 204 L128 211 L126 249 H85 V167Z M161 157 L190 160 L192 185 L187 198 L193 219 L191 244 L170 244 L164 206 L173 189Z'},
 {head:'M0 0 H314 V157 H200 L181 166 L144 160 L110 164 L0 158Z',
  body:'M137 154 L193 151 L208 182 L201 203 Q214 208 207 223 L212 243 L185 248 L143 251 L110 244 L121 213 L138 185Z'},
 {head:'M0 0 H314 V159 H195 L179 160 L158 171 L126 161 L108 161 L0 155Z',
  body:'M111 157 H200 L201 174 L196 196 L201 207 L211 249 L184 256 L165 250 L126 249 L108 246 L114 207 L124 181Z'}
];

export async function engineer(){
 const scale=.427,base=[157,300];
 const sources=[];
 for(let i=0;i<5;i++)sources.push(await crop('engineer-v2/'+(i<3?'front':'rear')+'.webp',0,[0,1,2,1,0][i]*314,314,314));
 for(const [i,view] of directions.entries()){
  const prefix='engineer/'+view+'/',f=sources[i],{head,body,exposed}=engineerViews[i];
  const flip=async input=>i===3?sharp(input).flop().png().toBuffer():input;
  const face=await flip(await mask(f,head));
  await part(prefix+'head',face,base,scale);
  let coat=f;
  if(exposed)coat=await layer(await mask(sources[4],engineerViews[4].body),await mask(f,exposed));
  const jacket=await flip(await mask(coat,body,4));
  await part(prefix+'body',jacket,[157,299],[.386,.427]);
 }
 // Use the unbroken rolled sleeve of the right glove. The wrench remains
 // on the belt, independent of both the arm and the currently equipped gear.
 const f=sources[0];
 await portrait('engineer',f);
 await part('engineer/sleeve',f,[205,175],[.39,.4],'M193 169 Q205 159 220 173 L232 191 L197 206 L193 191Z',4);
 await part('engineer/cuff',f,[216,196],.385,'M197 193 Q216 190 226 182 Q236 188 236 202 Q224 213 205 214 L200 206Z',3);
 await part('engineer/hand',f,[219,221],.396,'M204 211 Q219 210 233 201 Q248 226 225 237 Q210 246 204 225Z',3);
 await part('engineer/grip',sources[2],[148,224],.399,'M130 212 Q148 207 164 212 Q172 238 152 241 Q132 243 130 232Z',3);
}

const runnerViews=[
 {rect:[56,15,200,291],origin:[99,291],
  head:'M0 0 H200 V145 H149 Q103 176 53 143 L0 144Z',
  body:'M39 134 H143 L150 177 L148 186 L159 212 L146 230 L105 229 L75 238 L38 232 L42 198 L55 180Z'},
 {rect:[59,320,203,292],origin:[102,292],
  head:'M0 0 H203 V126 L167 132 Q124 172 80 153 L65 151 L45 154 L0 158Z',
  body:'M54 138 L146 137 L156 163 L169 205 L157 220 L129 226 L107 230 L92 239 L51 235 L48 220 L63 191 L68 179Z'},
 {rect:[56,629,198,297],origin:[100,296],
  head:'M0 0 H198 V143 L150 146 L129 158 L103 157 L88 156 L75 154 L57 161 L45 160 L42 155 L0 159Z',
  body:'M47 145 L149 145 L165 200 L147 224 L123 236 L76 235 L43 222 L39 201 L50 182Z',
  exposed:'M23 139 H152 L175 212 L120 244 L113 218 L118 191 Q106 153 78 170 L65 190 L64 238 L20 234Z'},
 {rect:[61,931,197,293],origin:[100,292],
  head:'M0 0 H197 V140 L149 149 L126 150 L112 159 L93 160 L75 165 L61 156 L36 155 L0 146Z',
  body:'M43 142 L137 135 L157 162 Q124 154 123 187 L143 218 L139 236 L96 239 L51 228 L40 205 L50 169Z'},
 {rect:[111,22,194,260],origin:[97,290],
  head:'M0 0 H194 V128 L154 137 L145 137 L131 151 L118 159 L107 156 L94 163 L76 156 L59 154 L47 145 L0 133Z',
  body:'M46 133 H143 L144 156 L143 179 L149 199 L132 215 L92 217 L66 221 L40 215 L41 193 L56 175Z'}
];
export async function survivor(){
 const sheets=[];
 for(const [i,r] of runnerViews.entries())sheets.push(await crop('scrap-runner/motion-'+(i<4?'a':'b')+'-v1.webp',...r.rect));
 for(const [i,view] of directions.entries()){
  const prefix='survivor/'+view+'/',f=sheets[i],{head,origin,body,exposed}=runnerViews[i];
  await part(prefix+'head',f,origin,[.382,.401],head);
  let coat=f;
  if(exposed){
   const back=await mask(sheets[4],runnerViews[4].body);
   const under=await sharp(back).extend({top:14,bottom:23,left:2,right:2,background:'#0000'}).png().toBuffer();
   coat=await layer(under,await mask(f,exposed));
  }
  await part(prefix+'body',coat,[origin[0],i===4?278:286],[.355,i===4?.46:.444],body,4);
 }
 const left=await sharp(sheets[0]).flop().png().toBuffer();
 await part('survivor/sleeve',left,[164,166],[.34,.37],'M146 161 Q161 143 177 159 L188 177 L183 197 L147 183Z',4);
 await part('survivor/cuff',left,[170,183],[.345,.383],'M151 175 Q171 154 182 170 L192 182 Q180 196 156 201Z',3);
 const f=sheets[0];
 await portrait('survivor',f);
 await part('survivor/other-sleeve',f,[158,165],[.35,.386],'M145 163 Q154 144 171 158 L182 184 L153 199 L148 176Z',4);
 await part('survivor/other-cuff',f,[163,183],[.355,.374],'M148 179 Q164 184 177 167 L184 185 Q178 196 154 201Z',3);
 await part('survivor/hand',sheets[2],[91,220],[.345,.389],'M71 209 Q90 201 110 210 Q116 231 92 235 Q70 234 71 209Z',3);
 // Survivor and Hunter both have bare hands. Use the same curled knuckles
 // on the grip, and the Runner's open palm for an empty hand.
 const fist=await crop('hunter-v1/run-v5/down.webp',0,0,288,400);
 await part('survivor/grip',fist,[204,269],.30,'M180 271 Q183 245 201 244 Q215 242 225 257 Q237 278 216 290 Q207 295 198 287 L192 282 Q179 282 180 271Z',4);
}
