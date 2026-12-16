import type {Direction,Enemy} from './survival-engine';
import {HOUND} from './hound-model';
import {ease,type Pose} from './mechanical-pose';
import data from '../public/survival/scrap-hound-v1/atlas.json';
type Atlas={directions:Record<Direction,{image:string;mirror:boolean;source?:string}>;eyes:Record<string,number[][][]>;vents:Record<string,number[][][]>};
export const HOUND_ATLAS=data as unknown as Atlas;
export const HOUND_CELL=384,HOUND_ANCHOR=[192,320] as const,HOUND_DISPLAY=215;
const key=(url:string)=>'hound-'+url.split('/').at(-1)!.replace('.webp','');
export const HOUND_IMAGE_SOURCES:Record<string,string>=Object.fromEntries([...new Set(Object.values(HOUND_ATLAS.directions).map(v=>v.image))].map(url=>[key(url),url]));
export function houndView(direction:Direction){const view=HOUND_ATLAS.directions[direction];return {key:key(view.image),mirror:view.mirror,source:view.source??view.image.split('/').at(-1)!.replace('.webp','')}}
export function houndEyes(direction:Direction,frame:number){return HOUND_ATLAS.eyes[houndView(direction).source]?.[frame]??[]}
export function houndVents(direction:Direction,frame:number){return HOUND_ATLAS.vents[houndView(direction).source]?.[frame]??[]}
// A camp siege uses an extended wind-up and damages the building immediately
// on phase entry, whereas a bite against a survivor resolves during the strike.
export const houndBiteWindup=(e:Enemy)=>e.siegeTarget?.4:HOUND.biteWindup;
const biteContact=(e:Enemy)=>e.siegeTarget?0:HOUND.biteContact;

export function houndFrame(e:Enemy,t:number){
 const h=e.hound;if(!h)return 0;
 const age=t-h.since;
 switch(h.phase){
  case 'charge':return 4;
  case 'pounce':return 5;
  // Open on the last wind-up beats, snap closed on the damage tick, then
  // let the shoulders unfold. The original hold left the mouth open on hit.
  case 'bite-windup':return age<houndBiteWindup(e)-.055?4:6;
  case 'bite':return age<biteContact(e)?6:7;
  case 'recover':return h.last==='pounce'&&age<HOUND.recovery*.78?7:0;
  case 'stagger':return age<HOUND.stagger*.46?8:9;
  default:return e.moving?Math.floor((e.walkDistance??0)/HOUND.stride)%4:0;
 }
}
export function houndLift(e:Enemy,t:number,reduced=false){
 const h=e.hound;
 return h?.phase==='pounce'&&!reduced?Math.sin(Math.max(0,Math.min(1,(t-h.since)/HOUND.flight))*Math.PI)*HOUND.height:0;
}

// Source-space landmarks for the two rear views with no visible lens.
const ears:Record<string,number[][]>={
 up:[[188,85],[190,68],[192,93],[200,74]],
 'up-right':[[272,135],[280,132],[270,154],[273,129]],
};
function headWeight(view:string,x:number,y:number){
 switch(view){
  case 'right':return ease((x-223)/63);
  case 'down-left':return ease((187-x)/72)*ease((y-121)/61);
  case 'up-right':return ease((x-192)/70)*ease((213-y)/64);
  case 'up':return ease((158-y)/61);
  default:return ease((y-141)/64)*ease((94-Math.abs(x-192))/44);
 }
}

/** Register the two metal plates across the four distance keys. The head
 * and engine have different travel (and phase), especially in the front view.
 * Plant the paws against world travel instead of sliding through every cel. */
export function houndPose(e:Enemy,t:number,frame:number):Pose|undefined{
 const h=e.hound;if(!h)return;
 const view=houndView(h.direction),source=view.source,age=Math.max(0,t-h.since);
 const dx=Math.cos(h.angle)*(view.mirror?-1:1),dy=Math.sin(h.angle);
 let neckX=0,neckY=0,chassisX=0,chassisY=0,paw=0,pitch=0,tail=0;
 if(h.phase==='stalk'&&e.moving){
  const distance=(e.walkDistance??0)/HOUND.stride;
  const delta=distance%1-.5,next=(frame+(delta<0?3:1))%4;
  const a=HOUND_ATLAS.eyes[source][frame][0]??ears[source][frame];
  const b=HOUND_ATLAS.eyes[source][next][0]??ears[source][next];
  const c=HOUND_ATLAS.vents[source][frame][0],d=HOUND_ATLAS.vents[source][next][0];
  const q=ease(Math.abs(delta));
  chassisX=(d[0]-c[0])*q;
  chassisY=(d[1]-c[1])*q;
  neckX=(b[0]-a[0])*q;neckY=(b[1]-a[1])*q;
  paw=-delta*HOUND.stride*HOUND_CELL/HOUND_DISPLAY*(frame===2?.32:.75);
  tail=Math.sin(distance*Math.PI/2)*5;
 }else if(h.phase==='charge'||(h.phase==='bite-windup'&&frame===4)){
  const p=ease(age/(h.phase==='charge'?HOUND.charge:houndBiteWindup(e)-.055));
  chassisX=-dx*13*p;chassisY=(10-dy*9)*p;
  neckX=-dx*17*p;neckY=(7-dy*12)*p;
  tail=-12*p;
 }else if(h.phase==='pounce'){
  // The spine tips from climb to descent and the feet reach for the landing.
  const p=Math.min(1,age/HOUND.flight);
  pitch=(p-.5)*.24*dx;
  neckY=(p-.5)*14;chassisY=-Math.sin(p*Math.PI)*5;
  tail=(.5-p)*13;
 }else if(h.phase==='bite-windup'||h.phase==='bite'){
  const u=(h.phase==='bite-windup'?age-houndBiteWindup(e):age)-biteContact(e);
  const push=u<0?ease(1+u/.10):1-ease(u/(HOUND.biteStrike-biteContact(e)));
  chassisX=dx*18*push;chassisY=dy*15*push;
  neckX=dx*24*push;neckY=(dy*15+(u<0?-6:3))*push;
 }else if(h.phase==='recover'&&h.last==='pounce'&&frame===7){
  const skid=1-ease(age/HOUND.skid),rise=ease((age-.24)/.24);
  chassisX=dx*10*skid;chassisY=dy*10*skid+8*Math.sin(age*26)*skid-9*rise;
  neckX=dx*12*skid;neckY=chassisY-8*rise;
 }else if(h.phase==='stagger'){
  const kick=Math.sin(age*30)*Math.exp(-age*9);
  chassisX=-dx*26*kick;chassisY=(-dy*19-8)*kick;
  neckX=chassisX;neckY=chassisY-10*kick;
 }else {
  // Low pump cycle and an occasional quick glance, with independent clocks
  // per hound so an idle pack doesn't breathe in unison.
  const clock=t+e.id*1.739,beat=Math.sin(clock*4.1),u=clock%3.7;
  const scan=ease((u-2.1)/.23)-ease((u-2.72)/.38);
  chassisY=beat*3;
  neckX=scan*dy*11;neckY=beat*4-(4-dx*6)*scan;
  tail=5*Math.sin(clock*3.2)-scan*9;
 }
 return (x,y)=>{
  const head=headWeight(source,x,y);
  const feet=ease((y-226)/71)*(1-head);
  const pipe=tail===0?0:source==='right'?ease((112-x)/57)*ease((227-y)/36):
   source==='up-right'?ease((128-x)/61)*ease((234-y)/39):
   source==='down-left'?ease((x-193)/58)*ease((144-y)/48):
   source==='up'?ease((y-161)/58)*ease((50-Math.abs(x-192))/35):ease((127-y)/47);
  const body=1-head-feet;
  return {
   x:x+neckX*head+chassisX*body+paw*dx*feet-(y-205)*pitch+tail*pipe*dy,
   y:y+neckY*head+chassisY*body+paw*dy*feet+(x-192)*pitch+tail*pipe*dx,
  };
 };
}
