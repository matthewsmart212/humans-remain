import {plantYardApproach} from './yard-approach-planting';
import {MAX_LAYOUT_ITEMS} from './layout-limits';
import {yardShellContains} from './yard-shell-collision';
import {yardPoint,yardUnit} from './depot-space';
import {depotEnabled} from './depot-layout';
import type {Placement,WorldLayout} from './world-layout';

const ochre='art_foliage_ochre_meadow_grass';
const fern='art_foliage_fern';
const tufts:readonly (readonly [number,number,number,string])[]=[
 [865,869,1.10,ochre],[883,877,.83,fern],[904,872,.71,ochre],
 [538,881,.86,ochre],[554,892,1.05,fern],[577,888,.74,ochre],
 [1328,666,.91,ochre],[1352,683,.84,fern],[1375,672,.82,ochre],
 [549,342,.74,fern],[566,340,.92,ochre],[592,345,.78,ochre],
];

// Move the seeded crowns, rocks and tufts to the shoulders of the new
// railway. Preserve harvest IDs and leave owner-moved placements alone.
const shoulders=new Map<string,[number,number,number,number]>([
 // The west hatch needs a clear landing and sightline through the canopy.
 ['yard-canopy-41',[213,1091,194,1128]],
 ['yard-canopy-42',[225,1140,202,1157]],
 ['yard-canopy-43',[290,1133,316,1212]],
 ['yard-canopy-50',[1352,1095,1293,1198]],
 ['yard-canopy-51',[1426,1030,1524,1311]],
 ['yard-canopy-52',[1515,1047,1509,999]],
 ['yard-canopy-53',[1560,1165,1766,1022]],
 ['yard-approach-14-tuft-0',[1629,1100,1629,1163]],
 ['yard-approach-58-tuft-1',[1487,1075,1442,1134]],
 ['yard-approach-64-b',[1490,1223,1460,1279]],
 ['yard-approach-71-a',[1858,1106,1844,1016]],
 ['yard-approach-71-tuft-0',[1899,1088,1899,1030]],
 ['yard-approach-71-tuft-1',[1839,1142,1839,1190]],
 ['yard-approach-86-tuft-1',[1529,1075,1529,1185]],
 // Keep a clear view of the sentry east of the main gate.
 ['yard-approach-bend-6-720',[870,1144,940,1327]],
]);
function moveToShoulder(p:Placement) {
 const shift=shoulders.get(p.id);
 if(!shift||p.locked)return p;
 const [u,v,x,y]=shift,old=yardPoint(u,v);
 return Math.hypot(p.x-old.x,p.y-old.y)<yardUnit?{...p,...yardPoint(x,y)}:p;
}

// The grounds crew works the track and transfer lanes. Only less-used
// shoulders get the same small plants that grow in the rest of the world.
// Seed once, after retiring the old yard. An owner can move or delete any tuft.
export function plantYardWorldStyle(layout:WorldLayout):WorldLayout{
 if(!depotEnabled(layout)||(layout.yardWorldStyleVersion&&layout.yardCanopyVersion&&layout.yardApproachVersion===3))return layout;
 const seen=new Set(layout.items.map(p=>p.id)),items=[...layout.items];
 if(!layout.yardWorldStyleVersion)tufts.forEach(([u,v,scale,assetId],i)=>{
  const id='yard-world-verge-'+(i+1),point=yardPoint(u,v);
  if(seen.has(id)||items.some(p=>Math.abs(p.x-point.x)<45&&Math.abs(p.y-point.y)<34))return;
  const plant:Placement={id,assetId,...point,scale,flipX:i%3===1,solid:false,role:'prop',roof:'auto'};
  items.push(plant);
 });
 if(!layout.yardCanopyVersion){
  const species=['art_tree_yard_oak','art_tree_yard_birch','art_tree_rowan','art_tree_oak_forked'];
  for(const [i,[u,v,type,scale]] of woodland.entries()){
   const id='yard-canopy-'+i,point=yardPoint(u,v);
   if(seen.has(id)||yardShellContains(point.x,point.y,75)||
    items.some(p=>Math.abs(p.x-point.x)<85&&Math.abs(p.y-point.y)<80))continue;
   items.push({id,assetId:species[type],...point,scale,flipX:i%3===0,solid:true,role:'prop',roof:'auto'});
  }
 }
 if(items.length>MAX_LAYOUT_ITEMS)return layout;
 if(!layout.yardApproachVersion)plantYardApproach(items);
 return {...layout,items:items.map(moveToShoulder),yardWorldStyleVersion:1,yardCanopyVersion:1,yardApproachVersion:3};
}

// Trunks stand beyond the buttresses. The southern approach and both
// sides of the gate are clear. Each tree uses normal harvesting and regrowth.
const woodland:readonly (readonly [number,number,number,number])[]=[
 [32,44,2,1.5],[136,45,0,1.28],[260,42,1,1.15],[323,3,0,.97],[414,1,1,1.02],
 [515,-21,3,1.1],[646,-27,0,1.12],[800,-17,2,1.04],[988,-25,1,1.2],[1133,-8,0,1.18],
 [1258,25,1,1.26],[1350,42,0,1.14],[1472,21,2,1.2],[1553,108,0,1.42],
 [70,157,0,1.44],[183,98,3,1.18],[109,216,1,1.06],[8,267,2,1.22],
 [-71,341,0,1.4],[8,368,1,1.13],[-94,477,3,1.12],[-44,535,0,.96],
 [-78,650,1,1.25],[-50,739,2,1.2],[-13,812,0,1.0],[24,890,1,.93],
 [1371,133,3,1.06],[1466,168,1,1.13],[1549,243,2,1.26],[1460,246,0,1.08],
 [1522,341,1,1.05],[1624,376,0,1.36],[1582,486,2,1.2],[1597,561,1,1.42],
 [1596,728,0,1.17],[1538,833,3,1.08],[1495,919,1,.92],[1569,942,0,1.12],
 [4,960,3,1.17],[79,978,0,1.08],[146,1025,1,.85],[213,1091,2,.97],[225,1140,0,.91],
 [290,1133,1,.85],[416,1180,0,1.17],[466,1160,3,.91],[544,1212,1,1.03],
 [980,1179,1,1.06],[1117,1161,0,1.1],[1242,1117,3,.86],[1352,1095,1,.93],
 [1426,1030,0,1.15],[1515,1047,2,1.1],[1560,1165,0,1.15],
];
