import paintings from './railworks-paintings.json';
import strips from './railworks-masonry.json';
import {depotOverlaps} from './depot-ground';
import {FREIGHT_GATE} from './railworks-survey';
import {yardPoint,yardUnit} from './depot-space';
import type {FoliageViewport} from './foliage-renderer';
import type {World} from './survival-engine';

type Images=Record<string,HTMLImageElement>;
type Draw={y:number;draw:()=>void};
const bounds=(x:number,y:number,w:number,h:number)=>({...yardPoint(x,y),width:w*yardUnit,height:h*yardUnit});
export const paintedYardBounds=bounds(0,0,1536,1024);
const shell=(id:string)=>{
 const [x,y,w,h]=paintings.find(p=>p.id===id)!.rect;
 return bounds(x,y,w,h);
};
const hall=shell('hall'),gate=shell('gate');
const canopy=strips.map(([u,v,x,y,w,h,z])=>({u,v,w,h,depth:yardPoint(0,z).y,b:bounds(x,y,w,h)}));
export function paintedYardReady(w:World,images:Images){
 return w.layout?.railworksVersion===4&&!!(images.depotYardPainting&&images.depotMasonryPainting&&images.depotGatePainting&&images.depotHallPainting&&images.depotDoorwayPainting);
}
export function drawPaintedYard(ctx:CanvasRenderingContext2D,images:Images,view:FoliageViewport,reveal:number){
 const b=paintedYardBounds;
 if(!depotOverlaps(view,b))return;
 ctx.drawImage(images.depotYardPainting,b.x,b.y,b.width,b.height);
 if(reveal<1&&depotOverlaps(view,hall)){
  ctx.save();ctx.globalAlpha*=1-reveal;
  ctx.drawImage(images.depotDoorwayPainting,hall.x,hall.y,hall.width,hall.height);
  ctx.restore();
 }
}
export function addPaintedYard(ctx:CanvasRenderingContext2D,images:Images,w:World,view:FoliageViewport,reveal:number,draws:Draw[]){
 for(const {u,v,w:sw,h,depth,b} of canopy){
  if(depotOverlaps(view,b))draws.push({y:depth,draw:()=>ctx.drawImage(images.depotMasonryPainting,u,v,sw,h,b.x,b.y,b.width,b.height)});
 }
 if(reveal<1&&depotOverlaps(view,hall)){
  draws.push({y:yardPoint(690,542).y+.03,draw:()=>{
   ctx.save();ctx.globalAlpha*=1-reveal;
   ctx.drawImage(images.depotHallPainting,hall.x,hall.y,hall.width,hall.height);ctx.restore();
  }});
 }
 const motion=w.gateMotions?.['depot-main']?.amount??0;
 // A low freight chain marks the otherwise open track mouth while the yard
 // is locked. It reels in when the player operates the shared release.
 const [a,b]=FREIGHT_GATE;
 const chain={x:Math.min(a.x,b.x)-5,y:Math.min(a.y,b.y)-31,width:Math.abs(b.x-a.x)+10,height:Math.abs(b.y-a.y)+36};
 if(motion<1&&depotOverlaps(view,chain))draws.push({y:(a.y+b.y)/2,draw:()=>{
  const links=42;
  ctx.save();ctx.lineWidth=3;
  for(let i=0;i<links;i++){
   const t=i/links,n=(i+1)/links;if(t>=1-motion)break;
   const y=(f:number)=>a.y+(b.y-a.y)*f-28+Math.sin(Math.PI*f)*12;
   ctx.strokeStyle=i%2?'#ac8959':'#51483a';ctx.beginPath();
   ctx.moveTo(a.x+(b.x-a.x)*t,y(t));ctx.lineTo(a.x+(b.x-a.x)*n,y(n));ctx.stroke();
  }
  ctx.restore();
 }});
 if(motion<1&&depotOverlaps(view,gate))draws.push({y:yardPoint(655,899).y,draw:()=>{
  const img=images.depotGatePainting,half=gate.width/yardUnit/2,shown=half*(1-motion),height=gate.height/yardUnit;
  // Both leaves retract into the stone pockets. Only their exposed portions
  // cover the floor or the feet of a survivor walking behind the gate.
  ctx.drawImage(img,half-shown,0,shown,height,gate.x,gate.y,shown*yardUnit,gate.height);
  ctx.drawImage(img,half,0,shown,height,gate.x+gate.width-shown*yardUnit,gate.y,shown*yardUnit,gate.height);
 }});
}
