import {DEPOT_LEAF_BEDS,depotFoliageArt,hasDepotWoodland} from './depot-woodland';
import {activeTreeChop,treeCrownScale,treeFallProgress,treeGrowthScale} from './tree-chopping';
import {drawTreeContact} from './tree-contact';
import type {World} from './survival-engine';
import type {Placement} from './world-layout';
import type {FoliageViewport} from './foliage-renderer';

type Images=Record<string,HTMLImageElement>;
// Bounds of the individual paintings and the ground anchor inside each alpha crop.
type Frame=readonly [number,number,number,number,number,number];
const canopy:Frame[]=[
 [86,3,621,492,.418,.961],[839,3,561,492,.475,.965],
 [90,517,594,488,.46,.959],[831,540,630,458,.455,.968],
 [15,1073,738,581,.612,.971],[835,1039,633,650,.489,.980],
];
const understory:Frame[]=[
 [14,34,834,408,.50,.86],[898,19,860,423,.51,.85],
 [12,552,869,289,.50,.65],[890,504,878,363,.48,.86],
];
function stamp(ctx:CanvasRenderingContext2D,image:HTMLImageElement,frame:Frame,x:number,y:number,width:number,height:number,flip:boolean){
 const [sx,sy,sw,sh,ax,ay]=frame;
 if(flip){ctx.save();ctx.translate(x,y);ctx.scale(-1,1);ctx.drawImage(image,sx,sy,sw,sh,-width*ax,-height*ay,width,height);ctx.restore()}
 else ctx.drawImage(image,sx,sy,sw,sh,x-width*ax,y-height*ay,width,height);
}

/** Use the autumn painting for the tree that actually owns the trunk, contact, harvest and regrowth. */
export function drawDepotFoliage(ctx:CanvasRenderingContext2D,images:Images,w:World,p:Placement,view?:FoliageViewport):boolean{
 const skin=depotFoliageArt(p);
 if(!skin)return false;
 const im=skin.tree?images.depotAutumnCanopy:images.depotAutumnUnderstory;
 if(!im)return false;
 const frame=(skin.tree?canopy:understory)[skin.frame];
 const width=skin.width,height=width*frame[3]/frame[2];
 // A near-side canopy veils itself as the survivor walks under it. The object's normal
 // ground anchor still participates in depth sorting, including other actors and robots.
 const ax=skin.flip?1-frame[4]:frame[4],left=p.x-width*ax,top=p.y-height*frame[5];
 if(view&&(left+width<view.x||left>view.x+view.width||top+height<view.y||top>view.y+view.height))return true;
 const front=p.y-w.player.y;
 const overlap=Math.max(0,Math.min(1,(front+8)/18,(height*.90-front)/43,(width*.47-Math.abs(w.player.x-p.x))/37));
 const alpha=1-(skin.tree?.68:.46)*overlap;
 ctx.save();ctx.globalAlpha*=alpha;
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
  if(skin.tree)drawTreeContact(ctx,p.x,p.y,width*.16);
  if(state&&!w.weather?.reducedMotion){
   const age=Math.max(0,w.tick/60-state.hitAt);
   if(age<.32){ctx.translate(p.x,p.y);ctx.rotate(Math.sin(age*31)*.023*(1-age/.32));ctx.translate(-p.x,-p.y)}
  }
  stamp(ctx,im,frame,p.x,p.y,width,height,skin.flip);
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
 for(const bed of DEPOT_LEAF_BEDS){
  const width=bed.width,height=width*.38;
  if(bed.x+width*.51<view.x||bed.x-width*.51>right||bed.y+height*.4<view.y||bed.y-height*.66>bottom)continue;
  ctx.globalAlpha=base*bed.alpha;
  stamp(ctx,im,frame,bed.x,bed.y,width,height,bed.flip);
 }
 ctx.restore();
}
