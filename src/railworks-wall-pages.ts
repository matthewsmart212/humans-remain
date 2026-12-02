import masonry from './railworks-masonry.json';
import frames from './railworks-wall-pages.json';
import {yardPoint,yardUnit} from './depot-space';
import {depotOverlaps} from './depot-ground';
import type {FoliageViewport} from './foliage-renderer';

const root='/survival/reclamation-depot-v13/';
type Page={key:string;url:string;bareKey:string;bareUrl:string;bounds:{x:number;y:number;width:number;height:number}};
const pages=new Map<string,Page>();
export const wallPageFrames=frames.map(([col,row,u,v],i)=>{
 const key='depotWalkWall-'+col+'-'+row,bareKey='depotWalkBareWall-'+col+'-'+row;
 const [,,x,y,w,h]=masonry[i];
 const point=yardPoint(x,y),right=point.x+w*yardUnit,bottom=point.y+h*yardUnit;
 const page=pages.get(key);
 if(page){
  const b=page.bounds;
  const left=Math.min(b.x,point.x),top=Math.min(b.y,point.y);
  page.bounds={x:left,y:top,width:Math.max(b.x+b.width,right)-left,height:Math.max(b.y+b.height,bottom)-top};
 }else pages.set(key,{key,bareKey,url:root+'wall-'+col+'-'+row+'.webp',
  bareUrl:root+'bare-wall-'+col+'-'+row+'.webp',
  bounds:{...point,width:w*yardUnit,height:h*yardUnit}});
 return {key,bareKey,u,v};
});
const wallPages=[...pages.values()];
export const wallPageImages={
 depotBoundary:root+'boundary.webp',
 depotTerraceWings:root+'terrace-wings.webp',
 ...Object.fromEntries(wallPages.flatMap(p=>[[p.key,p.url],[p.bareKey,p.bareUrl]])),
};
export const visibleWallPages=(view:FoliageViewport,hideFoliage=false)=>wallPages
 .filter(p=>depotOverlaps(view,p.bounds,100))
 .map(p=>hideFoliage?{key:p.bareKey,url:p.bareUrl}:p);
