import {DEPOT_OUTLINE,DEPOT_PATHS,DEPOT_PINE_ISLAND,DEPOT_RAIL,depotLength,depotPoint} from './depot-layout';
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

const points=(source:number[][])=>source.map(([x,y])=>depotPoint(x,y));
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
const lane=(radius:number,arr:number[][])=>footprint(points(arr),radius);
const apron=(arr:number[][])=>footprint(points(arr),0,true);
const compound=footprint(DEPOT_OUTLINE,0,true);
// Poured pavement follows the depot's traffic, with broad turns between the
// shop, east dock and motor pool. Salvage traffic wears a separate gravel loop.
const boulevard=lane(122,[[8970,-1074],[9070,-1210],[9220,-1430],[9380,-1710],
 [9500,-1960],[9590,-2210],[9690,-2480],[9790,-2660],[9820,-2805]]);
const paving={
 boulevard,
 charging:apron([[9460,-2560],[9630,-2610],[9920,-2550],[10450,-2510],[10600,-2340],[10630,-2180],
  [10520,-1950],[10410,-1850],[9810,-1850],[9620,-1910],[9500,-2050]]),
 hall:apron([[9230,-3040],[9320,-3310],[9490,-3400],[10465,-3370],[10620,-3160],[10560,-2750],
  [10280,-2595],[9930,-2615],[9720,-2530],[9570,-2620],[9370,-2670]]),
 motorPool:apron([[10470,-1840],[10640,-2020],[11015,-2000],[11155,-1820],[11115,-1595],[11050,-1400],
  [10780,-1380],[10540,-1455],[10405,-1635]]),
 motorAccess:lane(64,[[9390,-1635],[9650,-1540],[9890,-1550],[10255,-1665],[10680,-1695]]),
 dockAccess:lane(71,[[10165,-2710],[10440,-2680],[10610,-2550],[10820,-2485],[10930,-2335],
  [10955,-2180],[10875,-1990],[10810,-1830]]),
 dock:apron([[10645,-2680],[10905,-2695],[11015,-2610],[11020,-2450],[10850,-2325],[10600,-2430]]),
};
const paved=Object.values(paving);
const gravelWorks={
 // Carry the existing world approach into the gate; paving begins just beyond the threshold.
 approach:lane(89,[[8415,-445],[8555,-565],[8730,-765],[8870,-953],[9060,-1200],[9230,-1430]]),
 breach:footprint(DEPOT_PATHS.scrap,48),
 service:footprint(DEPOT_PATHS.service,38),
 salvageLane:lane(58,[[8910,-2115],[8810,-2195],[8740,-2340],[8790,-2550],[8930,-2700],
  [9050,-2785],[9250,-2780],[9430,-2670],[9590,-2610]]),
 salvage:apron([[8465,-2140],[8500,-2340],[8580,-2545],[8670,-2730],[8910,-2800],[9100,-2730],
  [9215,-2500],[9180,-2290],[9140,-2160],[8850,-2050],[8640,-2040]]),
 railLoop:lane(61,[[10680,-1670],[10955,-1520],[11165,-1480],[11400,-1440],[11650,-1520],
  [11780,-1690],[11850,-1990],[11900,-2330],[11900,-2560]]),
 railApproach:lane(50,[[10825,-2550],[10950,-2725],[11100,-2930],[11275,-3075],[11510,-3160],[11840,-3230]]),
};
// Short bed sections limit distance-field work to the local curve. Neighboring
// sections share the same endpoint and retain an unbroken ballast shoulder.
const railBeds=DEPOT_RAIL.flatMap(line=>{
 const beds:Footprint[]=[];
 for(let i=0;i<line.length-1;i+=12)beds.push(footprint(line.slice(i,i+13),79));
 return beds;
});
const gravel=Object.values(gravelWorks);

// The hall, dock and chargers sit on poured service floors. Keep their edges
// straight at the doors, with missing corners where the slabs meet the gravel.
const slabFloors=[
 apron([[8785,-1280],[9030,-1300],[9325,-1200],[9310,-1145],[9075,-1165],[8990,-1135],[8760,-1210]]),
 apron([[9450,-3065],[10445,-2980],[10420,-2675],[10255,-2590],[10185,-2585],[10135,-2565],[9720,-2600],[9510,-2605],[9420,-2670]]),
 apron([[9665,-2295],[10485,-2190],[10452,-1938],[10205,-1945],[10130,-1980],[9630,-2040]]),
 apron([[10570,-2640],[11085,-2690],[11100,-2500],[10990,-2390],[10830,-2340],[10620,-2390]]),
 apron([[8540,-2710],[8800,-2760],[8905,-2580],[8800,-2415],[8500,-2450]]),
 apron([[10615,-1740],[11005,-1700],[11050,-1530],[10950,-1470],[10605,-1510]]),
];
// Years of traffic compacted the entire working yard. This common layer ties the
// original forecourt, loading apron and service loops together across repairs.
const workingCourt=apron([[8495,-2130],[8560,-2530],[8760,-2950],[9230,-3250],[9630,-3440],
 [10370,-3420],[10800,-3110],[11110,-2730],[11170,-2040],[11145,-1590],[11010,-1290],
 [10370,-1310],[9710,-1400],[9325,-1340],[9070,-1220],[8790,-1520],[8600,-1850]]);
// Three shallow pockets catch windfall just off the traffic line. Their soil
// shows through the compacted dust without breaking the courtyard into pads.
const windfall=[[9400,-1465,144,70],[10075,-1700,152,72],[9280,-2230,83,116]]
 .map(([x,y,rx,ry])=>({...depotPoint(x,y),rx:depotLength(rx),ry:depotLength(ry)}));
const island=DEPOT_PINE_ISLAND;
function contour(x:number,y:number){
 return 15*Math.sin(x*.015+y*.022)+8*Math.cos(x*.035-y*.012)+6*Math.sin(y*.053+x*.017);
}
const approachStart=points([[8415,-445]])[0],serviceEnd=DEPOT_PATHS.service[DEPOT_PATHS.service.length-1];
function weights(x:number,y:number){
 const chip=contour(x,y);
 const irregular=26*Math.sin(x*.006-y*.008)+14*Math.sin(x*.012+y*.006);
 const pavementEdge=closest(x,y,paved)+chip*.38+irregular*.33;
 const gravelEdge=closest(x,y,gravel)+chip*.64+irregular*.39;
 const trackEdge=closest(x,y,railBeds);
 const shoulderEdge=Math.min(pavementEdge-29,gravelEdge,trackEdge-8);
 const roundedIsland=(Math.hypot((x-island.x)/island.rx,(y-island.y)/island.ry)-1)*island.rx;
 // Taper the two short approaches as they meet the original world roads. Leave
 // the reserved cedar and boulder island on the existing woodland floor.
 const entry=smoothstep(Math.min(Math.hypot(x-approachStart.x,y-approachStart.y)/125,
  Math.hypot(x-serviceEnd.x,y-serviceEnd.y)/110));
 const hardscape=entry*smoothstep((roundedIsland+18+chip*.28)/37);
 const courtyard=distance(x,y,workingCourt);
 const court=smoothstep((55+irregular+chip-courtyard)/95);
 const repairs=.91+.055*Math.sin(x*.0083+y*.0041)+.035*Math.cos(y*.015-x*.0105);
 const concrete=smoothstep((24-pavementEdge)/(27+court*37))*hardscape*(1-court*(1-repairs));
 let leafPocket=0;
 for(const p of windfall){
  const dx=(x-p.x)/p.rx,dy=(y-p.y)/p.ry;
  leafPocket=Math.max(leafPocket,smoothstep(1.16+chip*.004-dx*dx-dy*dy));
 }
 const erosion=.79+.09*Math.sin(x*.011-y*.006)+.065*Math.sin(x*.02+y*.015)-leafPocket*.4;
 const aggregate=Math.max(smoothstep((13-shoulderEdge)/28),court*erosion)*hardscape;
 const vergeEdge=shoulderEdge-53-irregular-chip;
 const rim=distance(x,y,compound);
 // Leaf beds occupy the open ground between lanes and run beyond the ruined
 // fence. Their uneven falloff reveals the existing woodland soil at the edge.
 const verge=entry*Math.max(smoothstep((30-vergeEdge)/53),
  smoothstep((125+irregular-rim)/103)*(.69+.11*Math.sin(x*.012+y*.007)));
 const slabEdge=closest(x,y,slabFloors)+chip*.29;
 // On the boulevard the same slabs occasionally show through patching, tying
 // the front gate to the hall without paving the entire yard like a plaza.
 const exposedRoad=smoothstep((-30-pavementEdge)/48)*smoothstep((-22-distance(x,y,boulevard))/41);
 // Opaque slab cores retain their fine aggregate and joints. The old constant
 // translucent wash mixed gravel into every slab, making repaired paving muddy.
 // Blend only at broken edges and let traffic wear vary the surrounding asphalt.
 const slabs=Math.max(.56*exposedRoad,smoothstep((13-slabEdge)/27))*entry;
 // The dark aggregate continues beneath the sleepers. Windblown grit softens
 // its bank without erasing the ridge as it passes the old boulder island.
 const ballast=smoothstep((13+chip*.28-trackEdge)/37)*(.84+.09*Math.cos(y*.026+x*.013));
 return [verge,aggregate,concrete,slabs,ballast] as const;
}

const materials=[
 {key:'depotVerge',pitch:depotLength(355),angle:.18,offset:.35},
 {key:'depotSurface',pitch:depotLength(430),angle:-.35,offset:1.38},
 {key:'depotConcrete',pitch:depotLength(490),angle:.57,offset:.91},
 {key:'depotApronSlabs',pitch:depotLength(440),angle:.075,offset:.21},
 {key:'depotBallast',pitch:depotLength(380),angle:-.57,offset:.12},
] as const;
// Static world UVs cross patch boundaries. A gentle continuous warp keeps a
// repaired fissure or leaf drift from repeating at perfectly regular intervals.
const projection=materials.map(m=>({
 ...m,cos:Math.cos(m.angle),sin:Math.sin(m.angle),
 warp:m.key==='depotApronSlabs'?0:.055,aspect:m.key==='depotApronSlabs'?1.48:1,
}));
const step=25,cells=20,size=step*cells;
type GroundPatch={bounds:Region;meshes?:(DepotGroundMesh|null)[]};
const patches:GroundPatch[]=[];
for(let y=DEPOT_VIEW_BOUNDS.y;y<DEPOT_VIEW_BOUNDS.y+DEPOT_VIEW_BOUNDS.height;y+=size)
 for(let x=DEPOT_VIEW_BOUNDS.x-Math.ceil((DEPOT_VIEW_BOUNDS.x-returnTrail.x)/size)*size;x<DEPOT_VIEW_BOUNDS.x+DEPOT_VIEW_BOUNDS.width;x+=size){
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

// Curved wheel ruts share the ballast texture with the siding. They reveal the
// underlying aggregate where service traffic has worn through gravel or dust.
// Survey the wheelbase in plan space; the marks never affect movement or depth.
type Station=readonly [number,number];
function wheelRuts(from:Station,bend:Station,to:Station,gauge:number,strength:number){
 const start=depotPoint(...from),control=depotPoint(...bend),end=depotPoint(...to);
 const span=Math.hypot(end.x-start.x,end.y-start.y);
 const sections=Math.max(6,Math.ceil(span/depotLength(20)));
 const mesh:DepotGroundMesh={positions:[],uv:[],alpha:[],indices:[]};
 for(const side of [-1,1]){
  for(let i=0;i<=sections;i++){
   const t=i/sections,u=1-t;
   const x=u*u*start.x+2*u*t*control.x+t*t*end.x;
   const y=u*u*start.y+2*u*t*control.y+t*t*end.y;
   const dx=u*(control.x-start.x)+t*(end.x-control.x);
   const dy=u*(control.y-start.y)+t*(end.y-control.y);
   const len=Math.hypot(dx,dy);
   const localWear=(.67+.19*Math.sin(t*18+side)+.12*Math.cos(t*37))*
    smoothstep(Math.min(t,1-t)*9)*strength;
   for(const offset of [-1,0,1]){
    const lateral=depotLength(side*gauge*.5+offset*(11+2*Math.cos(t*17+side)));
    const px=x-dy/len*lateral,py=y+dx/len*lateral;
    mesh.positions.push({x:px,y:py});mesh.uv.push({x:px/depotLength(270),y:py/depotLength(270)});
    mesh.alpha.push(offset===0?localWear:0);
   }
   if(i>0){
    const a=mesh.positions.length-6;
    mesh.indices.push(a,a+1,a+3,a+1,a+4,a+3,a+1,a+2,a+4,a+2,a+5,a+4);
   }
  }
 }
 const xs=mesh.positions.map(p=>p.x),ys=mesh.positions.map(p=>p.y);
 const x=Math.min(...xs),y=Math.min(...ys);
 return {mesh,bounds:{x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y}};
}
const wheelRoutes=[
 wheelRuts([8750,-800],[8930,-1105],[9360,-1610],61,.64),
 wheelRuts([9200,-1300],[9440,-1615],[9700,-1450],72,.42),
 wheelRuts([9818,-2787],[9820,-2650],[9590,-2420],64,.53),
 wheelRuts([10925,-2630],[10755,-2350],[10900,-2190],68,.43),
 wheelRuts([8390,-2050],[8740,-2110],[8800,-2490],69,.55),
 wheelRuts([10260,-1650],[10535,-1490],[10740,-1580],67,.52),
];
// These are exclusions from an even repeat: drains service individual bays,
// leaks follow parked machinery and split paving collects growing weeds.
type Mark='cover'|'grate'|'stain'|'fissure';
const details:[Mark,number,number,number,number,number][]=[
 ['cover',9235,-1505,66,55,.12],['fissure',9165,-1390,184,113,-.32],
 ['grate',9730,-1560,128,56,.16],['stain',9705,-1440,169,103,.13],
 ['fissure',9510,-1745,215,101,.92],['fissure',9365,-1700,124,68,-.58],
 ['grate',9530,-2115,115,46,-1.15],['cover',9665,-2300,57,48,.06],
 ['stain',9820,-2190,126,75,.19],['stain',10350,-2130,152,88,-.18],
 ['fissure',10480,-2317,222,116,-.54],['fissure',9965,-1887,156,92,.17],
 ['grate',9770,-2680,151,59,-.03],['fissure',9890,-2630,165,96,.32],
 ['cover',10500,-2635,60,49,-.05],['stain',10830,-2470,189,103,-.22],
 ['grate',10830,-2355,119,49,.05],['fissure',10920,-2110,197,106,-1.2],
 ['stain',10895,-1878,158,98,.12],['cover',10620,-1660,56,47,.12],
 ['grate',10585,-1735,106,47,.0],['fissure',10960,-1515,197,103,.42],
 ['stain',8815,-2420,164,98,.28],['stain',9020,-2530,118,68,-.4],
];
const quadrants={cover:[0,0],grate:[1,0],stain:[0,1],fissure:[1,1]} as const;
const marks=details.map(([kind,x,y,w,h,angle])=>({
 center:depotPoint(x,y),w:depotLength(w),h:depotLength(h),angle,frame:quadrants[kind],opacity:kind==='stain'?.56:1,
}));
type Scatter={frame:number;center:Point;w:number;h:number;angle:number};
const scatter:Scatter[]=[];
function scatterAt(frame:number,center:Point,width:number,height:number,angle:number){
 scatter.push({frame,center,w:depotLength(width),h:depotLength(height),angle});
}
// The reference road's loose aggregate, faded threshold paint, cracked joints
// and windblown leaves spill onto the graded surface in distinct drifts.
for(const [frame,x,y,w,h,angle] of [
 [4,9000,-1255,122,29,.55],[4,9095,-1185,109,25,.58],
 [5,9150,-1345,195,98,.13],[6,9185,-1460,198,84,.55],[5,9020,-1160,135,75,-.8],
 [6,9380,-1725,187,64,.34],[5,9470,-1890,199,109,-.49],[5,9612,-2290,164,90,.38],
 [6,9735,-2510,198,70,-.48],[5,9830,-2680,160,82,-.22],[6,10160,-2200,186,65,.1],
 [5,10730,-1810,170,115,-.19],[6,10860,-2370,177,64,.68],
 [0,8920,-1095,139,87,.1],[8,8965,-1025,146,83,-.40],[0,9055,-1200,127,88,.37],
 [2,9075,-1010,130,84,-.21],[1,9080,-1080,114,95,-.22],[3,8925,-1213,86,66,.39],
 [3,9140,-1147,95,72,-.60],[2,9200,-1280,108,85,.48],[0,9075,-1360,107,63,-.36],
])scatterAt(frame,depotPoint(x,y),w,h,angle);
let driftSeed=4927;
function randomDrift(){
 driftSeed=(Math.imul(driftSeed,1664525)+1013904223)>>>0;
 return driftSeed/4294967296;
}
function scatterAlong(shape:Footprint,stride:number){
 const count=shape.line.length-(shape.closed?0:1);
 let carry=0;
 for(let i=0;i<count;i++){
  const a=shape.line[i],b=shape.line[(i+1)%shape.line.length];
  const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
  // Carry spacing across corners to avoid an artificial cluster at each turn.
  for(;carry<length;carry+=depotLength(stride*(.78+.48*randomDrift()))){
   const t=carry/length,side=randomDrift()<.5?-1:1;
   const offset=shape.closed?(randomDrift()-.5)*32:shape.radius*(.62+.50*randomDrift())*side;
   const x=a.x+dx*t-dy/length*offset,y=a.y+dy*t+dx/length*offset;
   const edge=closest(x,y,paved);
   const grass=edge> -depotLength(34)&&randomDrift()<.60;
   const frames=grass?[1,2,3,7]:[0,8];
   const width=(grass?80:94)+randomDrift()*64;
   scatterAt(frames[Math.floor(randomDrift()*frames.length)],{x,y},width,width*(.52+.19*randomDrift()),randomDrift()*3-1.5);
  }
  carry-=length;
 }
}
// Paired ochre paint survives mainly on the northern boulevard. It is worn
// through at the turning points and across the front of the charging court.
for(let i=3;i<boulevard.line.length-1;i++){
 const a=boulevard.line[i],b=boulevard.line[i+1],dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
 for(const side of [-1,1]){
  if(i===4&&side===1||i===6&&side===-1)continue;
  const t=.38+randomDrift()*.28,offset=depotLength(98+randomDrift()*7)*side;
  scatterAt(4,{x:a.x+dx*t-dy/length*offset,y:a.y+dy*t+dx/length*offset},
   104+randomDrift()*79,12+randomDrift()*4,Math.atan2(dy,dx));
 }
}
for(const route of [boulevard,gravelWorks.approach,gravelWorks.breach,gravelWorks.service,gravelWorks.salvageLane])scatterAlong(route,77);
for(const yard of [paving.charging,paving.motorPool,paving.dockAccess,paving.dock,gravelWorks.salvage])scatterAlong(yard,108);
function drawScatter(ctx:CanvasRenderingContext2D,atlas:HTMLImageElement,view:FoliageViewport){
 for(const {center,w,h,frame,angle} of scatter){
  if(center.x+w<view.x||center.x-w>view.x+view.width||center.y+w<view.y||center.y-w>view.y+view.height)continue;
  ctx.save();ctx.translate(center.x,center.y);ctx.rotate(angle);
  ctx.drawImage(atlas,(frame%3)*240,Math.floor(frame/3)*240,240,240,-w*.5,-h*.5,w,h);ctx.restore();
 }
}
export function drawDepotSurface(ctx:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,view:FoliageViewport){
 const draw=ctx as CanvasRenderingContext2D&{drawDepotMaterial?:(image:HTMLImageElement,mesh:DepotGroundMesh)=>void};
 if(!draw.drawDepotMaterial)return;
 for(const patch of patches)if(depotOverlaps(view,patch.bounds)){
  const meshes=patch.meshes??(patch.meshes=buildPatch(patch));
  for(let i=0;i<materials.length;i++){
   const image=images[materials[i].key],mesh=meshes[i];
   if(image&&mesh)draw.drawDepotMaterial(image,mesh);
  }
 }
 const ballast=images.depotBallast;
 if(ballast)for(const route of wheelRoutes){
  if(depotOverlaps(view,route.bounds))draw.drawDepotMaterial(ballast,route.mesh);
 }
 const debris=images.depotGroundScatter;
 if(debris)drawScatter(ctx,debris,view);
 const atlas=images.depotGroundDetails;
 if(!atlas)return;
 for(const {center,w,h,angle,frame,opacity} of marks){
  if(!depotOverlaps(view,{x:center.x-w*.5,y:center.y-w*.5,width:w,height:w}))continue;
  ctx.save();ctx.globalAlpha*=opacity;ctx.translate(center.x,center.y);ctx.rotate(angle);
  ctx.drawImage(atlas,frame[0]*512,frame[1]*512,512,512,-w*.5,-h*.5,w,h);ctx.restore();
 }
}
