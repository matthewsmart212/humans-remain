import {DEPOT_OUTLINE,DEPOT_PADS,DEPOT_PATHS,DEPOT_PINE_ISLAND,DEPOT_RAIL,depotLength,depotPoint} from './depot-layout';
import type {FoliageViewport} from './foliage-renderer';

type Point={x:number;y:number};
export type DepotGroundMesh={positions:Point[];uv:Point[];alpha:number[];indices:number[]};
type Region=Point&{width:number;height:number};
export const DEPOT_VIEW_BOUNDS={...depotPoint(7660,-4650),width:depotLength(5040),height:depotLength(6350)};
export function depotOverlaps(view:Region,b:Region,margin=0){
 return view.x<=b.x+b.width+margin&&view.x+view.width>=b.x-margin&&view.y<=b.y+b.height+margin&&view.y+view.height>=b.y-margin;
}
// The west service trail rejoins the existing village road beyond the compound.
const returnTrail={...depotPoint(5800,-2670),width:depotLength(2000),height:depotLength(910)};
export function depotTerrainVisible(view:Region,margin=0){
 return depotOverlaps(view,DEPOT_VIEW_BOUNDS,margin)||depotOverlaps(view,returnTrail,margin);
}
function distanceToSegment(x:number,y:number,a:Point,b:Point){
 const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy)));
 return Math.hypot(x-a.x-t*dx,y-a.y-t*dy);
}
function edgeDistance(x:number,y:number,points:Point[],closed:boolean){
 let distance=Infinity,inside=false;
 for(let i=0;i<points.length-(closed?0:1);i++){
  const a=points[i],b=points[(i+1)%points.length];
  distance=Math.min(distance,distanceToSegment(x,y,a,b));
  if(closed&&(a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside;
 }
 return inside?-distance:distance;
}
const fade=(v:number)=>{const t=Math.max(0,Math.min(1,v));return t*t*(3-2*t)};
const pathShoulders=[
 {line:DEPOT_PATHS.main,width:115,opacity:.96},
 {line:DEPOT_PATHS.scrap,width:69,opacity:.65},
 {line:DEPOT_PATHS.service,width:36,opacity:.49},
];
const pads=Object.values(DEPOT_PADS);
function surfaceCoverage(x:number,y:number){
 // Unpaved strips at the fence, broken asphalt at the apron, and a gravel
 // shoulder grade back to the actual saved ground. Keep the pines on turf.
 const wear=Math.sin(x*.013+y*.027)*9+Math.sin(x*.047-y*.011)*6;
 const rim=edgeDistance(x,y,DEPOT_OUTLINE,true);
 let alpha=fade((-rim-27+wear)/190)*.44;
 for(const pad of pads)alpha=Math.max(alpha,fade((53+wear-edgeDistance(x,y,pad,true))/89)*.98);
 for(const path of pathShoulders)alpha=Math.max(alpha,fade((path.width+wear-edgeDistance(x,y,path.line,false))/60)*path.opacity);
 for(const track of DEPOT_RAIL)alpha=Math.max(alpha,fade((59+wear*.4-edgeDistance(x,y,track,false))/30)*.8);
 const island=DEPOT_PINE_ISLAND;
 return alpha*fade((Math.hypot((x-island.x)/island.rx,(y-island.y)/island.ry)-.81)*5);
}

// Each patch has a small static vertex mesh. Nearby cameras submit only their patches;
// all patch vertices use the same world UVs so the concrete does not restart at joins.
type GroundPatch={bounds:Region;gravel?:DepotGroundMesh|null;concrete?:DepotGroundMesh|null};
const pavedPads=[DEPOT_PADS.charging,DEPOT_PADS.workshop,DEPOT_PADS.vehicle];
function concreteCoverage(x:number,y:number){
 const damage=16*Math.sin(x*.027-y*.018)+10*Math.sin(y*.031+x*.042);
 const seams=Math.min(...pavedPads.map(pad=>edgeDistance(x,y,pad,true)));
 const patina=.69+.09*Math.cos(x*.007+y*.004)+.07*Math.sin(x*.004-y*.009);
 return patina*fade((-seams+damage)/61);
}
const step=34,cells=20,size=step*cells;
const patches:GroundPatch[]=[];
for(let y=DEPOT_VIEW_BOUNDS.y;y<DEPOT_VIEW_BOUNDS.y+DEPOT_VIEW_BOUNDS.height;y+=size)
 for(let x=DEPOT_VIEW_BOUNDS.x-Math.ceil((DEPOT_VIEW_BOUNDS.x-returnTrail.x)/size)*size;x<DEPOT_VIEW_BOUNDS.x+DEPOT_VIEW_BOUNDS.width;x+=size){
  const bounds={x,y,width:size,height:size};
  if(depotTerrainVisible(bounds))patches.push({bounds});
 }
function groundMesh(patch:GroundPatch,material:'gravel'|'concrete'):DepotGroundMesh|null{
 const cached=patch[material];if(cached!==undefined)return cached;
 const coverage=material==='gravel'?surfaceCoverage:concreteCoverage;
 const tile=depotLength(material==='gravel'?790:520);
 const mesh:DepotGroundMesh={positions:[],uv:[],alpha:[],indices:[]};
 for(let row=0;row<=cells;row++)for(let col=0;col<=cells;col++){
  const x=patch.bounds.x+col*step,y=patch.bounds.y+row*step;
  mesh.positions.push({x,y});mesh.uv.push({x:x/tile,y:y/tile});
  mesh.alpha.push(coverage(x,y));
 }
 for(let row=0;row<cells;row++)for(let col=0;col<cells;col++){
  const a=row*(cells+1)+col,b=a+1,c=a+cells+1,d=c+1;
  if(mesh.alpha[a]||mesh.alpha[b]||mesh.alpha[c]||mesh.alpha[d])mesh.indices.push(a,b,c,b,d,c);
 }
 return patch[material]=mesh.indices.length?mesh:null;
}

export function drawDepotSurface(ctx:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,view:FoliageViewport){
 const draw=ctx as CanvasRenderingContext2D&{drawDepotMaterial?:(image:HTMLImageElement,mesh:DepotGroundMesh)=>void};
 if(!draw.drawDepotMaterial)return;
 for(const patch of patches)if(depotOverlaps(view,patch.bounds)){
  if(images.depotSurface){const gravel=groundMesh(patch,'gravel');if(gravel)draw.drawDepotMaterial(images.depotSurface,gravel)}
  if(images.depotConcrete){const concrete=groundMesh(patch,'concrete');if(concrete)draw.drawDepotMaterial(images.depotConcrete,concrete)}
 }
}
