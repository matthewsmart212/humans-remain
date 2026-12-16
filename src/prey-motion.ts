import type {Animal,Vec} from './survival-engine';
import type {ChickenMotion} from './camp-chickens';
import type {RabbitMotion} from './camp-rabbits';
import type {DeerMotion} from './camp-deer';

export type PreyMotion=ChickenMotion|RabbitMotion|DeerMotion;
export type PreyKind='chicken'|'rabbit'|'doe'|'stag';
export type Footfall=Vec&{at:number;dx:number;dy:number};
export function preyKind(m:PreyMotion):PreyKind{return 'kind' in m?m.kind:'hop' in m?'rabbit':'chicken'}
export function strideLength(m:PreyMotion){
 const run=m.state==='run';
 return 'kind' in m?(run?130:85):'hop' in m?(run?76:48):(run?48:34);
}
export function preyStride(m:PreyMotion){return 'hop' in m?m.hop:m.stride??m.distance/strideLength(m)}

/** Integrate distance actually travelled. A change in speed must never
 * reinterpret the entire trip as a different number of strides. */
export function advancePreyStride(m:PreyMotion,a:Vec,x:number,y:number,moved:number,t:number){
 const start=preyStride(m),end=start+moved/strideLength(m);
 m.distance+=moved;
 if('hop' in m)m.hop=end;else m.stride=end;
 if(m.state!=='run')return;
 // Two alternating steps per bird cycle. Hooves and paws land together
 // on the last exposure of the bound. Leave their scuff in world space.
 const bird=!('kind' in m||'hop' in m),beats=bird?2:1,contact=bird?0:.75;
 if(Math.floor(start*beats-contact)===Math.floor(end*beats-contact))return;
 const dx=(a.x-x)/moved,dy=(a.y-y)/moved;
 m.footfall={x:a.x,y:a.y,at:t,dx,dy};
}

export function collapseTime(kind:PreyKind){return kind==='chicken'?.285:kind==='rabbit'?.25:.335}

/** Each of the five painted views shares this 4 x 4 exposure sheet.
 * The last two rows are rest, blink, lower, feed, flinch, recoil, fall, rest. */
export function preyFrame(a:Animal,m:PreyMotion,t:number){
 const kind=preyKind(m);
 if(a.hp<=0){
  const progress=(t-(m.deadAt??t))/collapseTime(kind);
  return progress<.24?12:progress<.5?13:progress<1?14:15;
 }
 const hit=t-(m.hitAt??-Infinity);
 const attack='kind' in m&&m.retaliation;
 // Keep the committed attack readable even if a second hit lands.
 if(hit<.21&&(!attack||attack.phase==='warn'&&t-attack.since<.21))return hit<.09?12:13;
 if(attack&&attack.phase==='warn')return t-attack.since<.34?10:11;
 // The charge controller pauses for one steering tick before retreat.
 // Hold the gallop through contact so the idle silhouette never flashes.
 const turning='kind' in m&&m.state==='run'&&t<(m.fleeUntil??0)&&m.since===t;
 if(a.moving||turning)return (m.state==='run'?4:0)+Math.round(preyStride(m)*4)%4;
 if(m.state==='peck'){
  const elapsed=t-m.since;
  if(kind==='chicken'){
   const beat=elapsed%1.24;
   return beat<.1?8:beat<.21?10:beat<.31?11:beat<.47?10:beat<.59?11:beat<.71?10:8;
  }
  const graze=elapsed%(kind==='rabbit'?1.55:2.35);
  if(kind==='rabbit')return graze<.17?8:graze<.34?10:graze<1?11:graze<1.2?10:8;
  return graze<.23?8:graze<.5?10:graze<1.75?11:graze<2.06?10:8;
 }
 // Idle visits are often shorter than a blink period.
 const period=kind==='chicken'?3.2:kind==='rabbit'?2.75:4.1;
 return (t+m.seed*.739)%period<.125?9:8;
}
