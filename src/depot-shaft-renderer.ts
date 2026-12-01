import {DEPOT_SHAFT_SECTIONS} from './depot-shaft';
import {drawDepotShaftAccess} from './depot-access';
import {DEPOT_SHAFT_DRAINS,drawDepotShaftCurrent,drawDepotShaftDrain} from './depot-shaft-water';
import type {FoliageViewport} from './foliage-renderer';
import type {World} from './survival-engine';

const lamps=[[257,600],[506,475],[739,361],[976,248],[1204,133]] as const;
/** A short maintenance story, carried by wall hardware instead of aisle props. */
export const DEPOT_SHAFT_BEATS=[
 {label:'OUTFALL',kind:'arrow',ink:'#c6b877'},
 {label:'PUMP 01',kind:'gauge',ink:'#9cb6a0'},
 {label:'BYPASS',kind:'arrow',ink:'#b6c1a5'},
 {label:'PRESSURE',kind:'gauge',ink:'#d7ae73'},
 {label:'KEEP DRY',kind:'warning',ink:'#d2aa67'},
 {label:'DRAIN 05',kind:'gauge',ink:'#98b8ac'},
 {label:'RETURN',kind:'arrow',ink:'#c9b98b'},
 {label:'YARD',kind:'arrow',ink:'#b4c1a3'},
] as const;
function wallPlate(ctx:CanvasRenderingContext2D,index:number){
 const beat=DEPOT_SHAFT_BEATS[index];
 const end=index===DEPOT_SHAFT_BEATS.length-1;
 ctx.save();ctx.translate(end?1117:683,end?200:412);ctx.transform(1,-.49,0,1,0,0);
 // A shadowed, chipped enamel plate rests against the same brick plane.
 ctx.fillStyle='#171e16a6';ctx.fillRect(-37,-18,76,38);
 ctx.fillStyle='#725238';ctx.fillRect(-38,-21,76,38);
 ctx.fillStyle='#303c32';ctx.fillRect(-35,-18,70,32);
 ctx.strokeStyle='#a58959';ctx.lineWidth=1;ctx.strokeRect(-34,-17,68,30);
 for(const x of [-31,31])for(const y of [-14,10]){
  ctx.fillStyle='#d0af72';ctx.beginPath();ctx.arc(x,y,1.2,0,Math.PI*2);ctx.fill();
 }
 ctx.fillStyle=beat.ink;ctx.textAlign='center';ctx.font="700 10px serif";
 ctx.fillText(beat.label,0,-3);
 if(beat.kind==='arrow'){
  ctx.save();if(end||index===2)ctx.scale(-1,1);
  ctx.strokeStyle=beat.ink;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(19,5);ctx.lineTo(-17,5);ctx.lineTo(-11,1);ctx.moveTo(-17,5);ctx.lineTo(-11,9);ctx.stroke();
  ctx.restore();
 }else if(beat.kind==='warning'){
  ctx.strokeStyle=beat.ink;ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-7,10);ctx.lineTo(0,0);ctx.lineTo(7,10);ctx.closePath();ctx.stroke();
  ctx.fillRect(-.7,3,1.4,3);ctx.fillRect(-.7,8,1.4,1.4);
 }else{
  ctx.fillStyle='#9fbaac';ctx.beginPath();ctx.ellipse(0,6,13,5.6,0,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#392f24';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(0,7);ctx.lineTo(index%2?8:4,2);ctx.stroke();
 }
 // A few stable chips keep the new hardware from looking freshly printed.
 ctx.fillStyle='#836b47';for(let i=0;i<6;i++)ctx.fillRect(-28+(i*19)%55,-17+(i*11)%29,2.2,.8);
 ctx.restore();
}
function lampLife(ctx:CanvasRenderingContext2D,index:number,left:number,right:number,time:number,reduced:boolean,top:number,bottom:number){
 for(const [i,[x,y]] of lamps.entries()){
  if(x<left-108||x>right+108||y<top-108||y>bottom+108)continue;
  const wave=reduced ? .55 : .5+.5*Math.sin(time*1.7+i*4.9+index*2.6);
  const dip=reduced?0:Math.max(0,Math.sin(time*2.3+i*3.7+index*1.4)-.94)*2;
  ctx.save();ctx.globalAlpha*=.35+wave*.65;
  const glow=ctx.createRadialGradient(x,y,0,x,y,84);
  glow.addColorStop(0,index===2||index===5?'#b8e4c527':'#ffd07929');glow.addColorStop(1,'#ffd07900');
  ctx.fillStyle=glow;ctx.fillRect(x-84,y-84,168,168);ctx.restore();
  if(dip>0){
   ctx.save();ctx.globalAlpha*=dip;
   const shade=ctx.createRadialGradient(x,y,0,x,y,108);shade.addColorStop(0,'#28190c');shade.addColorStop(1,'#28190c00');
   ctx.fillStyle=shade;ctx.fillRect(x-108,y-108,216,216);ctx.restore();
  }
 }
}

/** Every water jet is pinned to a painted pipe lip and receiving pool. Fixed
 * wall instruments distinguish the long bays without filling the walking lane. */
export function drawDepotShaftLife(ctx:CanvasRenderingContext2D,w:World,images:Record<string,HTMLImageElement>,view:FoliageViewport){
 if(w.scene?.id!=='depot-escape-shaft')return;
 const reduced=!!w.weather?.reducedMotion,time=reduced?2.75:w.tick/60;
 for(const [index,section] of DEPOT_SHAFT_SECTIONS.entries()){
  if(section.x>view.x+view.width||section.x+section.width<view.x||section.y>view.y+view.height||section.y+1024<view.y)continue;
  const left=section.sourceX,right=left+section.width;
  ctx.save();ctx.beginPath();ctx.moveTo(section.x,section.y);ctx.lineTo(section.x+section.width,section.y);
  ctx.lineTo(section.x+section.width,section.y+1024);ctx.lineTo(section.x,section.y+1024);ctx.closePath();ctx.clip();ctx.translate(section.x-left,section.y);
  const localLeft=view.x-section.x+left,localRight=localLeft+view.width;
  const localTop=view.y-section.y,localBottom=localTop+view.height;
  drawDepotShaftCurrent(ctx,886,190,1315,time,index,Math.max(left,localLeft),Math.min(right,localRight));
  drawDepotShaftCurrent(ctx,1070,295,1490,time,index+2,Math.max(left,localLeft),Math.min(right,localRight));
  for(const [i,drain] of DEPOT_SHAFT_DRAINS.entries()){
   const x=drain.mouth.x;
   if(x<left-28||x>right+28||x<localLeft-85||x>localRight+30||drain.impact.y<localTop-20||drain.mouth.y>localBottom+12)continue;
   drawDepotShaftDrain(ctx,drain,time,index*1.37+i*.73,reduced);
  }
  const plateX=index===DEPOT_SHAFT_BEATS.length-1?1117:683,plateY=index===DEPOT_SHAFT_BEATS.length-1?200:412;
  if(plateX+39>=localLeft&&plateX-38<=localRight&&plateY+39>=localTop&&plateY-40<=localBottom)wallPlate(ctx,index);
  lampLife(ctx,index,Math.max(left,localLeft),Math.min(right,localRight),time,reduced,localTop,localBottom);
  ctx.restore();
 }
 drawDepotShaftAccess(ctx,w,images);
}
