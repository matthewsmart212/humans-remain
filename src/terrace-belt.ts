import {terracePeriod} from './terrace-cycle';

// Painted deck in terrace-belt.webp. A clean run of slats replaces both
// stationary bars. The side rails, rivets, return roller and legs stay put.
type Context=CanvasRenderingContext2D;
const centre=(y:number)=>732-.541*y;
const speed=72;
export function ingotFront(seconds:number,cast:number){
 const age=(seconds-cast+terracePeriod)%terracePeriod;
 return (age-.33)*speed;
}

function coolingIngot(ctx:Context,image:HTMLImageElement,y:number){
 ctx.save();
 ctx.translate(centre(y),y);
 // The long, diagonal top and the short cut face are separate surfaces.
 // Start at mould width and contract to match the original cooled billet.
 const hot=Math.max(0,Math.min(1,(320-y)/160));
 ctx.transform(1+hot*.31,0,0,1+hot*.14,0,0);
 ctx.beginPath();ctx.moveTo(-26,-1);ctx.lineTo(-19,-29);ctx.lineTo(43,-139);
 ctx.lineTo(79,-138);ctx.lineTo(87,-116);ctx.lineTo(27,1);ctx.closePath();
 ctx.fillStyle='#0a0e13';ctx.fill();ctx.clip();
 ctx.drawImage(image,531,194,119,146,-30,-142,119,146);
 if(hot>0){
  ctx.globalAlpha*=Math.min(1,hot*1.4);
  ctx.transform(1,0,-.55,1,0,0);
  const light=ctx.createLinearGradient(-32,0,26,0);
  light.addColorStop(0,'#c2320a');light.addColorStop(.24,'#ff9209');
  light.addColorStop(.52,'#ffdc35');light.addColorStop(.87,'#fa7209');light.addColorStop(1,'#a32806');
  ctx.fillStyle=light;ctx.fillRect(-45,-145,90,143);
  ctx.fillStyle='#bf340e';ctx.fillRect(-45,-23,90,26);
  ctx.fillStyle='#ffbc49';ctx.fillRect(-45,-24,90,3);
 }
 ctx.restore();
}

export function drawTerraceBelt(ctx:Context,image:HTMLImageElement,seconds:number){
 ctx.drawImage(image,0,0,800,1243);
 ctx.save();
 const end=1193;
 ctx.beginPath();ctx.moveTo(centre(0)-48,0);ctx.lineTo(centre(0)+48,0);
 ctx.lineTo(centre(end)+52,end);ctx.lineTo(centre(end)-52,end);ctx.closePath();ctx.clip();
 // 20 slats per tile and exactly 15 tiles per circuit. The small overlap
 // also covers the seam when the camera zooms between physical pixels.
 const pitch=230.4;
 for(let y=(seconds*speed)%pitch-pitch;y<end;y+=pitch){
  ctx.drawImage(image,305,373,315,pitch+1,305+(373-y)*.541,y,315,pitch+1);
 }
 ctx.restore();
 ctx.save();
 ctx.beginPath();ctx.moveTo(centre(-6)-48,-6);ctx.lineTo(centre(-6)+48,-6);
 ctx.lineTo(centre(end)+52,end);ctx.lineTo(centre(end)-52,end);ctx.closePath();ctx.clip();
 for(const cast of [32,40,0]){
  const front=ingotFront(seconds,cast);
  if(front>0&&front<end+160)coolingIngot(ctx,image,front);
 }
 ctx.restore();
}
