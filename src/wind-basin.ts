import {hitCollider} from './camp-collision';
import {MAX_LAYOUT_ITEMS} from './layout-limits';
import {dressWindPass} from './wind-dressing';
import {stockWindGrovePins} from './wind-groves';
import {WIND_PASS_VERSION} from './wind-pass-version';
import {windFaceFor} from './wind-peaks';
import {ridgePlacements} from './wind-ridge';
import {placementBodies,type Placement,type WorldLayout} from './world-layout';

// Honour editor changes to an existing fixture and never recreate a deletion.
// Extra fields such as a custom collision path or rotated footprint are edits.
export function untouched(p:Placement,old:Placement){
 return p.assetId===old.assetId&&p.x===old.x&&p.y===old.y&&p.scale===old.scale&&
  (p.rotation??0)===(old.rotation??0)&&p.solid===old.solid&&p.role===old.role&&
  (p.layer??0)===(old.layer??0)&&p.roof===old.roof&&p.allowTransparency===old.allowTransparency&&
  !!p.flipX===!!old.flipX&&!(p.flipY||p.locked||p.frame||p.tierPositions||p.collision||p.footprint);
}

// Original IDs carry harvest and mining state. Keep the travel line and
// quest fixtures fixed, stepping the shoulders back around each stopping place.
const moves:Record<string,[number,number,number?]>={
 // Entry and first turn
 'ridge-3160-5655':[-3366,-5664,0.92], 'ridge-2885-5760':[-3060,-5786,0.9],
 'ridge-1860-6060':[-1620,-6131,0.74], 'ridge-3290-6140':[-3546,-6167,0.9],
 'ridge-3040-6374':[-3224,-6250,1], 'grove-2043-6260':[-1881,-6290,0.88],
 'grove-2820-6323':[-3018,-6388,0.86], 'ridge-1780-6490':[-1775,-6463,0.46],
 'ridge-2665-6495':[-3024,-6545,0.72], 'grove-2826-6615':[-2950,-6704,0.88],
 'grove-2738-6814':[-2793,-6822,0.83], 'grove-1667-11600':[-1051,-6996,0.63],
 // Lower fold and orchard approach
 'grove-2907-7078':[-3023,-7134,0.95], 'ridge-1915-7210':[-1880,-7140,0.46],
 'rail-fold':[-1358,-7180], 'rail-fold-end':[-1168,-7180],
 'grove-1998-7234':[-1955,-7227,0.71], 'ridge-1867-7328':[-1800,-7237,0.7],
 'ridge-1395-7920':[-1230,-7908,0.85], 'grove-1463-8131':[-1333,-8050,0.73],
 // The notch above the pump
 'ridge-3217-8110':[-3368,-8147,0.96], 'grove-3221-8264':[-3410,-8242,0.99],
 'grove-1634-8204':[-1498,-8250,0.8], 'ridge-2040-8310':[-2106,-8263,0.49],
 'grove-2063-8324':[-2142,-8409,1], 'ridge-3300-8390':[-3393,-8415,0.77],
 'ridge-2290-8430':[-2282,-8420,0.68], 'grove-3104-8421':[-3214,-8437,0.8],
 'grove-2677-8488':[-2560,-8452,0.83], 'grove-2375-8429':[-2372,-8457,0.91],
 'grove-3206-8684':[-3340,-8614,0.81], 'grove-2111-8694':[-2081,-8622,0.94],
 'ridge-3070-8630':[-3289,-8753,0.7],
 // Tank and aqueduct
 'ridge-3150-9058':[-3317,-9198,0.75], 'grove-2872-9204':[-3015,-9270,0.81],
 'grove-2408-9362':[-2280,-9513,0.72], 'ridge-3440-9640':[-3621,-9519,0.88],
 'grove-3123-9560':[-3304,-9568,0.73], 'grove-2246-9610':[-2279,-9629,0.77],
 'ridge-1480-9690':[-1427,-9697,0.91], 'grove-2458-9773':[-2463,-9703,0.79],
 'ridge-3330-9784':[-3290,-9824,0.86], 'ridge-2290-9880':[-2284,-9860,0.65],
 'grove-1602-9822':[-1601,-9935,0.78],
 // Potting tent and orchard
 'grove-3304-10127':[-3524,-10013,0.8], 'grove-2228-9905':[-2281,-10016,0.83],
 'grove-3210-9915':[-3412,-10020,0.96], 'grove-2394-10198':[-2332,-10173,0.84],
 'grove-1646-10186':[-1502,-10173,0.88], 'grove-3051-10111':[-3317,-10185,0.75],
 'grove-2205-10143':[-2136,-10257,0.89], 'ridge-3556-10328':[-3631,-10263,0.92],
 'grove-3467-10263':[-3462,-10297,0.82], 'ridge-1484-10434':[-1384,-10340,0.89],
 'ridge-2375-10307':[-2238,-10346,0.76], 'ridge-3680-10403':[-3755,-10420,0.65],
 'grove-2144-10416':[-2186,-10464,0.86], 'grove-2308-10515':[-2242,-10571,0.79],
 'ridge-3530-10714':[-3547,-10627,0.83], 'grove-2274-10635':[-2206,-10689,0.86],
 'ridge-3680-10730':[-3740,-10724,0.94], 'grove-2027-10770':[-2120,-10790,0.75],
 // High shoulder
 'ridge-2220-10810':[-2309,-10809,0.68], 'ridge-3138-10960':[-3251,-10966,0.84],
 'grove-2161-11070':[-2214,-10979,0.68], 'grove-2938-10938':[-3104,-11024,0.78],
 'grove-2829-11012':[-3057,-11171,0.77], 'ridge-1507-11140':[-1414,-11182,0.73],
 'ridge-3220-11191':[-3400,-11189,0.98], 'grove-3032-11513':[-2944,-11269,0.67],
 'grove-2950-11184':[-3206,-11286,0.68], 'ridge-2806-11240':[-3116,-11295,0.77],
 'grove-2518-11393':[-2816,-11343,0.84],
 // The small thaw pool catches the bottom end of the broken main.
 'grove-2237-11196':[-2184,-11171],
 // Spring and birch stand
 'grove-2816-11447':[-2865,-11469,0.72], 'feed':[-2507,-11472],
 'ridge-3180-11410':[-3384,-11483,0.78], 'grove-1643-11466':[-1488,-11498,0.76],
 'grove-2471-11601':[-2297,-11541,0.78], 'grove-2656-11594':[-3008,-11546,0.8],
 'ridge-1460-11520':[-1361,-11570,0.82], 'ridge-2640-11618':[-2781,-11571,0.65],
 'grove-3414-11637':[-3432,-11599,0.81], 'grove-1518-11690':[-1427,-11625,0.81],
 'ridge-3440-11708':[-3698,-11655,1.03], 'grove-2426-11722':[-2629,-11658,0.82],
 'grove-2931-11722':[-2904,-11678,0.72], 'ridge-2915-11440':[-3385,-11764,0.73],
 'ridge-1467-11955':[-1390,-11805,0.97], 'grove-2512-11780':[-2844,-11835,0.92],
 'grove-3058-11905':[-3282,-11835,0.86], 'post-tap':[-1963,-11935,0.85],
 'ridge-2850-11816':[-2948,-11936,0.91], 'grove-1669-11974':[-1518,-11985,0.77],
 'ridge-3420-11880':[-3589,-12025,0.91], 'grove-2772-12086':[-3059,-12034,0.81],
 // West steps and bell tower
 'ridge-1637-12157':[-1462,-12155,0.9], 'grove-3183-12202':[-3201,-12185,0.86],
 'ridge-1919-12342':[-1676,-12320,0.78], 'grove-2109-12110':[-2068,-12406,0.81],
 'grove-2715-12443':[-2560,-12406,0.9], 'ridge-3228-12455':[-3250,-12435,0.78],
 'ridge-1710-12427':[-1537,-12469,0.68], 'grove-1928-12474':[-1797,-12517,0.82],
 'grove-3159-12514':[-3230,-12534,0.78], 'ridge-3590-12570':[-3733,-12591,0.89],
 'post-bench':[-2410,-12602,0.9], 'grove-2072-12588':[-1913,-12612,0.84],
 'ridge-3334-12632':[-3528,-12685,1.1], 'ridge-3480-12750':[-3461,-12754,0.91],
 'ridge-2770-12778':[-2482,-12777,0.87], 'ridge-2214-12657':[-1875,-12787,0.79],
 'ridge-3194-12700':[-3212,-12815,0.78], 'grove-2193-12764':[-2180,-12821,0.79],
 'ridge-3190-12820':[-3398,-12900,0.87], 'ridge-2060-12928':[-2054,-12942,0.98],
 'ridge-3200-13121':[-3518,-13266,1.03], 'ridge-2390-13145':[-2157,-13270,0.94],
};

// Replay the earlier authored transforms in isolation for comparison only.
// Never merge a stock list into a saved map. Missing objects stay deleted.
function stockPass(layout:WorldLayout,site:Placement[]){
 const spawn={x:0,y:0};
 const pins=stockWindGrovePins();
 // Silver sage generated under the old birch, now in the spring basin.
 pins.push({id:'wind-grove-2426-11722',assetId:'art_foliage_world_silver_sage',
  x:-2426,y:-11722,scale:.56+.29,solid:false,roof:'auto',role:'prop'});
 const ridge=ridgePlacements({...layout,spawn,items:[...site,...pins]});
 return new Map(dressWindPass(ridge,spawn,site).map(p=>[p.id,p]));
}

// Both panels of the garden's back fence share a post. If either proposed
// panel yields to an occupant or the editor's spawn, roll the pair back.
export function keepWindFenceTogether(before:Placement[],after:Placement[]){
 const left='wind-rail-fold',right='wind-rail-fold-end';
 const a=before.find(p=>p.id===left),b=before.find(p=>p.id===right);
 if(!a||!b)return;
 const i=after.findIndex(p=>p.id===left),j=after.findIndex(p=>p.id===right);
 if(i<0||j<0||(after[i].x===a.x)===(after[j].x===b.x))return;
 after[i]=a;
 after[j]=b;
}

export function widenWindPass(layout:WorldLayout,site:Placement[]):WorldLayout{
 const stock=stockPass(layout,site);
 const ids=new Set<string>(),originals=new Set<string>();
 const reserved:Placement[]=[];
 for(const p of layout.items){
  ids.add(p.id);
  const source=stock.get(p.id);
  if(source&&untouched(p,source))originals.add(p.id);
  else if(p.solid&&p.y< -4800)reserved.push(p);
 }
 const fence=originals.has('wind-rail-fold')&&originals.has('wind-rail-fold-end');
 const spring=originals.has('wind-spring'),leak=originals.has('wind-leak');
 const items=layout.items.map(p=>{
  if(!originals.has(p.id))return p;
  if(!fence&&p.id.startsWith('wind-rail-fold'))return p;
  if(!spring&&p.id==='wind-feed'||!leak&&p.id==='wind-grove-2237-11196')return p;
  const assetId=p.id.startsWith('wind-ridge-')?windFaceFor(p):p.assetId;
  const move=moves[p.id.slice(5)];
  if(!move)return p.assetId===assetId?p:{...p,assetId};
  const [x,y,scale=p.scale]=move;
  const next={...p,assetId,x,y,scale};
  if(next.solid){
   // Leave room for an edited fixture and its interaction face.
   const bodies=placementBodies(next);
   const covers=(q:{x:number;y:number})=>Math.hypot(q.x-x,q.y-y)<125||
    bodies.some(c=>hitCollider(c,q.x,q.y,55)||hitCollider(c,q.x,q.y+50,40));
   if(covers(layout.spawn)||reserved.some(covers))return p;
  }
  return next;
 });
 if(fence)keepWindFenceTogether(layout.items,items);
 if(spring&&!ids.has('wind-basin-pools')&&items.length<MAX_LAYOUT_ITEMS){
  items.push({id:'wind-basin-pools',assetId:'wind-pools',x:-2280,y:-11538,scale:1,solid:false,
   layer:-5,allowTransparency:false,role:'prop',roof:'auto'});
 }
 return realignWindMarkers({...layout,items,windPassVersion:5},originals);
}

// The header cairn shared a fence post. The workbench light stood behind
// a birch on the return path. Keep the old sockets as fingerprints for v5.
const markers=new Map<string,[string,number,number,number,number,number]>([
 ['wind-stone-spout',['wind-cairn',-2010,-9312,.83,-2645,-9124]],
 ['wind-post-bench',['wind-post',-2410,-12602,.9,-3100,-12763]],
]);
export function realignWindMarkers(layout:WorldLayout,originals?:ReadonlySet<string>):WorldLayout{
 const items=layout.items.map(p=>{
  const marker=markers.get(p.id);
  // A v4 edit can happen to match a later stock location.
  if(!marker||originals&&!originals.has(p.id))return p;
  const [assetId,oldX,oldY,scale,x,y]=marker;
  if(!untouched(p,{id:p.id,assetId,x:oldX,y:oldY,scale,solid:false,role:'prop',roof:'auto'}))return p;
  // An editor may have filled the new site with a prop or a larger building.
  if(Math.hypot(layout.spawn.x-x,layout.spawn.y-y)<100||layout.items.some(q=>q!==p&&(
   Math.hypot(q.x-x,q.y-y)<95||q.solid&&placementBodies(q).some(c=>hitCollider(c,x,y,60)))))return p;
  return {...p,x,y};
 });
 return {...layout,items,windPassVersion:WIND_PASS_VERSION};
}
