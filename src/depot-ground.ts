import {DEPOT_OUTLINE,DEPOT_PATHS,DEPOT_RAIL,depotLength,depotPoint} from './depot-layout';
import type {FoliageViewport} from './foliage-renderer';
import {yardLine,yardPoint,yardUnit} from './depot-space';

type Point={x:number;y:number};
export type DepotGroundMesh={positions:Point[];uv:Point[];alpha:number[];indices:number[]};
type Region=Point&{width:number;height:number};
export const DEPOT_VIEW_BOUNDS={...yardPoint(-12,-6),width:1545*yardUnit,height:1150*yardUnit};
export function depotOverlaps(view:Region,b:Region,margin=0){
 return view.x<=b.x+b.width+margin&&view.x+view.width>=b.x-margin&&view.y<=b.y+b.height+margin&&view.y+view.height>=b.y-margin;
}
export function depotTerrainVisible(view:Region,margin=0){return depotOverlaps(view,DEPOT_VIEW_BOUNDS,margin)}
function smoothstep(v:number){
 const t=Math.min(1,Math.max(0,v));
 return t*t*(3-2*t);
}
type Footprint={line:Point[];closed:boolean;radius:number;bounds:Region};
// The distance field only needs precision on the near side of this fringe.
const outerFringe=depotLength(330);
function footprint(line:Point[],radius=0,closed=false):Footprint{
 const xs=line.map(p=>p.x),ys=line.map(p=>p.y),r=depotLength(radius);
 const x=Math.min(...xs)-r,y=Math.min(...ys)-r;
 return {line,closed,radius:r,bounds:{x,y,width:Math.max(...xs)+r-x,height:Math.max(...ys)+r-y}};
}
function distance(x:number,y:number,{line,closed,radius,bounds}:Footprint){
 if(x<bounds.x-outerFringe||x>bounds.x+bounds.width+outerFringe||
    y<bounds.y-outerFringe||y>bounds.y+bounds.height+outerFringe)return Infinity;
 let nearest=Infinity,inside=false;
 for(let i=0;i<line.length-(closed?0:1);i++){
  const a=line[i],b=line[(i+1)%line.length],dx=b.x-a.x,dy=b.y-a.y;
  const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy)));
  const vx=x-a.x-t*dx,vy=y-a.y-t*dy;
  nearest=Math.min(nearest,vx*vx+vy*vy);
  if(closed&&(a.y>y)!==(b.y>y)&&x<dx*(y-a.y)/dy+a.x)inside=!inside;
 }
 return (inside?-1:1)*Math.sqrt(nearest)-radius;
}
function closest(x:number,y:number,shapes:Footprint[]){
 let d=Infinity;
 for(const shape of shapes)d=Math.min(d,distance(x,y,shape));
 return d;
}
const lanes=[
 footprint(DEPOT_PATHS.main,159),footprint(DEPOT_PATHS.service,102),footprint(DEPOT_PATHS.scrap,105),
 footprint(yardLine([[123,570],[171,395],[312,369],[446,315],[531,357],[605,394]]),118),
 footprint(yardLine([[225,697],[396,702],[535,675],[665,648],[909,613],[1068,588],[1372,563]]),113),
 footprint(yardLine([[1372,563],[1390,469],[1330,430],[1175,410],[987,426],[845,542],[690,575]]),128),
 footprint(yardLine([[446,235],[539,228],[776,235],[936,247],[1254,246]]),109),
 footprint(yardLine([[774,159],[869,160],[1014,164],[1185,169]]),96),
];
const railBeds=DEPOT_RAIL.flatMap(line=>{
 const beds:Footprint[]=[];for(let i=0;i<line.length-1;i+=16)beds.push(footprint(line.slice(i,i+17),69));return beds;
});
const compound=footprint(DEPOT_OUTLINE,0,true);
function weights(x:number,y:number){
 const noise=10*Math.cos(y*.034+x*.017)+17*Math.sin(x*.027-y*.018);
 const lane=closest(x,y,lanes)+noise,ballast=closest(x,y,railBeds)+noise*.35;
 return [smoothstep((28-distance(x,y,compound))/95)*.19,smoothstep((50-lane)/73)*.60,
  smoothstep((15-lane)/64)*(.70+.16*Math.cos(y*.004+x*.005)),smoothstep((12-ballast)/37)*.9];
}
const materials=[
 {key:'depotVerge',pitch:depotLength(355),angle:.18,offset:.35},
 {key:'depotSurface',pitch:depotLength(430),angle:-.35,offset:1.38},
 {key:'depotBoulevardPavers',pitch:depotLength(102),angle:.06,offset:.5},
 {key:'depotBallast',pitch:depotLength(380),angle:-.57,offset:.12},
] as const;
// Static world UVs cross patch boundaries. A gentle continuous warp keeps a
// repaired fissure or leaf drift from repeating at perfectly regular intervals.
const projection=materials.map(m=>({
 ...m,cos:Math.cos(m.angle),sin:Math.sin(m.angle),
 warp:m.key==='depotBoulevardPavers'?0:.055,aspect:m.key==='depotBoulevardPavers'?1.48:1,
}));
const step=38,cells=14,size=step*cells;
type GroundPatch={bounds:Region;meshes?:(DepotGroundMesh|null)[]};
const patches:GroundPatch[]=[];
for(let y=DEPOT_VIEW_BOUNDS.y;y<DEPOT_VIEW_BOUNDS.y+DEPOT_VIEW_BOUNDS.height;y+=size)
 for(let x=DEPOT_VIEW_BOUNDS.x;x<DEPOT_VIEW_BOUNDS.x+DEPOT_VIEW_BOUNDS.width;x+=size){
  const bounds={x,y,width:size,height:size};
  if(depotTerrainVisible(bounds))patches.push({bounds});
 }
function buildPatch(patch:GroundPatch){
 const positions:Point[]=[],coverage:ReadonlyArray<number>[]=[];
 for(let row=0;row<=cells;row++)for(let col=0;col<=cells;col++){
  const x=patch.bounds.x+col*step,y=patch.bounds.y+row*step;
  positions.push({x,y});coverage.push(weights(x,y));
 }
 return projection.map((m,k)=>{
  const indices:number[]=[];
  for(let row=0;row<cells;row++)for(let col=0;col<cells;col++){
   const a=row*(cells+1)+col,b=a+1,c=a+cells+1,d=c+1;
   if(!(coverage[a][k]||coverage[b][k]||coverage[c][k]||coverage[d][k]))continue;
   let hidden=false;
   for(let upper=k+1;upper<materials.length;upper++){
    if(coverage[a][upper]===1&&coverage[b][upper]===1&&coverage[c][upper]===1&&coverage[d][upper]===1)hidden=true;
   }
   if(!hidden)indices.push(a,b,c,b,d,c);
  }
  if(!indices.length)return null;
  const uv=positions.map(({x,y})=>({
   x:(x*m.cos+y*m.sin)/m.pitch+m.warp*Math.sin(x*.0046+y*.003)+m.offset,
   y:(-x*m.sin+y*m.cos)/m.pitch*m.aspect+m.warp*Math.cos(y*.0041-x*.002),
  }));
  return {positions,indices,uv,alpha:coverage.map(w=>w[k])};
 });
}

export function drawDepotSurface(ctx:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,view:FoliageViewport){
 const draw=ctx as CanvasRenderingContext2D&{drawDepotMaterial?:(image:HTMLImageElement,mesh:DepotGroundMesh)=>void};
 if(draw.drawDepotMaterial)for(const patch of patches)if(depotOverlaps(view,patch.bounds)){
  const meshes=patch.meshes??(patch.meshes=buildPatch(patch));
  for(let i=0;i<materials.length;i++){
   const image=images[materials[i].key],mesh=meshes[i];
   if(image&&mesh)draw.drawDepotMaterial(image,mesh);
  }
 }
}
