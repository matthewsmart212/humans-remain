import {answerAge} from './wind-bell';
import {worldBounds} from './world-bounds';
import type {World} from './survival-engine';
import type {Placement} from './world-layout';

// Key by a shared session object, since the renderer interpolates shallow
// copies of World. No timer, camera or dialogue is serialized into saves.
type Turn={site:'pump'|'tank'|'bell'|'bench';at:number;fixture:Placement};
const turns=new WeakMap<World['fire'],Turn>();
export function turnWindMechanism(w:World,site:Turn['site'],fixture:Placement){
 turns.set(w.fire,{site,at:w.tick,fixture});
}
export const windTurn=(w:World)=>turns.get(w.fire);
const smooth=(x:number)=>{const t=Math.max(0,Math.min(x,1));return t*t*(3-2*t)};

// Widen and tilt up for the first turn of the rotor. Walking away blends
// back into the normal chase camera. Input, elapsed time and terrain remain live.
export function windReveal(w:World,base:{x:number;y:number;scale:number},width:number,height:number){
 const shot=turns.get(w.fire);
 if(!shot||shot.site==='bench'||shot.site==='tank'||w.weather?.reducedMotion||w.scene||w.stationPanel)return base;
 const age=(w.tick-shot.at)/60;
 const p=shot.fixture;
 if(shot.site==='bell'){
  if(answerAge(w)<6.5&&age>=0&&!p.rotation&&!p.flipY){
   // Show the far light, then follow the snatch block down to the bench.
   // Keep controls live, and ease out early if the player walks away.
   const reach=Math.hypot(w.player.x-p.x,w.player.y-p.y);
   const t=smooth(age/1.25)*smooth((6.5-age)/1.45)*smooth((540-reach)/225);
   const target=Math.min(base.scale,height/(810*p.scale),width/(1270*p.scale));
   const scale=base.scale*(target/base.scale)**t;
   const follow=smooth((age-3.6)/1.45);
   const cx=base.x+width/2/base.scale;
   const midX=p.x+(193-106*follow)*p.scale;
   // Keep the far lantern below the clock. Only the original bell
   // overlooks the ravine. A moved one retains the ordinary map clamp.
   const peak=p.x===-2770&&p.y===-12950&&width>height;
   const lift=peak?Math.min(206,height*.212/scale)*(1-follow):0;
   const top=worldBounds(w).top-(peak?215:0);
   return {scale,x:cx+(midX-cx)*t-width/2/scale,
    y:Math.max(top,base.y+(p.y-32*p.scale-lift-height/2/scale-base.y)*t)};
  }
  // Lift the roof clear of the frame as the bell swings. At atlas-like
  // zoom levels keep the existing north clamp and the hunter in view.
  if(age<0||age>=2.5||p.rotation||p.flipY)return base;
  const t=smooth(age/.55)*smooth((2.5-age)/.82)*smooth((290-Math.hypot(w.player.x-p.x,w.player.y-p.y))/160);
  if(!t)return base;
  const top=Math.max(worldBounds(w).top,p.y-120*p.scale-height/2/base.scale);
  return {...base,y:base.y+Math.min(0,top-base.y)*t};
 }
 if(age<0||age>=5.8)return base;
 const t=smooth(age/1.35)*smooth((5.8-age)/1.45)*smooth((500-Math.hypot(w.player.x-p.x,w.player.y-p.y))/330);
 if(!t||p.rotation||p.flipY)return base;
 const target=Math.max(base.scale*.57,Math.min(base.scale,height/(1250*p.scale),width/(850*p.scale)));
 const scale=base.scale*(target/base.scale)**t;
 const x=base.x+width/2/base.scale,y=base.y+height/2/base.scale;
 const aimX=p.x+(width>height?85:0)*p.scale;
 const aimY=p.y-260*p.scale;
 return {scale,x:x+(aimX-x)*t-width/2/scale,y:y+(aimY-y)*t-height/2/scale};
}
