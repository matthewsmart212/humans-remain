import frames from './tree-shade-frames.json';
import {activeTreeChop,treeCrownScale,treeFallProgress,treeGrowthScale} from './tree-chopping';
import type {World} from './survival-engine';
import {placementBounds,placementPoint,type Placement} from './world-layout';

export const TREE_SHADE_IMAGE='/survival/woodland-canopy-v1/shade.webp';
export const treeShadeFrames=new Map(Object.entries(frames));
// The yard trees use the same standing crowns and root anchors as the
// woodland oak and birch. Reuse their canopy shadows through felling/regrowth.
for(const species of ['oak','birch']){
 const yard='/survival/reclamation-robot-yard/terrace-'+species+'.webp';
 const frame=treeShadeFrames.get('/survival/trees-v2/'+species+'.webp');
 if(frame!==undefined&&!treeShadeFrames.has(yard))treeShadeFrames.set(yard,frame);
}

// The high pass uses the existing bent and upright pine silhouettes.
for(const [tree,source] of [['fir','tree-variants-v1/pine-bent'],['spruce','trees-v2/pine']]){
 const frame=treeShadeFrames.get('/survival/'+source+'.webp');
 if(frame!==undefined)treeShadeFrames.set('/survival/wind-pass-v1/'+tree+'.webp',frame);
}

/** Project each crown onto the soil at its own root. The sun direction stays in
 * world space when an editor flips a tree, and the shade fades with a falling crown. */
export function drawTreeShade(ctx:CanvasRenderingContext2D,sheet:HTMLImageElement,w:World,p:Placement,frame:number,daylight:number){
 let opacity=daylight;
 const chop=activeTreeChop(w,p.id),growth=treeGrowthScale(w,chop);
 if(chop?.hp===0)opacity*=Math.max(growth,1-treeFallProgress(w,chop));
 if(opacity<=0)return;
 const [x,y]=placementPoint(p,p.x,p.y),width=placementBounds(p).width*(treeCrownScale(growth)||1);
 ctx.save();
 ctx.globalAlpha*=opacity;
 ctx.drawImage(sheet,(frame%4)*224,Math.floor(frame/4)*112,224,112,
  x-width*.60,y-width*.25,width*1.42,width*.71);
 ctx.restore();
}
