import type {Placement,WorldLayout} from './world-layout';

// Coordinates are the feet of each outcrop. The foreground peaks start
// lower down the slope so the bare granite rises into view before the snow.
type RidgePin=readonly [string,number,number,number,boolean?];
const faces:readonly RidgePin[]=[
 ['tooth',-3160,-5655,.74],['tooth',-1760,-5840,.67,true],
 ['tooth',-3290,-6140,1.06],['tooth',-3190,-6630,.71,true],
 ['scarp',-1520,-6240,.63,true],['tooth',-1780,-6490,.61],
 ['rampart',-3510,-7050,.88],['tooth',-3670,-7670,.95,true],
 ['tooth',-1915,-7210,.52,true],['rampart',-1395,-7920,.69,true],
 // Looking north above the pump. Leave the western iron pocket open.
 ['rampart',-3500,-8490,1.1],['tooth',-3300,-8390,.67,true],
 ['scarp',-2290,-8430,.85,true],['tooth',-2040,-8310,.54],
 ['tooth',-3715,-9200,.9,true],['scarp',-1422,-9000,.83],
 ['rampart',-1482,-9480,.79,true],['scarp',-3440,-9640,1.03],
 ['tooth',-3600,-9780,.95],['tooth',-2290,-9880,.78,true],
 // Open up over the orchard, where the return route slips behind the spur.
 ['scarp',-3680,-10403,.77,true],['rampart',-1400,-9870,.94],
 ['rampart',-3680,-10730,1.08],['tooth',-1360,-10533,.97,true],
 ['tooth',-3220,-11191,.79],['scarp',-1507,-11140,.85,true],
 ['rampart',-3440,-11708,1.19,true],['scarp',-2915,-11440,.82],
 ['tooth',-1460,-11520,.76,true],['rampart',-1405,-12250,.97],
 // The saddle. The eastern face carries the answering light.
 ['scarp',-3420,-11880,.93,true],['rampart',-3590,-12570,1.12],
 ['scarp',-1710,-12427,.75],['tooth',-3190,-12820,.72],
 ['rampart',-3480,-12750,1.01,true],['scarp',-2060,-12928,1.04],
 ['rampart',-3200,-13121,.89],['tooth',-2390,-13145,.83,true],
];
const conifers:readonly RidgePin[]=[
 ['fir',-2885,-5760,.77],['fir',-1860,-6060,.78,true],['fir',-3040,-6374,1.16],
 ['fir',-2665,-6495,.76],['fir',-1867,-7328,.94],['spruce',-3509,-7325,.8],
 ['fir',-3217,-8110,1.03],['spruce',-2241,-8340,.65,true],['fir',-3070,-8630,.74],
 ['spruce',-3662,-8708,1.16],['fir',-3150,-9058,.86],['spruce',-1512,-8998,.81,true],
 ['spruce',-3500,-9320,1.15],['fir',-3314,-9390,.79,true],['spruce',-1480,-9690,1.16],
 ['spruce',-3330,-9784,1],['fir',-3534,-9904,.73],['spruce',-2306,-9740,.88,true],
 ['spruce',-3556,-10328,.97],['fir',-2375,-10307,.79],['fir',-1484,-10434,1.07],
 ['spruce',-3530,-10714,1.08],['spruce',-3138,-10960,.88,true],['fir',-2220,-10810,.83],
 ['fir',-3367,-11147,1.17],['spruce',-1474,-10928,1.24],['fir',-2806,-11240,.82],
 ['spruce',-3180,-11410,1.23],['spruce',-1458,-11348,.91,true],['fir',-2640,-11618,.77],
 ['spruce',-2850,-11816,1.16],['fir',-3154,-11874,.88,true],['spruce',-1467,-11955,1.2],
 ['spruce',-3442,-12134,1.07],['fir',-3264,-12039,.76],['spruce',-1637,-12157,.84],
 ['spruce',-3420,-12430,1.21,true],['fir',-3228,-12455,.79],['fir',-1919,-12342,.91],
 ['spruce',-3334,-12632,1.23],['spruce',-2214,-12657,.92,true],
 ['fir',-3194,-12700,.81],['fir',-2037,-12690,1.15,true],
];
// Flights follow the rake of the hill, with level landings at the turns.
export const flights=[
 [-2358,-5734,.74,-15],[-2446,-6392,.88,21],[-2475,-7856,.86,-12],
 [-2881,-8394,1,3],[-2842,-9570,.89,-21],[-2867,-9822,.76,13],
 [-2609,-10688,.9,-3],[-2451,-11015,.86,29],[-2367,-11836,.88,-15],
 [-2940,-12273,.93,-19],[-2971,-12461,.83,12],[-2770,-12778,1.12,0],
] as const;
export function ridgePlacements(layout:WorldLayout){
 const ids=new Set(layout.items.map(p=>p.id));
 // Two stock trees at the hairpin covered the entire upper crossing.
 // Keep their IDs and harvest state. Leave any customised trees untouched.
 const items=layout.items.map(p=>{
  if(p.rotation||p.flipY||p.locked||p.allowTransparency!==undefined||p.tierPositions||p.collision||p.frame||p.footprint||p.layer||p.roof!=='auto'||!p.solid||p.role!=='prop'||p.id!=='wind-grove-'+(-p.x)+'-'+(-p.y))return p;
  if(p.x===-2841&&p.y===-12027&&p.assetId==='art_tree_pine'&&p.scale===.86&&!p.flipX)return {...p,x:-3008,y:-11752,scale:.75};
  if(p.x===-2751&&p.y===-11928&&p.assetId==='art_tree_pine_branching'&&p.scale===1.02&&p.flipX)return {...p,x:-3128,y:-11595};
  return p;
 });
 function place(kind:string,x:number,y:number,scale:number,flipX=false,rotation=0){
  const id='wind-ridge-'+(-x)+'-'+(-y);
  if(ids.has(id)||Math.hypot(x-layout.spawn.x,y-layout.spawn.y)<350)return;
  const solid=kind!=='steps';
  items.push({id,assetId:'wind-'+kind,x,y,scale,solid,role:'prop',roof:'auto',
   ...(flipX?{flipX}:{}),...(!solid?{layer:-6,allowTransparency:false,rotation:(360+rotation)%360}:{})});
 }
 for(const pin of faces)place(...pin);
 for(const pin of conifers)place(...pin);
 for(const [x,y,scale,r] of flights)place('steps',x,y,scale,false,r);
 return items;
}
