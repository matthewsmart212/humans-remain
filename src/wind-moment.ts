import type {World} from './survival-engine';
import type {Placement} from './world-layout';

// Key by a shared session object, since the renderer interpolates shallow
// copies of World. No timer, camera or dialogue is serialized into saves.
type Turn={site:'pump'|'tank';at:number;fixture:Placement};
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
 if(!shot||shot.site!=='pump'||w.weather?.reducedMotion||w.scene||w.stationPanel)return base;
 const age=(w.tick-shot.at)/60;
 if(age<0||age>=5.8)return base;
 const p=shot.fixture;
 const t=smooth(age/1.35)*smooth((5.8-age)/1.45)*smooth((500-Math.hypot(w.player.x-p.x,w.player.y-p.y))/330);
 if(!t||p.rotation||p.flipY)return base;
 const target=Math.max(base.scale*.57,Math.min(base.scale,height/(1250*p.scale),width/(850*p.scale)));
 const scale=base.scale*(target/base.scale)**t;
 const x=base.x+width/2/base.scale,y=base.y+height/2/base.scale;
 const aimX=p.x+(width>height?175:0)*p.scale;
 const aimY=p.y-260*p.scale;
 return {scale,x:x+(aimX-x)*t-width/2/scale,y:y+(aimY-y)*t-height/2/scale};
}

// Hold survival time while this survivor is reading, including in the atlas.
export const windReading=new WeakSet<World>();
