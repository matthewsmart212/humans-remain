import {combatBarY} from './combat-cover';
import {timeOf,type World,type Direction,type Enemy} from './survival-engine';
import type {CampLight} from './lighting-model';
import {BOMBER_ATTACK,bomberPulsePhase,bomberWarningRadius,bomberProgress} from './bomber-model';
import {drawActorGroundShadow} from './actor-ground-shadow';
import {crawlPose,drawBomberGait,placeCrawlerShell,type CrawlPose} from './crawler-gait';
import {crawlerImpact,crawlerWreck} from './crawler-impact';
import {BOMBER_DISPLAY as SIZE,BOMBER_CELL,BOMBER_ANCHOR,BOMBER_EXPLOSION,bomberView,bomberFrame,bomberBeacon,bomberEyes,bomberWarningAnchor,BOMBER_BEACON_PATCH,bomberNeedsBeacon} from './bomber-sprites';

const TAU=Math.PI*2,clamp=(n:number)=>Math.max(0,Math.min(1,n));
// A closed oval with equal axes remains a complete circle on every Skia backend.
function circle(ctx:CanvasRenderingContext2D,x:number,y:number,r:number){
 ctx.beginPath();ctx.ellipse(x,y,r,r,0,0,TAU);ctx.closePath();
}
// Sprite and lights share the same hit impulse and planted fuse clock.
// The warning circle is independent of this small mechanical compression.
function placeBomber(ctx:CanvasRenderingContext2D,e:Enemy,t:number,reduced:boolean,direction:Direction,frame:number){
 ctx.translate(e.x,e.y);crawlerImpact(ctx,e,t,reduced);
 if(bomberView(direction).mirror)ctx.scale(-1,1);
 if(frame<4)return crawlPose('scrap-bomber',e.moving?e.walkDistance??0:undefined,t,e.id,reduced);
 if(!reduced&&e.bomber){
  const age=t-e.bomber.armedAt,pulse=Math.sin(TAU*bomberPulsePhase(age));
  ctx.translate(0,-8);ctx.rotate(pulse*(.011+.009*bomberProgress(age)));ctx.translate(0,8);
 }
}
function rockShell(ctx:CanvasRenderingContext2D,pose:CrawlPose){
 const k=SIZE/BOMBER_CELL;
 ctx.scale(k,k);ctx.translate(-BOMBER_ANCHOR[0],-BOMBER_ANCHOR[1]);placeCrawlerShell(ctx,pose);
 ctx.translate(BOMBER_ANCHOR[0],BOMBER_ANCHOR[1]);ctx.scale(1/k,1/k);
}
function sprite(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,direction:Direction,frame:number,pose?:CrawlPose){
 const im=imgs[bomberView(direction).key];if(!im)return;
 const k=SIZE/BOMBER_CELL;
 if(pose){
  ctx.save();ctx.scale(k,k);ctx.translate(-BOMBER_ANCHOR[0],-BOMBER_ANCHOR[1]);
  drawBomberGait(ctx,im,direction,pose);ctx.restore();
 }else ctx.drawImage(im,frame%4*BOMBER_CELL,Math.floor(frame/4)*BOMBER_CELL,BOMBER_CELL,BOMBER_CELL,-BOMBER_ANCHOR[0]*k,-BOMBER_ANCHOR[1]*k,SIZE,SIZE);
 if(bomberNeedsBeacon(direction,frame)){
  const lamp=imgs[BOMBER_BEACON_PATCH.imageKey];
  if(lamp){
   const [bx,by]=bomberBeacon(direction,frame),patch=BOMBER_BEACON_PATCH,[cx,cy,cw,ch]=patch.crop;
   ctx.save();if(pose)rockShell(ctx,pose);ctx.translate((bx-BOMBER_ANCHOR[0])*k,(by-BOMBER_ANCHOR[1])*k);ctx.scale(k,k);
   ctx.beginPath();patch.outline.forEach(([x,y],i)=>i?ctx.lineTo(x-patch.anchor[0],y-patch.anchor[1]):ctx.moveTo(x-patch.anchor[0],y-patch.anchor[1]));ctx.closePath();ctx.clip();
   ctx.drawImage(lamp,cx,cy,cw,ch,cx-patch.anchor[0],cy-patch.anchor[1],cw,ch);ctx.restore();
  }
 }
}
export function bomberWarningCentre(e:Enemy){
 const direction=e.motion?.direction??'down',view=bomberView(direction),[x,y]=bomberWarningAnchor(direction),k=SIZE/BOMBER_CELL;
 return {x:e.x+(x-BOMBER_ANCHOR[0])*k*(view.mirror?-1:1),y:e.y+(y-BOMBER_ANCHOR[1])*k};
}
export function drawBomberGround(ctx:CanvasRenderingContext2D,w:World){
 const t=timeOf(w);ctx.save();ctx.setLineDash([]);
 for(const e of w.enemies){if(e.kind!=='scrap-bomber'||!e.bomber||e.hp<=0)continue;
  const age=t-e.bomber.armedAt,progress=bomberProgress(age),breath=bomberWarningRadius(age,!!w.weather?.reducedMotion);
  if(breath<.5)continue;
  const centre=bomberWarningCentre(e),x=centre.x,y=centre.y,glow=32+8*progress;
  // Broad, feathered crimson light spreads inward, deepening toward the rim.
  ctx.globalAlpha=.8+.2*progress;
  const inner=ctx.createRadialGradient(x,y,0,x,y,breath+glow*.55);
  for(const [at,colour] of [[0,'#3c03090a'],[.3,'#50050e1c'],[.6,'#69080c4d'],[.78,'#710a0866'],[.9,'#8b110c24'],[1,'#8b110c00']] as const)inner.addColorStop(at,colour);
  ctx.fillStyle=inner;circle(ctx,x,y,breath+glow*.55);ctx.fill();
  // A smooth annular gradient gives a neon halo without hard concentric bands.
  // Keep the centre translucent so the robot remains readable.
  const halo=ctx.createRadialGradient(x,y,Math.max(0,breath-glow),x,y,breath+glow);
  for(const [at,colour] of [[0,'#ff200000'],[.2,'#ff24000a'],[.38,'#ff2e0059'],[.5,'#ff4b16c9'],[.62,'#ff2e0059'],[.8,'#ff24000a'],[1,'#ff200000']] as const)halo.addColorStop(at,colour);
  ctx.fillStyle=halo;circle(ctx,x,y,breath+glow);ctx.fill();
  for(const [width,colour] of [[5,'#ff3914'],[2.8,'#ff8b24'],[1,'#ffe2a0']] as const){
   ctx.strokeStyle=colour;ctx.lineWidth=width;circle(ctx,x,y,breath);ctx.stroke();
  }

 }
 // The expanding blast wave expires with the existing effect queue.
 for(const e of w.effects){const age=t-e.born;if(e.type!=='bomber-blast'||age<0||age>1.15)continue;
  if(age<.32){ctx.globalAlpha=(1-age/.32)*.5;ctx.strokeStyle='#ff6150';ctx.lineWidth=4*(1-age/.32);circle(ctx,e.x,e.y,BOMBER_ATTACK.radius*clamp(age/.21));ctx.stroke()}
 }
 ctx.restore();
}
const blastDurations=[.045,.065,.11,.12,.16,.18,.18,.20];
export function bomberBlastFrame(age:number){let elapsed=0;for(let i=0;i<blastDurations.length;i++){elapsed+=blastDurations[i];if(age<elapsed)return i}return -1}
/** Small moving lights use uniforms, leaving the cached camp lightmap intact. */
export function bomberLights(w:World):CampLight[]{
 return w.enemies.filter(e=>e.kind==='scrap-bomber'&&e.hp>0&&e.bomber&&!e.bomber.detonated).slice(0,BOMBER_ATTACK.maxArming).map(e=>({
  ...bomberWarningCentre(e),radius:110,strength:.42,
 }));
}
/** Emissive details are composited after darkness and atmospheric washes. */
export function drawBomberEmissives(ctx:CanvasRenderingContext2D,w:World){
 const t=timeOf(w),k=SIZE/BOMBER_CELL,reduced=!!w.weather?.reducedMotion;
 for(const e of w.enemies){
  if(e.kind!=='scrap-bomber'||e.hp<=0||e.bomber?.detonated)continue;
  const direction=e.motion?.direction??'down',frame=bomberFrame(e,t);
  const armed=!!e.bomber,pulse=armed&&!w.weather?.reducedMotion ? .5+.5*Math.cos(bomberPulsePhase(t-e.bomber!.armedAt)*TAU) : .65;
  ctx.save();const pose=placeBomber(ctx,e,t,reduced,direction,frame);
  if(pose)rockShell(ctx,pose);
  ctx.globalAlpha=clamp((t-(e.spawnedAt??-1))/.2);ctx.filter='none';
  for(const [ex,ey,radius] of bomberEyes(direction,frame)){
   const x=(ex-BOMBER_ANCHOR[0])*k,y=(ey-BOMBER_ANCHOR[1])*k,r=radius*k;
   ctx.save();ctx.translate(x,y);ctx.scale(r*2.8,r*2.8);
   ctx.save();ctx.globalAlpha*=armed?.55+.3*pulse:.55;
   const halo=ctx.createRadialGradient(0,0,0,0,0,1);halo.addColorStop(0,armed?'#ff161e':'#ff9e18');halo.addColorStop(1,armed?'#ff102000':'#ff9e1800');ctx.fillStyle=halo;ctx.fillRect(-1,-1,2,2);
   ctx.restore();
   ctx.scale(1/2.8,1/2.8);
   const lens=ctx.createRadialGradient(0,0,0,0,0,1);lens.addColorStop(0,armed?'#fff0e8':'#fff3bb');lens.addColorStop(.24,armed?'#ff9a88':'#ffe36b');lens.addColorStop(.58,armed?'#ff2828':'#ffae22');lens.addColorStop(1,armed?'#a10d20':'#c25e0d');ctx.fillStyle=lens;ctx.beginPath();ctx.ellipse(0,0,1,1,0,0,TAU);ctx.fill();
   ctx.restore();
  }
  const [bx,by]=bomberBeacon(direction,frame),x=(bx-BOMBER_ANCHOR[0])*k,y=(by-BOMBER_ANCHOR[1])*k;
  ctx.save();ctx.translate(x,y);ctx.scale(17,17);ctx.globalAlpha*=.5+.25*pulse;
  const glow=ctx.createRadialGradient(0,0,0,0,0,1);glow.addColorStop(0,'#ff1e28');glow.addColorStop(1,'#ff3b1700');ctx.fillStyle=glow;ctx.fillRect(-1,-1,2,2);ctx.restore();
  ctx.fillStyle='#ff4030';circle(ctx,x,y,3.2);ctx.fill();ctx.fillStyle='#ffe2a0';circle(ctx,x,y,1.3);ctx.fill();
  if(armed&&!reduced){
   // Follow the accelerating audio cue, including its fractional cycles.
   const phase=bomberPulsePhase(t-e.bomber!.armedAt),rise=phase%1;
   ctx.save();ctx.translate(x,y);ctx.rotate(phase*Math.PI);
   ctx.globalAlpha*=.45+.55*pulse;ctx.fillStyle='#ffedbf';
   ctx.beginPath();ctx.ellipse(4,0,1.4,.82,0,0,TAU);ctx.fill();ctx.restore();
   ctx.save();ctx.globalAlpha*=1-rise;ctx.strokeStyle='#ffb350';ctx.lineWidth=1.15;
   ctx.beginPath();
   for(let i=-1;i<=1;i+=2){
    const px=x+(5+rise*10)*i,py=y-rise*11;
    ctx.moveTo(px,py);ctx.lineTo(px+i*3,py-2);
   }
   ctx.stroke();ctx.restore();
  }
  ctx.restore();
 }
 // Keep the brief flash over the atmosphere without whitening the painted smoke.
 for(const e of w.effects){
  const age=t-e.born;if(e.type!=='bomber-blast'||age<0||age>=.31||reduced)continue;
  const life=1-age/.31,r=42+age*320;
  ctx.save();ctx.translate(e.x,e.y-38-age*135);ctx.scale(r,r);ctx.globalAlpha*=life;
  const light=ctx.createRadialGradient(0,0,0,0,0,1);
  light.addColorStop(0,'#fff0ada0');light.addColorStop(.4,'#ff6d1935');light.addColorStop(1,'#ff401300');
  ctx.fillStyle=light;ctx.fillRect(-1,-1,2,2);ctx.restore();
 }
}
// Isolated, painted metal chips from the existing blast page. All have a
// transparent border, so they can tumble independently of the smoke plume.
const chips=[
 [1098,139,38,46],[1623,155,50,52],[291,698,31,30],[331,735,44,56],
 [776,748,29,31],[99,771,41,41],[803,785,30,30],[646,811,39,51],
] as const;
function blastChips(ctx:CanvasRenderingContext2D,image:HTMLImageElement,id:number,age:number){
 if(age>.79)return;
 for(let i=0;i<chips.length;i++){
  const [sx,sy,w,h]=chips[i],a=i*TAU/chips.length+id*.9;
  const life=.49+(i%4)*.093,progress=age/life;if(progress>=1)continue;
  const travel=(98+26*(i%3))*progress*(1.6-.6*progress);
  const height=36*(1-progress)+4*progress*(1-progress)*(60+23*(i%4));
  const px=Math.cos(a)*travel,py=Math.sin(a)*travel*.54-height;
  const scale=.3+.06*(i%3);
  ctx.save();ctx.globalAlpha*=clamp((1-progress)*4);ctx.translate(px,py);
  ctx.rotate(a+age*(i%2?9:-13));ctx.scale(scale,scale);
  ctx.drawImage(image,sx,sy,w,h,-w/2,-h/2,w,h);ctx.restore();
 }
}
export function bomberDrawables(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,w:World){
 const t=timeOf(w),reduced=!!w.weather?.reducedMotion,out:{y:number;draw:()=>void}[]=[];
 for(const e of w.enemies){if(e.kind!=='scrap-bomber'||e.hp<=0)continue;
  out.push({y:e.y,draw:()=>{
   const direction=e.motion?.direction??'down',frame=bomberFrame(e,t),m=e.motion;
   ctx.save();ctx.globalAlpha*=clamp((t-(e.spawnedAt??-1))/.2);
   drawActorGroundShadow(ctx,e.x,e.y-5,40,10);
   const pose=placeBomber(ctx,e,t,reduced,direction,frame);
   if(e.flashUntil>t)ctx.filter='brightness(2)';
   sprite(ctx,imgs,direction,frame,pose);
   ctx.restore();
   if(e.hp<e.maxHp||e.bomber){
    const hp=clamp(e.hp/e.maxHp),lag=m?clamp((m.healthFrom+(e.hp-m.healthFrom)*clamp((t-m.hitAt-.1)/.45))/e.maxHp):hp;
    const barY=combatBarY(w,e.x,e.y-111,31);
    ctx.save();ctx.fillStyle='#0e2228eb';ctx.fillRect(e.x-31,barY,62,7);ctx.fillStyle='#fce2ad';ctx.fillRect(e.x-29,barY+2,58*Math.max(hp,lag),3);ctx.fillStyle='#df7854';ctx.fillRect(e.x-29,barY+2,58*hp,3);ctx.restore();
   }
  }});
 }
 for(const e of w.effects){const age=t-e.born;
  if(e.type==='kill'&&e.enemyKind==='scrap-bomber'&&age>=0&&age<1.1)out.push({y:e.y,draw:()=>{
   const direction=e.direction??'down';
   ctx.save();ctx.translate(e.x,e.y);
   crawlerWreck(ctx,age,true,e.angle??0,reduced,frame=>{
    if(bomberView(direction).mirror)ctx.scale(-1,1);
    // The diagonal wreck's last cell faces the camera. Roll onto the rear
    // plate instead so the striped power unit stays on the same side.
    const facing=frame===11&&direction.startsWith('up-')?'up':direction;
    sprite(ctx,imgs,facing,frame);
    const [bx,by]=bomberBeacon(facing,frame),k=SIZE/BOMBER_CELL;
    const x=(bx-BOMBER_ANCHOR[0])*k,y=(by-BOMBER_ANCHOR[1])*k;
    ctx.fillStyle='#212a2ce0';circle(ctx,x,y,5);ctx.fill();
    ctx.fillStyle='#928775';circle(ctx,x-1.3,y-1.6,.95);ctx.fill();
   });
   ctx.restore();
  }});
  if(e.type!=='bomber-blast'||age<0||age>1.06)continue;
  out.push({y:e.y+.5,draw:()=>{
   const frame=bomberBlastFrame(age);if(frame<0)return;
   ctx.save();const im=imgs[BOMBER_EXPLOSION.key],cell=BOMBER_EXPLOSION.cell,size=310,k=size/cell;
   ctx.globalAlpha=age<.82?1:clamp((1.06-age)/.24);
   if(im)ctx.drawImage(im,frame%BOMBER_EXPLOSION.columns*cell,Math.floor(frame/BOMBER_EXPLOSION.columns)*cell,cell,cell,e.x-BOMBER_EXPLOSION.anchor[0]*k,e.y-BOMBER_EXPLOSION.anchor[1]*k,size,size);
   else{ctx.fillStyle='#e9913c';ctx.beginPath();ctx.arc(e.x,e.y-20,Math.max(1,70*(1-age/1.06)),0,TAU);ctx.fill()}
   if(im&&!reduced){ctx.translate(e.x,e.y);blastChips(ctx,im,e.id,age)}
   ctx.restore();
  }});
 }
 return out;
}
