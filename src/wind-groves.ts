import {ASSET_BY_ID} from './world-assets';
import {layoutBlocked,type Placement,type WorldLayout} from './world-layout';

// A pocket of birch survives around the spring. The upper, exposed shoulders
// lose their broad leaves and most of their soil before the ore seam.
const art={
 rowan:'tree_rowan_bent',willow:'tree_willow_forked',pool:'puddle_lobed',reed:'foliage_world_reed_cluster',
 flowers:'foliage_world_bluebell_patch',rock:'rock_flat_river_slab',marker:'rock_weathered_standing_stone',
 carrot:'forage_wild_carrot',pine:'tree_pine',lean:'tree_pine_bent',fork:'tree_pine_branching',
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
 // The lower garden is sheltered from the east by birch and ground ivy.
 ['birch',-1128,-7402,.94],['white',-593,-7272,1.01,true],['shelf',-841,-7382,.98],
 ['sword',-1010,-7248,.89],['ivy',-1328,-7338,.77],['fern',-1493,-7168,.82],
 ['white',-390,-6950,1.02],['birch',-517,-6811,.83],['moss',-384,-6632,1.07],
 ['sword',-542,-7073,.81],['ivy',-1092,-7087,.78],['pebbles',-998,-6768,.64],
 ['grass',-1428,-6914,.82],['fern',-766,-6667,.74],['juniper',-1089,-6585,.81],
 ['log',-1394,-6436,.91],['berry',-1616,-6528,1.02],['white',-1017,-6326,.94],
 ['berry',-802,-6419,.98],['birch',-549,-6288,.98,true],['white',-366,-6464,.97],
 ['sword',-1456,-6348,.91],['ivy',-1803,-6456,.85],['fern',-1328,-6559,.87],
];

// The upper pass has two walks. Silhouettes and vegetation change at each
// bend. Low plants occupy the sightline, larger trees frame the approaches.
const north:readonly Pin[]=[
 // Lower garden. Only ground cover gets added on previously occupied land.
 ['ivy',-1210,-7000,.86,true],['fern',-1354,-7132,.76],['grass',-1060,-6633,.92],
 ['sage',-1188,-6771,.76],['ivy',-880,-7080,.72],['pebbles',-945,-6606,.7],
 ['grass',-2241,-7835,1.04],['heath',-2327,-7654,.91],['scree',-2590,-7985,.78],
 ['pebbles',-2869,-8189,.65],['sage',-3200,-8003,.85],['tussock',-2215,-7811,.61],

 // Basalt notch and header tank. A worked seam in the west cliff and a
 // few broken pines flank the old pressure main.
 ['pine',-3686,-8737,1.14],['lean',-3506,-8650,.86,true],['granite',-3206,-8684,.91],
 ['scree',-3050,-8606,.89,true],['snag',-3627,-9010,1.13],['ore',-3389,-8911,1.05],
 ['crag',-3232,-9060,1.23,true],['ridge',-3589,-9222,1.12],['scree',-3103,-8891,.87],
 ['ore',-2997,-9020,.92],['shelf',-2872,-9204,.92],['heath',-2801,-8942,1.13],
 ['scree',-2749,-9121,.75],['juniper',-3481,-8781,.81],['sage',-3131,-8740,.88],
 ['pebbles',-2595,-8936,.66,true],['scree',-2301,-8803,1.08],['basalt',-2111,-8694,1.11,true],
 ['heath',-2053,-8780,.88],['pine',-1569,-8799,.93,true],['crag',-1532,-9076,.91],
 ['tussock',-1880,-8915,.84],['fork',-1466,-9365,1.15,true],['lean',-1620,-9270,.84],
 ['basalt',-1510,-9520,.95],['grass',-1792,-9465,.82],['snag',-2408,-9362,.86],
 ['pebbles',-2352,-9091,.55],['juniper',-2378,-9338,.85],['scree',-2210,-9380,.84],
 ['heath',-1965,-9160,.69],['grass',-2058,-8937,.7],['sage',-2638,-9280,.92,true],

 // The shelter is tucked beneath a spur. The bare western ridge turns
 // into white trunks and then an orchard on the walk back down.
 ['granite',-3534,-9490,1.2,true],['fork',-3646,-9664,1.08],['lean',-3384,-9570,.95],
 ['log',-3227,-9416,1.12,true],['lean',-3123,-9560,.9,true],['berry',-3090,-9701,1.03],
 ['moss',-3446,-9814,1.25],['crag',-3210,-9915,1.18],['scree',-3064,-9855,.82,true],
 ['pine',-3621,-10130,.99],['fork',-3467,-10263,1.13,true],['birch',-3304,-10127,.98],
 ['shelf',-3051,-10111,.9],['fern',-2891,-10046,.92],['ivy',-3175,-10233,.91],
 ['heath',-2656,-9793,.82],['tussock',-2530,-9941,.77],['log',-2246,-9610,1.1],
 ['pine',-2458,-9773,.99],['lean',-2288,-9808,1.18],['fork',-2172,-9700,.83,true],
 ['moss',-2228,-9905,1.09],['grass',-2308,-9495,.86],['heath',-2196,-9764,.62],
 ['scree',-1676,-9628,.92],['crag',-1602,-9822,1.2],['snag',-1473,-9977,.89],
 ['apple',-1646,-10186,.94,true],['berry',-1619,-10050,.87],['ivy',-1778,-10130,.73],
 ['apple',-2205,-10143,.87],['rowan',-2394,-10198,1.01,true],['apple',-2144,-10416,1.13],
 ['grass',-2146,-10267,.75],['berry',-2069,-10123,.98],['heath',-2495,-10255,.84],
 ['fern',-2592,-10060,.93],['tussock',-2347,-10429,.79,true],['sword',-2085,-10528,.75],

 // A sheltering crescent, with one old fruit tree outside the windbreak.
 ['crag',-3684,-10367,.95],['birch',-3543,-10503,1.13,true],['apple',-3446,-10436,.88],
 ['berry',-3479,-10337,.98],['fern',-3327,-10354,.88],['sword',-3226,-10445,.76],
 ['moss',-3626,-10770,1.13],['white',-3454,-10724,.9],['ivy',-3486,-10648,.92],
 ['birch',-3220,-10844,1.1],['log',-2938,-10938,1.08],['ivy',-2886,-10777,1.04],
 ['white',-2773,-10814,.94,true],['grass',-2856,-10315,.73],['fern',-3068,-10321,.69],
 ['sword',-3072,-10823,.8],['pebbles',-2649,-10408,.75],['tussock',-2550,-10538,.62],
 ['birch',-2274,-10635,1.03],['shelf',-2308,-10515,.87,true],['ivy',-2198,-10474,.94],
 ['grass',-2441,-10474,.82],['fern',-2374,-10648,.98],['carrot',-2055,-10658,1],
 ['log',-1588,-10433,.95],['birch',-1458,-10507,1.07],['white',-1566,-10664,.96,true],
 ['berry',-1606,-10792,1.07],['fern',-1935,-10455,.89],['ivy',-1855,-10335,.87],

 // Water seeping through a broken bank, low willow growth on the damp
 // side and moss-covered shelves climbing toward the open spring.
 ['pine',-3547,-11032,1.1,true],['fork',-3392,-10908,.91],['rowan',-3162,-11144,.81],
 ['moss',-2950,-11184,1.23],['grass',-3030,-11118,.94],['shelf',-2829,-11012,.93],
 ['fern',-2680,-11073,1.14],['sword',-3172,-11022,.88,true],['berry',-3545,-11157,1.06],
 ['granite',-2161,-11070,.97],['willow',-2027,-10770,.94,true],['reed',-2087,-10895,.98],
 ['grass',-2453,-10887,.77],['ivy',-2399,-10715,.92],['moss',-1579,-10975,.98],
 ['shelf',-1549,-11212,1.21,true],['ivy',-1718,-11141,.87],['grass',-1919,-11035,.97],
 ['tussock',-2108,-11332,.83],['pool',-2237,-11196,.88],['reed',-2291,-11125,.75,true],
 ['flowers',-2604,-11185,.86],['fern',-2666,-11341,1.16],['moss',-2518,-11393,.88],
 ['ridge',-3575,-11397,1.05],['granite',-3338,-11332,.81],['fork',-3672,-11573,1.2],
 ['pine',-3414,-11637,1.01,true],['birch',-3249,-11453,.95],['white',-3032,-11513,1.06],
 ['moss',-2816,-11447,.93],['log',-2931,-11722,1.1],['ivy',-3135,-11669,.93],
 ['heath',-3382,-11531,.76],['juniper',-3164,-11771,.84],['willow',-2656,-11594,.87],
 ['reed',-2573,-11518,.77],['fern',-2746,-11672,.93],['pebbles',-2471,-11601,.78],
 ['shelf',-1643,-11466,.86,true],['willow',-1518,-11690,1.05,true],
 ['pool',-1667,-11600,.8],['reed',-1704,-11626,.88],['ivy',-1595,-11790,1.05],
 ['rock',-1669,-11974,.95],['sword',-1582,-12041,.76],['reed',-1826,-11640,.8],
 ['rock',-2512,-11780,.89,true],['pool',-1993,-11894,.87],['sword',-1894,-11800,.63],
 ['reed',-2042,-11930,.95],['ivy',-2345,-11933,.89],['log',-2296,-12078,1.07],
 ['moss',-2109,-12110,.99],['flowers',-1979,-12028,.85],['white',-2434,-12218,.97,true],

 // The stones on the last rise mark the last carrier's path to the bell.
 // Leave the skyline behind the arch clear.
 ['lean',-3571,-11865,1.14],['crag',-3342,-11980,.98],['granite',-3058,-11905,1.07],
 ['pine',-2841,-12027,.86],['fork',-2751,-11928,1.02,true],['flowers',-2673,-11997,.89],
 ['shelf',-2772,-12086,.9],['heath',-3240,-11828,.8],['scree',-3393,-12094,.94,true],
 ['ridge',-3610,-12238,1.02],['pine',-3336,-12228,1.21,true],['ore',-3183,-12202,.98],
 ['heath',-3005,-12145,.94],['sage',-3241,-12280,.81],['grass',-3090,-12345,.97],
 ['scree',-2715,-12302,.99],['marker',-2715,-12443,1.13],['flowers',-2646,-12479,.79],
 ['marker',-3159,-12514,.87,true],['flowers',-3087,-12471,.75],['scree',-2443,-12170,.83],
 ['grass',-2212,-12215,.68,true],['scree',-2155,-12429,.78],['birch',-1578,-12226,1.07],
 ['moss',-1704,-12432,1.13],['rowan',-1928,-12474,1.03],['apple',-1579,-12609,.99],
 ['berry',-1832,-12613,1],['log',-2072,-12588,1],['tussock',-2344,-12511,1],
 ['granite',-3589,-12554,1.21],['lean',-3446,-12494,1.04],['pine',-3676,-12789,1.21],
 ['fork',-3412,-12720,.96,true],['heath',-3410,-12622,.83],['scree',-3585,-12867,.76],
 ['grass',-2433,-12670,.77],['pine',-2193,-12764,1.04,true],['fork',-2024,-12858,.96],
 ['scree',-1966,-12708,.65],['crag',-1631,-12856,.95],['ridge',-3629,-13150,1.06],
 ['basalt',-3301,-13014,.96],['crag',-3372,-13259,.87],['scree',-3513,-13057,.88],
 ['granite',-2188,-13098,.87],['ridge',-1920,-13171,.94],['basalt',-1616,-13064,1.14],
 ['scree',-2197,-13005,1.01],['heath',-1997,-12993,.98],['ore',-1732,-13248,.89],
];

// Keep the feet organic. Each patch has a long and a short side. No random
// state is consumed, so a skipped prop never shifts later harvest IDs.
const patches:readonly (readonly Kind[])[]=[
 ['grass','heath','tussock'],['pebbles','scree','sage'],['fern','ivy','sword'],
];
function grovePin(kind:Kind,x:number,y:number,scale:number,flipX=false):Placement{
 const assetId='art_'+art[kind],asset=ASSET_BY_ID.get(assetId)!;
 const id='wind-grove-'+(-x)+'-'+(-y);
 const p:Placement={id,assetId,x,y,scale,solid:asset.solid,role:'prop',roof:'auto'};
 if(flipX)p.flipX=true;
 if(asset.groundDetail){p.layer=-6;p.allowTransparency=false}
 return p;
}

// Used only as original transforms for identifying untouched editor placements.
export function stockWindGrovePins(){
 return [...pins,...north].map(pin=>grovePin(...pin));
}

export function windGroves(layout:WorldLayout,upper=false):Placement[]{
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
  const p=grovePin(kind,x,y,scale,flipX),asset=ASSET_BY_ID.get(p.assetId)!,id=p.id;
  if(seen.has(id))return;
  const spacing=asset.solid?Math.max(70,asset.width*scale*.44):42;
  if(Math.hypot(x-layout.spawn.x,y-layout.spawn.y)<spacing+42||
     nearby.some(p=>Math.abs(x-p.x)<spacing&&Math.abs(y-p.y)<spacing*.77)||
     asset.solid&&layoutBlocked(local,x,y,spacing))return;
  seen.add(id);result.push(p);
  return p;
 }
 for(const [kind,x,y,scale,flip] of upper?north:pins)place(kind,x,y,scale,flip);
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
