import {flights} from './wind-ridge';
import type {Placement,WorldLayout} from './world-layout';

// Original IDs are also loot and harvest keys. Alter only the stock transforms.
const move:Record<string,[number,number,number?,number?]>={
 // Approach
 'lunch':[-2510,-4930,1.46],
 'ridge-2358-5734':[-2162,-5624,.85,-10],
 'ford':[-2015,-5520,.72],
 'ridge-2446-6392':[-2460,-6308,.93,11],
 'post-rise':[-2650,-6035],
 // Inlet and notch
 'inlet':[-2537,-7670,.68,344],
 'ridge-2475-7856':[-2448,-7859,.88,-19],
 'stone-pass':[-2253,-7924,.9],
 'post-notch':[-2730,-8325],
 'scree-line':[-2900,-8717,.64,309],
 'riser':[-2550,-8922,.68,334],
 'outlet':[-2484,-9228,.74,26],
 'stone-spout':[-2010,-9312,.83],
 'stone-fall':[-1940,-8860,.75],
 'crest':[-1325,-7730,.95],
 'kindling':[-1510,-7104,.86],
 // Old aqueduct
 'ridge-2842-9570':[-2820,-9545,.98,-24],
 'ridge-2867-9822':[-2874,-9750,.76,13],
 'main':[-2998,-9697,.69,78],
 'post-bank':[-2660,-9790],
 'bank':[-2531,-10004,.7,121],
 'boots':[-3073,-10460,1.25],
 'firewood':[-2664,-10528,1.04],
 'post-cot':[-3180,-10410],
 'ridge-2609-10688':[-2605,-10663,.95,0],
 'bank-head':[-2398,-10794,.66,103],
 // Thermal spring
 'ridge-2451-11015':[-2518,-10972,.84,35],
 'leak':[-2131,-11240,.77,125],
 'post-runoff':[-2517,-11183],
 'feed':[-2402,-11577,.67,304],
 'bail':[-2316,-11774,.81],
 'ridge-2367-11836':[-2455,-11949,.86,-14],
 'stone-steps':[-2220,-12154,.89],
 // The crest and bell
 'post-knoll':[-3120,-12175],
 'ridge-2940-12273':[-2890,-12231,.88,-28],
 'ridge-2971-12461':[-2975,-12410,1.05,6],
 'ridge-2770-12778':[-2528,-12746,.9,-21],
 'stone-end':[-3076,-12654,.83],
 'post-bench':[-2513,-12568],
 'tools':[-2958,-12726,1.03]
};

// Preserve owner edits, even if a prop was only rotated, tiered or locked.
function original(p:Placement,source:Placement){
 return p.assetId===source.assetId&&p.x===source.x&&p.y===source.y&&p.scale===source.scale&&
  p.role===source.role&&p.solid===source.solid&&p.roof===source.roof&&
  (p.rotation??0)===(source.rotation??0)&&(p.layer??0)===(source.layer??0)&&
  !!p.flipX===!!source.flipX&&p.allowTransparency===source.allowTransparency&&
  !(p.flipY||p.locked||p.frame||p.tierPositions||p.collision||p.footprint);
}
// Two pines and a birch screened the descending footpath. The old
// moss boulder was entirely buried under the western shoulder.
const grove=[
 ['tree_pine_bent',-1924,-8049,1.09,false,-2124,-8149,1.09],
 ['tree_pine_branching',-1760,-7959,.86,false,-1720,-7919,.86],
 ['tree_birch_bent',-2434,-12218,.97,true,-2314,-12518,.8],
 ['rock_moss_capped_boulder',-3626,-10770,1.13,false,-3240,-10820,.88],
] as const;

export function dressWindPass(items:Placement[],spawn:WorldLayout['spawn'],stock:Placement[]){
 const old=new Map(stock.map(p=>[p.id,p]));
 for(const [x,y,scale,r] of flights){
  const id='wind-ridge-'+(-x)+'-'+(-y);
  old.set(id,{id,x,y,assetId:'wind-steps',scale,solid:false,layer:-6,allowTransparency:false,
   rotation:(360+r)%360,role:'prop',roof:'auto'});
 }
 const trees=new Map<string,Placement>();
 for(const [name,x,y,scale,flipX,u,v,size] of grove){
  const id='wind-grove-'+(-x)+'-'+(-y);
  const base:Placement={id,x,y,scale,assetId:'art_'+name,solid:true,role:'prop',roof:'auto',...(flipX?{flipX}:{})};
  old.set(id,base);
  trees.set(id,{...base,x:u,y:v,scale:size});
 }
 const ids=new Set(items.map(p=>p.id));
 const placed=items.map(p=>{
  const source=old.get(p.id);
  if(!source||!original(p,source))return p;
  const pin=trees.get(p.id);
  if(pin){
   // Reserve room for the owner’s spawn and the use face on a moved
   // fixture. The closest stock solid to any of these pins is 171 units away.
   if(Math.hypot(pin.x-spawn.x,pin.y-spawn.y)<265)return p;
   const occupied=items.some(q=>q.solid&&q!==p&&
    Math.abs(q.x-pin.x)<160&&Math.abs(q.y-pin.y)<160&&
    Math.hypot(q.x-pin.x,q.y-pin.y)<160);
   return occupied?p:pin;
  }
  const shift=move[p.id.slice(5)];
  if(!shift)return p;
  const [x,y,scale=p.scale,rotation=p.rotation]=shift;
  return {...p,x,y,scale,...(rotation!==undefined?{rotation:(rotation+360)%360}:{})};
 });
 // Low lanterns at the two forks on the way back. Keep the ledge itself
 // dark between shelters, with only a cairn marking the upper exit.
 function place(name:string,assetId:string,x:number,y:number,scale:number,flipX=false){
  const id='wind-bank-'+name;
  if(ids.has(id)||Math.hypot(x-spawn.x,y-spawn.y)<180)return;
  placed.push({id,assetId,x,y,scale,solid:false,role:'prop',roof:'auto',...(flipX?{flipX}:{})});
 }
 place('orchard','wind-post',-1696,-10124,.87,true);
 place('garden','wind-post',-878,-6880,.89);
 place('ledge','wind-cairn',-1680,-11310,.81,true);
 place('press','smallholding-kindling',-2048,-10224,.7);
 place('trug','art_hq_supply_bundle',-2006,-10304,.74,true);
 return placed;
}
