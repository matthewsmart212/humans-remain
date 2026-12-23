import {YARD_GATE_SOURCE as gate} from './world-ground';

// All distances are measured in source pixels, including the colour field.
// Keep the last few hundred pixels straight through the open gate.
export const yardTrail:readonly [number,number][]=[
 [9550,-2370],[10200,-3080],[10550,-3840],[11350,-4320],
 [12470,-4480],[12780,-5100],[12800,-5870],[gate.x,gate.y],
];
const smooth=(t:number)=>t<=0?0:t>=1?1:t*t*(3-2*t);
export function trailDistance(x:number,y:number){
 let nearest=Infinity;
 for(let i=1;i<yardTrail.length;i++){
  const [a,b]=yardTrail[i-1],dx=yardTrail[i][0]-a,dy=yardTrail[i][1]-b;
  const t=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)));
  nearest=Math.min(nearest,(x-a-t*dx)**2+(y-b-t*dy)**2);
 }
 return Math.sqrt(nearest);
}

// Follow the enclosure and let the colour change drift through the woods
// in broad uneven patches. The same function grades standing vegetation.
export function yardAsh(x:number,y:number){
 const dx=x-gate.x-150,dy=y-gate.y+1460;
 if(Math.abs(dx)>7400||Math.abs(dy)>6800)return 0;
 const d=Math.hypot(dx*.84,dy);
 const warp=220*Math.sin(x*.0021+y*.0016)+140*Math.sin(y*.004-x*.001)+66*Math.sin(x*.011-y*.006);
 return 1-smooth((d+warp-2110)/3850);
}

// Slate stays on stone and on the outskirts of the forest. Close to the
// wall, allow bark, lichen and autumn leaves to show through in patches.
// Each row is desaturation, exposure and the three channel multipliers.
const palettes=[
 [.88,.77,.86,1,1.14], // slate
 [.79,.67,.85,1,1.17], // deep blue shade
 [.79,.81,.87,1.055,1.11], // evergreen
 [.67,.84,.93,1.04,1.025], // sage
 [.62,.82,1.04,1,.98], // weathered copper
 [.82,.92,.91,1,1.15], // silver
] as const;

// Keep filters finite and shared between the static sprite and animated mesh.
const levels=16,half=levels/2;
export const vergeGrades=palettes.flatMap((palette,band)=>Array.from({length:band?half:levels},(_,i)=>{
 const t=(i+1+(band?half:0))/levels,blend=smooth(2*t-1);
 const [loss,exposure,red,green,blue]=palette.map((v,j)=>palettes[0][j]+(v-palettes[0][j])*blend);
 const grey=t*loss,light=1+t*(exposure-1);
 function channel(weight:number,k:number,offset:number){
  const gain=light*(1+t*(weight-1));
  return [
   gain*(.27*grey+(k===0?1-grey:0)),
   gain*(.61*grey+(k===1?1-grey:0)),
   gain*(.12*grey+(k===2?1-grey:0)),0,offset*t,
  ];
 }
 return {filter:`saturate(${1-grey}) brightness(${light})`,matrix:[
  ...channel(red,0,.008),...channel(green,1,.022),...channel(blue,2,.049),0,0,0,1,0,
 ]};
}));
// Glacier shade. Increase blue in the shadows, leaving a little lichen
// and amber in direct light. A finite set keeps animated foliage and
// intact rock shaders on the same Skia paint cache as their still forms.
const alpineStart=vergeGrades.length;
for(let i=1;i<=12;i++){
 const t=i/12,grey=.71*t;
 const row=(k:number,gain:number,lift:number)=>{
  const f=1+t*(gain-1);
  return [.27,.61,.12].map((v,j)=>f*(v*grey+(k===j?1-grey:0))).concat(0,t*lift);
 };
 vergeGrades.push({filter:`saturate(${1-grey}) brightness(${1-.092*t})`,
  matrix:[...row(0,.725,.009),...row(1,.944,.041),...row(2,1.18,.098),0,0,0,1,0]});
}
export function alpineVergeGrade(x:number,y:number,rock:boolean){
 if(y> -5370||x< -4120||x> -310)return;
 const patch=Math.sin(x*.007+y*.004)+.72*Math.sin(y*.013-x*.004);
 const height=smooth((-y-5200+patch*365)/5050);
 return vergeGrades[alpineStart-1+Math.max(1,Math.round(height*(rock?9:11)+patch*.65))];
}
// Match the weathered oak at the camp workshop. Temper the strong reds
// in stained boards and canvas, retaining the gold in lamp and brass
// highlights. Equal row sums keep the ironwork neutral. Share one paint
// across the fixed buildings, moving sails and swinging bell.
export const windTimberFilter='saturate(0.79) brightness(0.96) sepia(0.08)';
vergeGrades.push({filter:windTimberFilter,matrix:[
 .78,.29,-.11,0,.007,
 .16,.69,.11,0,.007,
 .015,.02,.925,0,.007,
 0,0,0,1,0,
]});
export const vergeGradeIndex=new Map(vergeGrades.map((grade,i)=>[grade.filter,i]));

type Root={assetId:string};
type Grade=typeof vergeGrades[number];
const roots=new WeakMap<Root,{x:number;y:number;asset:string;grade:Grade}>();

// Sample the stationary root, never a vertex displaced by wind or by the
// camera. Neighbours share a cool or warm lean without all matching.
function canopyBand(asset:string,x:number,y:number){
 const patch=.5+.14*Math.sin(.0041*x+.0025*y)+.11*Math.sin(.0068*y-.0017*x);
 const h=Math.imul(Math.round(x),374761393)^Math.imul(Math.round(y),668265263);
 const seed=(Math.imul(h^(h>>>13),1274126177)>>>0)/4294967296;
 const n=patch+(seed-.5)*.78;
 if(asset.includes('deadwood'))return n<.33?1:n<.8?0:5;
 if(/pine|juniper|fern|moss/.test(asset))return n<.26?1:n<.68?2:3;
 if(/oak|rowan|heather|bracken/.test(asset))return n<.26?1:n<.47?0:n<.75?4:5;
 return n<.22?0:n<.44?2:n<.71?3:n<.89?5:4;
}

export function yardVergeGrade(p:Root,x:number,y:number,rock:boolean){
 if(rock)return vergeGrades[Math.round(yardAsh(x,y)*levels)-1];
 const cached=roots.get(p);
 if(cached&&cached.x===x&&cached.y===y&&cached.asset===p.assetId)return cached.grade;
 const level=Math.round(yardAsh(x,y)*levels);
 if(!level)return;
 const band=level>half?canopyBand(p.assetId,x,y):0;
 const grade=vergeGrades[level+band*half-1];
 roots.set(p,{x,y,asset:p.assetId,grade});
 return grade;
}
