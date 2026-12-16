import {combatBarY} from './combat-cover';
import {timeOf,type World,type Direction,type Enemy} from './survival-engine';
import {HOUND as H} from './hound-model';
import {houndView,houndFrame,houndEyes,houndVents,houndLift,houndPose,houndBiteWindup,HOUND_CELL,HOUND_DISPLAY,HOUND_ANCHOR} from './hound-sprites';
import {drawActorGroundShadow} from './actor-ground-shadow';
import {canPose,drawPose,onPose,ease,type Pose} from './mechanical-pose';
import {filings,scuff} from './mechanical-effects';
const TAU=Math.PI*2,k=HOUND_DISPLAY/HOUND_CELL,clamp=(n:number)=>Math.max(0,Math.min(1,n));
const line=(ctx:CanvasRenderingContext2D,x:number,y:number,ex:number,ey:number)=>{ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(ex,ey);ctx.stroke()};

function sprite(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,direction:Direction,frame:number,pose?:Pose){
 const view=houndView(direction),sheet=imgs[view.key];if(!sheet)return;
 ctx.save();
 ctx.scale(view.mirror?-k:k,k);ctx.translate(-HOUND_ANCHOR[0],-HOUND_ANCHOR[1]);
 drawPose(ctx,sheet,frame%4*HOUND_CELL,Math.floor(frame/4)*HOUND_CELL,HOUND_CELL,pose);
 if(frame>=10)for(const [x,y,r] of [...houndEyes(direction,frame),...houndVents(direction,frame)]){
  const p=onPose(pose,x,y);
  ctx.fillStyle='#17201f';ctx.beginPath();ctx.ellipse(p.x,p.y,r*1.4,r*1.4,0,0,TAU);ctx.fill();
 }
 ctx.restore();
}
function bodyPose(ctx:CanvasRenderingContext2D,e:Enemy,t:number,reduced:boolean,frame:number){
 return canPose(ctx,reduced,e.flashUntil>t)?houndPose(e,t,frame):undefined;
}
export function houndDrawables(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,w:World){
 const t=timeOf(w),reduced=!!w.weather?.reducedMotion;
 const out=w.enemies.filter(e=>e.hp>0&&e.kind==='scrap-hound').map(e=>({y:e.y,draw:()=>{
  const h=e.hound,direction=h?.direction??e.motion?.direction??'down',lift=houndLift(e,t,reduced),frame=houndFrame(e,t);
  const width=direction==='up'||direction==='down'?49:69;
  ctx.save();
  ctx.globalAlpha*=clamp((t-(e.spawnedAt??-1))/.2);
  drawActorGroundShadow(ctx,e.x,e.y-6,width*(1-.28*lift/H.height),11);
  ctx.translate(e.x,e.y-lift);
  if(e.flashUntil>t)ctx.filter='brightness(2)';
  sprite(ctx,imgs,direction,frame,bodyPose(ctx,e,t,reduced,frame));ctx.restore();
 }}));
 for(const fx of w.effects){
  const age=t-fx.born;
  if(age<0)continue;
  if(fx.type==='kill'&&fx.enemyKind==='scrap-hound'&&age<1.05)out.push({y:fx.y,draw:()=>{
   const frame=reduced||age>=.25?11:age<.075?8:10;
   const fall=1-ease((age-.075)/.175);
   const pose:Pose|undefined=canPose(ctx,reduced)&&frame===10?
    (x,y)=>({x,y: y-27*fall*ease((320-y)/92)}):undefined;
   ctx.save();ctx.translate(fx.x,fx.y);ctx.globalAlpha*=1-clamp((age-.35)/.7);
   drawActorGroundShadow(ctx,0,-5,63,14);
   sprite(ctx,imgs,fx.direction??'down',frame,pose);
   if(!reduced){
    scuff(ctx,0,-3,fx.id, (age-.23)/.5,52);
    filings(ctx,0,-48,-1.4,fx.id,age/.34,39);
   }
   ctx.restore();
  }});
  if(!reduced&&(fx.type==='hound-launch'||fx.type==='hound-land')&&age<.42)out.push({y:fx.y-1,draw:()=>{
   const angle=fx.angle??0,dx=Math.cos(angle),dy=Math.sin(angle);
   for(const side of [-1,1])scuff(ctx,fx.x-dy*side*18,fx.y+dx*side*18,angle+Math.PI+side*.26,age/.42,fx.type==='hound-launch'?53:40);
  }});
 }
 return out;
}
function maskBody(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,e:Enemy,t:number,reduced:boolean){
 const mask=ctx as CanvasRenderingContext2D&{artworkSilhouette?:(im:HTMLImageElement,crop:readonly number[])=>readonly (readonly [number,number])[];clipOutsidePath?:()=>void};
 if(!mask.artworkSilhouette||!mask.clipOutsidePath)return;
 const frame=houndFrame(e,t),view=houndView(e.hound!.direction),image=imgs[view.key];if(!image)return;
 const shape=mask.artworkSilhouette(image,[frame%4*384,Math.floor(frame/4)*384,384,384]),lift=houndLift(e,t,reduced);
 if(shape.length<3)return;
 const pose=bodyPose(ctx,e,t,reduced,frame);
 ctx.beginPath();
 shape.forEach(([u,v],i)=>{
  const p=onPose(pose,u*384,v*384),x=e.x+(p.x-192)*k*(view.mirror?-1:1),y=e.y-lift+(p.y-320)*k;
  i?ctx.lineTo(x,y):ctx.moveTo(x,y);
 });
 ctx.closePath();mask.clipOutsidePath();
}
/** Short scored tracks point down the committed rush lane, without an attack disk. */
export function drawHoundGround(ctx:CanvasRenderingContext2D,w:World,imgs:Record<string,HTMLImageElement>={}){const t=timeOf(w);ctx.save();for(const e of w.enemies){const h=e.hound;if(e.hp<=0||h?.phase!=='charge'||!h.pounce)continue;ctx.save();maskBody(ctx,imgs,e,t,!!w.weather?.reducedMotion);const to=h.pounce.to,dx=Math.cos(h.angle),dy=Math.sin(h.angle),locked=t-h.since>=H.track,d=Math.hypot(to.x-e.x,to.y-e.y);ctx.strokeStyle=locked?'#ffa15fbc':'#e79c5d66';ctx.lineWidth=locked?1.8:1.2;ctx.setLineDash([9,11]);for(const side of [-1,1])line(ctx,e.x-dy*side*17,e.y+dx*side*17,to.x-dy*side*17,to.y+dx*side*17);ctx.setLineDash([]);ctx.strokeStyle='#ffc282b0';ctx.lineWidth=1.8;for(const u of [.5,.75]){const x=e.x+dx*d*u,y=e.y+dy*d*u;ctx.beginPath();ctx.moveTo(x-dx*9-dy*7,y-dy*9+dx*7);ctx.lineTo(x,y);ctx.lineTo(x-dx*9+dy*7,y-dy*9-dx*7);ctx.stroke()}ctx.restore()}ctx.restore()}
function lens(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,vent:boolean,drive:number){const glow=r*(2.5+drive*1.5);ctx.save();ctx.translate(x,y);ctx.scale(glow,glow);const halo=ctx.createRadialGradient(0,0,0,0,0,1);halo.addColorStop(0,vent?'#ff9f44a0':'#ff3a23b0');halo.addColorStop(1,'#ff351900');ctx.fillStyle=halo;ctx.fillRect(-1,-1,2,2);ctx.restore();ctx.fillStyle=drive>.5?'#ffe4a0':vent?'#eb7b36':'#ff7354';ctx.beginPath();ctx.ellipse(x,y,r*.7,r*.7,0,0,TAU);ctx.fill()}

// Two tapered layers track the vent and the tangent of the actual jump arc.
// A little overrun after the white core makes the exhaust read at walking zoom.
function exhaust(ctx:CanvasRenderingContext2D,x:number,y:number,angle:number,drive:number,age:number,flight:boolean,index:number){
 const flame=flight?1:drive*.64;
 const sway=Math.sin(age*31+index*1.4),length=(13+46*flame)*(1+.1*sway)*(1-.38*Math.max(0,Math.sin(angle)));
 const climb=flight?Math.cos(Math.PI*age/H.flight)*.42:0;
 const dx=-Math.cos(angle),dy=-Math.sin(angle)+climb;
 ctx.save();ctx.translate(x,y);
 ctx.rotate(Math.atan2(dy,dx)+(index?-.08:.055));
 for(const [width,reach,color] of [[6,1,'#ff582b70'],[3.6,.87,'#ff8835d8'],[1.9,.64,'#fff4b8']] as const){
  const r=width*(.52+flame*.55),d=length*reach;
  ctx.fillStyle=color;ctx.beginPath();
  ctx.moveTo(0,-1);ctx.lineTo(d*.22,-r);ctx.lineTo(d*.45,-r*.54);
  ctx.lineTo(d,sway*3);ctx.lineTo(d*.59,r*.24);ctx.lineTo(d*.37,r);
  ctx.lineTo(0,1);ctx.closePath();ctx.fill();
 }
 const p=(age*6+index*.53)%1;
 ctx.fillStyle='#ffc973';ctx.globalAlpha*=1-p;
 ctx.fillRect(length*(.58+p*.82),sway*6+index*3,7*(1-p),1.5);
 ctx.restore();
}

/** The two tooth streaks converge at contact, not on the charge or on a dodge. */
function snap(ctx:CanvasRenderingContext2D,x:number,y:number,angle:number,age:number){
 const u=clamp(age/.14);
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);
 ctx.globalAlpha*=1-u;
 for(const side of [-1,1]){
  ctx.fillStyle='#ffdea3';ctx.beginPath();
  ctx.moveTo(12+u*18,0);
  ctx.lineTo(4+u*17,side*13);
  ctx.lineTo(-13+u*14,side*24);
  ctx.lineTo(7+u*17,side*15);
  ctx.closePath();ctx.fill();
 }
 ctx.restore();
}

export function drawHoundEffects(ctx:CanvasRenderingContext2D,w:World){
 const t=timeOf(w),reduced=!!w.weather?.reducedMotion;
 for(const e of w.enemies){
  if(e.hp<=0||e.kind!=='scrap-hound'||!e.hound)continue;
  const h=e.hound,age=t-h.since,frame=houndFrame(e,t),view=houndView(h.direction),lift=houndLift(e,t,reduced);
  const drive=h.phase==='charge'?clamp(age/H.charge):h.phase==='pounce'?1:h.phase==='bite-windup'?clamp(age/houndBiteWindup(e)):0;
  const pose=bodyPose(ctx,e,t,reduced,frame);
  const point=(x:number,y:number)=>{
   const p=onPose(pose,x,y);
   return{x:e.x+(p.x-192)*k*(view.mirror?-1:1),y:e.y+(p.y-320)*k-lift};
  };
  ctx.save();ctx.globalAlpha*=clamp((t-(e.spawnedAt??-1))/.2);
  for(const [x,y,r] of houndEyes(h.direction,frame)){
   const p=point(x,y);
   lens(ctx,p.x,p.y,r*k,false,drive);
  }
  let index=0;
  for(const [x,y,r] of houndVents(h.direction,frame)){
   const p=point(x,y);
   if(h.phase==='recover'&&h.last==='pounce'&&!reduced){
    const life=1-clamp(age/H.recovery),r=7+age*19,sy=p.y-age*31;
    ctx.save();ctx.globalAlpha*=life*.52;
    const steam=ctx.createRadialGradient(p.x,sy,0,p.x,sy,r);
    steam.addColorStop(0,'#e4dfd1af');steam.addColorStop(1,'#c7bda500');
    ctx.fillStyle=steam;ctx.beginPath();ctx.ellipse(p.x,sy,r,r,0,0,TAU);ctx.fill();ctx.restore();
   }
   if((h.phase==='charge'||h.phase==='pounce')&&!reduced)exhaust(ctx,p.x,p.y,h.angle,drive,age,h.phase==='pounce',index++);
   lens(ctx,p.x,p.y,r*k,true,drive);
  }
  if(e.hp<e.maxHp||h.phase==='charge'){
   const x=e.x-33,y=combatBarY(w,e.x,e.y-168-lift,33),hp=clamp(e.hp/e.maxHp);
   ctx.fillStyle='#102421e8';ctx.fillRect(x,y,66,7);ctx.fillStyle='#ffe0a9';ctx.fillRect(x+2,y+2,62*hp,3);
  }
  ctx.restore();
 }
 for(const fx of w.effects){
  const age=t-fx.born;if(age<0||age>.4)continue;
  const angle=fx.angle??0;
  if(fx.type==='hound-land'){
   ctx.save();ctx.globalAlpha*=1-age/.4;ctx.strokeStyle='#dfb682ba';ctx.lineWidth=2;
   const dx=Math.cos(angle),dy=Math.sin(angle);
   for(const side of [-1,1]){
    const x=fx.x-dy*side*16,y=fx.y+dx*side*16,d=reduced?12:16+age*70;
    line(ctx,x,y,x-dx*d,y-dy*d);
   }
   ctx.restore();
  }else if(fx.type==='hound-contact'&&(fx.amount??0)>0){
   if(!reduced&&!fx.heavy&&age<.14)snap(ctx,fx.x,fx.y-50,angle,age);
   filings(ctx,fx.x,fx.y-50,angle,fx.id,age/(fx.heavy?.35:.24),fx.heavy?58:36,reduced);
  }
 }
}
