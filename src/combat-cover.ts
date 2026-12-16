import type {playerOutlinePass} from './foliage-visibility';
import type {Enemy,World} from './survival-engine';

export type ArmourOutline=ReturnType<typeof playerOutlinePass>;

// A closing Walker or Brute can hide the entire survivor. Reuse the local
// scenery mask and replay just that actor's casing, including the current
// pose. Loose parts, shadows, health bars and warning effects never occlude.
export function addArmourCover(outline:ArmourOutline,w:World,e:Enemy,paint:(mask?:boolean)=>void){
 if(!outline||e.y<=w.player.y)return;
 const keeper=e.depot==='yardkeeper',heavy=e.kind==='iron-brute';
 const half=keeper?161:heavy?117:76,height=keeper?310:heavy?215:148;
 if(Math.abs(e.x-w.player.x)>half+34||e.y-w.player.y>height)return;
 outline.addCover({y:e.y,draw:()=>paint(true)},{x:e.x-half,y:e.y-height,width:half*2,height:height+10});
}

function falloff(distance:number,margin:number){
 const t=Math.min(1,Math.max(0,distance/margin));
 return (1-t)*(1-t)*(1+2*t);
}

// At close range a north-facing attacker can paint its health bar directly
// across the player's eyes. Ease it above the hood as the silhouettes meet.
// No cached positions, so pausing and replaying a pose give identical pixels.
export function combatBarY(w:World,x:number,y:number,halfWidth:number){
 const p=w.player;
 if(!p)return y;
 const overlap=y-p.y+136;
 if(overlap<=0||overlap>=150)return y;
 const horizontal=falloff(Math.abs(x-p.x)-halfWidth-30,38);
 return y-overlap*horizontal*falloff(overlap-90,60);
}
