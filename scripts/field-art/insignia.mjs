import {svg} from './pack.mjs';

// In the five painted views, follow the fold of the hood. Everything stays
// inside the original silhouette, including when the camera mirrors a view.
const pins={
 down:[142,38,0,1],'down-right':[72,88,-12,.95],right:[137,98,-4,.93],
 'up-right':[205,103,8,.82],up:[73,76,16,.86]
};
const defs=`<defs>
 <linearGradient id="brass" x1=".23" y1="0" x2=".61" y2="1">
  <stop stop-color="#854729"/><stop offset=".16" stop-color="#ffcf80"/><stop offset=".43" stop-color="#cc833e"/>
  <stop offset=".72" stop-color="#844120"/><stop offset=".9" stop-color="#c17a3f"/><stop offset="1" stop-color="#633226"/>
 </linearGradient>
 <linearGradient id="glass" x1=".24" y1="0" x2=".62" y2="1">
  <stop stop-color="#110f1e"/><stop offset=".35" stop-color="#243547"/><stop offset=".64" stop-color="#376577"/>
  <stop offset=".86" stop-color="#57949a"/><stop offset="1" stop-color="#c5c884"/>
 </linearGradient>
 <linearGradient id="hide" x1="0" y1="0" x2=".3" y2="1">
  <stop stop-color="#703921"/><stop offset=".23" stop-color="#be7547"/><stop offset=".77" stop-color="#6e3523"/><stop offset="1" stop-color="#411f1b"/>
 </linearGradient>
 <linearGradient id="ivory" x1=".3" y1="0" x2=".58" y2="1">
  <stop stop-color="#fff5d9"/><stop offset=".45" stop-color="#ffeccc"/><stop offset="1" stop-color="#edb477"/>
 </linearGradient>
 <radialGradient id="oxblood" cx=".4" cy=".19" r=".9">
  <stop stop-color="#e9673c"/><stop offset=".38" stop-color="#bd402d"/><stop offset="1" stop-color="#641e1d"/>
 </radialGradient>
</defs>`;
const cross=`<path d="M-5 -15 H5 L5 -5 H15 V5 L5 5 V15 H-5 V5 H-15 V-5 H-5Z"
 fill="url(#ivory)" stroke="#49201a" stroke-width="1.8"/>
 <path d="M-3 -13 H3 M-13 -3 H-6" stroke="#fff8db" stroke-width="1.6"/>`;
function pin(role,view){
 const [x,y,theta,scale]=pins[view];
 const star=role==='survivor';
 return `<g transform="translate(${x} ${y}) rotate(${theta}) scale(${scale} 1)">
  <ellipse cy="3" rx="24" ry="22" fill="#2b120e" opacity=".7"/>
  <circle r="22" fill="url(#${star?'brass':'oxblood'})" stroke="#28120e" stroke-width="3"/>
  <path d="M-19 -9 Q-11 -26 7 -20" fill="none" stroke="#ffd383" stroke-width="1.6"/>
  ${star?`<circle r="17" fill="#342222" stroke="#7d3d23" stroke-width="1.6"/>
  <path d="M0 -19 L5 -5 L17 0 L5 5 L0 18 L-5 5 L-17 0 L-5 -5Z" fill="url(#ivory)"/>
  <path d="M0 -19 V0 L5 -5 M17 0 H0 L5 5 M0 18 V0 L-5 5 M-17 0 H0 L-5 -5" fill="#bd6f37"/>
  <circle r="3" fill="#f9d07e" stroke="#683518" stroke-width="1.1"/>`:
  `<circle r="18.5" fill="none" stroke="#ffb16c" stroke-width="1.6" stroke-dasharray="3 4"/>${cross}`}
 </g>`;
}
const glasses={
 down:{strap:'M20 102 Q79 53 142 45 Q198 44 262 102',bridge:'M120 39 Q142 32 166 39',
  lenses:[[107,53,-9,1],[178,53,9,1]]},
 'down-right':{strap:'M-6 123 Q70 91 160 52 L213 41',bridge:'M153 57 L209 35',
  lenses:[[205,46,-21,.65],[149,60,-19,1]]},
 right:{strap:'M-5 141 Q83 125 208 63',lenses:[[214,61,-18,.58]]},
 'up-right':{strap:'M-3 92 Q98 133 226 96',lenses:[[233,87,8,.36]]},
 up:{strap:'M10 60 Q142 111 275 60',lenses:[]}
};
function strap(d){
 return `<g fill="none" stroke-linejoin="round">
  <path d="${d}" transform="translate(0 4)" stroke="#1d0c11" opacity=".5" stroke-width="26"/>
  <path d="${d}" stroke="#221014" stroke-width="25"/>
  <path d="${d}" stroke="url(#hide)" stroke-width="19"/>
  <path d="${d}" transform="translate(0 -8)" stroke="#ed9657" opacity=".84" stroke-width="2.4"/>
  <path d="${d}" transform="translate(0 6)" stroke="#ffa961" opacity=".66" stroke-width="1.9" stroke-dasharray="4 6"/>
 </g>`;
}
function goggles(view){
 const {strap:band,bridge,lenses}=glasses[view];
 const [x,y]=pins[view];
 const keeper=view==='down'?'':`<g transform="translate(${x} ${y}) rotate(${view.includes('up')?4:-23})">
  <rect x="-13" y="-14" width="26" height="28" rx="4" fill="url(#brass)" stroke="#2c1311" stroke-width="3"/>
  <rect x="-8" y="-9" width="16" height="18" rx="1" fill="#572719" stroke="#432019" stroke-width="2"/>
  <path d="M-11 -3 H9 L10 3 H-11Z" stroke="#3f2117" stroke-width="1.5" fill="#efb25c"/>
 </g>`;
 return [strap(band)+(bridge?strap(bridge):''),keeper+lenses.map(([x,y,angle,sx])=>`
 <g transform="translate(${x} ${y}) rotate(${angle}) scale(${sx} 1)">
  <ellipse cy="5" rx="33" ry="32" fill="#1c1010" opacity=".56"/>
  <circle cy="2" r="32" stroke="#201112" stroke-width="4" fill="url(#hide)"/>
  <circle r="29" stroke="#421e14" stroke-width="2.6" fill="url(#brass)"/>
  <path d="M-25 -11 Q-14 -32 7 -27 M13 24 Q18 23 24 14" stroke="#ffdc86" stroke-width="2.1" fill="none"/>
  <circle r="22" fill="url(#glass)" stroke="#26151a" stroke-width="4"/>
  <path d="M-16 -8 Q-9 -19 2 -17 L-15 6 Q-18 1 -16 -8Z M8 -17 L13 -13 L-6 15 L-10 13Z" fill="#97c6bf" opacity=".59"/>
  <path d="M-13 -11 Q-8 -16 -3 -16" stroke="#fff4c9" stroke-width="3.5" fill="none"/>
  <path d="M7 17 L11 15 L14 11" stroke="#d1daae" stroke-width="2.2" fill="none"/>
  <circle cx="24" cy="-4" r="2.4" fill="#f3c37e" stroke="#5c3523" stroke-width="1.6"/>
 </g>`).join('')];
}

const plate=d=>svg(283,436,`${defs}<g stroke-linecap="round" stroke-linejoin="round">${d}</g>`);
// Keep the belt kit inside its painted pocket as the viewing angle changes.
const bags={down:[91,326,11,1],'down-right':[117,326,9,.96],right:[202,332,0,.78]};
function kit(role,view){
 const [x,y,angle,sx]=bags[view];
 const medic=role==='medic';
 return `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${sx} 1)">
  ${medic?`<path d="M-23 12 L-23 -11 Q-21 -22 -12 -21 H18 Q21 -21 21 -17 L21 11 Q-1 23 -23 12Z"
  fill="url(#oxblood)" stroke="#351713" stroke-width="3"/>
  <path d="M-19 9 Q0 18 17 9 M-18 -15 H14" fill="none" stroke="#e59966" stroke-dasharray="3 4" stroke-width="1.6"/>
  <g transform="translate(0 -3) scale(.94)">${cross}</g>`:
  `<path d="M-22 11 H19 L19 20 Q0 24 -22 19Z" fill="url(#hide)" stroke="#2b1711" stroke-width="2.5"/>
   <g transform="translate(10 0) rotate(12)">
    <path d="M-6 12 L-6 -10 Q-19 -21 -7 -31 L-6 -22 L0 -19 L6 -23 L6 -32 Q18 -25 9 -13 L5 -10 L5 12Z"
     fill="#887864" stroke="#241916" stroke-width="3.8"/>
    <path d="M-8 -27 L-9 -19 L-3 -14 L-3 8 M9 -25 L9 -21" stroke="#f9e1a5" stroke-width="2.8" fill="none"/>
   </g>
   <path d="M0 6 Q13 10 20 5 L19 18 Q9 24 0 18Z" fill="url(#hide)" stroke="#2d1410" stroke-width="2.5"/>
   <circle cx="11" cy="14" r="2.4" fill="#f6c466" stroke="#27130e" stroke-width="1.4"/>`}
 </g>`;
}

export function equipment(role,view,part){
 if(part==='body'&&bags[view]&&role!=='survivor')return {under:plate(kit(role,view))};
 if(part==='grip'&&role!=='survivor'){
  const lines=`<g stroke-linecap="round" stroke-linejoin="round" fill="none">
   <path d="M194 252 Q207 249 215 258 M197 279 Q201 283 205 283" stroke="#efae64" opacity=".57" stroke-width="2.5"/>
   <path d="M217 259 Q226 270 214 285" stroke="#48251e" stroke-width="2.6"/>
   <path d="M217 261 Q223 271 214 282" stroke="#eab270" stroke-dasharray="2 4" stroke-width="1.6"/>
  </g>`;
  return {under:svg(288,400,lines)};
 }
 if(part!=='head')return;
 if(role==='engineer'){
  const [under,top]=goggles(view);
  return {under:plate(under),top:plate(top)};
 }
 return {top:plate(pin(role,view))};
}
