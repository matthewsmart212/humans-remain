import {yardPoint,yardUnit as U} from './depot-space';
import {factoryReferenceScale,refBounds,refPin,refV} from './robot-yard-reference';
import {yardDownhillLineAt,yardDownhillBeltLength} from './robot-yard-downhill-line';
import {yardOverlaps,type YardBox} from './yard-shell-art';

type Pin=readonly [number,number];
type Images=Record<string,HTMLImageElement>;
type Draw={y:number;bounds:YardBox;draw:()=>void};
const path='/survival/reclamation-robot-yard/';
const frameKey='robot-yard:works-ingot-down-frame',slatsKey='robot-yard:works-ingot-down-slats',
 tableKey='robot-yard:works-ingot-down-table',ingotKey='robot-yard:works-ingot-down-bar';
export const yardDownhillArtSources={
 [frameKey]:path+'works-ingot-down-frame.webp',[slatsKey]:path+'works-ingot-down-slats.webp',
 [tableKey]:path+'works-ingot-down-table.webp',[ingotKey]:path+'works-ingot-down-bar.webp',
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
const rail1=refPin(935.41,206.96),rail2=refPin(964.98,214.52),
  end1=refPin(678.86,489.55),end2=refPin(711.87,502.61);
function trace(ctx:CanvasRenderingContext2D,points:readonly Pin[]){
 ctx.beginPath();
 points.forEach((p,i)=>{const {x,y}=yardPoint(...p);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)});
 ctx.closePath();
}
function deck(ctx:CanvasRenderingContext2D,image:HTMLImageElement|undefined,advance:number,spacing:number){
 const length=yardDownhillBeltLength;
 // Paint the support surface only beneath the preserved native rail outline.
 trace(ctx,[rail1,rail2,end2,end1]);ctx.fillStyle='#2c231c';ctx.fill();
 if(!image)return;
 const pitch=spacing*3,phase=((advance%pitch)+pitch)%pitch;
 for(let start=phase-pitch;start<length;start+=pitch){
  const a=Math.max(start,0),b=Math.min(start+pitch,length);
  if(a>=b)continue;
  const lo=a/length,hi=b/length;
  const q=[mix(rail1,end1,lo),mix(rail1,end1,hi),mix(rail2,end2,hi),mix(rail2,end2,lo)] as const;
  const [p,r,,s]=q.map(x=>yardPoint(...x));
  ctx.save();trace(ctx,q);ctx.clip();
  ctx.transform(r.x-p.x,r.y-p.y,s.x-p.x,s.y-p.y,p.x,p.y);
  ctx.drawImage(image,96*(a-start)/pitch,0,96*(b-a)/pitch,64,0,0,1,1);ctx.restore();
 }
}
export function yardDownhillDrawables(ctx:CanvasRenderingContext2D,images:Images,view:YardBox,age:number,reduced:boolean):Draw[]{
 if(!yardOverlaps(view,all))return [];
 const line=yardDownhillLineAt(age,reduced);
 const y=refV(555),draws:Draw[]=[];
 const add=(bounds:YardBox,depth:number,draw:()=>void)=>{
  if(yardOverlaps(view,bounds))draws.push({bounds,y:yardPoint(0,depth).y,draw});
 };
 add(frame,y-.08,()=>deck(ctx,images[slatsKey],line.belt.travelled,line.belt.spacing));
 if(images[frameKey])add(frame,y,()=>ctx.drawImage(images[frameKey],frame.x,frame.y,frame.width,frame.height));
 if(images[tableKey])add(table,y+.1,()=>ctx.drawImage(images[tableKey],table.x,table.y,table.width,table.height));
 if(reduced)return draws;
 for(const p of Object.values(line.ingots)){
  const image=images[ingotKey];
  if(!p.visible||!image)continue;
  const width=40*factoryReferenceScale,height=23*factoryReferenceScale;
  const b=box(p.pin[0]-width/2,p.pin[1]-height*.84,width,height);
  add(b,y+.2,()=>{
   ctx.fillStyle='#17120e77';ctx.beginPath();
   ctx.ellipse(p.world.x,p.world.y,width*.47*U,1.3*U,0,0,Math.PI*2);ctx.fill();
   ctx.drawImage(image,b.x,b.y,b.width,b.height);
  });
 }
 return draws;
}
