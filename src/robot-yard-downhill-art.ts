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
  const u=226*(distance-start)/pitch;
  mesh.uv.push({x:u,y:12},{x:u,y:134});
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
 trace(ctx,outline);ctx.fillStyle='#241b15';ctx.fill();
 if(image&&ctx.drawTexturedMesh)ctx.drawTexturedMesh(image,slatMesh(advance,parked));
}
function downhillDrum(ctx:CanvasRenderingContext2D,pin:Pin,radius:number,angle:number){
 const c=yardPoint(...pin),r=radius*U;
 ctx.save();ctx.translate(c.x,c.y);
 ctx.fillStyle='#1b130e';
 ctx.beginPath();ctx.ellipse(0,0,r*1.08,r*1.04,0,0,Math.PI*2);ctx.fill();
 const rim=ctx.createRadialGradient(-r*.26,-r*.26,r*.08,0,0,r);
 rim.addColorStop(0,'#9e7c55');rim.addColorStop(.55,'#573c26');rim.addColorStop(1,'#271a12');
 ctx.fillStyle=rim;
 ctx.beginPath();ctx.ellipse(0,0,r*.90,r*.86,0,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#221710';ctx.lineWidth=.54*U;
 for(let i=0;i<3;i++){
  const a=angle+i*Math.PI/3;
  ctx.beginPath();ctx.moveTo(Math.cos(a)*r*.75,Math.sin(a)*r*.71);
  ctx.lineTo(-Math.cos(a)*r*.75,-Math.sin(a)*r*.71);ctx.stroke();
 }
 ctx.fillStyle='#c9a374';
 for(let i=0;i<4;i++){
  const a=angle+i*Math.PI/2;
  ctx.beginPath();ctx.ellipse(Math.cos(a)*r*.56,Math.sin(a)*r*.52,.40*U,.38*U,0,0,Math.PI*2);ctx.fill();
 }
 ctx.fillStyle='#2a1d14';ctx.beginPath();ctx.ellipse(0,0,r*.28,r*.26,0,0,Math.PI*2);ctx.fill();
 ctx.restore();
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
 const mesh:BeltMesh={positions:top,uv:[{x:0,y:12},{x:226,y:12},{x:226,y:134},{x:0,y:134}],indices:[0,1,2,0,2,3],immutable:true};
 return {top,front:project([near,end,front(end),front(near)]),mesh};
})();
function rollerGuide(ctx:MeshSurface,img:HTMLImageElement|undefined){
 trace(ctx,guide.top);ctx.fillStyle='#2b1f16';ctx.fill();
 trace(ctx,guide.front);ctx.fillStyle='#4b3220';ctx.fill();
 if(img){
  if(ctx.drawTexturedMesh)ctx.drawTexturedMesh(img,guide.mesh);
  else{
   const [p,r,,v]=guide.top;
   ctx.save();trace(ctx,guide.top);ctx.clip();
   ctx.transform(r.x-p.x,r.y-p.y,v.x-p.x,v.y-p.y,p.x,p.y);
   ctx.drawImage(img,0,12,226,122,0,0,1,1);ctx.restore();
  }
 }
 // Crisp dark outline & warm riveted bronze lip along the casting feed chute
 ctx.lineWidth=.88*U;ctx.strokeStyle='#1d140e';
 trace(ctx,guide.front);ctx.stroke();
 ctx.lineWidth=.58*U;ctx.strokeStyle='#a88052';ctx.beginPath();
 const [start,finish]=guide.front;
 ctx.moveTo(start.x,start.y);ctx.lineTo(finish.x,finish.y);ctx.stroke();
}
const shoe=(()=>{
 const offsets=(p:Pin,k:number):Pin=>[p[0]+k*.75,p[1]+k*.65];
 const pins=[yardDownhillBottomPin,yardDownhillForkPin,yardDownhillTablePin];
 const widths=[3.8,3.15,2.65];
 const far=pins.map((p,i)=>offsets(p,-widths[i])),near=pins.map((p,i)=>offsets(p,widths[i]));
 const apron=near.map(([x,y]):Pin=>[x+.15,y+1.45]);
 const sections=far.slice(1).map((pin,i)=>project([far[i],pin,near[i+1],near[i]]));
 const positions:Vertex[]=[],uv:Vertex[]=[],indices:number[]=[];
 for(const q of sections){
  const j=positions.length;
  positions.push(...q);
  uv.push({x:24,y:24},{x:202,y:24},{x:202,y:122},{x:24,y:122});
  indices.push(j,j+1,j+2,j,j+2,j+3);
 }
 const mesh:BeltMesh={positions,uv,indices,immutable:true};
 return {edge:project(near),farEdge:project(far),front:project([...near,...apron.slice().reverse()]),top:project([...far,...near.slice().reverse()]),sections,mesh};
})();
function receiverShoe(ctx:MeshSurface,img:HTMLImageElement|undefined){
 // Grounded drop-lip shadow onto the rusted iron table surface
 ctx.save();ctx.translate(0,1.1*U);
 trace(ctx,shoe.front);ctx.fillStyle='#16100b88';ctx.fill();
 ctx.restore();
 trace(ctx,shoe.front);ctx.fillStyle='#452e1e';ctx.fill();
 trace(ctx,shoe.top);ctx.fillStyle='#3b2d22';ctx.fill();
 if(img){
  if(ctx.drawTexturedMesh){
   ctx.save();ctx.globalAlpha*=.82;ctx.drawTexturedMesh(img,shoe.mesh);ctx.restore();
  }else for(const q of shoe.sections){
   const [a,b,,d]=q;
   ctx.save();trace(ctx,q);ctx.clip();
   ctx.transform(b.x-a.x,b.y-a.y,d.x-a.x,d.y-a.y,a.x,a.y);
   ctx.globalAlpha*=.82;ctx.drawImage(img,24,24,178,98,0,0,1,1);ctx.restore();
  }
 }
 // Forged dark steel side rail & warm bronze highlight along both chute curbs
 ctx.lineWidth=.85*U;ctx.strokeStyle='#1d140e';
 ctx.beginPath();ctx.moveTo(shoe.farEdge[0].x,shoe.farEdge[0].y);
 for(let i=1;i<shoe.farEdge.length;i++)ctx.lineTo(shoe.farEdge[i].x,shoe.farEdge[i].y);
 ctx.stroke();
 ctx.lineWidth=.95*U;ctx.strokeStyle='#241810';
 ctx.beginPath();ctx.moveTo(shoe.edge[0].x,shoe.edge[0].y+.4*U);
 for(let i=1;i<shoe.edge.length;i++)ctx.lineTo(shoe.edge[i].x,shoe.edge[i].y+.4*U);
 ctx.stroke();
 ctx.lineWidth=.58*U;ctx.strokeStyle='#a88255';ctx.beginPath();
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
 const advance=reduced?0:line.belt.travelled+rounds*yardDownhillShiftTravel;
 const drumAngle=-advance/4.0;
 const y=refV(555),draws:Draw[]=[];
 const add=(bounds:YardBox,depth:number,draw:()=>void,occludes?:(bounds:YardBox)=>boolean)=>{
  if(yardOverlaps(view,bounds))draws.push({bounds,y:yardPoint(0,depth).y,draw,occludes});
 };
 add(frame,y-.08,()=>deck(ctx,images[slatsKey],advance,!line.belt.active),occludesDownhillBelt);
 if(images[frameKey])add(frame,y,()=>{
  ctx.drawImage(images[frameKey],frame.x,frame.y,frame.width,frame.height);
  downhillDrum(ctx,refPin(954.0,253.0),4.0,drumAngle);
  downhillDrum(ctx,refPin(726.3,513.0),4.3,drumAngle);
 },occludesDownhillBelt);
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
   // Subtle wisps of cooling quench vapor as newly solidified ingots slide onto the transfer chute
   if(p.owner==='ejector'&&age<35.4){
    const cool=Math.max(0,1-(age-31)/4.4);
    for(let i=0;i<2;i++){
     const wisp=((age*1.4+i*.52)%1);
     const wx=p.world.x+(i-.5)*2.4*U+Math.sin(age*4+i*2)*1.2*U;
     const wy=p.world.y-(1.2+wisp*6.8)*U;
     const r=(1.4+wisp*2.5)*U;
     ctx.save();ctx.translate(wx,wy);ctx.scale(r,r*.75);
     ctx.globalAlpha*=cool*(1-wisp)*.26;
     const g=ctx.createRadialGradient(0,0,0,0,0,1);
     g.addColorStop(0,'rgba(225,220,210,1)');g.addColorStop(1,'rgba(225,220,210,0)');
     ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
    }
   }
  });
 }
 return draws;
}
