import {EVACUATION_BACKPACK_ID,EVACUATION_BACKPACK_WIDTH,EVACUATION_BACKPACK_ANCHOR} from './evacuation-van-art';
import type {WorldAsset} from './world-assets';
import type {CollisionPoint} from './asset-collision';

export const isLootBackpack=(id:string)=>id===EVACUATION_BACKPACK_ID||id==='wind-satchel';
export const WIND_HARNESS='/survival/equipment/rescue-harness-v1.webp';
const url=(part:string)=>'/survival/wind-pass-v1/'+part+'.webp';
export const WIND_SLAB=url('slab');
export const WIND_MASSIF=url('massif'),WIND_SPUR=url('spur'),WIND_DIVIDE=url('divide'),WIND_CUTS=url('cuts');
export const WIND_VERGE=url('verge');
export const WIND_WALL=url('wall');
export const WIND_ACCENTS=url('accents'),WIND_GORGE=url('gorge');
export const WIND_ROTOR=url('rotor'),WIND_LAMP=url('lamp');

// Normalized solid polygons follow the ground contact, never the canopy.
// The pump frame includes clearance above the axle for the rotating sail.
function part(id:string,name:string,w:number,h:number,width:number,points:CollisionPoint[],anchor=.5):WorldAsset{
 return {id:'wind-'+id,name,group:'Wind Pass',image:url(id),crop:[0,0,w,h],anchor:[anchor*w,.985*h],
  width,height:width*h/w,role:'prop',body:[],solid:!!points.length,allowTransparency:true,
  collision:{paths:points.length?[{closed:true,points}]:[],lineWidth:.008}};
}
// Different crags share a talus skirt. Their high faces can cover a walker
// on the far side, but only the rock at ground level closes the path.
function crag(id:string,name:string,w:number,h:number,width:number,height:number){
 return {...part(id,name,w,h,width,[[.12,.8],[.61,.75],[.89,.81],[.93,.92],[.64,.98],[.23,.98],[.06,.93]]),
  height,sortPoint:[.5,.94] as [number,number]};
}
// Pack the cut and the existing Scots pine stump directly below each
// crown. Chopping and regrowth never need a second texture request.
const spruce=part('spruce','Snow-laden spruce',286,344,312,[[.41,.928],[.56,.92],[.63,.985],[.36,.985]]);
const fir=part('fir','Wind-bent fir',258,349,245,[[.39,.912],[.53,.9],[.57,.974],[.35,.985]],.45);
function timber(a:WorldAsset,x:number,y:number,hp:number){
 const h=a.crop[3],base=a.anchor;
 return {id:a.id,name:a.name,image:a.image,worldWidth:a.width,hp,cutHeight:69,
  size:[a.crop[2],h+98],damageRect:[x,y,29,30],frames:[
   {crop:a.crop,anchor:base},
   {crop:[138,h+3,29,30],anchor:[base[0]-x,base[1]-y]},
   {crop:[0,h+3,132,94],anchor:[63,69]},
  ]};
}
export const windTrees=[timber(spruce,146,261,120),timber(fir,111,277,90)];
// A single walkable ford. Trace the wet edge clockwise and the projecting
// stones counter-clockwise, so the same contours cut dry holes in Skia.
const poolPoints=(points:number[][])=>points.map(([x,y])=>[x/640,y/300]);
const pools={...part('pools','Mineral shallows',640,300,640,[]),groundDetail:true,puddle:{
 water:poolPoints([[30,270],[81,215],[67,184],[74,158],[46,141],[66,123],[91,113],[113,87],[184,79],[225,111],[258,126],[297,123],[321,116],[357,128],[379,125],[411,105],[436,79],[481,58],[536,68],[552,108],[533,136],[504,148],[414,175],[428,197],[378,211],[327,255],[250,239],[214,229],[117,233]]),
 islands:[
  [[109,212],[135,222],[178,208],[167,196],[137,195]],
  [[166,181],[199,196],[243,181],[226,161],[194,161]],
  [[231,163],[249,171],[265,163],[251,157]],
  [[249,147],[286,163],[319,149],[301,135],[268,135]],
  [[326,166],[358,180],[393,185],[411,177],[404,151],[353,148]],
  [[482,119],[503,126],[536,107],[524,102]],
 ].map(poolPoints),
}};
export const windAssets=[
 crag('fell','Mossy fell',318,640,468,706),
 crag('buttress','Granite buttress',346,660,574,740),
 crag('crown','Glacial crown',360,666,535,685),
 pools,
 crag('tooth','Granite teeth',318,729,468,706),
 crag('rampart','Striated ridge',374,722,574,740),
 crag('scarp','Snow shelf',360,669,535,685),
 spruce,fir,
 {...part('steps','Old pass steps',289,309,207,[]),height:131,groundDetail:true},
 {...part('pipe','Exposed water main',495,97,352,[]),groundDetail:true},
 {...part('slab','Pump flagstones',650,153,526,[]),groundDetail:true},
 part('cairn','Ridge cairn',190,163,109,[]),
 // Same latch and contact as the evacuation bag. At 65 world units, a 192px
 // copy keeps headroom for zoom without streaming the 1254px original.
 {...part('satchel','School satchel',192,192,EVACUATION_BACKPACK_WIDTH,[]),
  anchor:EVACUATION_BACKPACK_ANCHOR.map(v=>v*192),allowTransparency:false},
 part('pump','Wind pump',550,788,504,[[.23,.89],[.77,.89],[.8,.99],[.2,.99]]),
 part('tank','Header tank',478,631,292,[[.06,.74],[.94,.74],[.97,.99],[.03,.99]]),
 // Sort at the wheels. The scarf below them lies on the ground, so a reader
 // standing on it must be in front of the cart even at the collision stop.
 {...part('cart','School cart',376,391,208,[[.05,.46],[.61,.39],[.9,.65],[.8,.84],[.17,.77]]),sortPoint:[.5,.8] as [number,number]},
 part('tent','Rescue bivouac',590,426,428,[[.23,.6],[.83,.61],[.96,.93],[.07,.96]]),
 part('bench','Harness bench',324,232,186,[[.08,.68],[.92,.68],[.92,.99],[.08,.99]]),
 part('spring','Stone cistern',416,329,239,[[.03,.6],[.2,.43],[.8,.43],[.97,.6],[.93,.84],[.72,.98],[.22,.94],[.07,.82]]),
 // Separate stone footings so the player can walk beneath the bell.
 {...part('bell','School bell',384,384,420,[]),solid:true,
  collision:{lineWidth:.008,paths:[.173,.824].map(x=>({closed:true,points:[
    [x-.075,.782],[x+.075,.782],[x+.106,.98],[x-.106,.98]
  ] as CollisionPoint[]}))}},
 part('post','Rescue pennant',256,335,149,[],.24),
];
