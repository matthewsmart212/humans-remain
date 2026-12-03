import {foliageEnvelope} from './foliage-composition';
import {isFoliageAsset} from './foliage-display';
import {usesPaintedHomeTerrain} from './terrain-art';
import {ASSET_BY_ID} from './world-assets';
import type {Placement,WorldLayout} from './world-layout';
import {yardShellContains,yardShellOverlapsRect} from './yard-shell-collision';

function oldDepotPlacement(p:Placement){
 return p.id.startsWith('railworks-')||p.id.startsWith('reclamation-approach-plant-')||
  p.id.startsWith('reclamation-survey-plant-')||
  p.id==='reclamation-breakers-toolbox'||p.id==='reclamation-dispatch-cache';
}

/** Retire the old base once. Later edits to the emptied site belong to the editor. */
export function placeRailworks(layout:WorldLayout):WorldLayout{
 if(layout.railworksVersion===5||!usesPaintedHomeTerrain(layout.terrainImage))return layout;
 if(!layout.railworksVersion&&!layout.worldPlantingVersion&&!layout.items.some(oldDepotPlacement))return layout;
 const items=layout.items.filter(p=>{
  if(oldDepotPlacement(p)||yardShellContains(p.x,p.y))return false;
  const asset=ASSET_BY_ID.get(p.assetId);
  if(!asset||(!isFoliageAsset(asset)&&!asset.id.startsWith('art_rock_')&&!asset.id.startsWith('art_scenery_')))return true;
  const b=foliageEnvelope(p);
  return !yardShellOverlapsRect(b.x,b.y,b.x+b.width,b.y+b.height);
 });
 return {...layout,railworksVersion:5,items};
}
