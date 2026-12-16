import {windGroves} from './wind-groves';
import {MAX_LAYOUT_ITEMS} from './layout-limits';
import {usesPaintedHomeTerrain} from './terrain-art';
import {WIND_PASS_VERSION} from './wind-pass-version';
import type {Placement,WorldLayout} from './world-layout';

function siteItems(){
 const items:Placement[]=[];
 function put(id:string,assetId:string,x:number,y:number,solid=true,scale=1){
  items.push({id:'wind-'+id,assetId,x,y,solid,scale,role:'prop',roof:'auto'});
 }
 // The water main is buried except where erosion has uncovered it.
 function floor(id:string,asset:string,x:number,y:number,rotation:number,scale:number){
  items.push({id:'wind-'+id,assetId:'wind-'+asset,x,y,rotation,scale,solid:false,
   layer:-6,allowTransparency:false,role:'prop',roof:'auto'});
 }
 floor('pump-foot','slab',-2750,-7609,0,1);
 floor('tank-foot','slab',-2278,-7770,0,.84);
 floor('tap-foot','slab',-912,-7010,0,.7);
 floor('inlet','pipe',-2515,-7700,341,.86);
 floor('outlet','pipe',-1900,-7640,17,.85);
 floor('scree-line','pipe',-1360,-7350,32,.78);
 floor('feed','pipe',-1110,-7125,9,.59);
 put('crest','wind-cairn',-1215,-7680,false);
 put('seam','wind-cairn',-895,-8055,false,.85);
 put('ford','wind-cairn',-2135,-5525,false,.76);
 put('cart','wind-cart',-2660,-5020);
 put('lunch','wind-satchel',-2510,-4930,false);
 put('pump','wind-pump',-2750,-7660);
 put('tank','wind-tank',-2280,-7800);
 put('supply','art_wooden_loot_chest',-3090,-7460);
 put('tent','wind-tent',-1335,-7000);
 put('spring','wind-spring',-912,-7045);
 put('bench','wind-bench',-960,-6700);
 put('kindling','smallholding-kindling',-1580,-7010,false);
 put('can','smallholding-watering-can',-1084,-7040,false);
 // Gaps in the old sheepfold let you cut back to the saddle or circle
 // behind the water tank to the scree without retracing the ascent.
 for(const [id,x,y] of [
  ['camp',-1955,-3780],['bend',-2310,-4770],['rise',-2625,-6090],
  ['fork',-2070,-6865],['crank',-2945,-7600],['valve',-2085,-7760],
  ['cot',-1447,-6860],['tap',-731,-6928],['bench',-803,-6645],['saddle',-1640,-7600],
 ] as const)put('post-'+id,'wind-post',x,y,false);
 for(const [id,x,y,panel] of [
  ['west',-3230,-7660,'side'],['west-end',-3194,-7500,'shoulder'],
  ['rear',-3110,-7960,'back'],['rear-end',-2920,-7960,'back'],
  ['fold',-1425,-7180,'back'],['fold-end',-1235,-7180,'back'],
  ['fold-front',-1325,-6620,'front'],['fold-gap',-1195,-6540,'gate'],
 ] as const)put('rail-'+id,'smallholding-fence-'+panel,x,y);
 return items;
}

/** Shared by Play, offline bundles, editor drafts and inactive saved camps.
 * Do not replace a custom site, refill taken loot or reverse an editor deletion. */
export function placeWindPass(layout:WorldLayout):WorldLayout{
 if(layout.windPassVersion!==undefined||!usesPaintedHomeTerrain(layout.terrainImage)||
    !layout.eastRelayVersion)return layout;
 const site=siteItems();
 const ids=new Set(layout.items.map(p=>p.id));
 if(site.some(p=>ids.has(p.id)))return layout;
 // Except for the cart, all solid fixtures are beyond the old edge.
 if(layout.items.some(p=>p.solid&&Math.abs(p.x+2660)<185&&Math.abs(p.y+5070)<135))return layout;
 if(site.some(p=>p.solid&&Math.hypot(p.x-layout.spawn.x,p.y-layout.spawn.y)<245))return layout;
 const items=[...layout.items,...site,...windGroves(layout)];
 if(items.length>MAX_LAYOUT_ITEMS)return layout;
 return {...layout,windPassVersion:WIND_PASS_VERSION,items};
}
