import {combatBarY,addArmourCover,type ArmourOutline} from './combat-cover';
import {RESTORATION_HALL_ID} from './robot-yard-rooms';
import {YARDKEEPER_PRESS} from './depot-raid-state';
import {inDepotWorkshop} from './depot-layout';
import {timeOf,DIRECTION_ANGLES,type World,type Enemy,type Direction} from './survival-engine';
import {BRUTE,bruteCarrying} from './brute-model';
import {bruteCaptor,brutePlayerCarried} from './brute-control';
import {BRUTE_ATLAS,BRUTE_CELL,BRUTE_ANCHOR,BRUTE_DISPLAY,bruteView,bruteFrame,bruteLift,bruteHand,bruteGrip,bruteEyes,bruteBodyOffset,brutePose} from './brute-sprites';
import {drawBruteTerrain,bruteDebrisDrawables,drawBruteDust} from './brute-impact';
import {drawBruteLandingWarning} from './brute-warning';
import {drawWorker} from './worker-renderer';
import {drawActorGroundShadow} from './actor-ground-shadow';
import {canPose,drawPose,onPose,ease,type Pose} from './mechanical-pose';
import {filings,scuff} from './mechanical-effects';
import {drawYardkeeper,drawYardkeeperEffects,yardkeeperCollapse,yardkeeperPose,yardkeeperRow,drawPressContact} from './yardkeeper-sprites';
const TAU=Math.PI*2,k=BRUTE_DISPLAY/BRUTE_CELL,clamp=(n:number)=>Math.max(0,Math.min(1,n));
function circle(ctx:CanvasRenderingContext2D,x:number,y:number,r:number){ctx.beginPath();ctx.ellipse(x,y,r,r,0,0,TAU);ctx.closePath()}
function sprite(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,direction:Direction,frame:number,arms=false,pose?:Pose){
 const view=bruteView(direction),sheet=imgs[view.key];if(!sheet)return;
 ctx.save();ctx.scale(view.mirror?-k:k,k);ctx.translate(-BRUTE_ANCHOR[0],-BRUTE_ANCHOR[1]);
 const sx=frame%4*BRUTE_CELL,sy=Math.floor(frame/4)*BRUTE_CELL;
 if(arms){
  for(const [x,y,w,h] of BRUTE_ATLAS.forearms?.[view.source]?.[String(frame)]??[])ctx.drawImage(sheet,sx+x,sy+y,w,h,x,y,w,h);
 }else{
  drawPose(ctx,sheet,sx,sy,BRUTE_CELL,pose);
  if(frame>=14)for(const [x,y,r] of bruteEyes(direction,frame)){
   const p=onPose(pose,x,y);
   ctx.fillStyle='#171c1d';circle(ctx,p.x,p.y,r*1.4);ctx.fill();
  }
 }
 ctx.restore();
}
export function bruteHeldPose(w:World,e:Enemy){
 const b=e.brute!,g=w.bruteGrab!,t=timeOf(w),grip=bruteGrip(e),physical={x:w.player.x,y:w.player.y-g.lift};
 const blend=b.phase==='hold'?clamp((t-b.since)/.16):b.phase==='release'?1-clamp((t-b.since)/BRUTE.release):1;
 return {x:physical.x+(grip.x-physical.x)*blend,y:physical.y+(grip.y+65-physical.y)*blend,tilt:b.phase==='crush'&&!w.weather?.reducedMotion?Math.sin((t-b.since)*72)*.055:0};
}
export function bruteDrawables(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,w:World,outline?:ArmourOutline){
 const t=timeOf(w),reduced=!!w.weather?.reducedMotion,out=w.enemies.filter(e=>e.hp>0&&e.kind==='iron-brute').map(e=>{
  const draw=(mask=false)=>{
   const b=e.brute,direction=b?.direction??e.motion?.direction??'down',frame=bruteFrame(e,t),lift=bruteLift(e,t,!!w.weather?.reducedMotion),held=w.bruteGrab?.enemyId===e.id&&bruteCarrying(b),rear=direction.startsWith('up');
   if(!mask&&held&&rear)drawWorker(ctx,imgs,w,undefined,bruteHeldPose(w,e));
   const offset=bruteBodyOffset(e,t,reduced),animate=canPose(ctx,reduced,e.flashUntil>t);
   const keeper=e.depot==='yardkeeper'?imgs.depotYardkeeper:undefined;
   ctx.save();
   if(e.depot!=='yardkeeper')ctx.globalAlpha*=clamp((t-(e.spawnedAt??-1))/.28);
   if(!mask)drawActorGroundShadow(ctx,e.x,e.y-6,keeper?116:84*(1-.28*lift/BRUTE.jumpHeight),keeper?21:16);
   ctx.translate(e.x+offset.x,e.y-lift+offset.y);
   if(e.flashUntil>t)ctx.filter='brightness(2)';
   if(keeper){
    const row=yardkeeperRow(e,t);
    drawYardkeeper(ctx,keeper,direction,row,animate?yardkeeperPose(e,t,row):undefined);
   }else sprite(ctx,imgs,direction,frame,false,animate?brutePose(e,t,frame):undefined);
   const shoe=e.depot==='yardkeeper'&&!keeper&&imgs.depotPressShoe;
   if(shoe){
    const hand=bruteHand(e,frame);
    ctx.translate(hand.x-e.x,hand.y-e.y);
    if(bruteView(direction).mirror)ctx.scale(-1,1);
    const straight=direction==='down'||direction==='up';
    ctx.rotate(straight?.04:.14);
    ctx.drawImage(shoe,-47,-12,94,51);
   }
   ctx.restore();
   if(!mask&&held&&!rear){drawWorker(ctx,imgs,w,undefined,bruteHeldPose(w,e));ctx.save();ctx.translate(e.x,e.y);sprite(ctx,imgs,direction,frame,true);ctx.restore()}
  };
  addArmourCover(outline,w,e,draw);
  return {y:e.y,draw};
 });
 for(const e of w.effects){
  const age=t-e.born;
  if(e.type!=='kill'||e.enemyKind!=='iron-brute'||age<0||age>=1.65)continue;
  out.push({y:e.y,draw:()=>{
   ctx.save();ctx.translate(e.x,e.y);ctx.globalAlpha*=1-clamp((age-.65)/1);
   const direction=e.direction??'down',keeper=e.yardkeeper&&imgs.depotYardkeeper;
   drawActorGroundShadow(ctx,0,-7,keeper?114:96,21);
   if(keeper)drawYardkeeper(ctx,keeper,direction,3,yardkeeperCollapse(reduced?.7:age),true);
   else{
    const frame=reduced||age>=.31?15:14;
    const fall=1-ease(age/.31);
    const bounce=Math.sin(Math.max(0,age-.31)*26)*Math.exp(-Math.max(0,age-.31)*10);
    const pose:Pose|undefined=canPose(ctx,reduced)&&age<.78?
     (x,y)=>({x:x-14*fall*ease((330-y)/138),y:y+(8*bounce-38*fall)*ease((330-y)/138)}):undefined;
    sprite(ctx,imgs,direction,frame,false,pose);
   }
   if(!reduced){
    filings(ctx,0,-92,-1.6,e.id,age/.37,55);
    scuff(ctx,-35,-4,Math.PI,(age-.3)/.57,82);
    scuff(ctx,35,-4,0,(age-.3)/.57,82);
   }
   ctx.restore();
  }});
 }
 // Physical earth/dust receive the world's lighting and sit beneath characters.
 if(w.effects.some(fx=>fx.type==='brute-slam'&&fx.heavy)){out.push({y:-9998,draw:()=>{drawBruteTerrain(ctx,imgs,w);drawBruteDust(ctx,w)}});out.push(...bruteDebrisDrawables(ctx,imgs,w))}return out;
}
export function drawBruteGround(ctx:CanvasRenderingContext2D,w:World,imgs:Record<string,HTMLImageElement>={}){
 drawBruteLandingWarning(ctx,w,imgs);
 const t=timeOf(w);ctx.save();
 for(const e of w.enemies){const b=e.brute;if(e.hp<=0||!b)continue;
  if(e.depot==='yardkeeper'&&b.phase==='melee-windup'){
   const press=YARDKEEPER_PRESS,progress=clamp((t-b.since)/press.windup);
   const start=b.angle-press.halfArc,span=press.halfArc*2;
   // Each band remains on the true outer edge of the press throughout the
   // wind-up. In reduced-motion mode the whole warning is steadily lit.
   for(let index=0;index<12;index++){
    const a=start+span*(index+.10)/12,end=start+span*(index+.89)/12;
    const inner=press.reach-10,r=press.reach;
    ctx.beginPath();ctx.moveTo(e.x+Math.cos(a)*inner,e.y+Math.sin(a)*inner);
    ctx.lineTo(e.x+Math.cos(a)*r,e.y+Math.sin(a)*r);
    ctx.lineTo(e.x+Math.cos(end)*r,e.y+Math.sin(end)*r);
    ctx.lineTo(e.x+Math.cos(end)*inner,e.y+Math.sin(end)*inner);ctx.closePath();
    ctx.fillStyle=w.weather?.reducedMotion||index<12*progress?'#ffbd50eb':'#b37b3aaf';ctx.fill();
   }
  }
  if(b.phase==='hook-windup'&&b.aim){
   const a=Math.atan2(b.aim.y-e.y,b.aim.x-e.x),dx=Math.cos(a),dy=Math.sin(a),reach=Math.min(BRUTE.hookRange,Math.hypot(b.aim.x-e.x,b.aim.y-e.y)+40),locked=t-b.since>=BRUTE.hookTrack;
   ctx.fillStyle=locked?'#eb7c281e':'#eb7c280c';ctx.beginPath();ctx.moveTo(e.x-dy*20,e.y+dx*20);ctx.lineTo(e.x+dx*reach-dy*20,e.y+dy*reach+dx*20);ctx.lineTo(e.x+dx*reach+dy*20,e.y+dy*reach-dx*20);ctx.lineTo(e.x+dy*20,e.y-dx*20);ctx.closePath();ctx.fill();
   ctx.strokeStyle=locked?'#ff995f':'#eebd6e80';ctx.lineWidth=1.5;ctx.setLineDash([9,8]);ctx.beginPath();ctx.moveTo(e.x,e.y);ctx.lineTo(e.x+dx*reach,e.y+dy*reach);ctx.stroke();ctx.setLineDash([]);
  }
 }
 ctx.restore();
}
function cable(ctx:CanvasRenderingContext2D,x:number,y:number,ex:number,ey:number,retracting:boolean){
 const dx=ex-x,dy=ey-y,sag=Math.min(16,Math.hypot(dx,dy)*(retracting?.015:.06));
 for(const [width,color] of [[7,'#101a1ddd'],[4,'#7e9597'],[1,'#e8d9a5']] as const){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();for(let i=0;i<=14;i++){const u=i/14,px=x+dx*u,py=y+dy*u+Math.sin(u*Math.PI)*sag;i?ctx.lineTo(px,py):ctx.moveTo(px,py)}ctx.stroke()}
}
function claw(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,e:Enemy,x:number,y:number){
 const direction=e.brute!.direction,view=bruteView(direction),url=BRUTE_ATLAS.claws?.[view.source],image=url?imgs['brute-'+url.split('/').at(-1)!.replace('.webp','')]:undefined;if(!image)return;
 ctx.save();ctx.translate(x,y);ctx.rotate(e.brute!.angle-DIRECTION_ANGLES[direction]);if(view.mirror)ctx.scale(-1,1);ctx.drawImage(image,-36,-36,72,72);ctx.restore();
}
export function drawBruteEffects(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,w:World){
 const t=timeOf(w),reduced=!!w.weather?.reducedMotion;ctx.save();
 for(const e of w.enemies){const b=e.brute;if(e.hp<=0||e.kind!=='iron-brute'||!b)continue;
  // Overlay effects render above scenery. Keep a wounded resident's health
  // bar behind the opaque workshop roof when the survivor is outside.
  if(e.depot==='yardkeeper'&&w.scene?.id!==RESTORATION_HALL_ID&&!inDepotWorkshop(w.player))continue;
  ctx.save();
  if(e.depot!=='yardkeeper')ctx.globalAlpha*=clamp((t-(e.spawnedAt??-1))/.28);
  const frame=bruteFrame(e,t),lift=bruteLift(e,t,reduced),view=bruteView(b.direction),hand=bruteHand(e,frame),offset=bruteBodyOffset(e,t,reduced);
  const keeper=e.depot==='yardkeeper'&&imgs.depotYardkeeper;
  const pose=canPose(ctx,reduced,e.flashUntil>t)?brutePose(e,t,frame):undefined;
  if(keeper)drawYardkeeperEffects(ctx,e,t,reduced);
  if(b.hook&&['hook-out','hook-return','pull'].includes(b.phase)){
   const end=b.phase==='pull'?{x:w.player.x,y:w.player.y-BRUTE.hookHeight-(w.bruteGrab?.lift??0)}: {x:b.hook.head.x,y:b.hook.head.y-BRUTE.hookHeight};
   cable(ctx,hand.x,hand.y,end.x,end.y,b.phase!=='hook-out');
   if(b.phase==='hook-out'&&!reduced){
    // Ignition stays at the exposed socket. The wind streaks trail the claw,
    // not the cable's moving midpoint, and disappear as soon as it retracts.
    filings(ctx,hand.x,hand.y,b.angle,e.id,(t-b.since)/.18,35);
    const reach=Math.min(58,Math.hypot(end.x-hand.x,end.y-hand.y)-25);
    if(reach>0){
     ctx.save();ctx.translate(end.x,end.y);ctx.rotate(b.angle);
     ctx.strokeStyle='#ffdc9ea6';ctx.lineWidth=1.8;ctx.beginPath();
     ctx.moveTo(-17,-18);ctx.lineTo(-17-reach,-14);
     ctx.moveTo(-17,19);ctx.lineTo(-17-reach*.73,16);
     ctx.stroke();ctx.restore();
    }
   }
   claw(ctx,imgs,e,end.x,end.y);
  }
  if(b.phase==='hook-windup'){
   const progress=clamp((t-b.since)/BRUTE.hookWindup),r=12+progress*13,halo=ctx.createRadialGradient(hand.x,hand.y,0,hand.x,hand.y,r*1.7);halo.addColorStop(0,'#ffe7aa90');halo.addColorStop(.35,'#ff862c60');halo.addColorStop(1,'#ff502000');ctx.fillStyle=halo;circle(ctx,hand.x,hand.y,r*1.7);ctx.fill();
   ctx.strokeStyle='#ffc477';ctx.lineWidth=1.6;ctx.beginPath();for(let i=0;i<3;i++){const a=i*TAU/3+.4,near=r*.75,far=near+(1-progress)*18+4;ctx.moveTo(hand.x+Math.cos(a)*near,hand.y+Math.sin(a)*near);ctx.lineTo(hand.x+Math.cos(a)*far,hand.y+Math.sin(a)*far)}ctx.stroke();
  }
  if(['jump-windup','melee-windup'].includes(b.phase)&&!(e.depot==='yardkeeper'&&imgs.depotYardkeeper)){
   const windup=e.depot==='yardkeeper'?YARDKEEPER_PRESS.windup:b.phase==='jump-windup'?BRUTE.windup:BRUTE.meleeWindup;
   const progress=clamp((t-b.since)/windup),[hx,hy]=BRUTE_ATLAS.hands[view.source]?.[frame]??[280,230];
   const socket=onPose(pose,hx,hy);
   const x=hand.x+offset.x+(socket.x-hx)*k*(view.mirror?-1:1),y=hand.y+offset.y+(socket.y-hy)*k;
   ctx.save();ctx.globalAlpha*=.35+progress*.65;
   ctx.strokeStyle='#ffc486';ctx.lineWidth=2;ctx.beginPath();
   for(let i=-1;i<=1;i++){ctx.moveTo(x+i*9,y+5);ctx.lineTo(x+i*12,y-5-progress*12)}
   ctx.stroke();ctx.restore();
  }
  for(const [ex,ey,radius] of keeper?[]:bruteEyes(b.direction,frame)){
   const p=onPose(pose,ex,ey);
   const x=e.x+(p.x-192)*k*(view.mirror?-1:1)+offset.x,y=e.y+(p.y-330)*k-lift+offset.y,r=radius*k;
   // A carried character can obscure the recessed visor. Its light must stay
   // behind the character's head rather than painting red spots onto their hair.
   if(w.bruteGrab?.enemyId===e.id&&bruteCarrying(b)&&!b.direction.startsWith('up')){const held=bruteHeldPose(w,e);if(Math.abs(x-held.x)<34&&y>held.y-119&&y<held.y-62)continue}
   const halo=ctx.createRadialGradient(x,y,0,x,y,r*3);halo.addColorStop(0,'#ff3824ae');halo.addColorStop(1,'#ff241900');ctx.fillStyle=halo;circle(ctx,x,y,r*3);ctx.fill();ctx.fillStyle=b.phase==='crush'?'#fff0b2':'#ff7c5c';circle(ctx,x,y,r*.68);ctx.fill();
  }
  if(e.depot==='yardkeeper'||e.hp<e.maxHp||b.phase!=='stalk'){
   const hp=clamp(e.hp/e.maxHp),lag=e.motion?clamp((e.motion.healthFrom+(e.hp-e.motion.healthFrom)*clamp((t-e.motion.hitAt-.1)/.5))/e.maxHp):hp,x=e.x-49,y=combatBarY(w,e.x,e.y-(e.depot==='yardkeeper'?(imgs.depotYardkeeper?346:237):245)-lift,49);ctx.fillStyle='#122226ee';ctx.fillRect(x,y,98,9);ctx.fillStyle='#ffd299';ctx.fillRect(x+2,y+2,94*Math.max(hp,lag),5);ctx.fillStyle='#d95d3e';ctx.fillRect(x+2,y+2,94*hp,5);
   if(e.depot==='yardkeeper'){
    ctx.save();ctx.font="800 13px 'Barlow Condensed'";ctx.textAlign='center';ctx.strokeStyle='#192322';ctx.lineWidth=3;ctx.fillStyle='#edd5a0';
    ctx.strokeText('YARDKEEPER',e.x,y-5);ctx.fillText('YARDKEEPER',e.x,y-5);ctx.restore();
   }
  }
  ctx.restore();
 }
 const owner=bruteCaptor(w);if(owner&&brutePlayerCarried(w)){
  const pose=bruteHeldPose(w,owner),x=pose.x,y=pose.y-145;ctx.font="900 12px 'Barlow Condensed'";ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='#111e21';ctx.fillStyle='#ffe5b2';ctx.strokeText('BREAK FREE',x,y);ctx.fillText('BREAK FREE',x,y);
  for(let i=0;i<BRUTE.escapeTaps;i++){ctx.fillStyle=i<(w.bruteGrab?.escape??0)?'#a9edc1':'#6d4131';ctx.fillRect(x-26+i*14,y+5,10,4)}
 }
 for(const fx of w.effects){
  const age=t-fx.born,angle=fx.angle??0;
  if(age<0||age>.42)continue;
  if(fx.type==='brute-slam'&&!fx.heavy){
   // The press effect is emitted 85 units in front of the boss; recover the
   // fixed strike origin so debris starts at the painted shoe on each view.
   if(fx.radius===74&&imgs.depotYardkeeper){
    drawPressContact(ctx,fx.x-Math.cos(angle)*85,fx.y-Math.sin(angle)*85,fx.direction??'down',angle,fx.id,age,reduced);
   }else if(fx.amount)filings(ctx,fx.x,fx.y-64,angle,fx.id,age/.28,48,reduced);
   else if(!reduced)scuff(ctx,fx.x,fx.y,angle,age/.32,35);
  }else if(fx.type==='brute-crush'||fx.type==='brute-catch'){
   const catchClaw=fx.type==='brute-catch';
   filings(ctx,fx.x,fx.y-(catchClaw?65:0),angle,fx.id,age/.35,catchClaw?39:64,reduced);
  }else if(fx.type==='brute-step'&&!reduced){
   const dx=Math.cos(angle),dy=Math.sin(angle);
   scuff(ctx,fx.x+dx*19,fx.y+dy*14,angle+Math.PI,age/.28,28);
  }
 }
 ctx.restore();
}
