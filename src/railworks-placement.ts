import {DEPOT_WAGONS} from './depot-rail-plan';
import {previousYardPoint,yardPoint,yardUnit} from './depot-space';
import {MAX_LAYOUT_ITEMS} from './layout-limits';
import {usesPaintedHomeTerrain} from './terrain-art';
import type {Placement,WorldLayout} from './world-layout';

export function placeRailworks(layout:WorldLayout):WorldLayout{
 if(layout.railworksVersion===2||!usesPaintedHomeTerrain(layout.terrainImage)||
    !layout.items.some(p=>p.id.startsWith('world-plant-v1-factory-ridge-')))return layout;
 const pieces:Placement[]=[];
 function place(kind:string,id:string,p:{x:number;y:number},scale=1,rotation=0){
  pieces.push({id:'railworks-'+id,assetId:'railworks-'+kind,...p,scale,rotation:(rotation+360)%360,solid:true,role:'prop',roof:'auto'});
 }
 place('engine-shed','engine-shed',yardPoint(1230,388));
 place('signal-house','control-room',yardPoint(877,148));
 place('parts-store','upper-stores',yardPoint(1153,164),1.25);
 place('parts-store','west-workbench',yardPoint(490,178),.95);
 place('parts-store','parts-library',yardPoint(256,685),1.15);
 place('parts-store','west-shelter',yardPoint(255,363),.88);
 place('gantry','wreck-crane',yardPoint(223,527));
 place('dispatch-platform','dispatch-platform',yardPoint(1210,531),1,-13);
 place('signal-house','points-cabin',yardPoint(1094,728),.65);
 place('transformer','upper-power',yardPoint(1040,276));
 place('test-bench','upper-calibration',yardPoint(904,272));
 place('test-bench','upper-diagnostics',yardPoint(931,271));
 place('shear','salvage-shear',yardPoint(148,509));
 place('spares','reclaim-counter',yardPoint(344,664));
 for(const car of DEPOT_WAGONS)place(car.kind,car.id,car.center,1,car.rotation);
 if(layout.railworksVersion===1){
  const defaults=new Map(pieces.map(p=>[p.id,p])),origin=yardPoint(0,0);
  const items=layout.items.map(item=>{
   const next=defaults.get(item.id);
   if(!next)return item;
   const old=previousYardPoint((next.x-origin.x)/yardUnit,(next.y-origin.y)/yardUnit);
   // Only move unedited factory positions. Existing transforms and removals belong to the editor.
   return Math.hypot(item.x-old.x,item.y-old.y)<3?{...item,x:next.x,y:next.y}:item;
  });
  return {...layout,items,railworksVersion:2};
 }
 const ids=new Set(layout.items.map(p=>p.id));
 const additions=pieces.filter(p=>!ids.has(p.id));
 if(layout.items.length+additions.length>MAX_LAYOUT_ITEMS)return layout;
 return {...layout,railworksVersion:2,items:[...layout.items,...additions]};
}
