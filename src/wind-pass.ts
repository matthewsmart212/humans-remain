import {dressWindPass} from './wind-dressing';
import {ridgePlacements} from './wind-ridge';
import {windGroves} from './wind-groves';
import {MAX_LAYOUT_ITEMS} from './layout-limits';
import {usesPaintedHomeTerrain} from './terrain-art';
import {WIND_PASS_VERSION} from './wind-pass-version';
import type {Placement,WorldLayout} from './world-layout';

// Preserve the original sockets as a fingerprint for version 1 saves.
function siteItems(previous=false){
 const items:Placement[]=[];
 function put(id:string,assetId:string,x:number,y:number,solid=true,scale=1){
  items.push({id:'wind-'+id,assetId,x,y,solid,scale,role:'prop',roof:'auto'});
 }
 // The water main is buried except where erosion has uncovered it.
 function floor(id:string,asset:string,x:number,y:number,rotation:number,scale:number){
  items.push({id:'wind-'+id,assetId:'wind-'+asset,x,y,rotation,scale,solid:false,
   layer:-6,allowTransparency:false,role:'prop',roof:'auto'});
 }
 // Selective moves keep established IDs (including inspected records).
 const moved=(before:[number,number],after:[number,number])=>previous?before:after;
 floor('pump-foot','slab',-2750,-7609,0,1);
 floor('tank-foot','slab',...moved([-2278,-7770],[-2200,-9105]),0,.84);
 floor('tap-foot','slab',...moved([-912,-7010],[-2160,-11786]),0,.7);
 floor('inlet','pipe',...moved([-2515,-7700],[-2538,-7768]),previous?341:311,.86);
 floor('outlet','pipe',...moved([-1900,-7640],[-2480,-9182]),previous?17:36,.85);
 floor('scree-line','pipe',...moved([-1360,-7350],[-2835,-8465]),previous?32:276,.78);
 floor('feed','pipe',...moved([-1110,-7125],[-2314,-11626]),previous?9:301,.59);
 put('crest','wind-cairn',-1215,-7680,false);
 put('seam','wind-cairn',-895,-8055,false,.85);
 put('ford','wind-cairn',-2135,-5525,false,.76);
 put('cart','wind-cart',-2660,-5020);
 put('lunch','wind-satchel',-2510,-4930,false);
 put('pump','wind-pump',-2750,-7660);
 put('tank','wind-tank',...moved([-2280,-7800],[-2200,-9140]));
 put('supply','art_wooden_loot_chest',-3090,-7460);
 put('tent','wind-tent',...moved([-1335,-7000],[-2950,-10540]));
 put('spring','wind-spring',...moved([-912,-7045],[-2160,-11820]));
 put('bench','wind-bench',...moved([-960,-6700],[-2770,-12720]));
 put('kindling','smallholding-kindling',-1580,-7010,false);
 put('can','smallholding-watering-can',-1084,-7040,false);
 // Gaps in the lower garden let foragers pick up the passing trail.
 for(const [id,x,y] of [
  ['camp',-1955,-3780],['bend',-2310,-4770],['rise',-2625,-6090],
  ['fork',-2070,-6865],['crank',-2945,-7600],['valve',...moved([-2085,-7760],[-2002,-9050])],
  ['cot',...moved([-1447,-6860],[-3120,-10440])],['tap',...moved([-731,-6928],[-1982,-11740])],['bench',...moved([-803,-6645],[-2570,-12666])],['saddle',-1640,-7600],
 ] as const)put('post-'+id,'wind-post',x,y,false);
 for(const [id,x,y,panel] of [
  ['west',-3230,-7660,'side'],['west-end',-3194,-7500,'shoulder'],
  ['rear',-3110,-7960,'back'],['rear-end',-2920,-7960,'back'],
  ['fold',-1425,-7180,'back'],['fold-end',-1235,-7180,'back'],
  ['fold-front',-1325,-6620,'front'],['fold-gap',-1195,-6540,'gate'],
 ] as const)put('rail-'+id,'smallholding-fence-'+panel,x,y);
 if(previous)return items;

 // The lower stop was once a kitchen garden. A few roots survived the
 // evacuation; the watering can, fences and kindling are still in place.
 put('crop-a','art_forage_wild_carrot',-1370,-7055,false);
 put('crop-b','art_forage_wild_carrot',-1230,-7048,false);
 put('crop-c','art_forage_wild_potato',-967,-7097,false);
 put('crop-d','art_forage_wild_potato',-848,-7022,false);
 put('trug','art_hq_supply_bundle',-1250,-6708,false,.87);

 // The main vanishes into the scree at intervals. A chain of posts stays
 // visible at walking height after dark without marking every bend.
 floor('riser','pipe',-2575,-8810,322,.62);
 floor('main','pipe',-2900,-9642,66,.92);
 floor('bank','pipe',-2678,-10014,127,.72);
 floor('bank-head','pipe',-2515,-10773,95,.74);
 floor('leak','pipe',-2311,-11226,120,.85);
 for(const [id,x,y] of [
  ['notch',-2790,-8420],['bank',-2760,-9850],
  ['runoff',-2460,-11238],['knoll',-2855,-12200],
 ] as const)put('post-'+id,'wind-post',x,y,false);
 for(const [id,x,y] of [
  ['pass',-2500,-7880],['spout',-2300,-9275],['crossing',-1920,-10890],
  ['steps',-2330,-12090],['end',-3238,-12662],['fall',-1964,-8931],
 ] as const)put('stone-'+id,'wind-cairn',x,y,false,.9);

 // Windbreak, stacked bedrolls and boots beside the duty tent.
 for(const [id,x,y,panel] of [
  ['head',-2040,-9310,'back'],['head-return',-1980,-9246,'shoulder'],
  ['lee',-3070,-10730,'back'],['lee-end',-2880,-10730,'back'],
  ['lee-side',-3322,-10660,'side'],['lee-break',-3310,-10489,'shoulder'],
 ] as const)put('rail-'+id,'smallholding-fence-'+panel,x,y);
 put('bundles','art_hq_supply_bundle',-3190,-10558,false,1.2);
 put('boots','art_hq_boots',-3020,-10494,false,1.1);
 put('firewood','smallholding-kindling',-2730,-10569,false,.83);
 put('bail','smallholding-watering-can',-2298,-11806,false,.82);
 put('tools','art_hq_field_shelf',-2907,-12725,false,.92);
 put('bell','wind-bell',-2770,-12950);
 return items;
}

// Honour editor changes to an existing fixture and never recreate a deletion.
// Extra fields such as a custom collision path or rotated footprint are edits.
function untouched(p:Placement,old:Placement){
 return p.assetId===old.assetId&&p.x===old.x&&p.y===old.y&&p.scale===old.scale&&
  (p.rotation??0)===(old.rotation??0)&&p.solid===old.solid&&p.role===old.role&&
  (p.layer??0)===(old.layer??0)&&p.roof===old.roof&&p.allowTransparency===old.allowTransparency&&
  !(p.flipX||p.flipY||p.locked||p.frame||p.tierPositions||p.collision||p.footprint);
}

/** Shared by Play, offline bundles, editor drafts and inactive saved camps. */
export function placeWindPass(layout:WorldLayout):WorldLayout{
 if(layout.windPassVersion===WIND_PASS_VERSION||!usesPaintedHomeTerrain(layout.terrainImage)||
    !layout.eastRelayVersion)return layout;
 // Never regenerate the ridge on v3 layouts. Missing outcrops or trees
 // may be editor deletions or have yielded to a saved occupant.
 const previous=layout.windPassVersion===2||layout.windPassVersion===3?layout:placeWaterLine(layout);
 if(previous.windPassVersion!==2&&previous.windPassVersion!==3)return layout;
 const ridge=previous.windPassVersion===3?previous.items:ridgePlacements(previous);
 const items=dressWindPass(ridge,previous.spawn,siteItems());
 if(items.length>MAX_LAYOUT_ITEMS)return layout;
 return {...previous,windPassVersion:WIND_PASS_VERSION,items};
}

function placeWaterLine(layout:WorldLayout):WorldLayout{
 const site=siteItems();
 const ids=new Set(layout.items.map(p=>p.id));
 let items:Placement[];
 if(layout.windPassVersion===1){
  const old=new Map(siteItems(true).map(p=>[p.id,p]));
  const replacements=new Map(site.map(p=>[p.id,p]));
  items=layout.items.map(p=>{
   const source=old.get(p.id),target=replacements.get(p.id);
   if(!source||!target||!untouched(p,source)||source.x===target.x&&source.y===target.y)return p;
   return {...p,x:target.x,y:target.y,...(target.rotation?{rotation:target.rotation}:{})};
  });
  items.push(...site.filter(p=>!old.has(p.id)&&!ids.has(p.id)));
 }else{
  if(layout.windPassVersion!==undefined||site.some(p=>ids.has(p.id)))return layout;
  if(layout.items.some(p=>p.solid&&Math.abs(p.x+2660)<185&&Math.abs(p.y+5070)<135))return layout;
  items=[...layout.items,...site,...windGroves(layout)];
 }
 if(site.some(p=>p.solid&&Math.hypot(p.x-layout.spawn.x,p.y-layout.spawn.y)<245))return layout;
 items.push(...windGroves({...layout,items},true));
 if(items.length>MAX_LAYOUT_ITEMS)return layout;
 return {...layout,windPassVersion:2,items};
}
