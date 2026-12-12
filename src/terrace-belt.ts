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

// The mould and conveyor meet halfway through the discharge. Draw the same
// bevelled billet on both sides so the luminous rim crosses the join intact.
// Origin is the centre of the cut face at the bottom of the billet.
export function hotBillet(ctx:Context,heat:number){
 ctx.save();
 // The outer crust darkens first, leaving a hot narrow core as it cools.
 const core=ctx.createLinearGradient(-24,0,21,0);
 core.addColorStop(0,'#c8370d');core.addColorStop(.17,'#ff850c');
 core.addColorStop(.48,'#ffdc45');core.addColorStop(.79,'#ff9610');core.addColorStop(1,'#d5440b');
 ctx.save();ctx.transform(1,0,-.541,1,0,0);
 ctx.beginPath();ctx.moveTo(-28,-25);ctx.lineTo(-28,-139);ctx.lineTo(6,-139);ctx.lineTo(9,-25);ctx.closePath();
 if(heat<1){ctx.fillStyle='#ab2e13';ctx.fill()}
 ctx.clip();
 ctx.translate(-10,0);ctx.scale(.46+.54*heat,1);
 ctx.fillStyle=core;ctx.fillRect(-23,-139,45,115);ctx.restore();
 // Right flank is in shade. A narrow glint catches the top arris.
 ctx.beginPath();ctx.moveTo(23,-25);ctx.lineTo(81,-139);ctx.lineTo(87,-115);
 ctx.lineTo(26,0);ctx.closePath();ctx.fillStyle='#931b09';ctx.fill();
 ctx.beginPath();ctx.moveTo(26,0);ctx.lineTo(-26,0);ctx.lineTo(-15,-26);
 ctx.lineTo(23,-26);ctx.closePath();
 const face=ctx.createLinearGradient(0,-26,0,0);
 face.addColorStop(0,'#ff801a');face.addColorStop(.32,'#d94511');face.addColorStop(1,'#901b0c');
 ctx.fillStyle=face;ctx.fill();
 ctx.strokeStyle='#ffdd75';ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(-15,-26);
 ctx.lineTo(22,-26);ctx.lineTo(81,-138);ctx.stroke();ctx.restore();
}

function coolingIngot(ctx:Context,image:HTMLImageElement,y:number){
 ctx.save();ctx.translate(centre(y),y);
 const hot=Math.max(0,Math.min(1,(344-y)/191));
 ctx.scale(1+hot*.31,1+hot*.14);
 if(hot<1){
  ctx.save();ctx.translate(7,8);ctx.globalAlpha*=Math.min(1,(y-153)/45);
  ctx.beginPath();ctx.moveTo(-26,-1);ctx.lineTo(41,-130);ctx.lineTo(87,-116);ctx.lineTo(27,1);ctx.closePath();
  ctx.fillStyle='#080810a8';ctx.fill();ctx.restore();
  ctx.save();ctx.beginPath();ctx.moveTo(-26,-1);ctx.lineTo(-19,-29);ctx.lineTo(43,-139);
  ctx.lineTo(79,-138);ctx.lineTo(87,-116);ctx.lineTo(27,1);ctx.closePath();ctx.clip();
  ctx.drawImage(image,531,194,119,146,-30,-142,119,146);ctx.restore();
 }
 if(hot>0){
  ctx.globalAlpha*=hot;
  hotBillet(ctx,hot);
 }
 ctx.restore();
}

// Allow light and vapour to cross the side rails; the billet itself is
// clipped between them. Each wisp lingers over the slat where it formed.
function quench(ctx:Context,y:number){
 if(y<0||y>405)return;
 const heat=Math.max(0,Math.min(1,y/116,(355-y)/210));
 if(heat>0){
  ctx.save();ctx.translate(centre(y-68),y-68);ctx.transform(1,0,-.541,1,0,0);
  ctx.scale(100,146);ctx.globalAlpha*=heat;
  const light=ctx.createRadialGradient(0,0,0,0,0,1);
  light.addColorStop(0,'#ffb13c75');light.addColorStop(.54,'#ff701f55');light.addColorStop(1,'#ff451000');
  ctx.fillStyle=light;ctx.fillRect(-1,-1,2,2);ctx.restore();
 }
 if(y<121)return;
 ctx.save();
 const steam=ctx.createRadialGradient(0,0,0,0,0,1);
 steam.addColorStop(0,'#ffe3c193');steam.addColorStop(.52,'#c4d1dd63');steam.addColorStop(1,'#bac7dd00');
 ctx.fillStyle=steam;
 for(let i=0;i<6;i++){
  const age=(y-121-i*35)/106;
  if(age<=0||age>=1)continue;
  const r=11+32*age,spawn=y-106*age-45;
  ctx.save();ctx.translate(centre(spawn)+(i%2?14:-16)+52*age,spawn-93*age);
  ctx.globalAlpha*=Math.sin(age*Math.PI)*.55;ctx.scale(r,1.4*r);ctx.fillRect(-1,-1,2,2);ctx.restore();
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
  if(front>-6&&front<end+160)coolingIngot(ctx,image,front);
 }
 ctx.restore();
 for(const cast of [32,40,0])quench(ctx,ingotFront(seconds,cast));
}
