import type {SkFont,SkImage,SkSurface} from '@shopify/react-native-skia';
import type {createSkiaAdapter} from './skia-adapter';
import type {World} from './survival-engine';
import {drawHallView} from './terrace-hall';

/**
 * Run once under the opaque Play loader, immediately before a full world draw.
 * The first view through the Hall arch needs clipped gradients, sprite draws
 * and weld effects. A one-pixel image upload cannot prepare those GL programs.
 * Borrow a resident texture for this draw only, without loading any yard art.
 */
export function warmYardShaders(surface:SkSurface,SkiaContext:ReturnType<typeof createSkiaAdapter>['SkiaContext'],
 font:SkFont,sample:SkImage|undefined,world:World){
 const width=surface.width(),height=surface.height();
 if(!sample||!width||!height)return false;
 const canvas=surface.getCanvas(),ctx=new SkiaContext(canvas,width,height,font);
 const depth=canvas.save();
 try{
  // Fit the doorway in either orientation. Keep its normal play scale where
  // possible, as tiny clips use a different Skia rendering path.
  const scale=Math.min(3,width/192,height/128);
  ctx.translate(width/2,height/2);
  ctx.scale(scale,scale);
  ctx.translate(-758,-170);
  const images={terraceHallView:sample,terraceHallRig:sample,terraceHallServo:sample};
  // Include a weld and the locked servo even on a resumed run.
  const preview={...world,weather:undefined,patchQuest:undefined,depotRaid:undefined};
  drawHallView(ctx as unknown as CanvasRenderingContext2D,images as unknown as Record<string,HTMLImageElement>,preview,759,2.05,0);
  // Submit before the opaque terrain pass can discard the hidden commands.
  surface.flush();
  return true;
 }catch(error){
  // Optional preparation must not prevent the first playable frame.
  console.warn('[WebGL] Could not prepare the Hall effects',error);
  return false;
 }finally{
  canvas.restoreToCount(depth);
  ctx.dispose();
 }
}
