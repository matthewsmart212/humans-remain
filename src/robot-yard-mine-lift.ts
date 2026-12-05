import {factoryReferenceScale,referenceMine as shaft} from './robot-yard-reference';
import type {YardWorksPose} from './robot-yard-works-cycle';

export const mineSkipPaint={width:66*factoryReferenceScale,height:113*factoryReferenceScale};
export const mineLiftDepth=shaft.slotBase+11;
const low=shaft.slotBase-mineSkipPaint.height/2-1, high=shaft.dockY;
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const ease=(v:number)=>{const p=clamp(v);return p*p*(3-2*p)};
const mix=(a:number,b:number,p:number)=>a+(b-a)*p;

export function yardMineLiftAt(shift:YardWorksPose,reducedMotion=false){
 const t=shift.time,m=shift.mine;
 let progress=m.trackProgress, loaded=m.loaded, tilt=0, oreBias=0, reserve=false, tipTravel=-1;
 if(m.phase==='unload'){
  tilt=.14*ease((t-11)/1.15)*(1-ease((t-13.15)/1.45));
  oreBias=ease(t-11);
 }
 // The quarry stocks its bins between production charges. These skip runs
 // are separate from the one ore token assigned to the furnace this shift.
 if(!reducedMotion&&m.phase==='hidden'){
  for(const start of [24.5,46.5]){
   const p=t-start;
   if(p<0||p>=20)continue;
   reserve=true;
   progress=p<7.2?ease(p/7.2):p<11.8?1:1-ease((p-11.8)/8.2);
   loaded=p<9;
   oreBias=ease((p-7.7)/1.3);
   tilt=.15*ease((p-7.7)/1.5)*(1-ease((p-9.6)/1.8));
   if(p>=9&&p<=12.6)tipTravel=clamp((p-9)/3.6);
   break;
  }
 }
 return {u:shaft.slotX,v:mix(low,high,progress),wheelRadians:-progress*7.5,
  travel:progress,loaded,tilt,oreBias,reserve,tipTravel};
}

export function mineSkipContact(p:ReturnType<typeof yardMineLiftAt>,x:number,y:number){
 const cos=Math.cos(p.tilt),sin=Math.sin(p.tilt);
 return [p.u+x*cos-y*sin,p.v+x*sin+y*cos] as const;
}
