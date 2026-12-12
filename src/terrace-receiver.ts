import {drawTerraceIngot} from './terrace-press';
import {terracePeriod} from './terrace-cycle';

const binKey='robot-yard:terrace-receiver-bins';
export const terraceReceiverSources:Record<string,string>={
 [binKey]:'/survival/reclamation-robot-yard/works-bins.webp',
};

type Context=CanvasRenderingContext2D;
type Artwork=HTMLImageElement;

function travel(t:number,start:number,end:number){
 const p=Math.max(0,Math.min(1,(t-start)/(end-start)));
 return p*p*(3-2*p);
}

// The twin slides park against the back of each hopper. Their outer sleeves
// carry the same yellow riveted straps as the hopper's painted front plate.
function slide(ctx:Context,bins:Artwork,x:number,y:number){
 const reach=1116-y;
 if(reach>.1){
  const sleeve=Math.min(reach,24);
  for(const pin of [x-11,x+11]){
   ctx.fillStyle='#121419';ctx.fillRect(pin-2.6,y,5.2,reach);
   ctx.fillStyle='#646562';ctx.fillRect(pin-1.8,y,3.6,reach);
   ctx.fillStyle='#bbc1bc';ctx.fillRect(pin-1.5,y,1.2,reach);
   ctx.drawImage(bins,174,165,21,sleeve*3.5,pin-3.5,1116-sleeve,7,sleeve);
  }
 }
 ctx.drawImage(bins,329,145,145,22,x-17,y-1,34,5.5);
}

export function drawTerraceReceiver(ctx:Context,images:Record<string,Artwork>,t:number,reduced:boolean){
 const bins=images[binKey],steel=images['robot-yard:terrace-crane'];
 if(!bins)return;
 ctx.save();
 ctx.fillStyle='#080b10';
 ctx.save();ctx.globalAlpha*=.64;ctx.beginPath();
 ctx.ellipse(1662,1172,76,19,0,0,Math.PI*2);ctx.fill();ctx.restore();
 ctx.drawImage(bins,1596,1109,135,77);
 // Clip the moving load at the near rim. It can sit in the receiving bin
 // through the return trip, then feed under the front plate on the next run.
 ctx.beginPath();ctx.moveTo(1596,1038);ctx.lineTo(1731,1038);
 ctx.lineTo(1731,1147.5);ctx.lineTo(1596,1147.5);ctx.closePath();ctx.clip();
 for(let i=0;i<3;i++){
  const x=1706-42*i,age=t-(34+2*i);
  const lift=travel(age,0,.19)-travel(age,.21,.51);
  const reach=travel(age,-.78,-.08)-travel(age,.2,1.02);
  const y=1116-50*reach-4*lift;
  slide(ctx,bins,x,y);
  if(!steel)continue;
  const elapsed=age<0?age+terracePeriod:age;
  if(elapsed>=19)continue;
  const drop=Math.max(0,Math.min(1,(elapsed-1.02)/.31));
  const feed=travel(elapsed,18,19);
  const bounce=reduced?0:2*(travel(elapsed,1.33,1.41)-travel(elapsed,1.41,1.52));
  const base=y+drop*drop*33-bounce+19*feed;
  const centre=x-2.5*drop-2*feed;
  ctx.fillStyle='#121419';ctx.fillRect(centre-18,base-1,36,3);
  drawTerraceIngot(ctx,steel,centre,base);
 }
 ctx.restore();
}
