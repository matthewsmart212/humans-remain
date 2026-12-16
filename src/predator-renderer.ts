import {timeOf,type World} from './survival-engine';
import {predatorAnimalFrame} from './camp-predators';
import {predatorView,predatorScale,PREDATOR_CELL,PREDATOR_ANCHOR} from './predator-art';
import {drawActorGroundShadow} from './actor-ground-shadow';
import {predatorExtraFrame} from './predator-motion';
import {predatorMesh,predatorPose} from './predator-pose';
import {predatorGlint,predatorImpact,predatorSlash,predatorWake} from './predator-effects';
import strides from './predator-strides.json';
import type {FoliageViewport} from './foliage-renderer';

type Context=CanvasRenderingContext2D&{
 drawTexturedMesh?:(image:HTMLImageElement,mesh:ReturnType<typeof predatorMesh>)=>void;
};
export function predatorDrawables(ctx:Context,imgs:Record<string,HTMLImageElement>,w:World,view?:FoliageViewport){
 const out:{y:number;draw:()=>void}[]=[],t=timeOf(w);
 const reduced=!!w.weather?.reducedMotion,wet=(w.weather?.rain??0)>.3;
 const effects=!reduced&&typeof ctx.moveTo==='function';
 for(const a of w.animals){
  const m=a.predator;if(!m||a.hp<=0&&t-(m.deadAt??0)>2)continue;
  if(view&&(a.x<view.x-160||a.x>view.x+view.width+160||a.y<view.y-160||a.y>view.y+view.height+160))continue;
  const v=predatorView(m.kind,m.direction),base=imgs[v.key];if(!base)continue;
  const frame=predatorAnimalFrame(w,a),scale=predatorScale(m.kind,m.direction);
  const extra=imgs.predatorStride&&!(reduced&&frame===8)?predatorExtraFrame(m,t,frame):-1;
  const p=predatorPose(m,t,frame,extra,reduced);
  const alpha=a.hp>0?1:Math.max(0,Math.min(1,(2-p.dead)/.6));
  let image=base,sx=frame%4*PREDATOR_CELL,sy=Math.floor(frame/4)*PREDATOR_CELL;
  let width=PREDATOR_CELL,height=PREDATOR_CELL,x=-PREDATOR_ANCHOR[0],y=-PREDATOR_ANCHOR[1];
  if(extra>=0){
   image=imgs.predatorStride;
   [sx,sy,width,height,x,y]=strides[v.key][extra];
  }
  out.push({y:a.y,draw:()=>{
   ctx.save();
   const opacity=(ctx.globalAlpha??1)*alpha;
   ctx.globalAlpha=opacity*(1-p.air*.42);
   const radius=frame>=21?42:p.side?31:23;
   drawActorGroundShadow(ctx,a.x,a.y+1,radius*(1-.21*p.air),8);
   ctx.globalAlpha=opacity;
   if(effects)predatorWake(ctx,a,m,t,p,wet);
   ctx.save();
   // The north boar tumbles left. Its intermediate fall was painted
   // on the opposite side from the final resting pose.
   const flip=v.mirror||(v.key==='boarUp'&&frame===21);
   ctx.translate(a.x,a.y);ctx.scale(flip?-scale:scale,scale);
   ctx.translate(p.x,p.y);
   if(p.registration&&ctx.rotate){
    const [dx,dy,angle,size]=p.registration;
    ctx.translate(dx,dy);ctx.rotate(angle);ctx.scale(size,size);
   }
   if(p.scale!==1)ctx.scale(p.scale,p.scale);
   if(ctx.drawTexturedMesh&&(p.weight||p.plant||p.tail)){
    ctx.drawTexturedMesh(image,predatorMesh(m,p,sx,sy,width,height,x,y));
   }else{
    if(p.weight)ctx.scale(1,1-p.weight/135);
    ctx.drawImage(image,sx,sy,width,height,x,y,width,height);
   }
   if(effects&&a.hp>0){
    if(frame===12&&m.state==='warn')predatorGlint(ctx,v.key,m,p);
    if(frame>=12&&frame<=15)predatorSlash(ctx,v.key,m,frame,t,p);
   }
   ctx.restore();
   if(effects)predatorImpact(ctx,m,t);
   ctx.restore();
  }});
 }
 return out;
}
