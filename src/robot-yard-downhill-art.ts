import {yardCampIngotWorldImage} from './robot-yard-ingot-art';
import {yardIngotDimensions} from './robot-yard-ingot-casting';
import {yardPoint,yardUnit as U} from './depot-space';
import {refBounds,refPin,refV} from './robot-yard-reference';
import {yardDownhillLineAt,yardDownhillFrameBounds,yardDownhillStations,sampleYardDownhillRails,yardDownhillSlatSpacing,yardDownhillShiftTravel,yardDownhillTopPin,yardDownhillBottomPin,yardDownhillForkPin,yardDownhillTablePin} from './robot-yard-downhill-line';
import {yardOverlaps,type YardBox} from './yard-shell-art';

type Pin=readonly [number,number];
type Images=Record<string,HTMLImageElement>;
type Draw={y:number;bounds:YardBox;draw:()=>void};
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
type BeltMesh={positions:Vertex[];uv:Vertex[];indices:number[]};
type MeshSurface=CanvasRenderingContext2D&{drawTexturedMesh?(image:HTMLImageElement,mesh:BeltMesh):void};
const stations=yardDownhillStations;
const limit=stations[stations.length-1].distance;
const outline=[...stations.map(s=>s.far),...stations.slice().reverse().map(s=>s.near)];
function trace(ctx:CanvasRenderingContext2D,points:readonly Pin[]){
 ctx.beginPath();
 points.forEach((p,i)=>{const {x,y}=yardPoint(...p);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)});
 ctx.closePath();
}
function deck(ctx:MeshSurface,image:HTMLImageElement|undefined,advance:number){
 // This backing is bounded by the painted far and near guides, including
 // the two drum wraps. Terrain must not show between the tread and truss.
 trace(ctx,outline);ctx.fillStyle='#2c231c';ctx.fill();
 if(!image||!ctx.drawTexturedMesh)return;
 const pitch=yardDownhillSlatSpacing,phase=((advance%pitch)+pitch)%pitch;
 const mesh:BeltMesh={positions:[],uv:[],indices:[]};
 for(let start=phase-pitch;start<limit;start+=pitch){
  const a=Math.max(start,0),b=Math.min(start+pitch,limit);
  if(a>=b)continue;
  // Keep all rail joints, even where a moving texture tile straddles one.
  // Both rail edges and the ingots follow this same surveyed profile.
  const cuts=[a,...stations.filter(s=>s.distance>a&&s.distance<b).map(s=>s.distance),b];
  const base=mesh.positions.length;
  cuts.forEach((distance,i)=>{
   const {far,near}=sampleYardDownhillRails(distance);
   mesh.positions.push(yardPoint(...far),yardPoint(...near));
   const u=113*(distance-start)/pitch;
   // Keep the shared chain texture, but crop the rail already painted into
   // its source. This frame supplies the real guide on each side.
   mesh.uv.push({x:u,y:19},{x:u,y:72.5});
   const j=base+i*2;
   if(i)mesh.indices.push(j-2,j-1,j,j-1,j+1,j);
  });
 }
 ctx.drawTexturedMesh(image,mesh);
}
// Takeoff and landing are steel parts of the plant, not gaps hidden by an
// ingot sprite. The top feed is under the casting cart's left mouth. The
// short bottom guide bridges the old drop to the face of the receiving table.
function rollerGuide(ctx:CanvasRenderingContext2D,img:HTMLImageElement|undefined,a:Pin,b:Pin,half:number){
 const left:Pin=[a[0]-1.65,a[1]-half],right:Pin=[b[0]-1.65,b[1]-half];
 const near:Pin=[a[0]+1.65,a[1]+half],end:Pin=[b[0]+1.65,b[1]+half];
 const points=[left,right,end,near];
 trace(ctx,points);ctx.fillStyle='#32241a';ctx.fill();
 const front=([x,y]:Pin):Pin=>[x,y+1.75];
 trace(ctx,[near,end,front(end),front(near)]);ctx.fillStyle='#573d2a';ctx.fill();
 if(img){
  const [p,r,,v]=points.map(q=>yardPoint(...q));
  ctx.save();trace(ctx,points);ctx.clip();
  ctx.transform(r.x-p.x,r.y-p.y,v.x-p.x,v.y-p.y,p.x,p.y);
  ctx.drawImage(img,0,0,113,73,0,0,1,1);ctx.restore();
 }
 ctx.lineWidth=.66*U;
 ctx.strokeStyle='#9a7952';ctx.beginPath();
 const start=yardPoint(...near),finish=yardPoint(...end);
 ctx.moveTo(start.x,start.y);ctx.lineTo(finish.x,finish.y);ctx.stroke();
}
function receiverShoe(ctx:CanvasRenderingContext2D,img:HTMLImageElement|undefined){
 const offsets=(p:Pin,k:number):Pin=>[p[0]+k*.75,p[1]+k*.65];
 const pins=[yardDownhillBottomPin,yardDownhillForkPin,yardDownhillTablePin];
 const widths=[3.8,3.15,2.65];
 const far=pins.map((p,i)=>offsets(p,-widths[i])),near=pins.map((p,i)=>offsets(p,widths[i]));
 const apron=near.map(([x,y]):Pin=>[x+.15,y+1.3]);
 trace(ctx,[...near,...apron.slice().reverse()]);ctx.fillStyle='#4c3625';ctx.fill();
 trace(ctx,[...far,...near.slice().reverse()]);ctx.fillStyle='#51463a';ctx.fill();
 if(img) for(let i=1;i<pins.length;i++){
  const q=[far[i-1],far[i],near[i],near[i-1]];
  const [a,b,,d]=q.map(p=>yardPoint(...p));
  ctx.save();trace(ctx,q);ctx.clip();
  ctx.transform(b.x-a.x,b.y-a.y,d.x-a.x,d.y-a.y,a.x,a.y);
  ctx.globalAlpha*=.58;ctx.drawImage(img,21,44,67,20,0,0,1,1);ctx.restore();
 }
 ctx.lineWidth=.55*U;ctx.strokeStyle='#82705a';ctx.beginPath();
 near.forEach((p,i)=>{const {x,y}=yardPoint(...p);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)});
 ctx.stroke();
}
export function yardDownhillDrawables(ctx:CanvasRenderingContext2D,images:Images,view:YardBox,age:number,reduced:boolean,rounds:number):Draw[]{
 if(!yardOverlaps(view,all))return [];
 const line=yardDownhillLineAt(age,reduced);
 const y=refV(555),draws:Draw[]=[];
 const add=(bounds:YardBox,depth:number,draw:()=>void)=>{
  if(yardOverlaps(view,bounds))draws.push({bounds,y:yardPoint(0,depth).y,draw});
 };
 add(frame,y-.08,()=>deck(ctx,images[slatsKey],reduced?0:line.belt.travelled+rounds*yardDownhillShiftTravel));
 if(images[frameKey])add(frame,y,()=>ctx.drawImage(images[frameKey],frame.x,frame.y,frame.width,frame.height));
 if(images[tableKey])add(table,y+.1,()=>ctx.drawImage(images[tableKey],table.x,table.y,table.width,table.height));
 add(paintBox(928,196,1025,227),refV(239),()=>rollerGuide(ctx,images[slatsKey],refPin(1000,210),yardDownhillTopPin,2.55));
 add(paintBox(641,481,737,537),y+.105,()=>receiverShoe(ctx,images[slatsKey]));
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
