import {drawActorGroundShadow} from './actor-ground-shadow';
import {filings,scuff} from './mechanical-effects';
import {canPose,drawPose,ease,onPose,type Pose} from './mechanical-pose';
import type {Direction,Enemy} from './survival-engine';
import {WALKER_ANCHOR,WALKER_CELL,WALKER_DISPLAY,walkerEyes,walkerView,type WalkerPose} from './walker-sprites';
import {drawResidentFrame,residentWalker} from './yard-resident-sheets';

const turn=Math.PI*2,clamp=(n:number)=>Math.max(0,Math.min(1,n));
type Images=Record<string,HTMLImageElement>;

/** The timing of the two sole contacts differs between the five authored walks.
 * Lift is measured in source pixels, every eighth of the 32-frame loop.
 * Correct just the lower legs. The arm and visor tracks are already registered. */
const soles:Record<string,{landing:number;gap:number[]}>={
 down:{landing:9,gap:[3,5,0,1,3,5,0,2]},
 'down-left':{landing:10,gap:[6,11,13,12,8,7,1,3]},
 right:{landing:0,gap:[0,0,0,0,0,1,1,0]},
 'up-right':{landing:9,gap:[5,6,8,6,5,2,0,1]},
 up:{landing:14,gap:[2,4,5,3,2,3,5,5]},
};
const footwork=(pose:{key:string})=>soles[pose.key.slice('walker4-walk-'.length)];

export function walkerWalkJoints(key:string,frame:number):Pose{
  const {gap,landing}=footwork({key}),i=frame>>2;
  const drop=gap[i]+(gap[(i+1)%8]-gap[i])*(frame%4)/4;
  const beat=(frame-landing)*turn/32;
  const side=key.endsWith('-right')&&!key.endsWith('up-right');
  const travel=side?Math.cos(beat)*7:0;
  return (x,y)=>{
   const boot=ease((y-151)/48);
   return {x:x+travel*boot,y:y+drop*boot};
  };
 }

export function walkerJoints(ctx:CanvasRenderingContext2D,pose:WalkerPose,e:Enemy,t:number,reduced:boolean):Pose|undefined{
 if(!canPose(ctx,reduced,e.flashUntil>t)||pose.mode==='attack')return;
 if(pose.mode==='walk')return walkerWalkJoints(pose.key,pose.frame);
 if(pose.frame===0){
  // Planted feet, independently suspended gauntlets and a short look across
  // the visor. The hard upper shell moves as a unit above the neck joint.
  const clock=t+e.id*.719,breath=Math.sin(clock*3.65),look=Math.sin(clock*1.51);
  const weight=breath*2.9,scan=look*look*look*4.6,arm=Math.sin(clock*3.65-.72)*4;
  return (x,y)=>{
   const swing=ease((Math.abs(x-192)-45)/44)*ease((y-146)/60);
   const shell=1-ease((y-180)/74),upper=1-ease((y-237)/62);
   return {x:x+scan*shell+Math.sign(x-192)*arm*swing,y:y+weight*upper+arm*swing+(x-192)*scan*.005*shell};
  };
 }
 if(pose.frame===8||pose.frame===9){
  const p=clamp((t-(e.motion?.hitAt??t))/.26),kick=Math.sin(turn*p)*(1-p);
  return (x,y)=>{
   const head=1-ease((y-160)/121);
   return {x:x+(x-192)*.058*head*kick,y:y-8*head*kick+Math.abs(x-192)*.075*kick};
  };
 }
}

export function drawWalker(ctx:CanvasRenderingContext2D,imgs:Images,pose:WalkerPose,e:Enemy,t:number,reduced:boolean,mask=false){
 const sheet=imgs[pose.key];
 const fallback=!sheet&&e.yardPatrol&&imgs[residentWalker.key];
 if(!sheet&&!fallback)return;
 if(!mask)drawActorGroundShadow(ctx,0,-2,52,10);
 if(!mask&&!reduced&&pose.mode==='walk'){
  const {landing}=footwork(pose);
  const step=((e.walkDistance??0)/3+32-landing)%32,progress=(step%16)/10;
  if(progress<1){
   const a=e.motion?.angle??0,side=step<16?1:-1,drift=14-progress*30;
   scuff(ctx,Math.cos(a)*drift-Math.sin(a)*side*21,-2+Math.sin(a)*drift*.5+Math.cos(a)*side*9,a+Math.PI,progress,18);
  }
 }
 const joint=walkerJoints(ctx,pose,e,t,reduced);
 const k=WALKER_DISPLAY/pose.cell;
 ctx.save();ctx.scale(pose.mirror?-k:k,k);ctx.translate(-pose.anchor[0],-pose.anchor[1]);
 if(fallback)drawResidentFrame(ctx,fallback,residentWalker.cell,e.motion?.direction??(e.faceRight?'down-right':'down-left'),pose.frame,pose.cell);
 else drawPose(ctx,sheet,(pose.frame%pose.cols)*pose.cell,Math.floor(pose.frame/pose.cols)*pose.cell,pose.cell,joint);
 ctx.restore();
}

export function drawFallenWalker(ctx:CanvasRenderingContext2D,imgs:Images,direction:Direction,age:number,id:number,angle:number,reduced:boolean){
 const view=walkerView(direction),sheet=imgs[view.key];if(!sheet)return;
 const k=WALKER_DISPLAY/WALKER_CELL;
 // Fold first at the knees, then let the helmet and loose arm hit the floor.
 // The two painted keys meet halfway through the drop, with a short rebound.
 const contact=.24,frame=age<.16?10:11;
 const bend=frame===10?ease(age/.16):1-ease((age-.16)/.08);
 const rebound=age>=contact?Math.sin(Math.PI*clamp((age-contact)/.11)):0;
 const mirror=view.mirror?-1:1;
 const joint:Pose|undefined=canPose(ctx,reduced)?(x,y)=>{
  const top=1-ease((y-176)/136),arm=ease((Math.abs(x-192)-55)/45);
  const fall=frame===10?32:-20;
  return {x:x+top*mirror*Math.cos(angle)*bend*13,y:y+top*(fall*bend-(6+arm*9)*rebound)};
 }:undefined;
 drawActorGroundShadow(ctx,0,-3,65,12);
 if(!reduced&&age>=contact)scuff(ctx,mirror*24,-4,angle,(age-contact)/.42,56);
 ctx.save();ctx.scale(k*mirror,k);ctx.translate(-WALKER_ANCHOR[0],-WALKER_ANCHOR[1]);
 drawPose(ctx,sheet,(frame%4)*WALKER_CELL,2*WALKER_CELL,WALKER_CELL,joint);
 for(const [x,y,r] of walkerEyes(direction,frame)){
  const p=onPose(joint,x,y,WALKER_CELL);
  ctx.fillStyle=age<.075?'#813029':'#151617';ctx.beginPath();ctx.ellipse(p.x,p.y,r*1.38,r*1.24,0,0,turn);ctx.fill();
 }
 ctx.restore();
 if(!reduced&&age>contact){
  filings(ctx,mirror*28,-18,angle,id,(age-contact)/.32,39);
  // A final curl of steam vents from the broken coupling.
  for(let i=0;i<4;i++){
   const u=(age-contact-i*.076)/.61;if(u<=0||u>=1)continue;
   ctx.save();ctx.globalAlpha*=.39*Math.sin(u*Math.PI);
   const x=mirror*(16+u*12+Math.sin(i+u*5)*6),y=-30-u*52;
   ctx.beginPath();ctx.ellipse(x,y,3+u*12,3+u*8,0,0,turn);
   ctx.fillStyle=i%2?'#d1c7b5':'#87817e';ctx.fill();ctx.restore();
  }
 }
}
