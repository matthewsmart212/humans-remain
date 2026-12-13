import {yardPoint,yardUnit} from './depot-space';

const bounds={...yardPoint(572,874),width:288*yardUnit,height:144*yardUnit};
export const yardGate={
 key:'robotYardGate',url:'/survival/reclamation-robot-yard/terrace-gate.webp',
 bounds,depth:yardPoint(716,1016).y,
};

// Cache the contact shadow and reflected red light with the ground, so
// boots and passing actors always draw on top of the lit threshold.
const lampPosts=[yardPoint(606,936),yardPoint(826,936)];
const sill=yardPoint(716,1015);
export function drawGateFooting(ctx:CanvasRenderingContext2D){
 function pool(x:number,y:number,rx:number,ry:number,colour:string){
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(rx*yardUnit,ry*yardUnit);
  const light=ctx.createRadialGradient(0,0,0,0,0,1);
  light.addColorStop(0,colour);
  light.addColorStop(1,colour.slice(0,7)+'00');
  ctx.fillStyle=light;
  ctx.fillRect(-1,-1,2,2);
  ctx.restore();
 }
 pool(sill.x,sill.y,172,23,'#080d19b8');
 for(const lamp of lampPosts){
  pool(lamp.x,sill.y,55,19,'#03070ec0');
  pool(lamp.x,sill.y+yardUnit*21,77,48,'#e326165e');
 }
}

// One packed sprite. Keep the drive rail and piers fixed while the two
// leaves slide behind their jambs. Crop in source pixels, never stretch.
export function drawYardGate(ctx:CanvasRenderingContext2D,image:HTMLImageElement,opening:number,night:number){
 const width=1440,height=600,lintel=178,jamb=245,half=width/2;
 const dx=bounds.width/width,dy=bounds.height/height;
 function section(sx:number,sy:number,w:number,h:number,x=sx){
  ctx.drawImage(image,sx,sy,w,h,bounds.x+x*dx,bounds.y+sy*dy,w*dx,h*dy);
 }
 if(!opening)section(0,0,width,height);
 else{
  section(0,0,width,lintel);
  section(0,lintel,jamb,height-lintel);
  section(width-jamb,lintel,jamb,height-lintel);
  const slide=Math.round(opening*(half-jamb)),remaining=half-jamb-slide;
  if(remaining>0){
   section(jamb+slide,lintel,remaining,height-lintel,jamb);
   section(half,lintel,remaining,height-lintel,half+slide);
  }
 }
 // Drive pinion turns with the actual travel of the sliding leaves.
 if(opening>0){
  ctx.save();ctx.translate(bounds.x+370*dx,bounds.y+110*dy);
  ctx.scale(dx,dy);ctx.beginPath();ctx.arc(0,0,39,0,2*Math.PI);ctx.clip();
  ctx.rotate(opening*5.6);ctx.drawImage(image,329,69,82,82,-41,-41,82,82);ctx.restore();
 }
 ctx.save();
 ctx.globalAlpha*=.45+.55*night;
 for(const {x,y} of lampPosts){
  const radius=yardUnit*43;
  const glow=ctx.createRadialGradient(x,y,0,x,y,radius);
  glow.addColorStop(0,'#ff8d5830');
  glow.addColorStop(.3,'#ff22094a');
  glow.addColorStop(1,'#ff140000');
  ctx.fillStyle=glow;
  ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
 }
 ctx.restore();
}
