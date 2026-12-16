import {timeOf,type World} from './survival-engine';
import {deerFrame} from './camp-deer';
import {deerView,DEER_CELL,DEER_ANCHOR,DEER_SCALE} from './deer-art';
import type {FoliageViewport} from './foliage-renderer';
import {drawPrey} from './prey-renderer';

export function deerDrawables(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,w:World,view?:FoliageViewport){
 const out:{y:number;draw:()=>void}[]=[],t=timeOf(w);
 const reduced=!!w.weather?.reducedMotion,wet=(w.weather?.rain??0)>.3;
 for(const a of w.animals){
  const m=a.deer;if(!m||a.hp<=0&&t-(m.deadAt??0)>2)continue;
  if(view&&(a.x<view.x-160||a.x>view.x+view.width+160||a.y<view.y-160||a.y>view.y+view.height+160))continue;
  const v=deerView(m.kind,m.direction),image=imgs[v.key];if(!image)continue;
  const frame=deerFrame(w,a);
  out.push({y:a.y,draw:()=>drawPrey(ctx,image,a,m,t,frame,
   DEER_CELL,DEER_ANCHOR,DEER_SCALE[m.kind],v.mirror,reduced,wet)});
 }
 return out;
}
