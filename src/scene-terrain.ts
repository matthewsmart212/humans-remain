import type {SceneDefinition} from './scene-model';

/** The shared Canvas/Skia adapter draws each registered texture at world scale. */
export function drawSceneTerrain(ctx:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,scene:SceneDefinition,view?:{x:number;y:number;width:number;height:number}){
 if(scene.terrain.tiles?.length){
  for(const tile of scene.terrain.tiles){
   if(view&&(tile.x>view.x+view.width||tile.x+tile.width<view.x||tile.y>view.y+view.height||tile.y+tile.height<view.y))continue;
   const image=images[tile.key];if(!image)continue;
   if(tile.opacity!==undefined){ctx.save();ctx.globalAlpha*=tile.opacity}
   if(tile.crop)ctx.drawImage(image,...tile.crop,tile.x,tile.y,tile.width,tile.height);
   else ctx.drawImage(image,tile.x,tile.y,tile.width,tile.height);
   if(tile.opacity!==undefined)ctx.restore();
  }
 }else{
  const image=images[scene.terrain.key];if(image)ctx.drawImage(image,0,0,scene.width,scene.height);
 }
}
