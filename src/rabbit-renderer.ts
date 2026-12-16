import {timeOf,type World} from './survival-engine';
import {rabbitFrame} from './camp-rabbits';
import {rabbitView,RABBIT_CELL,RABBIT_ANCHOR,RABBIT_SCALE} from './rabbit-art';
import type {FoliageViewport} from './foliage-renderer';
import {drawPrey} from './prey-renderer';

export function rabbitDrawables(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,w:World,view?:FoliageViewport){
 const out:{y:number;draw:()=>void}[]=[],t=timeOf(w);
 const reduced=!!w.weather?.reducedMotion,wet=(w.weather?.rain??0)>.3;
 for(const a of w.animals){
  const m=a.rabbit;if(!m||a.hp<=0&&t-(m.deadAt??0)>2)continue;
  if(view&&(a.x<view.x-80||a.x>view.x+view.width+80||a.y<view.y-80||a.y>view.y+view.height+80))continue;
  const v=rabbitView(m.direction),image=imgs[v.key];if(!image)continue;
  const frame=rabbitFrame(w,a);
  out.push({y:a.y,draw:()=>drawPrey(ctx,image,a,m,t,frame,
   RABBIT_CELL,RABBIT_ANCHOR,RABBIT_SCALE,v.mirror,reduced,wet)});
 }
 return out;
}
