import {resourceFlight} from './resource-flight';
import {assetImageKey,TREE_LOG_IMAGE} from './world-assets';
import type {World} from './survival-engine';

/** Reuse one existing log sprite for every bundle. No new texture per tree. */
export function treeLogDrawables(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,w:World,view?:{x:number;y:number;width:number;height:number}){
 const image=imgs[assetImageKey(TREE_LOG_IMAGE)];if(!image)return[];
 return w.loot.filter(l=>l.appearance==='logs'&&(!view||l.x>view.x-90&&l.x<view.x+view.width+90&&l.y>view.y-90&&l.y<view.y+view.height+90)).map(l=>{
  const {x,y,rise}=resourceFlight(w,l,22);
  return {x,y,draw:()=>{
   ctx.save();
   ctx.globalAlpha*=1-rise/48;
   ctx.fillStyle='#20160f30';ctx.beginPath();
   ctx.ellipse(x,y,25,8,0,0,Math.PI*2);ctx.fill();ctx.restore();
   ctx.drawImage(image,x-35,y-34-rise,70,47);
  }};
 });
}
