import {DEPOT_CHARGERS,DEPOT_PATHS,DEPOT_POINTS,DEPOT_YARD_FIXTURES,depotLength,depotPoint} from './depot-layout';
import type {FoliageViewport} from './foliage-renderer';
import type {DepotGroundMesh} from './depot-ground';

type Point={x:number;y:number};
type Bounds=Point&{width:number;height:number};
type Plate={cell:number;matrix:[number,number,number,number,number,number];bounds:Bounds};
type Stroke={points:Point[];width:number;color:string;dash?:number[];bounds:Bounds};
type Stencil={text:string;matrix:[number,number,number,number,number,number];size:number;bounds:Bounds;ink?:string};
const plates:Plate[]=[],strokes:Stroke[]=[],stencils:Stencil[]=[];
const at=depotPoint;
const overlap=(a:Bounds,b:Bounds)=>a.x<=b.x+b.width&&a.x+a.width>=b.x&&a.y<=b.y+b.height&&a.y+a.height>=b.y;
function bounds(points:Point[],margin=0):Bounds{
 const xs=points.map(p=>p.x),ys=points.map(p=>p.y),x=Math.min(...xs)-margin,y=Math.min(...ys)-margin;
 return {x,y,width:Math.max(...xs)+margin-x,height:Math.max(...ys)+margin-y};
}
function plate(cell:number,center:Point,u:Point,v:Point){
 const origin={x:center.x-(u.x+v.x)/2,y:center.y-(u.y+v.y)/2};
 plates.push({cell,matrix:[u.x,u.y,v.x,v.y,origin.x,origin.y],
  bounds:bounds([origin,{x:origin.x+u.x,y:origin.y+u.y},{x:origin.x+v.x,y:origin.y+v.y},{x:origin.x+u.x+v.x,y:origin.y+u.y+v.y}],depotLength(5))});
}
function pad(cell:number,x:number,y:number,width:number,depth:number,slope=.075){
 plate(cell,at(x,y),{x:depotLength(width),y:depotLength(width*slope)},
  {x:depotLength(-depth*.30),y:depotLength(depth*.66)});
}
function line(source:number[][],width:number,color:string,dash?:number[]){
 const points=source.map(([x,y])=>at(x,y));
 strokes.push({points,width:depotLength(width),color,dash:dash?.map(depotLength),bounds:bounds(points,depotLength(width))});
}
function label(text:string,x:number,y:number,size:number,slope=.075){
 const p=at(x,y),s=depotLength(1);
 stencils.push({text,matrix:[s,s*slope,-s*.30,s*.66,p.x,p.y],size,
  bounds:{x:p.x-depotLength(10),y:p.y-depotLength(30),width:depotLength(text.length*size*.8+30),height:depotLength(60)}});
}

// A single repaired route connects the front latch to the Drive Shop. Every
// section follows the actual walking route, with flush paver shoulders and a
// worn amber center stripe already painted into its asphalt texture.
// End beneath the authored hall apron, not past it as a loose road offcut.
const route=DEPOT_PATHS.main.slice(2,-1);
const roadPoints:Point[]=[];
for(let i=0;i<route.length-1;i++){
 const a=route[Math.max(0,i-1)],b=route[i],c=route[i+1],d=route[Math.min(route.length-1,i+2)];
 const count=Math.ceil(Math.hypot(c.x-b.x,c.y-b.y)/depotLength(23));
 for(let j=0;j<count;j++){
  const t=j/count,t2=t*t,t3=t2*t;
  const value=(k:'x'|'y')=>.5*((2*b[k])+(-a[k]+c[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t2+(-a[k]+3*b[k]-3*c[k]+d[k])*t3);
  roadPoints.push({x:value('x'),y:value('y')});
 }
}
roadPoints.push(route[route.length-1]);
const roadLength=roadPoints.slice(1).reduce((total,p,i)=>total+Math.hypot(p.x-roadPoints[i].x,p.y-roadPoints[i].y),0);
function roadMesh(width:number,opacity:number):DepotGroundMesh{
 const mesh:DepotGroundMesh={positions:[],uv:[],alpha:[],indices:[]};
 let travel=0;
 for(let i=0;i<roadPoints.length;i++){
  const p=roadPoints[i],a=roadPoints[Math.max(0,i-1)],b=roadPoints[Math.min(roadPoints.length-1,i+1)];
  const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy),half=depotLength(width/2);
  if(i)travel+=Math.hypot(p.x-a.x,p.y-a.y);
  const endFade=Math.min(1,travel/depotLength(105),(roadLength-travel)/depotLength(68));
  for(const [offset,u,alpha] of [[-half,0,0],[-half+depotLength(6),.035,1],[half-depotLength(6),.965,1],[half,1,0]]){
   mesh.positions.push({x:p.x+dy/length*offset,y:p.y-dx/length*offset});
   mesh.uv.push({x:u,y:travel/depotLength(200)});mesh.alpha.push(alpha*opacity*endFade);
  }
  if(i)for(let j=0;j<3;j++){
   const row=(i-1)*4+j;mesh.indices.push(row,row+1,row+4,row+1,row+5,row+4);
  }
 }
 return mesh;
}
const roadShoulder=roadMesh(172,.68),roadSurface=roadMesh(158,.82),roadBounds=bounds(roadPoints,depotLength(96));

// INTAKE: an inset, flush weigh plate beside the gatehouse. The plate is clear
// of its booth, so its wheel-worn steel tells the player where loads are checked.
pad(7,9870,-1640,460,350);
pad(0,9870,-1640,400,285);
pad(8,9550,-1465,102,92);
line([[9670,-1490],[9745,-1484],[9760,-1520]],5,'#e9d9aa9c');
line([[10045,-1725],[10090,-1722],[10076,-1687]],5,'#e9d9aa9c');

// DISMANTLING: clinker brick catches old hydraulic oil, paired drains pull it
// away from the gantry feet. The salvage island stays west of the walking lane.
pad(1,8750,-2570,600,420);
pad(3,8840,-2395,332,58);
pad(4,8640,-2770,230,80);
line([[8470,-2780],[8460,-2700]],6,'#d7a74291');
line([[9030,-2595],[9000,-2510],[8985,-2465]],6,'#d7a74291');

// A shallow service doorstep anchors the Parts Library cabinets. Worn pavers
// meet their feet and a narrow drain keeps this working edge out of the mud.
pad(7,8550,-1860,330,120);
pad(3,8540,-1805,200,29);

// RECHARGE: each grounded pylon gets a numbered conduit slab. A single service
// spine joins the backs, so the three bays read as one deliberately built bank.
for(const [i,p] of DEPOT_CHARGERS.entries()){
 const center={x:p.x-depotLength(8),y:p.y+depotLength(65)};
 plate(2,center,{x:depotLength(238),y:depotLength(108)},
  {x:depotLength(-78),y:depotLength(180)});
 // Baseline lies at u=.70, v=.90 of the existing conduit slab: the exposed
 // approach corner holds the number, instead of the earth outside the bay.
 const side={x:p.x+depotLength(8),y:p.y+depotLength(158)};
 stencils.push({text:`0${i+1}`,matrix:[depotLength(1),depotLength(.45),depotLength(-.30),depotLength(.66),side.x,side.y],size:27,ink:'#31473de0',
  bounds:{x:side.x-depotLength(15),y:side.y-depotLength(25),width:depotLength(90),height:depotLength(70)}});
}
const cable=DEPOT_CHARGERS.map(p=>({x:p.x+depotLength(45),y:p.y-depotLength(44)}));
for(let i=0;i<cable.length-1;i++){
 const a=cable[i],b=cable[i+1],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
 plate(3,{x:(a.x+b.x)/2,y:(a.y+b.y)/2},{x:dx,y:dy},
  {x:-dy/len*depotLength(36),y:dx/len*depotLength(36)});
}

// WORKSHOP: stone apron, chevron grip mat and a continuous flush slot drain
// register on the real sill. The entire entrance remains clear for movement.
pad(7,9850,-2668,622,190);
pad(4,9825,-2730,265,79);
pad(3,9875,-2582,550,51);
label('RESTORATION HALL',9660,-2625,20);
// The dock has a shorter, wider grate that belongs to its loading edge.
pad(3,10842,-2370,275,61);
pad(8,10990,-2490,110,100);

// DISPATCH: rubbed wheel lanes lead up to the tug, with the station code on
// its southern edge. Registration corners are in the painted atlas itself.
pad(5,10715,-1625,475,365);
pad(4,10800,-1424,257,65);
line([[10480,-1705],[10467,-1655]],5,'#dfd0a786');

// A short dispatch siding ties the rail-wheeled tug back into the yard loop.
// Flush steel sleepers sit in the wheel-worn apron, with the railhead polished
// by travel. Its turnout points east toward the existing dock railway.
const siding=[[10495,-1635],[10715,-1603],[10955,-1520]];
for(let i=0;i<siding.length-1;i++){
 const [ax,ay]=siding[i],[bx,by]=siding[i+1],dx=bx-ax,dy=by-ay,len=Math.hypot(dx,dy);
 for(let t=0;t<len;t+=47){
  const center=at(ax+dx*t/len,ay+dy*t/len);
  plate(0,center,{x:depotLength(dx/len*10),y:depotLength(dy/len*10)},
   {x:depotLength(-dy/len*83),y:depotLength(dx/len*83)});
 }
 for(const side of [-1,1]){
  const x=-dy/len*27*side,y=dx/len*27*side;
  const rail=[[ax+x,ay+y],[bx+x,by+y]];
  line(rail,7,'#322c25');line(rail,3.8,'#b5a37e');
  line(rail.map(([px,py])=>[px,py-1]),1.3,'#e1d4b0');
 }
}

// Deliberate service hatches sit beside hardware rather than in the boulevard.
plate(8,{x:DEPOT_YARD_FIXTURES.cableReel.x+depotLength(58),y:DEPOT_YARD_FIXTURES.cableReel.y+depotLength(35)},
 {x:depotLength(90),y:depotLength(7)},{x:depotLength(-24),y:depotLength(60)});
const switchFoot=DEPOT_POINTS.scanner;
plate(8,{x:switchFoot.x,y:switchFoot.y+depotLength(8)},
 {x:depotLength(75),y:depotLength(6)},{x:depotLength(-18),y:depotLength(40)});

/** Static art, stable transforms and early zone culling keep this pass bounded.
 * It uses the shared Canvas surface, so web, native Skia and Canvas fallback agree. */
export function drawDepotGroundWorks(ctx:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,view:FoliageViewport){
 const atlas=images.depotGroundWorks;
 if(!atlas)return;
 if(overlap(view,roadBounds)){
  const material=ctx as CanvasRenderingContext2D&{drawDepotMaterial?:(image:HTMLImageElement,mesh:DepotGroundMesh)=>void};
  if(material.drawDepotMaterial&&images.depotBoulevardSurface&&images.depotBoulevardPavers){
   material.drawDepotMaterial(images.depotBoulevardPavers,roadShoulder);
   material.drawDepotMaterial(images.depotBoulevardSurface,roadSurface);
  }else{
   // Canvas has no native vertex shader. Preserve the continuous silhouette and
   // weathered centerline rather than dropping every authored ground treatment.
   ctx.save();ctx.lineJoin='round';ctx.lineCap='round';ctx.beginPath();
   ctx.moveTo(roadPoints[0].x,roadPoints[0].y);
   for(const p of roadPoints.slice(1))ctx.lineTo(p.x,p.y);
   ctx.globalAlpha*=.75;ctx.strokeStyle='#77715a';ctx.lineWidth=depotLength(172);ctx.stroke();
   ctx.strokeStyle='#625b4b';ctx.lineWidth=depotLength(158);ctx.stroke();
   ctx.strokeStyle='#a48b52';ctx.lineWidth=depotLength(3);ctx.setLineDash([depotLength(25),depotLength(22)]);ctx.stroke();ctx.restore();
  }
 }
 const cell=418;
 for(const p of plates){
  if(!overlap(view,p.bounds))continue;
  ctx.save();ctx.transform(...p.matrix);
  // The weighplate uses its steel core: broad amber edge bands compete with
  // the weathered metal and environmental stencils at a normal phone camera.
  const inset=p.cell===0?67:2;
  ctx.drawImage(atlas,(p.cell%3)*cell+inset,Math.floor(p.cell/3)*cell+2,cell-inset*2,cell-4,0,0,1,1);ctx.restore();
 }
 for(const p of strokes){
  if(!overlap(view,p.bounds))continue;
  ctx.save();ctx.strokeStyle=p.color;ctx.lineWidth=p.width;ctx.setLineDash(p.dash||[]);
  ctx.beginPath();ctx.moveTo(p.points[0].x,p.points[0].y);
  for(const v of p.points.slice(1))ctx.lineTo(v.x,v.y);
  ctx.stroke();ctx.restore();
 }
 ctx.save();ctx.fillStyle='#eee0b0b0';ctx.textAlign='left';
 for(const p of stencils){
  if(!overlap(view,p.bounds))continue;
  ctx.save();ctx.transform(...p.matrix);ctx.fillStyle=p.ink||'#eee0b0b0';ctx.font=`900 ${p.size}px Barlow Condensed`;
  ctx.fillText(p.text,0,0);ctx.restore();
 }
 ctx.restore();
}
