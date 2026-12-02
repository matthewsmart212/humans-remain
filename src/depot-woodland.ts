import {yardSource} from './depot-space';
import {DEPOT_CANOPY_FRAMES,DEPOT_UNDERSTORY_FRAMES} from './depot-foliage-art';
import {depotTrackClearance,depotTurnoutClearance} from './depot-rail-plan';
import {DEPOT_CACHES} from './depot-caches';
import {DEPOT_PATHS,DEPOT_PATROLS,depotLength,depotBlocked,depotCoversPlacement,depotEnabled,depotPoint} from './depot-layout';
import type {Placement,WorldLayout} from './world-layout';

type Plant=[assetId:string,x:number,y:number,scale:number];
const rowan='art_tree_rowan',birch='art_tree_birch',bracken='art_foliage_world_copper_bracken',bilberry='art_foliage_world_russet_bilberry';
const trees:Plant[]=[
 [rowan,8840,-465,.82],[birch,9000,-610,.92],[rowan+'_forked',9110,-845,.78],
 [birch+'_bent',8730,-1445,.85],[rowan+'_bent',8560,-1470,.74],
 [birch,7880,-1695,.91],[rowan+'_forked',7950,-1995,.78],[rowan+'_bent',8045,-2460,.74],
 [birch+'_branching',8100,-2810,.88],[rowan,8330,-3060,.85],
 [birch,9040,-3500,.89],[rowan+'_forked',9250,-3580,.82],
];
const ground:Plant[]=[
 [bracken,8510,-918,.95],[bilberry,8580,-1005,.84],[bracken,8640,-1045,.77],
 [bracken,8990,-897,.85],[bilberry,9050,-893,.77],[bracken,8850,-1400,.93],
 [bilberry,8520,-1430,.85],[bracken,8575,-1540,.91],[bracken,8025,-1600,.76],
 [bilberry,7890,-1890,.91],[bracken,7950,-2060,.87],[bracken,8050,-2350,.93],
 [bilberry,8030,-2530,.79],[bracken,8130,-2855,.85],[bilberry,8365,-3070,.77],
];
// Surveyed clumps frame the switchback approach, fence shoulders and small patches of
// unpaved soil. The same tree and understorey species already grow elsewhere in this world.
const pine='art_tree_pine',oak='art_tree_oak',tussock='art_foliage_world_golden_tussock';
const groves:[number,number,string,string,string][]=[
 [8330,-660,rowan,oak,birch],[8950,-405,birch,rowan,pine],[9460,-865,rowan,pine,oak],
 [8100,-1110,birch,oak,rowan],[7940,-1560,pine,rowan,birch],[7820,-2130,oak,rowan,pine],
 [7860,-2760,birch,pine,rowan],[8450,-3230,pine,oak,birch],[8870,-3540,rowan,birch,pine],
 [9440,-3820,pine,rowan,oak],[10060,-3850,oak,pine,rowan],[10660,-3760,birch,rowan,pine],
 [11110,-3380,pine,birch,rowan],[11680,-3020,pine,oak,birch],[11540,-1440,rowan,pine,birch],
 [11080,-910,pine,rowan,oak],[10235,-900,birch,oak,rowan],
 [10245,-1595,rowan,birch,oak],[9240,-2370,birch,rowan,pine],[10780,-2940,pine,rowan,birch],
];
for(const [x,y,first,second,third] of groves){
 trees.push([first,x-82,y+10,1.08],[second,x+35,y-75,1.16],[third,x+115,y+45,.94]);
 ground.push([bracken,x-100,y+68,1.08],[bilberry,x+63,y+48,.95],[bracken,x+8,y+110,.84],[tussock,x+128,y-2,.91]);
}
// The far bank is a continuous woodland canopy; the inner bank breaks into
// shorter flowering scrub around the gates. Keep the travelling lanes clear.
const forestEdge:[number,number][]=[
 [8220,-640],[7950,-1040],[7790,-1600],[7730,-2190],[7940,-2850],[8330,-3310],
 [8840,-3620],[9430,-3860],[10040,-3850],[10590,-3820],[11130,-3550],
 [11570,-3190],[11700,-2880],
];
const southernEdge:[number,number][]=[
 [11770,-955],[11330,-820],[10870,-805],[10380,-815],[9940,-805],[9520,-787],[9150,-630],[8880,-345],
];
const cameraBanks:[number,number][]=[
 [8450,-1480],[8620,-1460],[8770,-1450],[8850,-1180],[8810,-1020],
 [9250,-1015],[9400,-990],[9550,-940],[9580,-825],[9390,-700],[8930,-600],
 [8280,-1990],[8340,-2260],[8570,-2510],[8590,-2720],[8890,-3250],
];
const variance=(x:number,y:number)=>{const v=Math.sin(x*.0417+y*.0723)*4253.71;return v-Math.floor(v)};
const openLanes=[...Object.values(DEPOT_PATHS),...Object.values(DEPOT_PATROLS)];
function clearForTree(x:number,y:number){
 const p=depotPoint(x,y);
 return !depotTrackClearance(p,depotLength(125))&&!depotTurnoutClearance(p,true)&&openLanes.every(line=>{
  for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i],dx=b.x-a.x,dy=b.y-a.y;
   const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));
   if(Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)<depotLength(105))return false;
  }
  return true;
 });
}
function treeAt(x:number,y:number,scale:number){
 x=Math.round(x);y=Math.round(y);
 if(x>12730||!clearForTree(x,y))return;
 const n=variance(x,y),art=n<.31?oak:n<.59?rowan:n<.83?birch:rowan+'_forked';
 trees.push([art,x,y,scale]);
}
function plantBelt(path:[number,number][],side:1|-1){
 for(let j=1;j<path.length;j++){
  const [ax,ay]=path[j-1],[bx,by]=path[j],dx=bx-ax,dy=by-ay,span=Math.hypot(dx,dy);
  const count=Math.ceil(span/210),nx=dy/span*side,ny=-dx/span*side;
  for(let i=0;i<count;i++){
   const t=(i+.16+.47*variance(ax+i,by))/count;
   const x=ax+dx*t,y=ay+dy*t,near=95*variance(x,y)-30,far=210+115*variance(y,x);
   treeAt(x+nx*near,y+ny*near,1+variance(x+3,y)*.30);
   treeAt(x+nx*far+dx/span*85,y+ny*far+dy/span*85,.88+variance(y+4,x)*.35);
   ground.push([variance(x,y+3)>.55?bracken:bilberry,Math.round(x-nx*62),Math.round(y-ny*62),.88+variance(x-1,y)*.39]);
  }
 }
}
// The outer forest follows the enlarged railworks. Two staggered banks frame
// the northern terraces and leave the gate approach and working rails clear.
const yardForest:[number,number][]=[
 [550,937],[388,921],[240,887],[113,831],[38,750],[-16,650],[-22,490],
 [6,342],[79,220],[190,137],[365,78],[550,55],[779,49],[1000,50],
 [1188,66],[1349,118],[1432,194],[1481,295],
];
plantBelt(yardForest.map(([u,v])=>yardSource(u,v)),1);
plantBelt(forestEdge,1);
plantBelt(southernEdge,1);
// Light-barked trees and green ferns interrupt the red canopy on the two
// banks below the entrance. Coordinates are roots in the yard painting.
const fern='art_foliage_world_blue_sword_fern';
const foreground:Plant[]=[
 [birch,62,911,1.90],[birch+'_bent',147,986,2.20],[rowan+'_forked',232,923,1.66],
 [rowan,353,966,1.85],[oak,476,942,1.60],[birch,1068,999,2.42],
 [birch+'_branching',1250,918,2.21],[rowan,1300,875,1.83],[birch,1371,779,1.38],
 [birch+'_bent',1394,726,.90],[rowan,1503,842,1.22],[birch,43,152,2.21],
 [birch+'_branching',1388,71,1.80],
];
for(const [kind,u,v,scale] of foreground){
 const [x,y]=yardSource(u,v);
 if(clearForTree(x,y))trees.push([kind,Math.round(x),Math.round(y),scale]);
}
for(const [u,v,scale] of [
 [48,978,1.1],[107,928,.83],[194,960,1.08],[260,992,.84],[303,937,1.14],[437,983,.91],
 [868,974,.89],[961,1005,1.06],[1099,982,1.10],[1166,939,.78],[1298,959,1.07],
 [1334,906,.95],[1412,765,.94],[1407,731,.81],[1481,291,.9],[1384,64,1.07],[90,114,.86],
]){
 const [x,y]=yardSource(u,v);
 ground.push([fern,Math.round(x),Math.round(y),1.6*scale]);
}
// Beyond the main railway the original wooded district continues on its far bank.
// These separate, irregular copses prevent the woodland ending as a ring against the fence.
const outerWoods:[number,number][]=[
 [7420,-1320],[7190,-1820],[7370,-2240],[7490,-2740],[7650,-3280],[8110,-3630],
 [8580,-3890],[9130,-4200],[9590,-4270],[10190,-4140],[10870,-4090],[11420,-3900],
 [12440,-3200],[12630,-2820],[12680,-2380],[12660,-1910],[12750,-1580],[12650,-1150],[12520,-780],[12390,-490],
];
for(const [x,y] of outerWoods){
 const s=variance(x,y);
 treeAt(x-115,y+48,.98+s*.33);treeAt(x+10,y-75,1.15+s*.24);treeAt(x+130,y+12,.92+s*.29);
 ground.push([bracken,x-58,y+39,1.17],[bilberry,x+88,y+55,1.1]);
}
const fenceFloor:[number,number][]=[
 [8460,-1390],[8530,-1255],[8635,-1210],[8725,-1175],
 [9415,-1120],[9515,-1095],[9640,-1065],[9760,-1050],[9930,-1070],
 [8670,-2675],[8795,-2810],[9005,-3385],[10800,-3280],
];
for(const [i,[x,y]] of fenceFloor.entries()){
 ground.push([i%3===0?tussock:bracken,x,y,.9+.21*variance(y,x)]);
}
for(const [x,y] of cameraBanks){
 ground.push([bracken,x,y,1.05],[tussock,x+54,y+25,.83]);
}
// The two front banks are close enough to frame the view from the woodland path.
treeAt(8615,-1100,.94);treeAt(9495,-1025,.93);treeAt(9180,-858,.87);
type LeafBed={x:number;y:number;width:number;height:number;flip:boolean;alpha:number};
const bedsByLayout=new WeakMap<WorldLayout,LeafBed[]>();
function leafBeds(plants:Placement[]):LeafBed[]{
 // Drifts collect downwind of the actual planted trunks. Leave open soil
 // between groups and keep removed railway trees from leaving phantom beds.
 const occupied=new Set<string>(),beds:LeafBed[]=[];
 const cell=depotLength(150);
 for(const p of plants){
  const tree=p.solid,n=variance(p.x,p.y);
  if(n<(tree ? .15 : .55))continue;
  const x=p.x+depotLength(n*65-9),y=p.y+depotLength(4+n*21);
  const bucket=Math.floor(x/cell)+','+Math.floor(y/cell);
  if(occupied.has(bucket))continue;
  occupied.add(bucket);
  const width=depotLength((tree?280:170)*(1+n*.53)*p.scale);
  beds.push({x,y,width,height:width*(.28+.14*variance(y,x)),flip:n>.55,alpha:.52+.34*n});
 }
 return beds;
}
export function depotLeafBeds(layout:WorldLayout){
 if(!bedsByLayout.has(layout))depotLandscape(layout);
 return bedsByLayout.get(layout);
}

const planting:Placement[]=[...trees,...ground].map(([assetId,x,y,scale],i)=>({
 id:'reclamation-approach-plant-'+x+'-'+y,assetId,...depotPoint(x,y),scale,
 solid:i<trees.length,locked:true,roof:'auto',role:'prop',
}));

export type DepotFoliageArt={tree:boolean;frame:number;width:number;flip:boolean};
const skins=new Map<string,DepotFoliageArt>();
const crownWidths=[338,258,299,223,340,271];
for(const [i,p] of planting.entries()){
 const tree=i<trees.length,n=variance(p.x,p.y),id=p.assetId;
 // The old ridge has narrow green birches and pines. Carry their native
 // silhouettes into the depot belt, especially between broad autumn crowns.
 if(id===fern)continue;
 if(tree&&(id.includes('pine')||id.includes('birch')&&n<.28)){
  // Mature world birches are much taller than the coppice at this margin.
  if(id.includes('birch')){p.scale*=.72+.10*n;p.flipX=variance(p.y,p.x)>.5}
  continue;
 }
 let frame:number;
 if(tree){
  if(id.includes('birch'))frame=n<.65?5:1;
  else if(id.includes('oak'))frame=n<.62?4:0;
  else frame=id.includes('forked')||n<.30?3:2;
 }else frame=id.includes('bilberry')?0:id.includes('golden')?1:3;
 // Open airy rowan crowns and younger birches break the shoulder's old
 // straight canopy line. Every original root and harvest identity stays put.
 const width=(tree?crownWidths[frame]:frame===1?165:196)*p.scale*(.78+.38*n);
 const skin={tree,frame,width:depotLength(width),flip:n>.5};
 skins.set(p.id,skin);
 // The spatial queries, outline and contact springs must see the same bounds
 // as the replacement painting, rather than the original species' silhouette.
 const painting=(tree?DEPOT_CANOPY_FRAMES:DEPOT_UNDERSTORY_FRAMES)[frame];
 p.frame={sourceAssetId:p.assetId,width:skin.width/p.scale,height:skin.width*painting[3]/painting[2]/p.scale,
  anchor:[skin.flip?1-painting[4]:painting[4],painting[5]]};
}
export function depotFoliageArt(p:Placement){return skins.get(p.id)}

const authoredRidge=new WeakMap<WorldLayout,boolean>();
export function hasDepotWoodland(layout:WorldLayout){
 const old=authoredRidge.get(layout);
 if(old!==undefined)return old;
 const present=depotEnabled(layout)&&layout.items.some(p=>p.id.startsWith('world-plant-v1-factory-ridge-'));
 authoredRidge.set(layout,present);
 return present;
}

/** Compose the outdoor renderer and collision views without rewriting a saved editor layout.
 * Existing handmade props take precedence. All plants use art already used by this layout. */
export function depotLandscape(layout:WorldLayout):Placement[]{
 // Focused scene layouts can carry the full world's version flags alongside a local item list.
 // Compose this regional planting only when that list contains the authored factory ridge.
 if(!hasDepotWoodland(layout))return layout.items;
 const existing=layout.items.filter(p=>!depotCoversPlacement(p));
 if(!layout.worldPlantingVersion)return existing;
 const available=new Set(layout.items.map(p=>p.assetId));
 const northwest=depotPoint(2450,-6450),southeast=depotPoint(13000,850);
 const nearby=existing.filter(p=>p.x>=northwest.x&&p.x<=southeast.x&&p.y>=northwest.y&&p.y<=southeast.y);
 const occupied=(p:Placement,clearance:number)=>nearby.some(other=>Math.abs(p.x-other.x)<clearance&&Math.abs(p.y-other.y)<clearance);
 const additions=planting.filter(p=>available.has(p.assetId)&&!depotCoversPlacement(p)&&!depotTurnoutClearance(p,!!p.solid)&&!depotTrackClearance(p,depotLength(p.solid?125:72))&&!depotBlocked(p.x,p.y,p.solid?64:12,false)&&!occupied(p,p.solid?72:30));
 const caches=DEPOT_CACHES.filter(c=>!occupied(c,90)&&!existing.some(p=>p.id===c.id));
 bedsByLayout.set(layout,leafBeds(additions));
 return existing.concat(additions,caches);
}
