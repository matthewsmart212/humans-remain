import type {Direction,Enemy} from './survival-engine';
import {BRUTE} from './brute-model';
import {ease,type Pose} from './mechanical-pose';
import data from '../public/survival/iron-brute-v1/atlas.json';
type Atlas={cell:number[];anchor:number[];directions:Record<Direction,{image:string;mirror:boolean;source?:string}>;eyes:Record<string,number[][][]>;hands:Record<string,number[][]>;grip:Record<string,number[]>;forearms?:Record<string,Record<string,number[][]>>;claws?:Record<string,string>};
export const BRUTE_ATLAS=data as unknown as Atlas;
export const BRUTE_CELL=384,BRUTE_ANCHOR=[192,330] as const,BRUTE_DISPLAY=310,BRUTE_STRIDE=BRUTE.stride;
const key=(s:string)=>'brute-'+s.split('/').at(-1)!.replace('.webp','');
export const BRUTE_IMAGE_SOURCES:Record<string,string>={bruteRubbleOchre:'/survival/world-rocks-v1/ochre-lone-boulder.webp',bruteRubbleChalk:'/survival/world-rocks-v1/chalk-cracked-rock.webp',...Object.fromEntries([...new Set(Object.values(BRUTE_ATLAS.directions).map(v=>v.image)),...Object.values(BRUTE_ATLAS.claws??{})].map(image=>[key(image),image]))};
export function bruteView(direction:Direction){const v=BRUTE_ATLAS.directions[direction];return {key:key(v.image),mirror:v.mirror,source:v.source??v.image.split('/').at(-1)!.replace('.webp','')}}
export function bruteEyes(direction:Direction,frame:number){return BRUTE_ATLAS.eyes[bruteView(direction).source]?.[frame]??[]}
// BRUTE.stride is one boot contact, not one frame. The front and rear
// sheets have alternate planted-foot keys. Oblique views show a toe roll.
function stepFrame(e:Enemy){
 const step=(e.walkDistance??0)/BRUTE_STRIDE,u=step%1;
 if(u<.15||u>.87)return 0;
 const view=bruteView(e.brute?.direction??'down').source,other=Math.floor(step)%2===1;
 if(view==='down'||view==='up')return other?(u<.53?2:3):1;
 if(view==='right')return other?0:u<.36?1:u<.67?2:3;
 return other?0:u<.37?3:u<.72?1:2;
}
export function bruteFrame(e:Enemy,t:number){
 const b=e.brute;if(!b)return 0;
 const age=t-b.since;
 if(e.depot==='yardkeeper'&&b.phase==='melee-windup')return age<.18?4:5;
 switch(b.phase){
  case 'melee-windup':case 'jump-windup':return 4;
  case 'melee-strike':return 6;
  case 'airborne':return 5;
  case 'slam-recover':return b.last==='grab'?(age<.18?10:13):(age<.18?6:7);
  case 'hook-windup':return 8;
  case 'hook-out':case 'hook-return':case 'pull':return 9;
  case 'hold':return 11;
  case 'crush':return 12;
  case 'release':return 13;
  case 'stagger':return age<.11?13:7;
  default:return e.moving?stepFrame(e):0;
 }
}
function anchor(e:Enemy,point:readonly number[]){const view=bruteView(e.brute?.direction??e.motion?.direction??'down'),k=BRUTE_DISPLAY/BRUTE_CELL;return {x:e.x+(point[0]-BRUTE_ANCHOR[0])*k*(view.mirror?-1:1),y:e.y+(point[1]-BRUTE_ANCHOR[1])*k}}
export function bruteHand(e:Enemy,frame=8){const view=bruteView(e.brute?.direction??'down');return anchor(e,BRUTE_ATLAS.hands[view.source]?.[frame]??[280,230])}
export function bruteGrip(e:Enemy){const view=bruteView(e.brute?.direction??'down');return anchor(e,BRUTE_ATLAS.grip[view.source]??[192,230])}
export function bruteLift(e:Enemy,t:number,reduced=false){const b=e.brute;return b?.phase==='airborne'&&!reduced?Math.sin(Math.min(1,(t-b.since)/BRUTE.flight)*Math.PI)*BRUTE.jumpHeight:0}
/** Short, foot-anchored weight shifts; grapple/held poses stay exactly registered. */
export function bruteBodyOffset(e:Enemy,t:number,reduced=false){
 const b=e.brute;if(!b||reduced)return{x:0,y:0};const age=Math.max(0,t-b.since),clamp=(n:number)=>Math.max(0,Math.min(1,n));let forward=0,drop=0;
 if(b.phase==='jump-windup'){const p=clamp(age/BRUTE.windup);forward=-5*Math.sin(p*Math.PI*.8);drop=3*Math.sin(p*Math.PI)}
 return{x:Math.cos(b.angle)*forward,y:Math.sin(b.angle)*forward+drop};
}

/** Suspension travel is concentrated at the hips, shoulders and elbows.
 * Leave the leap contour, cable socket, hand overlays and captive grip in
 * their exact atlas coordinates, which the shared simulation also consumes. */
export function brutePose(e:Enemy,t:number,frame:number):Pose|undefined{
 const b=e.brute;if(!b||e.depot==='yardkeeper')return;
 const mirror=bruteView(b.direction).mirror,age=Math.max(0,t-b.since);
 const dx=Math.cos(b.angle)*(mirror?-1:1),dy=Math.sin(b.angle);
 let bodyX=0,bodyY=0,armX=0,armY=0,feet=0,ankleLift=0,side=0,tilt=0;
 switch(b.phase){
  case 'stalk':{
   if(!e.moving){
    const clock=t+e.id*1.27,pump=Math.sin(clock*2.9),shift=Math.sin(clock*1.8);
    bodyY=pump*3.8;bodyX=shift*3.3;
    armX=shift*2.4;armY=4.8*Math.sin(clock*2.9-.72);
    tilt=shift*.014;
   }else{
    const step=(e.walkDistance??0)/BRUTE_STRIDE,u=step%1;
    const rise=Math.sin(Math.PI*u);
    side=Math.floor(step)%2?-1:1;
    // Compensate for the shoulder rise already painted into the walk keys.
    bodyY=3-10*rise+(frame?6:0);
    bodyX=side*rise*6;
    tilt=side*rise*.035;
    armX=dx*side*rise*8;
    armY=side*rise*10;
    feet=(.5-u)*side*BRUTE_STRIDE*BRUTE_CELL/BRUTE_DISPLAY*.85;
    if(frame===0)ankleLift=rise*14;
   }
   break;
  }
  case 'melee-windup':{
   const p=ease(age/BRUTE.meleeWindup);
   bodyX=-dx*9*p;bodyY=(6-dy*7)*p;
   armX=-dx*8*p;armY=-11*p;break;
  }
  case 'melee-strike':{
   const u=age-BRUTE.meleeContact;
   const jab=u<0?ease(age/BRUTE.meleeContact):1-ease(u/(BRUTE.meleeStrike-BRUTE.meleeContact));
   bodyX=dx*13*jab;bodyY=(4+dy*9)*jab;
   armX=dx*10*jab;armY=(8+dy*6)*jab;break;
  }
  case 'slam-recover':{
   if(b.last==='grab')return;
   const settle=Math.sin(age*32)*Math.exp(-age*11);
   bodyY=15*settle;armY=8*settle;break;
  }
  case 'stagger':{
   const kick=Math.sin(age*24)*Math.exp(-age*6);
   bodyX=-dx*22*kick;bodyY=(-9-dy*12)*kick;
   tilt=kick*.082;armY=kick*16;break;
  }
  default:return;
 }
 return (x,y)=>{
  const reach=ease((Math.abs(x-192)-50)/45);
  const arm=reach*ease((y-175)/69);
  const boot=ease((y-234)/70)*(1-arm);
  const left=1-2*ease((x-148)/87);
  const weight=boot*left;
  const hand=arm*left;
  return{
   x:x+bodyX*(1-boot)+hand*armX+dx*weight*feet,
   y:y+(bodyY+(x-192)*tilt)*(1-boot)+hand*armY+dy*weight*feet*.68-ankleLift*boot*(1+side*left)*.5,
  };
 };
}
