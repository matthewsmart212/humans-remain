import {DEPOT_SHAFT_SECTIONS} from './depot-shaft';
import {drawDepotShaftAccess} from './depot-access';
import type {FoliageViewport} from './foliage-renderer';
import type {World} from './survival-engine';

const lamps=[[257,600],[506,475],[739,361],[976,248],[1204,133]] as const;
const drains=[[315,679,726],[548,564,612],[747,456,511],[910,373,422],[1216,226,270],[1268,195,245]] as const;
function channel(ctx:CanvasRenderingContext2D,offset:number,left:number,right:number){
 ctx.beginPath();ctx.moveTo(left,offset-left*.5-13);ctx.lineTo(right,offset-right*.5-13);
 ctx.lineTo(right,offset-right*.5+13);ctx.lineTo(left,offset-left*.5+13);ctx.closePath();ctx.clip();
}

/** Surface glints travel down the painted channels; plumbing drips and their
 * rings share the same registrations as the repeated timber bays. */
export function drawDepotShaftLife(ctx:CanvasRenderingContext2D,w:World,images:Record<string,HTMLImageElement>,view:FoliageViewport){
 if(w.scene?.id!=='depot-escape-shaft')return;
 if(!w.weather?.reducedMotion){
  const seconds=w.tick/60;
  for(const [index,section] of DEPOT_SHAFT_SECTIONS.entries()){
   if(section.x>view.x+view.width||section.x+section.width<view.x||section.y>view.y+view.height||section.y+1024<view.y)continue;
   const left=section.sourceX,right=left+section.width;
   ctx.save();ctx.beginPath();ctx.moveTo(section.x,section.y);ctx.lineTo(section.x+section.width,section.y);
   ctx.lineTo(section.x+section.width,section.y+1024);ctx.lineTo(section.x,section.y+1024);ctx.closePath();ctx.clip();ctx.translate(section.x-left,section.y);
   for(const [channelIndex,offset] of [886,1070].entries()){
    ctx.save();channel(ctx,offset,channelIndex?295:190,channelIndex?1490:1315);
    // Sparse broken highlights slide with the current instead of changing the
    // already-painted water into a flat sheet of animated colour.
    for(let i=0;i<23;i++){
     const x=190+((i*67+seconds*(channelIndex?31:22)+index*19)%1320);
     if(x+38<left||x-38>right)continue;
     const y=offset-x*.5+Math.sin(i*2.7+seconds*1.4)*8;
     const opacity=.12+.10*Math.sin(i*3.1+seconds*2.1);
     ctx.strokeStyle=`rgba(156,225,205,${opacity})`;ctx.lineWidth=1.3;
     ctx.beginPath();ctx.moveTo(x-13,y+6);ctx.lineTo(x,y+Math.sin(seconds*2+i)*3);ctx.lineTo(x+18,y-9);ctx.stroke();
    }
    ctx.restore();
   }
   for(const [i,[x,top,bottom]] of drains.entries()){
    if(x<left-24||x>right+24)continue;
    const phase=(seconds*1.7+i*.31+index*.21)%1;
    ctx.strokeStyle='#b4e4d383';ctx.lineWidth=1.4;ctx.beginPath();
    const y=top+(bottom-top)*phase;
    ctx.moveTo(x+Math.sin(seconds*3+i),y);ctx.lineTo(x+.5,y+7);ctx.stroke();
    ctx.strokeStyle=`rgba(183,232,209,${.33*(1-phase)})`;ctx.lineWidth=1;
    ctx.beginPath();ctx.ellipse(x,bottom+2,4+phase*17,1.5+phase*5,0,0,Math.PI*2);ctx.stroke();
   }
   for(const [i,[x,y]] of lamps.entries()){
    if(x<left-75||x>right+75)continue;
    // Slow, irregular warm fluctuations with the occasional brief dip.
    // No rapid flashes; reduced-motion mode retains the steady baked light.
    const wave=.5+.5*Math.sin(seconds*1.7+i*4.9+index*2.6);
    const dip=Math.max(0,Math.sin(seconds*2.3+i*3.7+index*1.4)-.94)*2;
    const radius=74;
    const glow=ctx.createRadialGradient(x,y,0,x,y,radius);
    glow.addColorStop(0,`rgba(255,192,85,${.03+wave*.055})`);glow.addColorStop(1,'#ffbf5400');
    ctx.fillStyle=glow;ctx.fillRect(x-radius,y-radius,radius*2,radius*2);
    if(dip>0){
     const shade=ctx.createRadialGradient(x,y,0,x,y,108);
     shade.addColorStop(0,`rgba(40,25,12,${dip})`);shade.addColorStop(1,'#28190c00');
     ctx.fillStyle=shade;ctx.fillRect(x-108,y-108,216,216);
    }
   }
   ctx.restore();
  }
 }
 drawDepotShaftAccess(ctx,w,images);
}
