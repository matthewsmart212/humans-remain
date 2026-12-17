import {HOME_TERRAIN,HOME_TERRAIN_TILES,terrainWorldRect,usesPaintedHomeTerrain} from './terrain-art';
import {MAP_WIDTH,MAP_HEIGHT} from './factory-map';
import {assetImageKey} from './world-assets';
import {visitOutdoorTiles,terrainIntersects,terrainPaintRegion,type TerrainView} from './outdoor-terrain';
import {EAST_TERRAIN_SCALE} from './east-approach';
import {drawRiverTerrain} from './river-art';
import {CAMP_CHUNKS,campTerrainDivisor} from './terrain-stream-art';

const campRect=(x:number,y:number,w:number,h:number)=>terrainWorldRect(x,y,w,h,MAP_WIDTH,MAP_HEIGHT);
const campBounds=campRect(0,0,HOME_TERRAIN.fullSize,HOME_TERRAIN.fullSize);
const opaque=campRect(340,340,4120,4120);
const maskBounds=campRect(120,120,4560,4560),fade=220*EAST_TERRAIN_SCALE;
const campChunks=CAMP_CHUNKS.map(t=>({
 core:campRect(t.x,t.y,t.width,t.height),
 sample:campRect(t.sample.x,t.sample.y,t.sample.width,t.sample.height),
 levels:t.levels,
}));

export function clearTerrainViewport(ctx:CanvasRenderingContext2D){
 // This opaque fill already replaces the previous frame.
 ctx.fillStyle=HOME_TERRAIN.outsideColor;
 ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);
}

function subtractRect(a:TerrainView,b:TerrainView):TerrainView[]{
 const ix=Math.max(a.x,b.x),iy=Math.max(a.y,b.y);
 const ir=Math.min(a.x+a.width,b.x+b.width),ib=Math.min(a.y+a.height,b.y+b.height);
 if(ir<=ix||ib<=iy)return [a];
 const out:TerrainView[]=[];
 if(iy>a.y)out.push({x:a.x,y:a.y,width:a.width,height:iy-a.y});
 if(ib<a.y+a.height)out.push({x:a.x,y:ib,width:a.width,height:a.y+a.height-ib});
 if(ix>a.x)out.push({x:a.x,y:iy,width:ix-a.x,height:ib-iy});
 if(ir<a.x+a.width)out.push({x:ir,y:iy,width:a.x+a.width-ir,height:ib-iy});
 return out;
}
function rectCoveredBy(view:TerrainView,rects:readonly TerrainView[]){
 let remaining:TerrainView[]=[view];
 for(const r of rects){
  if(!remaining.length)return true;
  if(!terrainIntersects(view,r))continue;
  const next:TerrainView[]=[];
  for(const piece of remaining)next.push(...subtractRect(piece,r));
  remaining=next;
 }
 return remaining.length===0;
}

/** Saved objects and custom terrain keep their original coordinate scale. */
export function drawHomeTerrain(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,custom?:{url:string;width?:number;height?:number},border=0,view?:TerrainView,extraOpaque?:readonly TerrainView[],valley=false){
 const painted=usesPaintedHomeTerrain(custom);
 // The interior of the camp painting and the opaque interior of the robot
 // base completely replace the outdoor ground. Do not shade the outdoor
 // world underneath them, then immediately paint over those pixels.
 // Keep the original feathered perimeter; it still needs the outdoor ground.
 const opaqueRegions:TerrainView[]=[];
 if(painted&&imgs.homeGround)opaqueRegions.push(opaque);
 if(painted&&extraOpaque?.length)opaqueRegions.push(...extraOpaque);
 const covered=painted&&!!view&&opaqueRegions.length>0&&rectCoveredBy(view,opaqueRegions);
 if(painted&&!covered){
  const underlay=ctx as CanvasRenderingContext2D&{clipOutsideRect?:(x:number,y:number,width:number,height:number)=>void};
  ctx.save();
  for(const r of opaqueRegions){
   if(!view||terrainIntersects(view,r))underlay.clipOutsideRect?.(r.x,r.y,r.width,r.height);
  }
  visitOutdoorTiles(view,t=>{
   const image=imgs[t.key];if(!image)return;
   // Keep the ground registered while its secondary materials load.
   const region={valley,...terrainPaintRegion(t,key=>!!imgs[key]),groundMaterials:{brown:imgs.worldGroundBrown||image,clear:imgs.worldGroundClear||image,scale:EAST_TERRAIN_SCALE}};
   const tileContext=ctx as CanvasRenderingContext2D&{drawTerrainTile?:(image:HTMLImageElement,tile:typeof region)=>void};
   if(tileContext.drawTerrainTile)tileContext.drawTerrainTile(image,region);
   else ctx.drawImage(image,t.x,t.y,t.width,t.height);
  });
  ctx.restore();
 }
 const draw=(im:HTMLImageElement,x:number,y:number,width:number,height:number)=>{
  const r=terrainWorldRect(x,y,width,height,MAP_WIDTH,MAP_HEIGHT);
  if(view&&!terrainIntersects(r,view))return;
  if(painted){
   const t={...r,maskBounds,paintTop:0,paintWidth:r.width,paintHeight:r.height,fadeTop:fade,fadeBottom:fade,fadeLeft:fade,fadeRight:fade};
   const tileContext=ctx as CanvasRenderingContext2D&{drawTerrainTile?:(image:HTMLImageElement,tile:typeof t)=>void};
   if(tileContext.drawTerrainTile){tileContext.drawTerrainTile(im,t);return}
  }
  ctx.drawImage(im,r.x,r.y,r.width,r.height);
 };
 const stream=ctx as CanvasRenderingContext2D&{requestCampArtwork?:(v:TerrainView)=>void;drawTerrainTile?:(image:HTMLImageElement,tile:any)=>void};
 if(painted&&stream.requestCampArtwork&&view){
  stream.requestCampArtwork(view);
  const divisor=campTerrainDivisor(ctx.canvas.width/view.width);
  if(divisor===4&&imgs.homeGround)draw(imgs.homeGround,0,0,HOME_TERRAIN.fullSize,HOME_TERRAIN.fullSize);
  else if(terrainIntersects(campBounds,view)){
   for(const t of campChunks){
    const core=t.core;if(!terrainIntersects(core,view))continue;
    const preferred=t.levels.find(l=>l.divisor===divisor);
    const detail=(preferred?imgs[preferred.key]:undefined)||t.levels.map(l=>imgs[l.key]).find(Boolean);
    const image=detail||imgs.homeGround;if(!image)continue;
    const r=detail?t.sample:campBounds;
    stream.drawTerrainTile?.(image,{...r,maskBounds,paintLeft:core.x-r.x,paintTop:core.y-r.y,paintWidth:core.width,paintHeight:core.height,fadeTop:fade,fadeBottom:fade,fadeLeft:fade,fadeRight:fade});
   }
  }
 }else{
 if(!HOME_TERRAIN_TILES.every(t=>imgs[t.key])&&imgs.homeGround){
  draw(imgs.homeGround,0,0,HOME_TERRAIN.fullSize,HOME_TERRAIN.fullSize);
 }
 // Open with the complete overview; each original full-resolution tile sharpens in place as it arrives.
 for(const t of HOME_TERRAIN_TILES)if(imgs[t.key])draw(imgs[t.key],t.x,t.y,t.width,t.height);
 }
 if(painted&&imgs.worldGroundWarm)drawRiverTerrain(ctx,imgs,view);
 // Replacing artwork must never silently resize a user's previously built world.
 const replacement=custom&&!usesPaintedHomeTerrain(custom)&&imgs[assetImageKey(custom.url)];
 if(replacement){
  const width=custom!.width||0,height=custom!.height||0;
  if(border>0&&width>2*border&&height>2*border){
   const scaleX=MAP_WIDTH/(width-2*border),scaleY=MAP_HEIGHT/(height-2*border);
   ctx.drawImage(replacement,-border*scaleX,-border*scaleY,width*scaleX,height*scaleY);
  }else ctx.drawImage(replacement,0,0,MAP_WIDTH,MAP_HEIGHT);
 }
}
