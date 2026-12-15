import {COMBAT_DODGE} from './combat-model';
import type {World} from './survival-engine';

const pulse=(t:number)=>t>0&&t<1?Math.sin(t*Math.PI):0;
const ease=(time:number)=>{
 const t=Math.max(0,Math.min(1,time));
 return t*t*(3-2*t);
};

/** Damage and action clocks are in simulation time. A hit never changes the
 * contact point or the saved location, even during a drag or a revival. */
export function fieldCondition(w:World,t:number,carried:boolean){
 const p=w.player,reduced=w.weather?.reducedMotion;
 const down=!carried&&(!!p.downedUntil||p.hp<=0);
 const dash=!reduced&&w.dodge&&p.moving&&!down&&!carried?pulse((t-w.dodge.started)/COMBAT_DODGE.duration):0;
 let recoil=0,slump=down?1:0;
 if(!reduced&&!carried&&w.phase!=='over'&&(down||p.hurtUntil>t)){
  for(let i=w.effects.length-1;i>=0;i--){
   const hit=w.effects[i],age=t-hit.born;
   if(hit.type!=='damage'||hit.target!=='player'||age<0||age>.22)continue;
   recoil=pulse(age/.22)*(1-age/.22)*1.7;
   if(down)slump=ease(age/.2);
   break;
  }
  if(down&&p.lifeline)slump*=1-ease((p.revive-1.6)/.4);
 }
 // Move alternately onto the bracing palms. Freeze this phase immediately
 // at a wall and do not change the normal walking cycle on revival.
 const crawl=down&&p.moving&&!reduced?Math.cos(p.walkDistance*Math.PI/28):0;
 const escape=carried&&w.bruteGrab&&!reduced?pulse((t-w.bruteGrab.lastEscapeAt)/.22):0;
 return {slump,crawl,dash,escape,recoil};
}
