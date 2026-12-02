import paintings from './railworks-paintings.json';
import {WALK_FOLIAGE_IMAGE,surveyPlantByAsset} from './railworks-foliage';
import {yardPoint,yardUnit} from './depot-space';
import {depotOverlaps} from './depot-ground';
import {walkingDetailView,walkLandmarkImages,walkLandmarkKey} from './railworks-landmarks';
import {visiblePlacements} from './layout-views';
import {ASSET_BY_ID} from './world-assets';
import {placementBounds,placementPoint,type Placement,type WorldLayout} from './world-layout';
import {railworksSprite} from './railworks-terrain';
import type {FoliageViewport} from './foliage-renderer';

const shells=paintings.filter(p=>p.id==='hall'||p.id==='gate').map(({id,rect:[x,y,w,h]})=>({
 id,bounds:{...yardPoint(x,y),width:w*yardUnit,height:h*yardUnit},
}));
const assetPrefix='railworks-painted-';

function overlapsPlacement(view:FoliageViewport,p:Placement){
 const b=placementBounds(p);
 if(!p.rotation)return depotOverlaps(view,b);
 const corners=[[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]]
  .map(([x,y])=>placementPoint(p,x,y));
 const xs=corners.map(c=>c[0]),ys=corners.map(c=>c[1]);
 const x=Math.min(...xs),y=Math.min(...ys);
 return depotOverlaps(view,{x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y});
}

/** Paintings can move, rotate or be removed in Build. Use their current
 * placements for streaming, including copies outside the original yard. */
export function visibleWalkLandmarks(view:FoliageViewport|undefined,layout:WorldLayout|undefined,showShells:boolean,hideFoliage:boolean){
 const wanted=new Map<string,string>();
 if(!view||!walkingDetailView(view))return [];
 if(showShells)for(const shell of shells)if(depotOverlaps(view,shell.bounds)){
  const key=walkLandmarkKey(shell.id);
  wanted.set(key,walkLandmarkImages[key]);
  if(shell.id==='hall'){const entry=walkLandmarkKey('entry');wanted.set(entry,walkLandmarkImages[entry])}
 }
 if(layout)for(const p of visiblePlacements(layout,view)){
  if(!hideFoliage&&!wanted.has('depotWalkFoliage')&&surveyPlantByAsset.has(p.assetId)&&overlapsPlacement(view,p))wanted.set('depotWalkFoliage',WALK_FOLIAGE_IMAGE);
  if(!p.assetId.startsWith(assetPrefix))continue;
  const id=p.assetId.slice(assetPrefix.length),key=walkLandmarkKey(id);
  if(walkLandmarkImages[key]&&ASSET_BY_ID.get(p.assetId)?.image===railworksSprite(id)&&overlapsPlacement(view,p))wanted.set(key,walkLandmarkImages[key]);
 }
 return Array.from(wanted,([key,url])=>({key,url}));
}
