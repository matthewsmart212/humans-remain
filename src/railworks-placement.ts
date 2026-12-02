import {placeYardFixtures} from './railworks-yard-fixtures';
import {placeSurveyFoliage} from './railworks-foliage';
import {DEPOT_WAGONS} from './depot-rail-plan';
import {previousYardPoint,yardPoint,yardUnit} from './depot-space';
import {MAX_LAYOUT_ITEMS} from './layout-limits';
import {usesPaintedHomeTerrain} from './terrain-art';
import type {Placement,WorldLayout} from './world-layout';

const legacy:Record<string,string>={'railworks-control-room':'signal-house','railworks-parts-library':'parts-store',
 'railworks-incoming-2':'flatcar','railworks-incoming-3':'flatcar','railworks-incoming-4':'flatcar'};

export function placeRailworks(layout:WorldLayout):WorldLayout{
 if(!usesPaintedHomeTerrain(layout.terrainImage)||
    !layout.items.some(p=>p.id.startsWith('world-plant-v1-factory-ridge-')))return layout;
 if(layout.railworksVersion===4)return placeYardFixtures(placeSurveyFoliage(layout));
 const pieces:Placement[]=[];
 function place(kind:string,id:string,p:{x:number;y:number},scale=1,rotation=0){
  pieces.push({id:'railworks-'+id,assetId:'railworks-'+kind,...p,scale,rotation:(rotation+360)%360,solid:true,role:'prop',roof:'auto'});
 }
 place('engine-shed','engine-shed',yardPoint(1230,388));
 place('control-house','control-room',yardPoint(877,148));
 place('parts-store','upper-stores',yardPoint(1153,164),1.25);
 place('parts-store','west-workbench',yardPoint(490,178),.95);
 place('sorting-sheds','parts-library',yardPoint(256,685),1.15);
 place('parts-store','west-shelter',yardPoint(255,363),.88);
 place('gantry','wreck-crane',yardPoint(223,527));
 place('dispatch-platform','dispatch-platform',yardPoint(1210,531),1,-13);
 place('signal-house','points-cabin',yardPoint(1094,728),.65);
 place('transformer','upper-power',yardPoint(1040,276));
 place('test-bench','upper-calibration',yardPoint(904,272));
 place('test-bench','upper-diagnostics',yardPoint(931,271));
 place('shear','salvage-shear',yardPoint(148,509));
 place('spares','reclaim-counter',yardPoint(400,674));
 for(const car of DEPOT_WAGONS)place(car.kind,car.id,car.center,1,car.rotation);
 const extensions=[
  ['service-jib','upper-jib',632,161],['pressure-bank','terrace-pumps',1017,285],
  ['boiler-house','hall-stack',808,457],['pressure-bank','hall-boilers',861,480],['parts-store','hall-stores',600,501],
 ] as const;
 for(const [kind,id,u,v] of extensions)place(kind,id,yardPoint(u,v));
 function painted(item:Placement,original:Placement){
  if(item.assetId!==original.assetId||item.frame)return item;
  // The surveyed image contains the rail angle. Preserve hand-set rotations.
  return {...item,assetId:'railworks-painted-'+item.id.slice('railworks-'.length),
   rotation:item.rotation===original.rotation?0:item.rotation};
 }
 if(layout.railworksVersion){
  const defaults=new Map(pieces.map(p=>[p.id,p])),origin=yardPoint(0,0);
  const items=layout.items.map(item=>{
   const next=defaults.get(item.id);
   if(!next)return item;
   const reskinned=item.assetId==='railworks-'+legacy[item.id]?{...item,assetId:next.assetId}:item;
   if(layout.railworksVersion===3)return painted(item,next);
   const was=item.id==='railworks-reclaim-counter'?yardPoint(344,664):next;
   const old=layout.railworksVersion===2?was:previousYardPoint((was.x-origin.x)/yardUnit,(was.y-origin.y)/yardUnit);
   // Only move unedited factory positions. Existing transforms and removals belong to the editor.
   const positioned=Math.hypot(item.x-old.x,item.y-old.y)<3?{...reskinned,x:next.x,y:next.y}:reskinned;
   return painted(positioned,next);
  });
  const newIds=new Set(extensions.map(([,id])=>'railworks-'+id));
  const additions=layout.railworksVersion===3?[]:pieces.filter(p=>newIds.has(p.id)&&!items.some(i=>i.id===p.id)).map(p=>painted(p,p));
  if(items.length+additions.length>MAX_LAYOUT_ITEMS)return layout;
  return placeYardFixtures(placeSurveyFoliage({...layout,items:[...items,...additions],railworksVersion:4}));
 }
 const ids=new Set(layout.items.map(p=>p.id));
 const additions=pieces.filter(p=>!ids.has(p.id)).map(p=>painted(p,p));
 if(layout.items.length+additions.length>MAX_LAYOUT_ITEMS)return layout;
 return placeYardFixtures(placeSurveyFoliage({...layout,railworksVersion:4,items:[...layout.items,...additions]}));
}
