import {depotLength,yardUnit,yardPoint} from './depot-space';
import {DEPOT_FENCE,DEPOT_MAIN_BARRIER} from './depot-layout';
import {CULVERT,FREIGHT_GATE,STAIRS,TERRACES} from './railworks-survey';
import {depotOverlaps} from './depot-ground';
import type {FoliageViewport} from './foliage-renderer';
import type {World} from './survival-engine';

type Point={x:number;y:number};
type Draw={y:number;draw:()=>void};
type Images=Record<string,HTMLImageElement>;
type Bay={a:Point;b:Point;height:number;art:string;index:number};
const bays:Bay[]=[];
function wall(line:Point[],art:string,pitch:number,height:number){
 for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i],dx=b.x-a.x,dy=b.y-a.y,n=Math.ceil(Math.hypot(dx,dy)/pitch);
  for(let j=0;j<n;j++){
   const p={x:a.x+dx*j/n,y:a.y+dy*j/n},q={x:a.x+dx*(j+1)/n,y:a.y+dy*(j+1)/n};
   bays.push({a:p,b:q,height,art,index:bays.length});
  }
 }
}
for(const line of DEPOT_FENCE)wall(line,'depotWall',depotLength(390),depotLength(200));
for(const line of TERRACES)wall(line,'depotRetaining',depotLength(460),depotLength(280));

function panel(ctx:CanvasRenderingContext2D,img:HTMLImageElement,a:Point,b:Point,height:number,start=0,end=1){
 // Shear the masonry along its ground line; pillars remain vertical around bends.
 if(a.x>b.x)[a,b]=[b,a];
 ctx.save();ctx.transform(b.x-a.x,b.y-a.y,0,height,a.x,a.y-height);
 if(start===0&&end===1)ctx.drawImage(img,0,0,1,1);
 else ctx.drawImage(img,start*422,0,(end-start)*422,291,0,0,1,1);
 ctx.restore();
}
function visible(view:FoliageViewport,a:Point,b:Point,h:number){
 return depotOverlaps(view,{x:Math.min(a.x,b.x)-2,y:Math.min(a.y,b.y)-h,width:Math.abs(b.x-a.x)+4,height:Math.abs(b.y-a.y)+h+4});
}
function stroke(ctx:CanvasRenderingContext2D,a:Point,b:Point,width:number,colour:string){
 ctx.lineWidth=width;ctx.strokeStyle=colour;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
}
function masonry(ctx:CanvasRenderingContext2D,img:HTMLImageElement,bay:Bay){
 let {a,b}=bay;
 if(a.x>b.x)[a,b]=[b,a];
 const {height:h,art,index}=bay,retaining=art==='depotRetaining';
 const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy),nx=-dy/length,ny=dx/length;
 const half=depotLength(retaining?21:18),rise=h*(retaining?.78:.76);
 const at=(t:number,side:number,z:number)=>({x:a.x+dx*t+nx*side,y:a.y+dy*t+ny*side-z});
 const slabs=Math.ceil(length/depotLength(58));
 // Project the stone top across the real thickness. Its UVs run along the
 // wall, so a run parallel to the screen's vertical axis still has a surface.
 for(let i=0;i<slabs;i++){
  const s=at(i/slabs,-half,rise),e=at((i+1)/slabs,-half,rise);
  const v=at(i/slabs,half,rise);
  ctx.save();ctx.transform(e.x-s.x,e.y-s.y,v.x-s.x,v.y-s.y,s.x,s.y);
  if(retaining)ctx.drawImage(img,10+(i%2)*8,6,33,14,0,0,1,1);
  else ctx.drawImage(img,12+(i%3)*5,6,34,13,0,0,1,1);
  ctx.restore();
  stroke(ctx,s,v,depotLength(1.7),'#42382e');
 }
 // Only the near face projects into screen space. Keep banner panels near
 // the points of entry, with ordinary stone and iron along most of the wall.
 if(dx>1){
  const p=at(0,half,0),q=at(1,half,0);
  ctx.save();ctx.transform(q.x-p.x,q.y-p.y,0,h,p.x,p.y-h);
  if(retaining)ctx.drawImage(img,63,50,345,154,0,1-rise/h,1,rise/h);
  else if(index%5===0)ctx.drawImage(img,83,64,298,200,0,1-rise/h,1,rise/h);
  else for(let k=0;k<3;k++)ctx.drawImage(img,k%2?299:80,64,74,200,k/3,1-rise/h,1/3,rise/h);
  ctx.restore();
 }
 // The ironwork follows both horizontal and vertical runs. At the far ends
 // the cap remains visible through the openings between the uprights.
 const gauges=[rise+h*.07,rise+h*.165];
 for(const z of gauges){
  stroke(ctx,at(0,0,z),at(1,0,z),depotLength(3.5),'#322e28');
  stroke(ctx,at(0,0,z+1),at(1,0,z+1),depotLength(1),'#978269');
 }
 const rods=Math.ceil(length/depotLength(40));
 for(let k=0;k<rods;k++)stroke(ctx,at((k+.5)/rods,0,rise),at((k+.5)/rods,0,rise+h*.19),depotLength(2.7),'#38352d');
}
export function addWorksWalls(ctx:CanvasRenderingContext2D,images:Images,w:World,view:FoliageViewport,draws:Draw[]){
 for(const bay of bays){
  const {a,b,height,art}=bay,img=images[art];
  if(!img||!visible(view,a,b,height+depotLength(39)))continue;
  draws.push({y:(a.y+b.y)/2,draw:()=>masonry(ctx,img,bay)});
  const width=depotLength(53),retaining=art==='depotRetaining';
  draws.push({y:a.y+.1,draw:()=>ctx.drawImage(img,retaining?2:3,0,retaining?59:75,retaining?204:264,a.x-width/2,a.y-height,width,height)});
 }
 const gate=images.depotGate;
 if(gate){
  const [a,b]=DEPOT_MAIN_BARRIER,amount=w.gateMotions?.['depot-main']?.amount??0;
  const span=(b.x-a.x)/2,mid=a.x+span,slide=span*amount,height=depotLength(250);
  if(visible(view,a,b,height))draws.push({y:a.y+.2,draw:()=>{
   panel(ctx,gate,{x:a.x-slide,y:a.y},{x:mid-slide,y:a.y},height,0,.5);
   panel(ctx,gate,{x:mid+slide,y:a.y},{x:b.x+slide,y:b.y},height,.5,1);
  }});
  // The entrance piers retain their lanterns while the two gate leaves slide.
  for(const [foot,art,sx,sw] of [[a,'depotPier',0,307],[b,'depotPierEast',151,310]] as const){
   const image=images[art],h=depotLength(302),w=h*sw/720;
   if(image&&visible(view,{x:foot.x-w/2,y:foot.y},{x:foot.x+w/2,y:foot.y},h))
    draws.push({y:foot.y+.5,draw:()=>ctx.drawImage(image,sx,0,sw,720,foot.x-w/2,foot.y-h,w,h)});
  }
  const [p,q]=FREIGHT_GATE;
  if(visible(view,p,q,height))draws.push({y:(p.y+q.y)/2,draw:()=>panel(ctx,gate,{x:p.x+(p.x-q.x)*amount,y:p.y+(p.y-q.y)*amount},{x:q.x+(p.x-q.x)*amount,y:q.y+(p.y-q.y)*amount},height)});
 }
 if(images.depotCulvert&&visible(view,CULVERT,CULVERT,260))draws.push({y:CULVERT.y-.5,draw:()=>{
  ctx.drawImage(images.depotCulvert,CULVERT.x-depotLength(136),CULVERT.y-depotLength(170),depotLength(265),depotLength(155));
 }});
}
export function drawWorksStairs(ctx:CanvasRenderingContext2D,images:Images,view:FoliageViewport){
 const image=images.depotStairs;if(!image)return;
 for(const stair of STAIRS){
  const p=yardPoint(stair.x,stair.y),width=stair.width*yardUnit,height=stair.depth*yardUnit;
  const box={x:p.x-width/2,y:p.y-height,width,height};
  if(depotOverlaps(view,box))ctx.drawImage(image,box.x,box.y,width,height);
 }
}
