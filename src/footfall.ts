import type {World} from './survival-engine';

export type Footfall={
 x:number;y:number;dx:number;dy:number;side:number;
 wet:boolean;power:number;age:number;
};
export const FOOTFALL_LIFE=.36;

/** Trails belong to the ground. Each sole leaves one mark at simulation
 * contact, so pivoting in place never swings old grit around the actor. */
export function drawFootfalls(ctx:CanvasRenderingContext2D,w:World){
 const marks=w.puddleMotion?.trail;
 if(!marks?.length||w.weather?.reducedMotion||w.scene||w.player.downedUntil||w.phase==='over')return;
 ctx.save();
 const alpha=ctx.globalAlpha;
 for(const {x,y,dx,dy,side,age,wet,power} of marks){
  const t=age/FOOTFALL_LIFE,fade=(1-t)*(1-t),stride=power*(1-fade);
  const x0=x-10*dx*stride,y0=y-7*dy*stride;
  if(!wet){
   // A short, low scuff and a light-facing edge. Leave the water surface
   // itself to the existing clipped ripple pass.
   ctx.globalAlpha=alpha*power*fade;
   ctx.fillStyle='#52351970';
   ctx.beginPath();ctx.ellipse(x0,y0+1,8+7*stride,2.7+stride,0,0,Math.PI*2);ctx.fill();
   ctx.fillStyle='#ffe8ac94';
   ctx.beginPath();ctx.ellipse(x0,y0-2-4*stride,6+8*stride,2.8+3*stride,0,0,Math.PI*2);ctx.fill();
  }
  // A small asymmetric spray. Screen-space fall is vertical even on a
  // diagonal or when a player immediately changes direction.
  for(let i=0;i<(wet?5:3);i++){
   const flight=t*(1+i*.11);
   if(flight>=1)break;
   const lateral=side*(i%2?-1:1)*(9+i*4)*stride;
   const along=(6+(i*11)%17)*stride;
   const height=4*flight*(1-flight)*power*(wet?19-i*1.6:12-i*2);
   const u=x-dx*along-dy*lateral,v=y+.6*(dx*lateral-dy*along)-height;
   const r=(1.8-i*.18)*(.54+.46*power);
   ctx.globalAlpha=alpha*power*(1-flight*flight);
   ctx.fillStyle=wet?'#cefbff':i===1?'#81532e':'#ffe0a0';
   ctx.beginPath();ctx.ellipse(u,v,r,r*(wet?1.6:.68),side*(flight*3+i),0,Math.PI*2);ctx.fill();
  }
 }
 ctx.restore();
}
