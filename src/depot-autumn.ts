import {walkingDetailView} from './railworks-landmarks';
import {SURVEY_FOLIAGE_IMAGE,surveyPlantByAsset} from './railworks-foliage';
import {depotLeafBeds,depotFoliageArt,hasDepotWoodland} from './depot-woodland';
import {activeTreeChop,treeCrownScale,treeFallProgress,treeGrowthScale} from './tree-chopping';
import {drawFoliage} from './foliage-renderer';
import {ASSET_BY_ID,assetImageKey} from './world-assets';
import {DEPOT_CANOPY_FRAMES as canopy,DEPOT_UNDERSTORY_FRAMES as understory,type DepotFoliageFrame as Frame} from './depot-foliage-art';
import {drawTreeContact} from './tree-contact';
import type {World} from './survival-engine';
import type {Placement} from './world-layout';
import type {FoliageViewport} from './foliage-renderer';

type Images=Record<string,HTMLImageElement>;
const foliagePaintings=understory.map(frame=>[false,true].map(flipX=>({crop:frame.slice(0,4),anchor:frame[5],flipX})));
function stamp(ctx:CanvasRenderingContext2D,image:HTMLImageElement,frame:Frame,x:number,y:number,width:number,height:number,flip:boolean){
 const [sx,sy,sw,sh,ax,ay]=frame;
 if(flip){ctx.save();ctx.translate(x,y);ctx.scale(-1,1);ctx.drawImage(image,sx,sy,sw,sh,-width*ax,-height*ay,width,height);ctx.restore()}
 else ctx.drawImage(image,sx,sy,sw,sh,x-width*ax,y-height*ay,width,height);
}

/** Use the same atlas even while the original species texture is unloaded. */
export function depotFoliageImage(images:Images,p:Placement,view?:FoliageViewport){
 if(surveyPlantByAsset.has(p.assetId)){
  if(view&&walkingDetailView(view)&&images.depotWalkFoliage)return images.depotWalkFoliage;
  return images.depotSurveyFoliage??images[assetImageKey(SURVEY_FOLIAGE_IMAGE)];
 }
 const skin=depotFoliageArt(p);
 return skin?images[skin.tree?'depotAutumnCanopy':'depotAutumnUnderstory']:undefined;
}

/** The painting shares its owner’s trunk, harvest state and regrowth. */
export function drawDepotFoliage(ctx:CanvasRenderingContext2D,images:Images,w:World,p:Placement,_view?:FoliageViewport,animate=true,mode:'world'|'outline'='world'):boolean{
 const skin=depotFoliageArt(p);
 if(!skin)return false;
 const im=depotFoliageImage(images,p);
 if(!im)return false;
 const frame=(skin.tree?canopy:understory)[skin.frame];
 const width=skin.width,height=width*frame[3]/frame[2];
 // Keep foliage opaque and let the shared contact spring bend the leaves.
 // The player outline and ordinary ground-depth sorting handle canopy occlusion.
 ctx.save();
 const state=skin.tree?activeTreeChop(w,p.id):undefined;
 if(state?.hp===0){
  const fall=treeFallProgress(w,state),growth=treeGrowthScale(w,state);
  if(fall<1){
   ctx.save();ctx.translate(p.x,p.y);ctx.rotate(state.direction*fall*fall*1.5);
   ctx.globalAlpha*=1-fall*fall;
   stamp(ctx,im,frame,0,0,width,height,skin.flip);ctx.restore();
  }
  if(growth<.35){
   const [sx,sy,sw,sh,ax,ay]=frame;
   const stumpW=width*.22,stumpH=height*.10;
   ctx.drawImage(im,sx+sw*(ax-.11),sy+sh*(ay-.085),sw*.22,sh*.10,p.x-stumpW/2,p.y-stumpH*.85,stumpW,stumpH);
  }
  if(growth>0)stamp(ctx,im,frame,p.x,p.y,width*treeCrownScale(growth),height*growth,skin.flip);
 }else{
  if(skin.tree&&mode==='world')drawTreeContact(ctx,p.x,p.y,width*.16);
  if(state&&!w.weather?.reducedMotion){
   const age=Math.max(0,w.tick/60-state.hitAt);
   if(age<.32){ctx.translate(p.x,p.y);ctx.rotate(Math.sin(age*31)*.023*(1-age/.32));ctx.translate(-p.x,-p.y)}
  }
  if(skin.tree)stamp(ctx,im,frame,p.x,p.y,width,height,skin.flip);
  else drawFoliage(ctx,im,w,p,ASSET_BY_ID.get(p.assetId)!,animate,foliagePaintings[skin.frame][Number(skin.flip)]);
 }
 ctx.restore();
 return true;
}

/** A single painted low-leaf island replaces hundreds of individual leaf particles. */
export function drawDepotLeafFloor(ctx:CanvasRenderingContext2D,images:Images,w:World,view:FoliageViewport){
 const im=images.depotAutumnUnderstory;
 if(!im||!w.layout?.worldPlantingVersion||!hasDepotWoodland(w.layout))return;
 const right=view.x+view.width,bottom=view.y+view.height;
 const frame=understory[2];
 ctx.save();const base=ctx.globalAlpha;
 for(const bed of depotLeafBeds(w.layout)??[]){
  const {width,height}=bed;
  if(bed.x+width*.51<view.x||bed.x-width*.51>right||bed.y+height*.4<view.y||bed.y-height*.66>bottom)continue;
  ctx.globalAlpha=base*bed.alpha;
  stamp(ctx,im,frame,bed.x,bed.y,width,height,bed.flip);
 }
 ctx.restore();
}
