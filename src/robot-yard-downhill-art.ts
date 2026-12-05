import {yardCampIngotWorldImage} from './robot-yard-ingot-art';
import {yardIngotDimensions} from './robot-yard-ingot-casting';
import {yardPoint,yardUnit as U} from './depot-space';
import {refBounds,refPin,refV} from './robot-yard-reference';
import {yardDownhillLineAt,yardDownhillFrameBounds,yardDownhillStations,sampleYardDownhillRails,yardDownhillSlatSpacing,yardDownhillShiftTravel,yardDownhillTopPin,yardDownhillBottomPin,yardDownhillForkPin,yardDownhillTablePin} from './robot-yard-downhill-line';
import {yardOverlaps,type YardBox} from './yard-shell-art';

type Pin=readonly [number,number];
type Images=Record<string,HTMLImageElement>;
type Draw={y:number;bounds:YardBox;draw:()=>void;occludes?:(bounds:YardBox)=>boolean};
const path='/survival/reclamation-robot-yard/';
const frameKey='robot-yard:works-ingot-down-frame',slatsKey='robot-yard:works-belt-slats',
 tableKey='robot-yard:works-ingot-down-table',ingotKey='robot-yard:works-ingot';
export const yardDownhillArtSources={
 [frameKey]:path+'works-ingot-down-frame.webp',[slatsKey]:path+'works-belt-slats.webp',
 [tableKey]:path+'works-ingot-down-table.webp',[ingotKey]:yardCampIngotWorldImage,
};
const box=(u:number,v:number,width:number,height:number):YardBox=>({...yardPoint(u,v),width:width*U,height:height*U});
function paintBox(l:number,t:number,r:number,b:number){
 const s=refBounds(l,t,r,b);return box(s.x,s.y,s.width,s.height);
}
const f=yardDownhillFrameBounds,frame=box(f.x,f.y,f.width,f.height);
const table=paintBox(612.83,478.55,741.45,584.44);
const all=paintBox(611,178,1044,586);
export const visibleYardDownhillSources=(view:YardBox)=>yardOverlaps(view,all,130)?yardDownhillArtSources:{};
type Vertex={x:number;y:number};
type BeltMesh={positions:Vertex[];uv:Vertex[];indices:number[];readonly immutable?:boolean};
type MeshSurface=CanvasRenderingContext2D&{drawTexturedMesh?(image:HTMLImageElement,mesh:BeltMesh):void};
const stations=yardDownhillStations;
const limit=stations[stations.length-1].distance;
const project=(pins:readonly Pin[])=>pins.map(pin=>yardPoint(...pin));
const outline=project([...stations.map(s=>s.far),...stations.slice().reverse().map(s=>s.near)]);
function trace(ctx:CanvasRenderingContext2D,points:readonly Vertex[]){
 ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
 for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);
 ctx.closePath();
}
// A stopped belt retains its exact slat phase for most of a shift. Keep just
// the last mesh, so moving slats and changes between batches stay continuous.
let previousPhase=NaN;
let previousMesh:BeltMesh;
function slatMesh(advance:number,parked:boolean){
 const pitch=yardDownhillSlatSpacing,phase=((advance%pitch)+pitch)%pitch;
 if(phase===previousPhase&&(!parked||previousMesh.immutable))return previousMesh;
 const mesh:BeltMesh={positions:[],uv:[],indices:[],immutable:parked};
 const addRow=(distance:number,start:number,join:boolean)=>{
  const {far,near}=sampleYardDownhillRails(distance);
  const j=mesh.positions.length;
  mesh.positions.push(yardPoint(...far),yardPoint(...near));
  const u=113*(distance-start)/pitch;
  mesh.uv.push({x:u,y:19},{x:u,y:72.5});
  if(join)mesh.indices.push(j-2,j-1,j,j-1,j+1,j);
 };
 let station=1;
 for(let start=phase-pitch;start<limit;start+=pitch){
  const a=Math.max(start,0),b=Math.min(start+pitch,limit);
  if(a>=b)continue;
  // Each repeat owns both endpoint UVs. Split it at every intervening
  // rail joint, advancing through the sorted joints as the belt is drawn.
  addRow(a,start,false);
  while(station<stations.length&&stations[station].distance<b){
   const d=stations[station++].distance;
   if(d>a)addRow(d,start,true);
  }
  addRow(b,start,true);
 }
 previousPhase=phase;
 previousMesh=mesh;
 return mesh;
}
function deck(ctx:MeshSurface,image:HTMLImageElement|undefined,advance:number,parked:boolean){
 // This backing is bounded by the painted far and near guides, including
 // the two drum wraps. Terrain must not show between the tread and truss.
 trace(ctx,outline);ctx.fillStyle='#2c231c';ctx.fill();
 if(image&&ctx.drawTexturedMesh)ctx.drawTexturedMesh(image,slatMesh(advance,parked));
}
// Takeoff and landing are steel parts of the plant, not gaps hidden by an
// ingot sprite. The top feed is under the casting cart's left mouth. The
// short bottom guide bridges the old drop to the face of the receiving table.
const guideBounds=paintBox(928,196,1025,227),shoeBounds=paintBox(641,481,737,537);
const guide=(()=>{
 const a=refPin(1000,210),b=yardDownhillTopPin,half=2.55;
 const left:Pin=[a[0]-1.65,a[1]-half],right:Pin=[b[0]-1.65,b[1]-half];
 const near:Pin=[a[0]+1.65,a[1]+half],end:Pin=[b[0]+1.65,b[1]+half];
 const front=([x,y]:Pin):Pin=>[x,y+1.75];
 const top=project([left,right,end,near]);
 const mesh:BeltMesh={positions:top,uv:[{x:0,y:0},{x:113,y:0},{x:113,y:73},{x:0,y:73}],indices:[0,1,2,0,2,3],immutable:true};
 return {top,front:project([near,end,front(end),front(near)]),mesh};
})();
function rollerGuide(ctx:MeshSurface,img:HTMLImageElement|undefined){
 trace(ctx,guide.top);ctx.fillStyle='#32241a';ctx.fill();
 trace(ctx,guide.front);ctx.fillStyle='#573d2a';ctx.fill();
 if(img){
  if(ctx.drawTexturedMesh)ctx.drawTexturedMesh(img,guide.mesh);
  else{
   const [p,r,,v]=guide.top;
   ctx.save();trace(ctx,guide.top);ctx.clip();
   ctx.transform(r.x-p.x,r.y-p.y,v.x-p.x,v.y-p.y,p.x,p.y);
   ctx.drawImage(img,0,0,113,73,0,0,1,1);ctx.restore();
  }
 }
 ctx.lineWidth=.66*U;
 ctx.strokeStyle='#9a7952';ctx.beginPath();
 const [start,finish]=guide.front;
 ctx.moveTo(start.x,start.y);ctx.lineTo(finish.x,finish.y);ctx.stroke();
}
const shoe=(()=>{
 const offsets=(p:Pin,k:number):Pin=>[p[0]+k*.75,p[1]+k*.65];
 const pins=[yardDownhillBottomPin,yardDownhillForkPin,yardDownhillTablePin];
 const widths=[3.8,3.15,2.65];
 const far=pins.map((p,i)=>offsets(p,-widths[i])),near=pins.map((p,i)=>offsets(p,widths[i]));
 const apron=near.map(([x,y]):Pin=>[x+.15,y+1.3]);
 const sections=far.slice(1).map((pin,i)=>project([far[i],pin,near[i+1],near[i]]));
 const positions:Vertex[]=[],uv:Vertex[]=[],indices:number[]=[];
 for(const q of sections){
  const j=positions.length;
  positions.push(...q);
  uv.push({x:21,y:44},{x:88,y:44},{x:88,y:64},{x:21,y:64});
  indices.push(j,j+1,j+2,j,j+2,j+3);
 }
 const mesh:BeltMesh={positions,uv,indices,immutable:true};
 return {edge:project(near),front:project([...near,...apron.slice().reverse()]),top:project([...far,...near.slice().reverse()]),sections,mesh};
})();
function receiverShoe(ctx:MeshSurface,img:HTMLImageElement|undefined){
 trace(ctx,shoe.front);ctx.fillStyle='#4c3625';ctx.fill();
 trace(ctx,shoe.top);ctx.fillStyle='#51463a';ctx.fill();
 if(img){
  if(ctx.drawTexturedMesh){
   ctx.save();ctx.globalAlpha*=.58;ctx.drawTexturedMesh(img,shoe.mesh);ctx.restore();
  }else for(const q of shoe.sections){
   const [a,b,,d]=q;
   ctx.save();trace(ctx,q);ctx.clip();
   ctx.transform(b.x-a.x,b.y-a.y,d.x-a.x,d.y-a.y,a.x,a.y);
   ctx.globalAlpha*=.58;ctx.drawImage(img,21,44,67,20,0,0,1,1);ctx.restore();
  }
 }
 ctx.lineWidth=.55*U;ctx.strokeStyle='#82705a';ctx.beginPath();
 ctx.moveTo(shoe.edge[0].x,shoe.edge[0].y);
 for(let i=1;i<shoe.edge.length;i++)ctx.lineTo(shoe.edge[i].x,shoe.edge[i].y);
 ctx.stroke();
}
const downhillStart=yardPoint(...yardDownhillTopPin),downhillEnd=yardPoint(...yardDownhillBottomPin);
function occludesDownhillBelt(b:YardBox){
 const lo=Math.min(downhillStart.x,downhillEnd.x),hi=Math.max(downhillStart.x,downhillEnd.x),dx=downhillEnd.x-downhillStart.x||1;
 const x0=Math.max(lo,Math.min(hi,b.x)),x1=Math.max(lo,Math.min(hi,b.x+b.width));
 const y0=downhillStart.y+(downhillEnd.y-downhillStart.y)*(x0-downhillStart.x)/dx;
 const y1=downhillStart.y+(downhillEnd.y-downhillStart.y)*(x1-downhillStart.x)/dx;
 return b.y+b.height>=Math.min(y0,y1)-24*U&&b.y<=Math.max(y0,y1)+48*U;
}
export function yardDownhillDrawables(ctx:CanvasRenderingContext2D,images:Images,view:YardBox,age:number,reduced:boolean,rounds:number):Draw[]{
 if(!yardOverlaps(view,all))return [];
 const line=yardDownhillLineAt(age,reduced);
 const y=refV(555),draws:Draw[]=[];
 const add=(bounds:YardBox,depth:number,draw:()=>void,occludes?:(bounds:YardBox)=>boolean)=>{
  if(yardOverlaps(view,bounds))draws.push({bounds,y:yardPoint(0,depth).y,draw,occludes});
 };
 add(frame,y-.08,()=>deck(ctx,images[slatsKey],reduced?0:line.belt.travelled+rounds*yardDownhillShiftTravel,!line.belt.active),occludesDownhillBelt);
 if(images[frameKey])add(frame,y,()=>ctx.drawImage(images[frameKey],frame.x,frame.y,frame.width,frame.height),occludesDownhillBelt);
 if(images[tableKey])add(table,y+.1,()=>ctx.drawImage(images[tableKey],table.x,table.y,table.width,table.height));
 add(guideBounds,refV(239),()=>rollerGuide(ctx,images[slatsKey]));
 add(shoeBounds,y+.105,()=>receiverShoe(ctx,images[slatsKey]));
 if(reduced)return draws;
 for(const p of Object.values(line.ingots)){
  const image=images[ingotKey];
  if(!p.visible||!image)continue;
  const {width,height}=yardIngotDimensions;
  const b=box(p.pin[0]-width/2,p.pin[1]-height/2,width,height);
  add(b,p.owner==='ejector'?Math.max(refV(242),p.depth+.15):y+.2,()=>{
   ctx.fillStyle='#17120e77';ctx.beginPath();
   ctx.ellipse(p.world.x,p.world.y+height*.40*U,width*.42*U,.77*U,0,0,Math.PI*2);ctx.fill();
   ctx.drawImage(image,b.x,b.y,b.width,b.height);
  });
 }
 return draws;
}
