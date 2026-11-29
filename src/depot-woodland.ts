import {DEPOT_CACHES} from './depot-caches';
import {depotBlocked,depotCoversPlacement,depotEnabled,depotPoint} from './depot-layout';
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
const planting:Placement[]=[...trees,...ground].map(([assetId,x,y,scale],i)=>({
 id:'reclamation-approach-plant-'+x+'-'+y,assetId,...depotPoint(x,y),scale,
 solid:i<trees.length,locked:true,roof:'auto',role:'prop',
}));

/** Compose the outdoor renderer and collision views without rewriting a saved editor layout.
 * Existing handmade props take precedence. All plants use art already used by this layout. */
export function depotLandscape(layout:WorldLayout):Placement[]{
 if(!depotEnabled(layout))return layout.items;
 // Focused scene layouts can carry the full world's version flags alongside a local item list.
 // Compose this regional planting only when that list contains the authored factory ridge.
 if(!layout.items.some(p=>p.id.startsWith('world-plant-v1-factory-ridge-')))return layout.items;
 const existing=layout.items.filter(p=>!depotCoversPlacement(p));
 if(!layout.worldPlantingVersion)return existing;
 const available=new Set(layout.items.map(p=>p.assetId));
 const northwest=depotPoint(7550,-4110),southeast=depotPoint(12250,0);
 const nearby=existing.filter(p=>p.x>=northwest.x&&p.x<=southeast.x&&p.y>=northwest.y&&p.y<=southeast.y);
 const occupied=(p:Placement,clearance:number)=>nearby.some(other=>Math.abs(p.x-other.x)<clearance&&Math.abs(p.y-other.y)<clearance);
 const additions=planting.filter(p=>available.has(p.assetId)&&!depotBlocked(p.x,p.y,p.solid?64:12,false)&&!occupied(p,p.solid?72:30));
 const caches=DEPOT_CACHES.filter(c=>!occupied(c,90)&&!existing.some(p=>p.id===c.id));
 return existing.concat(additions,caches);
}
