import {depotLength,yardUnit,yardPoint} from './depot-space';
import {DEPOT_FENCE,DEPOT_MAIN_BARRIER} from './depot-layout';
import {CULVERT,FREIGHT_GATE,STAIRS,TERRACES} from './railworks-survey';
import {depotOverlaps} from './depot-ground';
import type {FoliageViewport} from './foliage-renderer';
import type {World} from './survival-engine';

type Point={x:number;y:number};
type Draw={y:number;draw:()=>void};
type Images=Record<string,HTMLImageElement>;
type Bay={a:Point;b:Point;height:number;art:string};
const bays:Bay[]=[];
function wall(line:Point[],art:string,pitch:number,height:number){
 for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i],dx=b.x-a.x,dy=b.y-a.y,n=Math.ceil(Math.hypot(dx,dy)/pitch);
  for(let j=0;j<n;j++){
   const p={x:a.x+dx*j/n,y:a.y+dy*j/n},q={x:a.x+dx*(j+1)/n,y:a.y+dy*(j+1)/n};
   bays.push({a:p,b:q,height,art});
  }
 }
}
for(const line of DEPOT_FENCE)wall(line,'depotWall',depotLength(390),depotLength(200));
for(const line of TERRACES)wall(line,'depotRetaining',depotLength(520),depotLength(180));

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
export function addWorksWalls(ctx:CanvasRenderingContext2D,images:Images,w:World,view:FoliageViewport,draws:Draw[]){
 for(const {a,b,height,art} of bays){
  const img=images[art];
  if(!img||!visible(view,a,b,height))continue;
  draws.push({y:(a.y+b.y)/2,draw:()=>{
   // The front elevation becomes edge-on on north–south runs. Give the
   // masonry physical thickness and keep the posts upright at each joint.
   const along=Math.abs(b.y-a.y)/Math.hypot(b.x-a.x,b.y-a.y);
   if(along>.38){
    const thickness=depotLength(24)*along;
    ctx.fillStyle=art==='depotWall'?'#6a614e':'#776c57';
    ctx.beginPath();ctx.moveTo(a.x-thickness,a.y-height*.80);ctx.lineTo(b.x-thickness,b.y-height*.80);
    ctx.lineTo(b.x+thickness,b.y-height*.80);ctx.lineTo(a.x+thickness,a.y-height*.80);ctx.closePath();ctx.fill();
    panel(ctx,img,{x:a.x+thickness,y:a.y},{x:b.x+thickness,y:b.y},height);
   }
   panel(ctx,img,a,b,height);
   if(art==='depotWall'&&along>.38){
    const post=depotLength(48);
    ctx.drawImage(img,3,0,69,264,b.x-post/2,b.y-height,post,height);
   }
  }});
 }
 const gate=images.depotGate;
 if(gate){
  const [a,b]=DEPOT_MAIN_BARRIER,amount=w.gateMotions?.['depot-main']?.amount??0;
  const span=(b.x-a.x)/2,mid=a.x+span,slide=span*amount,height=depotLength(250);
  if(visible(view,a,b,height))draws.push({y:a.y+.2,draw:()=>{
   panel(ctx,gate,{x:a.x-slide,y:a.y},{x:mid-slide,y:a.y},height,0,.5);
   panel(ctx,gate,{x:mid+slide,y:a.y},{x:b.x+slide,y:b.y},height,.5,1);
  }});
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
