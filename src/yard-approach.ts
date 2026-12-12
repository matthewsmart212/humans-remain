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

// One shared set of colour matrices for stationary and wind-bent plants.
export const vergeGrades=Array.from({length:16},(_,i)=>{
 const t=(i+1)/16,grey=.88*t,light=1-.23*t;
 const channel=(weight:number,k:number,offset:number)=>[
  light*(.27*grey+(k===0?1-grey:0))*weight,
  light*(.61*grey+(k===1?1-grey:0))*weight,
  light*(.12*grey+(k===2?1-grey:0))*weight,0,offset*t,
 ];
 return {filter:`saturate(${1-grey}) brightness(${light})`,matrix:[
  ...channel(1-.14*t,0,.008),...channel(1,1,.022),...channel(1+.14*t,2,.049),0,0,0,1,0,
 ]};
});
export const vergeGradeIndex=new Map(vergeGrades.map((grade,i)=>[grade.filter,i]));
