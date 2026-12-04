import frames from './robot-yard-floor-pages.json';
import {yardPoint, yardUnit} from './depot-space';
import type {FoliageViewport} from './foliage-renderer';
import {yardDetailVisible, yardOverlaps} from './yard-shell-art';

type Floor = keyof typeof frames;
const directory = '/survival/reclamation-robot-yard/';
const cell = 256, pixelsPerUnit = 4;
const bounds = (u:number,v:number,w:number,h:number) =>
  ({...yardPoint(u,v),width:w*yardUnit,height:h*yardUnit});

function layer(name:Floor) {
  const key = 'yard-floor-'+name;
  const frame = frames[name];
  const [x,y,right,bottom] = frame.bounds;
  return {
    key, url:directory+key+'.webp', bounds:bounds(x,y,right-x,bottom-y),
    pages:frame.pages.map(([col,row,sx,sy])=>{
      const u=col*cell, v=row*cell, pageKey=key+'-'+col+'-'+row;
      // The cropped overview and the high-resolution page have the same survey origin.
      const left=Math.max(x,u), top=Math.max(y,v);
      const w=Math.min(right,u+cell)-left, h=Math.min(bottom,v+cell)-top;
      return {key:pageKey,url:directory+pageKey+'.webp',bounds:bounds(left,top,w,h),
        overviewX:left-x,overviewY:top-y,w,h,
        sourceX:sx+(left-u)*pixelsPerUnit,sourceY:sy+(top-v)*pixelsPerUnit};
    }),
  };
}
const floors={earth:layer('earth'),paving:layer('paving')};
export const yardFloorSources:Record<string,string> = Object.fromEntries(
  Object.values(floors).flatMap(f=>[f,...f.pages].map(p=>[p.key,p.url]))
);
export function visibleYardFloorOverviews(view:FoliageViewport,padding:number) {
  return Object.fromEntries(Object.values(floors)
    .filter(f=>yardOverlaps(view,f.bounds,padding)).map(f=>[f.key,f.url]));
}
export function visibleYardFloorSources(view:FoliageViewport,padding:number) {
  return Object.fromEntries(Object.values(floors).flatMap(f=>f.pages)
    .filter(p=>yardOverlaps(view,p.bounds,padding)).map(p=>[p.key,p.url]));
}

export function drawYardFloor(ctx:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,
  view:FoliageViewport,name:Floor) {
  const floor=floors[name], overview=images[floor.key], b=floor.bounds;
  if(!yardOverlaps(view,b))return;
  if(overview&&!yardDetailVisible(view)) {
    ctx.drawImage(overview,b.x,b.y,b.width,b.height);
    return;
  }
  for(const p of floor.pages) {
    const rect=p.bounds;
    if(!yardOverlaps(view,rect))continue;
    const detail=images[p.key];
    if(detail)ctx.drawImage(detail,p.sourceX,p.sourceY,p.w*pixelsPerUnit,p.h*pixelsPerUnit,
      rect.x,rect.y,rect.width,rect.height);
    else if(overview)ctx.drawImage(overview,p.overviewX,p.overviewY,p.w,p.h,rect.x,rect.y,rect.width,rect.height);
  }
}
