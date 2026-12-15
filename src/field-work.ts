import type {World} from './survival-engine';

type Action='gather'|'drink';
type Touch={action:Action;tick:number;scene?:string;offhand:boolean;lowered?:number;role:World["survivorRole"];attackUntil:number};
const touches=new WeakMap<NonNullable<World['gear']>,Touch>();

/** Successful interactions only. The action and inventory remain authoritative
 * even if the gesture is interrupted on the next input tick. */
export function startFieldWork(w:World,action:Action){
 if(w.gear&&!w.weather?.reducedMotion)touches.set(w.gear,{action,tick:w.tick,scene:w.scene?.id,offhand:!!w.player.equipped,role:w.survivorRole,attackUntil:w.attackUntil});
}
export function cancelFieldWork(w:World){
 if(w.gear)touches.delete(w.gear);
}
// Bring the same palm back to the idle arm over eight ticks even when a new
// item is selected before the interaction finishes.
export function lowerFieldWork(w:World){
 const touch=w.gear&&touches.get(w.gear);
 if(touch)touch.lowered??=w.tick;
}
const ease=(x:number)=>{
 const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);
};

export function fieldWork(w:World){
 if(w.weather?.reducedMotion||w.phase==="over"||w.player.hp<=0||w.player.downedUntil||w.dodge||w.bruteGrab||w.stationPanel)return;
 const job=w.gear&&w.patchRepair;
 if(job?.held){
  const phase=job.worked/job.duration;
  const amount=ease(job.worked/.2)*ease((job.duration-job.worked)/.24);
  return {action:'install' as const,phase,amount,offhand:!!w.player.equipped,lowering:false,press:Math.sin(phase*Math.PI*8)**2};
 }
 const touch=w.gear&&touches.get(w.gear);
 if(!touch||touch.scene!==w.scene?.id||touch.role!==w.survivorRole||
    w.player.hurtUntil>touch.tick/60||w.attackUntil>touch.attackUntil)return;
 const {action,offhand,lowered}=touch,phase=((lowered??w.tick)-touch.tick)/(action==='drink'?39:26);
 if(phase<0||phase>=1||w.tick<touch.tick||lowered!==undefined&&w.tick>=lowered+8)return;
 const amount=ease(phase/.34)*ease((1-phase)/.36)*(lowered===undefined?1:1-ease((w.tick-lowered)/8));
 return {action,phase,amount,offhand,lowering:lowered!==undefined,press:action==='gather'?ease((phase-.32)/.39):1};
}

export function drawWaterDrops(ctx:CanvasRenderingContext2D,phase:number){
 if(phase<.41||phase>.84)return;
 const t=(phase-.41)/.43;
 ctx.globalAlpha*=Math.sin(t*Math.PI);
 ctx.fillStyle='#b4f4ff';
 for(const side of [-1,1]){
  ctx.beginPath();ctx.ellipse(side*(5+7*t),-6+13*t*t+side*3,1.15,2.1,.3*side,0,2*Math.PI);ctx.fill();
 }
}
