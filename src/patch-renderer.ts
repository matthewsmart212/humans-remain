import {PATCH_ROBOT_ANCHOR,PATCH_ROBOT_CELL,patchSilhouette,patchSpriteScale} from './patch-art';
import {drawActorGroundShadow} from './actor-ground-shadow';
import {drawPatchBubble} from './patch-speech-bubble';
import {patchChat} from './patch-chat';
import {publishPatchChatActors} from './patch-chat-bounds';
import {patchRestPose,patchSpriteFrame,type PatchSpriteFrame} from './patch-animation';
import {canPose,drawPose,onPose,type Pose} from './mechanical-pose';
import {filings} from './mechanical-effects';
import {patchLandmarks,patchRescueSite} from './patch-placement';
import {patchScenerySprites} from './patch-scenery';
import {ASSET_BY_ID} from './world-assets';
import {placementArtPoint} from './world-layout';
import {patchBeacon,patchRepairProgress,patchSpeech} from './patch-quest';
import {lineClear,timeOf,type Vec,type World} from './survival-engine';
import type {PresentedWorld} from './player-presentation';
import type {FoliageViewport} from './foliage-renderer';

const TAU=Math.PI*2;

function pose(w:PresentedWorld,view?:FoliageViewport,editor=false,margin=0){
 if(w.scene||!w.layout||!w.progression&&!editor)return null;
 const q=w.patchQuest,site=patchRescueSite(w.layout);
 if(!q?.servoInstalled&&!site)return null;
 const position=q?.servoInstalled?(w.presentedPatch??q.position):site!.robot;
 const scale=patchSpriteScale(w.survivorRole);
 const halfWidth=PATCH_ROBOT_CELL*scale/2+24,above=PATCH_ROBOT_ANCHOR[1]*scale+32,below=(PATCH_ROBOT_CELL-PATCH_ROBOT_ANCHOR[1])*scale+8;
 if(view&&(position.x<view.x-halfWidth-margin||position.x>view.x+view.width+halfWidth+margin||position.y<view.y-below-margin||position.y>view.y+view.height+above+margin))return null;
 const damaged=!q?.servoInstalled;
 return{...position,scale,damaged,direction:damaged?'down-right' as const:q!.direction,moving:!!q?.moving&&!damaged,
  running:!!(w.presentedPatch?w.presentedPatch.running:q?.running),walkDistance:w.presentedPatch?.walkDistance??q?.gaitDistance??q?.walkDistance??0};
}
function visibleFrame(p:NonNullable<ReturnType<typeof pose>>,imgs?:Readonly<Record<string,unknown>>){
 const mode=p.damaged?'damaged':p.moving?(p.running?'run':'walk'):'idle';
 const preferred=patchSpriteFrame(mode,p.direction,p.walkDistance);
 if(!imgs||imgs[preferred.image])return preferred;
 // In-flight textures can arrive in either order. The other stride keeps
 // the same foot phase and the lighting uses that exact fallback frame.
 if(p.moving&&imgs.patchWalk)return patchSpriteFrame('walk',p.direction,p.walkDistance);
 if(p.moving&&imgs.patchRun)return patchSpriteFrame('run',p.direction,p.walkDistance);
 if(imgs.patchRobot)return patchSpriteFrame('idle',p.direction);
 if(!p.damaged&&imgs.patchWalk)return patchSpriteFrame('walk',p.direction);
}
function rest(w:World,frame:PatchSpriteFrame,moving:boolean){
 if(!moving&&!w.weather?.reducedMotion)return patchRestPose(frame,timeOf(w),!!patchSpeech(w),patchRepairProgress(w));
}
/** The nighttime spill and hot lamp follow the painted mount, including the helmet tilt. */
function emitter(position:Vec&{scale:number},frame:PatchSpriteFrame,motion?:Pose){
 const lamp=onPose(motion,...frame.lamp,PATCH_ROBOT_CELL);
 return {
  x:position.x+(lamp.x-PATCH_ROBOT_ANCHOR[0])*position.scale,
  y:position.y+(lamp.y-PATCH_ROBOT_ANCHOR[1])*position.scale,
 };
}
/** Tight masonry/metal contacts belong beneath the complete prop painting. */
export function drawPatchGroundContacts(ctx:CanvasRenderingContext2D,w:World,view:FoliageViewport){
 if(w.scene||!w.layout)return;
 for(const p of patchLandmarks(w.layout)){
  if(p.x<view.x-500||p.x>view.x+view.width+500||p.y<view.y-350||p.y>view.y+view.height+350)continue;
  const collision=p.collision??ASSET_BY_ID.get(p.assetId)?.collision;if(!collision)continue;
  ctx.save();ctx.fillStyle='#172119';ctx.strokeStyle='#172119';ctx.lineJoin='round';
  for(const outline of collision.paths){
   if(!outline.closed)continue;ctx.beginPath();
   outline.points.forEach(([u,v],i)=>{const q=placementArtPoint(p,u,v);i?ctx.lineTo(q.x,q.y+2*p.scale):ctx.moveTo(q.x,q.y+2*p.scale)});ctx.closePath();
   ctx.globalAlpha=.15;ctx.fill();ctx.globalAlpha=.10;ctx.lineWidth=8*p.scale;ctx.stroke();
  }
  ctx.restore();
 }
}
/** Ground impressions follow the terrain. Upright props share the actor and building depth sort. */
export function drawPatchScenery(ctx:CanvasRenderingContext2D,image:HTMLImageElement|undefined,w:World,view:FoliageViewport,objects:{y:number;layer?:number;draw:()=>void}[]){
 if(!image||w.scene||!w.layout)return;
 for(const sprite of patchScenerySprites(w,view)){
  const draw=()=>{
   ctx.save();
   ctx.translate(sprite.x,sprite.y);
   if(sprite.angle)ctx.rotate(sprite.angle);
   if(sprite.flipX||sprite.flipY)ctx.scale(sprite.flipX?-1:1,sprite.flipY?-1:1);
   ctx.globalAlpha=sprite.alpha;
   ctx.drawImage(image,...sprite.crop,-sprite.width/2,-sprite.height,sprite.width,sprite.height);
   ctx.restore();
  };
  objects.push({y:sprite.sortY??sprite.y,layer:sprite.ground?-1:0,draw});
 }
}

/** One registered sprite per visible robot, sorted at the same feet as actors. */
export function patchDrawables(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,w:World,view?:FoliageViewport,editor=false){
 const p=pose(w,view,editor);if(!p)return[];
 const frame=visibleFrame(p,imgs);if(!frame)return[];const image=imgs[frame.image];
 const scale=p.scale,visualScale=scale/.3;
 return[{y:p.y,draw:()=>{
  drawActorGroundShadow(ctx,p.x,p.y+visualScale,(p.damaged?22:17)*visualScale,5*visualScale);
  ctx.save();
  // Art contains the leg/arm movement. Keep the registered feet at the actor's
  // actual ground point: no rotating or bobbing a standing sprite to fake it.
  const [left,top,width,height]=frame.destination;
  const x=p.x+(left-PATCH_ROBOT_ANCHOR[0])*scale,y=p.y+(top-PATCH_ROBOT_ANCHOR[1])*scale;
  const motion=editor?undefined:rest(w,frame,p.moving);
  if(motion&&canPose(ctx,false)){
   ctx.translate(x,y);ctx.scale(scale,scale);
   drawPose(ctx,image,frame.source[0],frame.source[1],PATCH_ROBOT_CELL,motion);
  }else ctx.drawImage(image,...frame.source,x,y,width*scale,height*scale);
  ctx.restore();
  const progress=patchRepairProgress(w);
  if(progress>0){
   if(frame.image==='patchDamaged'&&w.patchRepair?.held&&!w.weather?.reducedMotion){
    // Timed to actual repair work, at the open servo in his left boot.
    const beat=progress*8;
    filings(ctx,x+106*scale,y+186*scale,-2.1,Math.floor(beat),(beat%1)*2.6,31*scale);
   }
   const rx=29*visualScale,ry=10*visualScale,cy=p.y+2*visualScale;
   ctx.save();ctx.strokeStyle='#25251fcc';ctx.lineWidth=3*visualScale;ctx.beginPath();ctx.ellipse(p.x,cy,rx,ry,0,0,TAU);ctx.stroke();
   // The native Canvas adapter draws complete ellipses. Explicit arc points
   // keep a partial repair ring identical on Canvas and Skia.
   ctx.strokeStyle='#f0bf70';ctx.beginPath();const segments=Math.max(1,Math.ceil(progress*40));
   for(let i=0;i<=segments;i++){const angle=-Math.PI/2+progress*TAU*i/segments,x=p.x+Math.cos(angle)*rx,y=cy+Math.sin(angle)*ry;i?ctx.lineTo(x,y):ctx.moveTo(x,y)}
   ctx.stroke();ctx.restore();
  }
 }}];
}
/** Small amber emitter and short speech remain legible after night shading.
 * A wall between the player and robot also hides this overlay. */
export function drawPatchFeedback(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,w:World,view:FoliageViewport){
 const p=pose(w,view);if(!p)return;
 const talking=!!patchChat(w);
 if(talking)publishPatchChatActors(w,p,{x:view.x,y:view.y,scale:view.scale||1});
 const frame=visibleFrame(p,imgs);if(!frame)return;
 if(Math.hypot(p.x-w.player.x,p.y-w.player.y)>1000||!lineClear(w.player,p,w))return;
 const pulse=patchBeacon(w),{x:lampX,y:lampY}=emitter(p,frame,canPose(ctx,false)?rest(w,frame,p.moving):undefined);
 if(pulse>0){
  const visualScale=p.scale/.3;
  ctx.save();ctx.globalAlpha=pulse;const radius=14*visualScale;
  const glow=ctx.createRadialGradient(lampX,lampY,0,lampX,lampY,radius);glow.addColorStop(0,'#ffc46980');glow.addColorStop(.3,'#ffbe4e38');glow.addColorStop(1,'#ffb64b00');
  ctx.fillStyle=glow;ctx.beginPath();ctx.arc(lampX,lampY,radius,0,TAU);ctx.fill();
  ctx.fillStyle='#ffe1a4';ctx.beginPath();ctx.arc(lampX,lampY,1.5*visualScale,0,TAU);ctx.fill();ctx.restore();
 }
 if(talking)return;
 const speech=patchSpeech(w);if(!speech)return;
 const scale=view.scale||1;
 // Cancel the world transform for a logical-pixel bubble while the projected
 // lamp, feet and choice tray continue to share the same screen coordinates.
 ctx.save();ctx.translate(view.x,view.y);ctx.scale(1/scale,1/scale);
 const body=patchSilhouette(p.damaged,p.moving&&p.running);
 const feet=(p.y-view.y)*scale,head=feet-body.height*p.scale*scale;
 drawPatchBubble(ctx,speech,{x:(p.x-view.x)*scale,head,feet,halfWidth:body.halfWidth*p.scale*scale},
  view.width*scale,view.height*scale);
 ctx.restore();
}

/** One moving light uniform leaves the cached camp light field intact. */
export function patchNightLight(w:World,view:FoliageViewport,imgs?:Readonly<Record<string,unknown>>){
 const p=pose(w,view,false,264);
 if(!p||Math.hypot(p.x-w.player.x,p.y-w.player.y)>1000||!lineClear(w.player,p,w))return;
 const pulse=patchBeacon(w),talking=!!patchChat(w);
 // In the two-shot the lamp lights the survivor opposite him, even through
 // the long rest between the three signal flashes.
 const radius=(talking?203:p.damaged?125:145)*1.3;
 const frame=visibleFrame(p,imgs);if(!frame)return;
 // Between flashes the lamp still lights his face. The damaged beacon's
 // .10–.95 envelope retains its original ~.76 peak and three-flash timing.
 const signal=(pulse-.10)/.85;
 const strength=talking ? .72+pulse*.18 : .46+.30*signal;
 return {...emitter(p,frame,rest(w,frame,p.moving)),radius,strength};
}
