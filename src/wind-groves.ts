import {ASSET_BY_ID} from './world-assets';
import {layoutBlocked,type Placement,type WorldLayout} from './world-layout';

// A pocket of birch survives around the spring. The upper, exposed shoulders
// lose their broad leaves and most of their soil before the ore seam.
const art={
 pine:'tree_pine',lean:'tree_pine_bent',fork:'tree_pine_branching',
 birch:'tree_birch_branching',white:'tree_birch_bent',snag:'tree_deadwood_bent',
 ridge:'scenery_slate_ridge',crag:'rock_blue_grey_split_crag',basalt:'rock_dark_basalt_blocks',
 shelf:'rock_mossy_flat_shelf',log:'scenery_hollow_birch_log',
 ore:'rock_iron_veined_boulder',moss:'rock_moss_capped_boulder',granite:'rock_broad_granite_erratic',
 berry:'forage_berry_bush',apple:'forage_apple_tree',
 fern:'foliage_fern',grass:'foliage_ochre_meadow_grass',sage:'foliage_world_silver_sage',
 ivy:'foliage_world_ground_ivy',heath:'foliage_world_dusky_heather',sword:'foliage_world_blue_sword_fern',
 tussock:'foliage_world_golden_tussock',juniper:'foliage_world_juniper_cushion',
 scree:'rock_dry_scree_scatter',pebbles:'rock_forest_pebble_patch',
};
type Kind=keyof typeof art;
type Pin=readonly [Kind,number,number,number,boolean?];
const pins:readonly Pin[]=[
 // The old camp and cart are visible between trunks. Retain the old berry
 // patch just past the wreck. Two shoulders of slate frame the former edge.
 ['white',-1738,-4072,.88],['log',-1780,-4336,.96,true],['birch',-1546,-4395,1.04],
 ['moss',-1817,-4684,.96],['apple',-1512,-4667,.97],['berry',-1595,-4540,.95],
 ['ivy',-1880,-4050,.78],['sword',-2265,-4202,.64],['pebbles',-1994,-4484,.81,true],
 ['fern',-2427,-4525,.8],['grass',-1816,-4834,.89],['tussock',-2150,-4890,.96],
 ['lean',-3015,-5278,.81,true],['moss',-2913,-5075,.86],['pebbles',-2820,-4905,.67],
 ['grass',-2742,-4784,.91],['scree',-2474,-5173,.61,true],['juniper',-2745,-5370,.83,true],
 ['fork',-3403,-5628,1.18],['lean',-3195,-5520,.92],['shelf',-2882,-5633,1.01,true],
 ['berry',-2717,-5495,.91],['fern',-2186,-5812,.89],['tussock',-2720,-5895,.88],
 ['snag',-3297,-6052,.86],['ridge',-2954,-6130,1.13],['granite',-3473,-5988,1.05],
 ['pine',-3092,-6263,.96],['lean',-2820,-6323,.78,true],['heath',-2705,-6176,.82],
 ['crag',-2043,-6260,1.03,true],['birch',-1802,-6154,1.08],['moss',-1975,-6041,.89],
 ['pebbles',-2300,-6106,.84],['scree',-2578,-6347,.82],
 // West shoulder and the break in the ridge west of the fork.
 ['pine',-3598,-6470,1.19],['lean',-3433,-6402,1],['fork',-3201,-6564,.93],
 ['basalt',-3614,-6712,1.23],['crag',-3380,-6830,1.21],['scree',-3197,-6754,1.11],
 ['ore',-3073,-6823,1.07],['granite',-2826,-6615,.93],['berry',-2990,-6483,.98],
 ['lean',-2738,-6814,1.05],['pine',-2907,-6918,1.14,true],['fork',-3129,-7079,.91],
 ['moss',-2907,-7078,.96],['juniper',-2576,-6690,.97],['heath',-2698,-7000,.92],
 ['pebbles',-2452,-6781,.89],['sage',-2445,-6957,.82],['grass',-2130,-6537,.91],
 ['ridge',-3527,-7218,1.32,true],['snag',-3596,-7046,.89],['granite',-3410,-7390,.92],
 ['heath',-3154,-7365,.99],['scree',-3002,-7286,.79,true],
 // Pump clearing. Leave the western walk behind the pump open. Keep art
 // below the sweep of the vanes in the central skyline.
 ['lean',-3622,-7506,1.12,true],['pine',-3431,-7709,1.22],['fork',-3351,-7603,.87],
 ['shelf',-3524,-7895,1.23],['berry',-3352,-7848,1.02],
 ['scree',-3086,-7637,.76],['tussock',-3021,-7507,.7],['grass',-2540,-7322,.9],
 ['pebbles',-2521,-7636,.69],['sage',-2527,-7876,.67],['grass',-2115,-7783,.87],
 ['crag',-3573,-8362,1.08],['ridge',-3221,-8264,1.18,true],['basalt',-3104,-8421,.9],
 ['pine',-3308,-8050,.95],['ore',-3516,-8164,.95],['heath',-3030,-8115,.91],
 ['scree',-2834,-8399,1.07],['basalt',-2677,-8488,1.11],['ridge',-2375,-8429,1.15],
 ['crag',-2063,-8324,1.25,true],['lean',-1924,-8049,1.09],['fork',-1760,-7959,.86],
 ['granite',-1634,-8204,.97],['heath',-2081,-8063,.95],['scree',-1887,-7794,.91],
 // North-east iron pocket. An open walk between the two shelves approaches
 // from the return path. A scattering of chips leads to exposed ore.
 ['snag',-1463,-8131,.91,true],['basalt',-1463,-8484,1.17],
 ['ridge',-1121,-8392,1.28],['crag',-762,-8462,1.17],['ridge',-479,-8360,1.03,true],
 ['basalt',-407,-8101,1.15],['granite',-473,-7867,.86],['ore',-1161,-8273,1.04],
 ['ore',-631,-8230,1.11],['scree',-1185,-8025,.9],['scree',-673,-7929,.72,true],
 ['pebbles',-1315,-7752,.91],['heath',-1298,-7863,.74],['sage',-999,-7847,.96],
 ['pine',-1630,-7721,.83,true],['moss',-967,-7677,.9],['lean',-803,-7612,1.15],
 ['fork',-595,-7564,.95],['pine',-457,-7705,1.01],['scree',-1184,-7587,.76],
 // The returning path skirts a rock island with a single weathered pine.
 ['basalt',-1998,-7234,.85],['lean',-1812,-7112,.83,true],['shelf',-1937,-6980,.83],
 ['grass',-2115,-7357,.71],['juniper',-1726,-7273,.74],['fern',-1922,-6851,.76],
 ['tussock',-2411,-7380,.61],['pebbles',-1531,-7328,.71],['ivy',-1636,-6913,.72],
 // Lantern Fold. The bedrolls are visible from the trail; keep the approach
 // side low and shelter the east side with birch and ground ivy.
 ['birch',-1128,-7402,.94],['white',-593,-7272,1.01,true],['shelf',-841,-7382,.98],
 ['sword',-1010,-7248,.89],['ivy',-1328,-7338,.77],['fern',-1493,-7168,.82],
 ['white',-390,-6950,1.02],['birch',-517,-6811,.83],['moss',-384,-6632,1.07],
 ['sword',-542,-7073,.81],['ivy',-1092,-7087,.78],['pebbles',-998,-6768,.64],
 ['grass',-1428,-6914,.82],['fern',-766,-6667,.74],['juniper',-1089,-6585,.81],
 ['log',-1394,-6436,.91],['berry',-1616,-6528,1.02],['white',-1017,-6326,.94],
 ['berry',-802,-6419,.98],['birch',-549,-6288,.98,true],['white',-366,-6464,.97],
 ['sword',-1456,-6348,.91],['ivy',-1803,-6456,.85],['fern',-1328,-6559,.87],
];

// Keep the feet organic. Each patch has a long and a short side; no random
// state is consumed, so a skipped prop never shifts later harvest IDs.
const patches:readonly (readonly Kind[])[]=[
 ['grass','heath','tussock'],['pebbles','scree','sage'],['fern','ivy','sword'],
];
export function windGroves(layout:WorldLayout):Placement[]{
 const seen=new Set(layout.items.map(p=>p.id));
 // Scope the temporary collision index to the pass. Include distant owner
 // placements when their rotated frame could extend into the approaches.
 const nearby=layout.items.filter(p=>{
  const frame=p.frame??ASSET_BY_ID.get(p.assetId);
  if(!frame)return false;
  const size=p.footprint??{width:0,depth:0};
  const margin=p.scale*(Math.max(frame.width,size.width)+Math.max(frame.height,size.depth));
  return p.y-margin< -3600&&p.x+margin> -4200&&p.x-margin<100;
 });
 const local={...layout,items:nearby};
 const result:Placement[]=[];
 function place(kind:Kind,x:number,y:number,scale:number,flipX=false){
  const assetId='art_'+art[kind],asset=ASSET_BY_ID.get(assetId)!;
  const id='wind-grove-'+(-x)+'-'+(-y);
  if(seen.has(id))return;
  const spacing=asset.solid?Math.max(70,asset.width*scale*.44):42;
  if(Math.hypot(x-layout.spawn.x,y-layout.spawn.y)<spacing+42||
     nearby.some(p=>Math.abs(x-p.x)<spacing&&Math.abs(y-p.y)<spacing*.77)||
     asset.solid&&layoutBlocked(local,x,y,spacing))return;
  const p:Placement={id,assetId,x,y,scale,solid:asset.solid,role:'prop',roof:'auto'};
  if(flipX)p.flipX=true;
  if(asset.groundDetail){p.layer=-6;p.allowTransparency=false}
  seen.add(id);result.push(p);
  return p;
 }
 for(const [kind,x,y,scale,flip] of pins)place(kind,x,y,scale,flip);
 for(const p of result.slice()){
  if(!p.solid)continue;
  const seed=Math.abs(p.x*17+p.y*31),side=seed%2?1:-1;
  const tree=p.assetId.startsWith('art_tree_'),wet=p.assetId.includes('birch')||p.assetId.includes('moss');
  const mix=patches[wet?2:tree?0:1],spread=tree?68:ASSET_BY_ID.get(p.assetId)!.width*p.scale*.42;
  for(let i=0;i<(seed%3?2:1);i++){
   const x=p.x+Math.round(spread*(i?-side:side)),y=p.y+27+((seed+i*37)%70);
   if(result.some(q=>Math.abs(q.x-x)<66&&Math.abs(q.y-y)<44))continue;
   place(mix[(seed+i)%3],x,y,.56+(seed+13*i)%41/100,side===1);
  }
 }
 return result;
}
