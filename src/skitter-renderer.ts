import {combatBarY} from './combat-cover';
import {timeOf,type World,type Direction,type Enemy} from './survival-engine';
import {SKITTER_LASER as L} from './skitter-model';
import {skitterFrame,skitterView,skitterEyes,SKITTER_CELL,SKITTER_DISPLAY,SKITTER_ANCHOR} from './skitter-sprites';
import {skitterRay} from './skitter-ai';
import {crawlPose,drawSkitterGait,placeCrawlerShell} from './crawler-gait';
import {crawlerImpact,crawlerWreck} from './crawler-impact';
import {drawActorGroundShadow} from './actor-ground-shadow';
import {drawResidentFrame,headingRow,residentSkitter} from './yard-resident-sheets';
const TAU=Math.PI*2,clamp=(n:number)=>Math.max(0,Math.min(1,n)),k=SKITTER_DISPLAY/SKITTER_CELL;
// Reuse preview casts between display frames. Actual firing always casts afresh.
const rays=new WeakMap<Enemy,{world:World;tick:number;angle:number;direction:Direction;locked:boolean;ray:ReturnType<typeof skitterRay>}>();
function warningRay(w:World,e:Enemy,locked:boolean){
 const {angle,direction}=e.motion!,prior=rays.get(e);
 if(prior&&prior.world===w&&prior.direction===direction&&w.tick>=prior.tick&&w.tick-prior.tick<3&&prior.locked===locked&&Math.abs(angle-prior.angle)<.04)return prior.ray;
 const ray=skitterRay(w,e,angle);rays.set(e,{world:w,tick:w.tick,angle,direction,locked,ray});return ray;
}

// Body and post-lighting lens share every transform. During wind-up the bearing
// pivots around the glass itself, leaving the simulation's ray origin fixed.
function placeSkitter(ctx:CanvasRenderingContext2D,e:Enemy,t:number,reduced:boolean,direction:Direction,frame:number,emissive:boolean){
 ctx.translate(e.x,e.y);
 if(frame===8||frame===9) crawlerImpact(ctx,e,t,reduced);
 const mirror=skitterView(direction).mirror?-1:1;
 ctx.scale(k*mirror,k);ctx.translate(-SKITTER_ANCHOR[0],-SKITTER_ANCHOR[1]);
 if(frame<4){
  const pose=crawlPose('skitter',e.moving?e.walkDistance??0:undefined,t,e.id,reduced);
  if(emissive)placeCrawlerShell(ctx,pose);
  return pose;
 }
 if(!reduced&&e.motion){
  const age=t-e.motion.since;
  if(frame===4){
   const [x,y]=skitterEyes(direction,frame)[0]??[192,184],wind=clamp(age/L.charge);
   ctx.translate(x,y);ctx.rotate(.057*Math.sin(wind*Math.PI)*Math.cos(e.motion.angle)*mirror);ctx.translate(-x,-y);
  }else if(frame===7){
   const recoil=1-clamp(age/(L.recovery*.8));
   ctx.translate(-Math.cos(e.motion.angle)*mirror*9*recoil,5*recoil);
  }
 }
}
function paintedFrame(ctx:CanvasRenderingContext2D,sheet:HTMLImageElement,frame:number){
 ctx.drawImage(sheet,frame%4*SKITTER_CELL,Math.floor(frame/4)*SKITTER_CELL,SKITTER_CELL,SKITTER_CELL,0,0,SKITTER_CELL,SKITTER_CELL);
}
export function skitterDrawables(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,w:World){
 const t=timeOf(w),reduced=!!w.weather?.reducedMotion;
 const out=w.enemies.filter(e=>e.kind==='skitter'&&e.hp>0).map(e=>({y:e.y,draw:()=>{
  const direction=e.motion?.direction??'down',frame=skitterFrame(e,t),sheet=imgs[skitterView(direction).key];
  const fallback=!sheet&&e.yardPatrol&&imgs[residentSkitter.key];
  if(!sheet&&!fallback)return;
  ctx.save();ctx.globalAlpha*=clamp((t-(e.spawnedAt??-1))/.2);
  drawActorGroundShadow(ctx,e.x,e.y-7,41,10);
  const pose=placeSkitter(ctx,e,t,reduced,direction,frame,false);
  if(e.flashUntil>t)ctx.filter='brightness(2)';
  if(fallback){
   const {cell}=residentSkitter;
   if(pose)drawSkitterGait(ctx,fallback,0,headingRow[direction]*cell,cell,direction,e.walkDistance,pose);
   else drawResidentFrame(ctx,fallback,cell,direction,frame,SKITTER_CELL);
  }else if(pose)drawSkitterGait(ctx,sheet,0,0,SKITTER_CELL,direction,e.walkDistance,pose);
  else paintedFrame(ctx,sheet,frame);
  ctx.restore();
  if(e.hp<e.maxHp){
   const barY=combatBarY(w,e.x,e.y-106,22);
   ctx.save();ctx.fillStyle='#102325dd';ctx.fillRect(e.x-22,barY,44,5);
   ctx.fillStyle='#db714d';ctx.fillRect(e.x-20,barY+1,40*clamp(e.hp/e.maxHp),3);ctx.restore();
  }
 }}));
 for(const e of w.effects){
  const age=t-e.born;if(e.enemyKind!=='skitter'||e.type!=='kill'||age<0||age>=.9)continue;
  out.push({y:e.y,draw:()=>{
   const direction=e.direction??'down',view=skitterView(direction),sheet=imgs[view.key];if(!sheet)return;
   ctx.save();ctx.translate(e.x,e.y);
   crawlerWreck(ctx,age,false,e.angle??0,reduced,frame=>{
    ctx.scale(view.mirror?-k:k,k);ctx.translate(-SKITTER_ANCHOR[0],-SKITTER_ANCHOR[1]);paintedFrame(ctx,sheet,frame);
    for(const [x,y,r] of skitterEyes(direction,frame)){
     ctx.fillStyle='#291e20';ctx.beginPath();ctx.ellipse(x,y,r*1.55,r*1.55,0,0,TAU);ctx.fill();
     ctx.fillStyle='#715954';ctx.beginPath();ctx.ellipse(x-r*.44,y-r*.57,r*.58,r*.25,-.5,0,TAU);ctx.fill();
    }
   });
   ctx.restore();
  }});
 }
 return out;
}
const line=(ctx:CanvasRenderingContext2D,x:number,y:number,ex:number,ey:number)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(ex,ey);ctx.stroke()};

/** Charge filaments draw inward until the last aiming tick. The steady solid
 * line still communicates lock even with secondary motion disabled. */
function drawCharge(ctx:CanvasRenderingContext2D,w:World,e:Enemy,elapsed:number,reduced:boolean){
 const locked=elapsed>=L.charge-L.lock,ray=warningRay(w,e,locked),x=ray.start.x,y=ray.start.y-L.height;
 ctx.save();ctx.globalAlpha=locked?.8:.35;ctx.strokeStyle=locked?'#ff442d':'#ff8b46';ctx.lineWidth=locked?1.8:1;
 ctx.setLineDash(locked?[]:[5,7]);line(ctx,x,y,ray.end.x,ray.end.y-L.height);ctx.restore();
 if(reduced||ray.length<20)return;
 const progress=clamp(elapsed/L.charge),r=21-progress*15;
 ctx.save();ctx.translate(x,y);ctx.rotate(e.motion!.angle);
 ctx.globalAlpha=.65+.35*progress;ctx.strokeStyle=locked?'#ffe4ae':'#ff9662';ctx.lineWidth=1.45;
 ctx.beginPath();
 for(let i=0;i<3;i++){
  const phase=(i/3+progress*1.5)%1,start=Math.min(ray.length-9,78)*phase;
  if(start>r){ctx.moveTo(start,0);ctx.lineTo(start+7,0)}
 }
 ctx.stroke();
 ctx.rotate(progress*2.4);ctx.beginPath();
 for(let i=0;i<4;i++){
  const a=i*TAU/4,dx=Math.cos(a),dy=Math.sin(a),outer=r+3+(1-progress)*5;
  ctx.moveTo(dx*outer-dy*3,dy*outer+dx*3);ctx.lineTo(dx*r,dy*r);
  ctx.lineTo(dx*outer+dy*3,dy*outer-dx*3);
 }
 ctx.stroke();ctx.restore();
}
/** All self-lit effects render after night/weather; beam physics and preview use
 * the same clipped ray, angle, charge clock and eye registration. */
export function drawSkitterEffects(ctx:CanvasRenderingContext2D,w:World){
 const t=timeOf(w),reduced=!!w.weather?.reducedMotion;ctx.save();
 for(const e of w.enemies){
  if(e.kind!=='skitter'||e.hp<=0)continue;
  const m=e.motion,direction=m?.direction??'down',frame=skitterFrame(e,t),charging=m?.phase==='windup';
  const progress=charging?clamp((t-m.since)/L.charge):0;
  if(charging)drawCharge(ctx,w,e,t-m.since,reduced);
  const eyes=skitterEyes(direction,frame);if(!eyes.length)continue;
  ctx.save();ctx.globalAlpha*=clamp((t-(e.spawnedAt??-1))/.2);
  placeSkitter(ctx,e,t,reduced,direction,frame,true);
  for(const [x,y,r] of eyes){
   const glow=r*(charging?3+progress*2:frame===5?6:2.7);
   ctx.save();ctx.translate(x,y);ctx.scale(glow,glow);
   const halo=ctx.createRadialGradient(0,0,0,0,0,1);halo.addColorStop(0,charging?'#ff9a61cf':'#ff3319aa');halo.addColorStop(.45,'#ff271a55');halo.addColorStop(1,'#ff271a00');ctx.fillStyle=halo;ctx.fillRect(-1,-1,2,2);
   ctx.scale(r/glow,r/glow);
   const lens=ctx.createRadialGradient(0,0,0,0,0,1);lens.addColorStop(0,charging?'#fff8d5':'#ffe0b8');lens.addColorStop(.3,'#ff8865');lens.addColorStop(1,'#e21c1b');ctx.fillStyle=lens;ctx.beginPath();ctx.ellipse(0,0,1,1,0,0,TAU);ctx.fill();
   ctx.restore();
  }
  ctx.restore();
 }
 for(const e of w.effects){const age=t-e.born;if(e.type!=='skitter-laser'||!e.beamEnd||age<0||age>L.beamLife)continue;
  const end=e.beamEnd,life=1-age/L.beamLife,dx=end.x-e.x,dy=end.y-e.y;
  // The pulse leaves the socket before the painted recoil. A full-length
  // afterimage would still run through the shell once the lens tipped down.
  const release=L.fire*.4,tail=clamp((age-release)/(L.beamLife-release));
  ctx.globalAlpha=(reduced?.65:1)*life;
  for(const [width,color] of [[12,'#ff261936'],[6,'#ff4523a0'],[2.6,'#ffbc81'],[1,'#fff6da']] as const){ctx.lineWidth=width;ctx.strokeStyle=color;line(ctx,e.x+dx*tail,e.y+dy*tail,end.x,end.y)}
  // The discharge travels along the recorded, already-clipped ray. A thin
  // luminous collar and its bright core can never cross the impact point.
  if(!reduced){
   const distance=Math.hypot(dx,dy);
   if(distance>8){
    const travel=distance*(1-life*life),width=Math.min(2.5,travel,distance-travel);
    ctx.save();ctx.translate(e.x,e.y);ctx.rotate(Math.atan2(dy,dx));
    ctx.strokeStyle='#ffddaa';ctx.lineWidth=1.45;ctx.beginPath();
    if(width>0)ctx.ellipse(travel,0,width,4+life*7,0,0,TAU);
    ctx.stroke();ctx.fillStyle='#fff6da';
    const streak=Math.min(18,travel-distance*tail);
    ctx.fillRect(travel-streak,-1.45,streak,2.9);ctx.restore();
   }
  }
  const r=7+(reduced?0:age*60),halo=ctx.createRadialGradient(end.x,end.y,0,end.x,end.y,r*2);halo.addColorStop(0,'#fff1bb');halo.addColorStop(.25,'#ff673eaa');halo.addColorStop(1,'#ff271a00');ctx.fillStyle=halo;ctx.beginPath();ctx.ellipse(end.x,end.y,r*2,r*2,0,0,TAU);ctx.fill();
  if(!reduced){ctx.strokeStyle='#ffc783';ctx.lineWidth=1.3;ctx.beginPath();for(let i=0;i<6;i++){const a=i*TAU/6+e.id,travel=4+age*80;ctx.moveTo(end.x+Math.cos(a)*travel,end.y+Math.sin(a)*travel);ctx.lineTo(end.x+Math.cos(a)*(travel+life*8),end.y+Math.sin(a)*(travel+life*8))}ctx.stroke()}
 }
 ctx.restore();
}
