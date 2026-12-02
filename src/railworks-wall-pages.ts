import masonry from './railworks-masonry.json';
import frames from './railworks-wall-pages.json';
import {yardPoint,yardUnit} from './depot-space';
import {depotOverlaps} from './depot-ground';
import {railworksWalkRoot} from './railworks-terrain';
import type {FoliageViewport} from './foliage-renderer';

type Page={key:string;url:string;bounds:{x:number;y:number;width:number;height:number}};
const pages=new Map<string,Page>();
export const wallPageFrames=frames.map(([col,row,u,v],i)=>{
 const key='depotWalkWall-'+col+'-'+row;
 const [,,x,y,w,h]=masonry[i];
 const point=yardPoint(x,y),right=point.x+w*yardUnit,bottom=point.y+h*yardUnit;
 const page=pages.get(key);
 if(page){
  const b=page.bounds;
  const x=Math.min(b.x,point.x),y=Math.min(b.y,point.y);
  page.bounds={x,y,width:Math.max(b.x+b.width,right)-x,height:Math.max(b.y+b.height,bottom)-y};
 }else pages.set(key,{key,url:railworksWalkRoot+'wall-'+col+'-'+row+'.webp',
  bounds:{...point,width:w*yardUnit,height:h*yardUnit}});
 return {key,u,v};
});
const wallPages=[...pages.values()];
export const wallPageImages=Object.fromEntries(wallPages.map(p=>[p.key,p.url]));
export const visibleWallPages=(view:FoliageViewport)=>wallPages.filter(p=>depotOverlaps(view,p.bounds,100));
