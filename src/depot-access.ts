import {depotEnabled} from './depot-layout';
import {stepDepotGates} from './depot-gates';
import {closeDistantDepotHatches,depotHatches} from './depot-hatches';
import type {CoopPeer} from './coop-protocol';
import type {World} from './survival-engine';

export const depotAccessAmount=(w:World,id:string)=>w.gateMotions?.[id]?.amount??0;
export {depotAccessReady} from './depot-gates';
export function openDepotAccess(w:World,id:string){
 if(!depotHatches.some(h=>h.id===id))return false;
 const motion=(w.gateMotions??={})[id];
 if(motion?.target===1)return false;
 w.gateMotions![id]={amount:motion?.amount??0,target:1};w.repairCheckpoint=true;return true;
}
/** Access hardware is not an editor placement, but shares saved gate motion state. */
export function stepDepotAccess(w:World,seconds:number,peers:readonly CoopPeer[]=[]){
 const dt=Math.max(0,Math.min(.1,seconds));
 if(!w.scene&&depotEnabled(w.layout))stepDepotGates(w,dt,peers);
 if(!w.gateMotions)return;
 closeDistantDepotHatches(w);
 for(const {id} of depotHatches){
  const motion=w.gateMotions[id];
  if(!motion||motion.amount===motion.target)continue;
  const step=dt/.8;
  motion.amount=motion.target===1?Math.min(1,motion.amount+step):Math.max(0,motion.amount-step);
 }
}

/** Separate the painted collar from its lid so it really hinges up off the hole. */
export function drawDepotHatch(ctx:CanvasRenderingContext2D,image:HTMLImageElement,p:{x:number;y:number},width:number,amount:number){
 const height=width*2/3,x=p.x-width*.5,y=p.y-height*.74;
 const clamped=Math.max(0,Math.min(1,amount)),t=clamped*clamped*(3-2*clamped),angle=t*Math.PI/2;
 ctx.save();
 // The collar and ladder remain fixed to the ground throughout the motion.
 ctx.drawImage(image,0,500,1536,524,x,y+height*500/1024,width,height*524/1024);
 // Project the disc about its rear hinges. It passes edge-on as it rises;
 // its hinge edge never floats away from the collar during the swing.
 const projection=height*(.40*Math.cos(angle)-.52*Math.sin(angle));
 const lidWidth=width*(.51-.12*Math.sin(angle)),lidHeight=Math.max(width*.004,Math.abs(projection));
 ctx.save();ctx.translate(p.x,y+height*.535);
 if(projection>0)ctx.scale(1,-1);
 const cy=-lidHeight*.5;
 ctx.beginPath();ctx.ellipse(0,cy,lidWidth*.5,lidHeight*.5,0,0,Math.PI*2);ctx.clip();
 ctx.drawImage(image,462,10,590,510,-lidWidth*.5,-lidHeight,lidWidth,lidHeight);
 ctx.strokeStyle='#5a3823';ctx.lineWidth=width*.003;
 ctx.beginPath();ctx.ellipse(0,cy,lidWidth*.5-width*.001,lidHeight*.5,0,0,Math.PI*2);ctx.stroke();
 ctx.restore();
 ctx.restore();
}

/** Covers align with the painted stair mouth and the hatch over the ladder. */
export function drawDepotShaftAccess(ctx:CanvasRenderingContext2D,w:World,images:Record<string,HTMLImageElement>){
 if(w.scene?.id!=='depot-escape-shaft')return;
 const image=images.depotShaftHatch;if(!image)return;
 for(const [index,portal] of w.scene.portals.entries()){
  if(!portal.accessMotionId)continue;
  const amount=depotAccessAmount(w,portal.accessMotionId);if(amount>=1)continue;
  const p=portal.area.reduce((p,[x,y])=>({x:p.x+x/portal.area.length,y:p.y+y/portal.area.length}),{x:0,y:0});
  const t=amount*amount*(3-2*amount);
  const width=index?104:130,height=(index?44:88)*(1-t);
  const cx=p.x+(index?0:-5),cy=p.y+(index?-185:4)-t*28;
  ctx.save();ctx.globalAlpha*=1-t*.7;
  ctx.beginPath();ctx.ellipse(cx,cy,width*.5,Math.max(.3,height*.5),0,0,Math.PI*2);ctx.clip();
  ctx.drawImage(image,462,10,590,510,cx-width*.5,cy-height*.5,width,Math.max(.6,height));
  ctx.restore();
 }
}
