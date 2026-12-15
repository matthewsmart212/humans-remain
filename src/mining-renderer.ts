import {resourceFlight} from './resource-flight';
import type {World} from './survival-engine';
import type {axeAttachment} from './axe-renderer';

export function drawPickaxe(ctx:CanvasRenderingContext2D,image:HTMLImageElement,pose:ReturnType<typeof axeAttachment>){
 ctx.save();ctx.translate(...pose.hand);ctx.rotate(pose.angle);ctx.scale(pose.flip,1);
 const k=.043;ctx.drawImage(image,-530*k,-1150*k,1024*k,1536*k);ctx.restore();
}
export function stoneDrawables(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,w:World,view?:{x:number;y:number;width:number;height:number}){
 return w.loot.filter(l=>['stone','ironOre','ironIngot'].includes(l.kind)&&(!view||l.x>view.x-80&&l.x<view.x+view.width+80&&l.y>view.y-80&&l.y<view.y+view.height+80)).map(l=>{
  const {x,y,rise}=resourceFlight(w,l,30);
  return {x,y,draw:()=>{
   const image=imgs[l.kind];if(!image)return;
   ctx.save();
   ctx.globalAlpha*=1-rise/62;
   ctx.fillStyle='#201d1638';ctx.beginPath();
   ctx.ellipse(x,y,23,7,0,0,Math.PI*2);ctx.fill();ctx.restore();
   ctx.drawImage(image,x-28,y-34-rise,56,36);
  }};
 });
}
