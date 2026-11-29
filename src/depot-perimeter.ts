import {depotLength,DEPOT_FENCE,DEPOT_SERVICE_BARRIER,depotServiceGateOpen} from './depot-layout';
import {depotOverlaps} from './depot-ground';
import type {FoliageViewport} from './foliage-renderer';
import type {World} from './survival-engine';

type Point={x:number;y:number};
type Draw={y:number;draw:()=>void};
type Panel={a:Point;b:Point;variant:number;bounds:FoliageViewport};

export const westGateFoot=DEPOT_FENCE[2][0];
export const eastGateFoot=DEPOT_FENCE[1][DEPOT_FENCE[1].length-1];
const panelHeight=depotLength(185);
const footing=(p:Point)=>{
 if(p===westGateFoot)return {x:p.x-depotLength(37),y:p.y-depotLength(10)};
 if(p===eastGateFoot)return {x:p.x+depotLength(37),y:p.y-depotLength(10)};
 return p;
};
function splitSpan(start:Point,end:Point,seed:number){
 const a=footing(start),b=footing(end);
 const count=Math.max(1,Math.round(Math.hypot(b.x-a.x,b.y-a.y)/depotLength(216)));
 const point=(i:number)=>({x:a.x+(b.x-a.x)*i/count,y:a.y+(b.y-a.y)*i/count});
 return Array.from({length:count},(_,i)=>{
  const a=point(i),b=point(i+1);
  return {a,b,variant:(i+seed)%5<2?1:0,bounds:{
   x:Math.min(a.x,b.x)-21,y:Math.min(a.y,b.y)-panelHeight-15,
   width:Math.abs(a.x-b.x)+42,height:Math.abs(a.y-b.y)+panelHeight+30,
  }};
 });
}
const fencePanels=DEPOT_FENCE.flatMap((run,j)=>run.slice(1).flatMap((end,i)=>splitSpan(run[i],end,i*3+j)));
const servicePanels=splitSpan(DEPOT_SERVICE_BARRIER[0],DEPOT_SERVICE_BARRIER[1],1);

function drawPanel(ctx:CanvasRenderingContext2D,image:HTMLImageElement,panel:Panel){
 const [from,to]=panel.a.x<=panel.b.x?[panel.a,panel.b]:[panel.b,panel.a];
 const dx=to.x-from.x,dy=to.y-from.y;
 const cell=panel.variant*512,postLeft=43,postRight=469,foot=398;
 const horizontalScale=dx/(postRight-postLeft),verticalScale=panelHeight/394;
 const shear=dy/(postRight-postLeft);
 ctx.save();
 ctx.transform(horizontalScale,shear,0,verticalScale,from.x-postLeft*horizontalScale,from.y-postLeft*shear-foot*verticalScale);
 // Only the chain mesh projects edge-on. The round iron jambs retain their diameter.
 if(dx>=Math.abs(dy)*.6){
  ctx.drawImage(image,cell,0,512,416,0,0,512,416);
 }else if(dx>1){
  ctx.drawImage(image,cell+postLeft,0,postRight-postLeft,416,postLeft,0,postRight-postLeft,416);
 }
 ctx.restore();
 if(dx<Math.abs(dy)*.6){
  const postWidth=depotLength(33),postHeight=416*verticalScale;
  for(const [p,cropX] of [[from,postLeft],[to,postRight]] as const){
   ctx.drawImage(image,cell+cropX-30,0,60,416,p.x-postWidth/2,p.y-foot*verticalScale,postWidth,postHeight);
  }
 }
}

export function addDepotFence(ctx:CanvasRenderingContext2D,img:HTMLImageElement,w:World,view:FoliageViewport,draws:Draw[]){
 const add=(p:Panel)=>{
  if(!depotOverlaps(view,p.bounds))return;
  const dx=p.b.x-p.a.x;
  const t=Math.abs(dx)>14?Math.max(0,Math.min(1,(w.player.x-p.a.x)/dx)):.5;
  draws.push({y:p.a.y+t*(p.b.y-p.a.y),draw:()=>drawPanel(ctx,img,p)});
 };
 fencePanels.forEach(add);
 if(!depotServiceGateOpen(w))servicePanels.forEach(add);
}
