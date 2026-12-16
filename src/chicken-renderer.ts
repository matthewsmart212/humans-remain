import {timeOf,type World} from './survival-engine';
import {chickenFrame} from './camp-chickens';
import {chickenView,CHICKEN_CELL,CHICKEN_ANCHOR,CHICKEN_SCALE} from './chicken-art';
import type {FoliageViewport} from './foliage-renderer';
import {drawPrey} from './prey-renderer';

export function chickenDrawables(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,w:World,view?:FoliageViewport){
 const out:{y:number;draw:()=>void}[]=[],t=timeOf(w);
 const reduced=!!w.weather?.reducedMotion,wet=(w.weather?.rain??0)>.3;
 for(const a of w.animals){
  const m=a.chicken;if(!m||a.hp<=0&&t-(m.deadAt??0)>2)continue;
  if(view&&(a.x<view.x-80||a.x>view.x+view.width+80||a.y<view.y-80||a.y>view.y+view.height+80))continue;
  const v=chickenView(m.direction),image=imgs[v.key];if(!image)continue;
  const frame=chickenFrame(w,a);
  out.push({y:a.y,draw:()=>drawPrey(ctx,image,a,m,t,frame,
   CHICKEN_CELL,CHICKEN_ANCHOR,CHICKEN_SCALE,v.mirror,reduced,wet)});
 }
 return out;
}
