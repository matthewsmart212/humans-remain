import {yardCampIngotWorldImage} from './robot-yard-ingot-art';
import {yardIngotDimensions} from './robot-yard-ingot-casting';
import {yardPoint,yardUnit as U} from './depot-space';
import {refBounds,refPin,refV} from './robot-yard-reference';
import {yardDownhillLineAt,yardDownhillBeltLength,yardDownhillDeck,yardDownhillTopPin,yardDownhillBottomPin,yardDownhillForkPin,yardDownhillTablePin} from './robot-yard-downhill-line';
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
const frame=paintBox(654.78,187.02,974.61,570.68);
const table=paintBox(612.83,478.55,741.45,584.44);
const all=paintBox(611,178,1044,586);
export const visibleYardDownhillSources=(view:YardBox)=>yardOverlaps(view,all,130)?yardDownhillArtSources:{};
const mix=(a:Pin,b:Pin,t:number):Pin=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const {headFar:rail1,headNear:rail2,tailFar:end1,tailNear:end2}=yardDownhillDeck;
function trace(ctx:CanvasRenderingContext2D,points:readonly Pin[]){
 ctx.beginPath();
 points.forEach((p,i)=>{const {x,y}=yardPoint(...p);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)});
 ctx.closePath();
}
function deck(ctx:CanvasRenderingContext2D,image:HTMLImageElement|undefined,advance:number){
 const length=yardDownhillBeltLength;
 // Paint the support surface only beneath the preserved native rail outline.
 trace(ctx,[rail1,rail2,end2,end1]);ctx.fillStyle='#2c231c';ctx.fill();
 if(!image)return;
 const pitch=13,phase=((advance%pitch)+pitch)%pitch;
 for(let start=phase-pitch;start<length;start+=pitch){
  const a=Math.max(start,0),b=Math.min(start+pitch,length);
  if(a>=b)continue;
  const lo=a/length,hi=b/length;
  const q=[mix(rail1,end1,lo),mix(rail1,end1,hi),mix(rail2,end2,hi),mix(rail2,end2,lo)] as const;
  const [p,r,,s]=q.map(x=>yardPoint(...x));
  ctx.save();trace(ctx,q);ctx.clip();
  ctx.transform(r.x-p.x,r.y-p.y,s.x-p.x,s.y-p.y,p.x,p.y);
  ctx.drawImage(image,113*(a-start)/pitch,0,113*(b-a)/pitch,73,0,0,1,1);ctx.restore();
 }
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
export function yardDownhillDrawables(ctx:CanvasRenderingContext2D,images:Images,view:YardBox,age:number,reduced:boolean):Draw[]{
 if(!yardOverlaps(view,all))return [];
 const line=yardDownhillLineAt(age,reduced);
 const y=refV(555),draws:Draw[]=[];
 const add=(bounds:YardBox,depth:number,draw:()=>void)=>{
  if(yardOverlaps(view,bounds))draws.push({bounds,y:yardPoint(0,depth).y,draw});
 };
 add(frame,y-.08,()=>deck(ctx,images[slatsKey],line.belt.travelled));
 if(images[frameKey])add(frame,y,()=>ctx.drawImage(images[frameKey],frame.x,frame.y,frame.width,frame.height));
 if(images[tableKey])add(table,y+.1,()=>ctx.drawImage(images[tableKey],table.x,table.y,table.width,table.height));
 add(paintBox(928,196,1025,227),refV(239),()=>rollerGuide(ctx,images[slatsKey],refPin(1000,210),yardDownhillTopPin,2.55));
 add(paintBox(641,481,737,537),y+.105,()=>{
  rollerGuide(ctx,images[slatsKey],yardDownhillBottomPin,yardDownhillForkPin,2.38);
  rollerGuide(ctx,images[slatsKey],yardDownhillForkPin,yardDownhillTablePin,2.38);
 });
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
