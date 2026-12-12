import {yardPoint,yardUnit} from './depot-space';

// Project the vertical piers onto the same inclined sill as the rail collision.
// Keep the steelwork full size while the grille retracts behind the winch.
const origin=yardPoint(1285,854);
const width=116*yardUnit,height=114*yardUnit,rise=46*yardUnit;
export const yardRailGate={
 key:'robotYardRailGate',url:'/survival/reclamation-robot-yard/terrace-rail-gate.webp',
 bounds:{x:origin.x,y:origin.y-rise,width,height:height+rise},
 // The west pier overlaps the last wall face at v=969. Sort after that
 // face so the signal never vanishes when the player approaches the grille.
 depth:yardPoint(1342,970).y,
};

export function drawYardRailGate(ctx:CanvasRenderingContext2D,image:HTMLImageElement,opening:number,clear:boolean,night:number){
 const w=856,h=1012,left=130,right=734,header=285;
 const dx=width/w,dy=height/h;
 ctx.save();
 ctx.transform(1,-rise/width,0,1,origin.x,origin.y);
 if(!opening)ctx.drawImage(image,0,0,width,height);
 else{
  const lift=Math.round((h-header)*opening),remaining=h-header-lift;
  if(remaining>0)ctx.drawImage(image,left,header+lift,right-left,remaining,left*dx,header*dy,(right-left)*dx,remaining*dy);
  ctx.drawImage(image,0,0,w,header,0,0,width,header*dy);
  ctx.drawImage(image,0,header,left,h-header,0,header*dy,left*dx,(h-header)*dy);
  ctx.drawImage(image,right,header,w-right,h-header,right*dx,header*dy,(w-right)*dx,(h-header)*dy);
 }
 ctx.restore();
 // Keep signal lenses round and their light fixed to the posts.
 for(const u of [65,789]){
  const x=origin.x+u*dx,y=origin.y+457*dy-rise*u/w;
  const radius=yardUnit*(19+9*night);
  const halo=ctx.createRadialGradient(x,y,0,x,y,radius);
  halo.addColorStop(0,clear?'#bcffb9ef':'#ffad70ad');
  halo.addColorStop(.23,clear?'#11ed7d9e':'#ff371280');
  halo.addColorStop(1,clear?'#0dda6600':'#ff140000');
  ctx.fillStyle=halo;
  ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
  if(clear){
   ctx.fillStyle='#cdffcb';
   ctx.beginPath();ctx.arc(x,y,2.7*yardUnit,0,2*Math.PI);ctx.fill();
  }
 }
}
