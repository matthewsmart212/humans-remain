import type {YardCover} from './railworks-cover';
import {detailView,visibleYardTiles,groundArtScale} from './railworks-terrain';
import {landmarkFrame,walkingDetailView} from './railworks-landmarks';
import paintings from './railworks-paintings.json';
import {addRailworksWalls} from './railworks-walls';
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
export function drawPaintedYard(ctx:CanvasRenderingContext2D,images:Images,view:FoliageViewport,reveal:number,hideFoliage=false){
 const b=paintedYardBounds;
 if(!depotOverlaps(view,b))return;
 const overview=hideFoliage
  ?images.depotBareYardPainting??images.depotYardPainting
  :images.depotYardPainting??images.depotBareYardPainting;
 const medium=detailView(view)?images[hideFoliage?'depotBareYardMedium':'depotYardMedium']:undefined;
 const fallback=medium??overview;
 if(walkingDetailView(view)){
  for(const t of visibleYardTiles(view,0,hideFoliage)){
   const art=images[t.key];
   if(art){
    const side=t.cell*groundArtScale;
    ctx.drawImage(art,t.gutterX,t.gutterY,side,side,t.x,t.y,t.size,t.size);
   }else if(fallback){
    const density=medium?2:1;
    ctx.drawImage(fallback,t.u*density,t.v*density,t.cell*density,t.cell*density,t.x,t.y,t.size,t.size);
   }
  }
 }else if(fallback){
  ctx.drawImage(fallback,b.x,b.y,b.width,b.height);
 }
 const door=reveal<1&&depotOverlaps(view,hall)&&landmarkFrame('entry',images,'depotDoorwayPainting',view);
 if(door){
  ctx.save();ctx.globalAlpha*=1-reveal;
  ctx.drawImage(door.image,...door.crop,hall.x,hall.y,hall.width,hall.height);
  ctx.restore();
 }
}
export function addPaintedYard(ctx:CanvasRenderingContext2D,images:Images,w:World,view:FoliageViewport,reveal:number,draws:Draw[],hideFoliage:boolean,cover?:YardCover){
 addRailworksWalls(ctx,images,w,view,draws,hideFoliage,cover);
 const roof=reveal<1&&depotOverlaps(view,hall)&&landmarkFrame('hall',images,'depotHallPainting',view);
 if(roof){
  const drawable={y:yardPoint(690,542).y+.03,draw:()=>{
   ctx.save();ctx.globalAlpha*=1-reveal;
   ctx.drawImage(roof.image,...roof.crop,hall.x,hall.y,hall.width,hall.height);ctx.restore();
  }};
  draws.push(drawable);cover?.(drawable,hall);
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
 const leaves=motion<1&&depotOverlaps(view,gate)&&landmarkFrame('gate',images,'depotGatePainting',view);
 if(!leaves)return;
 const drawable={y:yardPoint(655,899).y,draw:()=>{
  const [x,y,width,height]=leaves.crop,half=width/2;
  const shown=half*(1-motion),span=gate.width/2*(1-motion);
  // Each exposed leaf slides back into its surveyed pocket.
  ctx.drawImage(leaves.image,x+half-shown,y,shown,height,gate.x,gate.y,span,gate.height);
  ctx.drawImage(leaves.image,x+half,y,shown,height,gate.x+gate.width-span,gate.y,span,gate.height);
 }};
 draws.push(drawable);cover?.(drawable,gate);
}
