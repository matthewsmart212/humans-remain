import type {Direction,Enemy} from './survival-engine';
import {WALKER_ATTACK} from './combat-model';
import data from '../public/survival/scrap-walker-v3/atlas.json';
import v4Data from '../public/survival/scrap-walker-v3/v4-atlas.json';

type WalkerAtlas={cell:number[];anchor:number[];idleFrame:number;walkFrames:number[];directions:Record<Direction,{image:string;mirror:boolean}>;eyes:Record<string,number[][][]>};
type WalkerV4Atlas={
 cell:number[];
 cols:number;
 rows:number;
 frames:number;
 anchor:number[];
 attackAnchors:Record<string,number[]>;
 walk:Record<string,string>;
 attack:Record<string,string>;
 attackPhases:{windup:[number,number];strike:[number,number];contactFrame:number;recover:[number,number]};
 walkEyes:Record<string,number[][][]>;
 attackEyes:Record<string,number[][][]>;
 attackFists:Record<string,number[][]>;
};
const atlas=data as unknown as WalkerAtlas;
const v4=v4Data as unknown as WalkerV4Atlas;
const clamp01=(n:number)=>Math.max(0,Math.min(1,n));
const baseKey=(image:string)=>'walker3-'+image.split('/').at(-1)!.replace('.webp','');
const sourceOf=(direction:Direction)=>atlas.directions[direction].image.split('/').at(-1)!.replace('.webp','');
const walkKey=(source:string)=>'walker4-walk-'+source;
const attackKey=(source:string)=>'walker4-attack-'+source;

export const WALKER_IMAGE_SOURCES:Record<string,string>={
 ...Object.fromEntries([...new Set(Object.values(atlas.directions).map(view=>view.image))].map(image=>[baseKey(image),image])),
 ...Object.fromEntries(Object.entries(v4.walk).map(([source,image])=>[walkKey(source),image])),
 ...Object.fromEntries(Object.entries(v4.attack).map(([source,image])=>[attackKey(source),image])),
};
export const WALKER_CELL=atlas.cell[0],WALKER_ANCHOR=atlas.anchor,WALKER_DISPLAY=215,WALKER_STRIDE=24;
export const WALKER_V4_CELL=v4.cell[0],WALKER_V4_COLS=v4.cols,WALKER_V4_FRAMES=v4.frames,WALKER_V4_ANCHOR=v4.anchor;
/** 32 smooth frames across the same 96px full two-step stride cycle as v3 (8x smoother gait). */
export const WALKER_V4_STRIDE=3;
export const WALKER_ATTACK_WINDUP_END=v4.attackPhases.windup[1];
export const WALKER_ATTACK_CONTACT_FRAME=v4.attackPhases.contactFrame;

export function walkerView(direction:Direction){const view=atlas.directions[direction];return {key:baseKey(view.image),mirror:view.mirror}}
export function walkerWalkView(direction:Direction){const view=atlas.directions[direction];return {key:walkKey(sourceOf(direction)),mirror:view.mirror,source:sourceOf(direction)}}
export function walkerAttackView(direction:Direction){const view=atlas.directions[direction];return {key:attackKey(sourceOf(direction)),mirror:view.mirror,source:sourceOf(direction)}}

export function walkerEyes(direction:Direction,frame:number){
 const source=sourceOf(direction);
 return atlas.eyes[source]?.[frame]??[];
}
// Measured v3 orange knuckle centres for legacy base-atlas yard tasks.
const FISTS:Record<string,readonly (readonly [number,number])[]>={
 down:[[267,143],[263,200],[118,233]],
 'down-left':[[275,130],[92,226],[110,237]],
 right:[[120,142],[337,177],[326,200]],
 'up-right':[[123,140],[275,130],[273,145]],
 up:[[132,127],[257,96],[241,113]],
};
export function walkerFistOffset(direction:Direction,frame:number){
 const view=walkerView(direction),[x,y]=FISTS[view.key.replace('walker3-','')][Math.max(0,Math.min(2,frame-4))],k=WALKER_DISPLAY/WALKER_CELL;
 return {x:(x-WALKER_ANCHOR[0])*k*(view.mirror?-1:1),y:(y-WALKER_ANCHOR[1])*k};
}
/** Measured burnt-orange power fist centre across all 32 v4 combat attack frames. */
export function walkerAttackFistOffset(direction:Direction,frame:number){
 const view=walkerAttackView(direction);
 const list=v4.attackFists[view.source];
 const idx=Math.max(0,Math.min(list.length-1,frame));
 const [x,y]=list[idx];
 const anc=v4.attackAnchors[view.source]??WALKER_V4_ANCHOR;
 const k=WALKER_DISPLAY/WALKER_V4_CELL;
 return {x:(x-anc[0])*k*(view.mirror?-1:1),y:(y-anc[1])*k};
}
/** Actual footfalls follow distance. Combat follows the committed hit clock. */
export function walkerFrame(e:Enemy,t:number){
 const m=e.motion,age=m?t-m.since:0,hitAge=m?t-m.hitAt:Infinity;
 if(m?.phase==='stagger'&&hitAge>=0&&hitAge<WALKER_ATTACK.stagger)return hitAge<.13?8:9;
 if(m?.phase==='windup')return 4;
 if(m?.phase==='strike')return age<WALKER_ATTACK.contact+.055?5:6;
 if(m?.phase==='recover')return age<WALKER_ATTACK.recovery*.78?7:atlas.idleFrame;
 if(m?.phase==='stagger')return 9;
 return e.moving?atlas.walkFrames[Math.floor((e.walkDistance||0)/WALKER_STRIDE)%atlas.walkFrames.length]:atlas.idleFrame;
}
/** Smooth 32-frame v4 attack phase progression locked to the shared combat clock. */
export function walkerAttackFrame(phase:'windup'|'strike'|'recover',age:number){
 if(phase==='windup'){
  const u=clamp01(age/WALKER_ATTACK.windup);
  return Math.min(11,Math.floor(u*12));
 }
 if(phase==='strike'){
  if(age<WALKER_ATTACK.contact){
   const u=clamp01(age/WALKER_ATTACK.contact);
   return 12+Math.min(5,Math.floor(u*6));
  }
  const post=clamp01((age-WALKER_ATTACK.contact)/Math.max(.001,WALKER_ATTACK.strike-WALKER_ATTACK.contact));
  return 18+Math.min(3,Math.floor(post*4));
 }
 const u=clamp01(age/(WALKER_ATTACK.recovery*.92));
 return 22+Math.min(9,Math.floor(u*10));
}
export function walkerWalkFrame(walkDistance:number){
 return Math.floor(Math.max(0,walkDistance||0)/WALKER_V4_STRIDE)%WALKER_V4_FRAMES;
}
export type WalkerPose={
 key:string;
 mirror:boolean;
 frame:number;
 cell:number;
 cols:number;
 anchor:readonly number[];
 eyes:readonly (readonly number[])[];
 mode:'base'|'walk'|'attack';
};
/** Resolves the highest-fidelity loaded sprite sheet, crop cell, anchor and visor eyes. */
export function walkerPose(e:Enemy,t:number,imgs?:Readonly<Record<string,unknown>>):WalkerPose{
 const m=e.motion,direction=m?.direction??(e.faceRight?'down-right':'down-left');
 const age=m?Math.max(0,t-m.since):0,hitAge=m?t-m.hitAt:Infinity;
 const base=walkerView(direction),source=sourceOf(direction);
 // Stagger stays on base v3 sheet
 if(m?.phase==='stagger'){
  const frame=hitAge>=0&&hitAge<WALKER_ATTACK.stagger?(hitAge<.13?8:9):9;
  return {key:base.key,mirror:base.mirror,frame,cell:WALKER_CELL,cols:4,anchor:WALKER_ANCHOR,eyes:walkerEyes(direction,frame),mode:'base'};
 }
 // 32-frame v4 Attack sheet for windup, strike and recovery
 if(m&&(m.phase==='windup'||m.phase==='strike'||(m.phase==='recover'&&age<WALKER_ATTACK.recovery*.92))){
  const atk=walkerAttackView(direction);
  if(!imgs||imgs[atk.key]){
   // A building takes damage on the first strike tick. The ordinary
   // player hit remains .055 seconds into the swing.
   const frame=walkerAttackFrame(m.phase,e.siegeTarget&&m.phase==='strike'?age+WALKER_ATTACK.contact:age);
   return {
    key:atk.key,mirror:atk.mirror,frame,cell:WALKER_V4_CELL,cols:WALKER_V4_COLS,
    anchor:v4.attackAnchors[source]??WALKER_V4_ANCHOR,
    eyes:v4.attackEyes[source]?.[frame]??[],
    mode:'attack',
   };
  }
 }
 // 32-frame v4 Walk sheet while moving
 if(e.moving&&(!m||m.phase==='chase'||m.phase==='recover')){
  const wk=walkerWalkView(direction);
  if(!imgs||imgs[wk.key]){
   const frame=walkerWalkFrame(e.walkDistance||0);
   return {
    key:wk.key,mirror:wk.mirror,frame,cell:WALKER_V4_CELL,cols:WALKER_V4_COLS,
    anchor:WALKER_V4_ANCHOR,
    eyes:v4.walkEyes[source]?.[frame]??[],
    mode:'walk',
   };
  }
 }
 // Idle or fallback to base v3 sheet
 const frame=walkerFrame(e,t);
 return {key:base.key,mirror:base.mirror,frame,cell:WALKER_CELL,cols:4,anchor:WALKER_ANCHOR,eyes:walkerEyes(direction,frame),mode:'base'};
}
export function walkerRecoil(e:Enemy,t:number,reduced=false){
 const m=e.motion,age=m?t-m.hitAt:Infinity;
 const amount=!reduced&&m?.phase==='stagger'&&age>=0&&age<.18?Math.sin(age/.18*Math.PI)*4:0;
 return {x:Math.cos(m?.hitAngle??0)*amount,y:Math.sin(m?.hitAngle??0)*amount};
}
