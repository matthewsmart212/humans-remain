import {foliageEnvelope} from './foliage-composition';
import {isFoliageAsset} from './foliage-display';
import {depotLength,previousTerracePoint,yardPoint,yardUnit} from './depot-space';
import {usesPaintedHomeTerrain} from './terrain-art';
import {ASSET_BY_ID} from './world-assets';
import {campContains} from './world-bounds';
import {layoutBlocked,type Placement,type WorldLayout} from './world-layout';
import {MAX_LAYOUT_ITEMS} from './layout-limits';
import planting from './world-planting.json';
import variants from './tree-variant-placements.json';
import {yardShellContains,yardShellOverlapsRect} from './yard-shell-collision';

function oldDepotPlacement(p:Placement){
 return p.id.startsWith('railworks-')||p.id.startsWith('reclamation-approach-plant-')||
  p.id.startsWith('reclamation-survey-plant-')||
  p.id==='reclamation-breakers-toolbox'||p.id==='reclamation-dispatch-cache';
}

type Point={x:number;y:number};
const from=previousTerracePoint(768,512),to=yardPoint(768,512);
const dx=to.x-from.x,dy=to.y-from.y;

/** Test the translated point against the actual enclosure. Trees, loot and
 * wildlife outside its curved walls still belong to the original woodland. */
export function relocatedYardPoint<T extends Point>(p:T):T{
 const x=p.x+dx,y=p.y+dy;
 return yardShellContains(x,y)?{...p,x,y}:p;
}

function movePlacement(item:Placement,layout:WorldLayout):Placement{
 // Original woodland kept or edited by an owner still belongs to this land.
 if(item.id.startsWith('world-plant-v1-'))return item;
 const verge=item.id.startsWith('yard-world-verge-');
 const canopy=item.id.startsWith('yard-canopy-');
 function move<T extends Point>(p:T):T{
  // The first verge set predates the compact terrace survey. Its centre
  // stayed fixed when the yard shrank. Canopy trees came with the new art.
  if(verge||canopy){
   const unit=verge&&!layout.yardCanopyVersion?depotLength(6.38154):yardUnit;
   const u=(p.x-from.x)/unit,v=(p.y-from.y)/unit;
   if(Math.abs(u)<=960&&Math.abs(v)<=768){
    const point=yardPoint(768+u,512+v);
    if(campContains(layout,point.x,point.y))return {...p,...point};
   }
  }
  return relocatedYardPoint(p);
 }
 const current=move(item);
 if(!item.tierPositions)return current;
 const tiers=Object.entries(item.tierPositions);
 const moved=tiers.map(([key,p])=>[key,move(p)] as const);
 return moved.some(([,p],i)=>p!==tiers[i][1])?{...current,tierPositions:Object.fromEntries(moved)}:current;
}

// The native and v5 expedition layouts had the underlying forest cut away.
// Recover only the original oak and pine groups and a light understory.
// Keep their canonical IDs for harvesting and leave the old central lane clear.
function restoreClearing(layout:WorldLayout):WorldLayout{
 if(!layout.worldPlantingVersion)return layout;
 const existing=new Set(layout.items.map(p=>p.id));
 const additions:Placement[]=[];
 for(const p of planting.placements as Placement[]){
  const tree=p.assetId.startsWith('art_tree_');
  if(!tree&&!/-plant-(2|4|6|8|10)$/.test(p.id))continue;
  if(existing.has(p.id)||relocatedYardPoint(p)===p)continue;
  const clearance=tree?150:75;
  if(Math.hypot(layout.spawn.x-p.x,layout.spawn.y-p.y)<clearance||
   layout.items.some(q=>Math.abs(q.x-p.x)<clearance&&Math.abs(q.y-p.y)<clearance)||
   layoutBlocked(layout,p.x,p.y,clearance))continue;
  const assetId=tree&&layout.treeVariantsVersion
   ?variants.changes.find(v=>v.original.id===p.id)?.assetId??p.assetId:p.assetId;
  if(ASSET_BY_ID.has(assetId))additions.push({...p,assetId});
 }
 if(layout.items.length+additions.length>MAX_LAYOUT_ITEMS||!additions.length)return layout;
 return {...layout,items:[...layout.items,...additions]};
}

/** Version 5 retired the old industrial buildings. Only those upgraded
 * layouts can have editor placements inside the original terraced yard. */
export function placeRailworks(layout:WorldLayout):WorldLayout{
 if(!usesPaintedHomeTerrain(layout.terrainImage))return layout;
 if(layout.railworksVersion===5){
  if(layout.yardLocationVersion===1)return layout;
  return restoreClearing({...layout,yardLocationVersion:1,spawn:relocatedYardPoint(layout.spawn),
   items:layout.items.map(p=>movePlacement(p,layout))});
 }
 if(!layout.railworksVersion&&!layout.worldPlantingVersion&&!layout.items.some(oldDepotPlacement))return layout;
 const items=layout.items.filter(p=>{
  if(oldDepotPlacement(p)||yardShellContains(p.x,p.y))return false;
  const asset=ASSET_BY_ID.get(p.assetId);
  if(!asset||(!isFoliageAsset(asset)&&!asset.id.startsWith('art_rock_')&&!asset.id.startsWith('art_scenery_')))return true;
  const b=foliageEnvelope(p);
  return !yardShellOverlapsRect(b.x,b.y,b.x+b.width,b.y+b.height);
 });
 return {...layout,railworksVersion:5,yardLocationVersion:1,items};
}
