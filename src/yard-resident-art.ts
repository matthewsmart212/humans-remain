import {drawRepairHammer} from './repair-hammer';
import {drawActorGroundShadow} from './actor-ground-shadow';
import {SKITTER_ANCHOR,SKITTER_CELL,SKITTER_DISPLAY,SKITTER_STRIDE,skitterView} from './skitter-sprites';
import {WALKER_ANCHOR,WALKER_CELL,WALKER_DISPLAY,WALKER_STRIDE,walkerFistOffset,walkerView} from './walker-sprites';
import type {Direction} from './survival-engine';
import type {YardResident} from './yard-residents';
import {yardOverlaps,type YardBox} from './yard-shell-art';

const artwork={
 'scrap-walker':{key:'yardResidentWalker',url:'/survival/reclamation-robot-yard/residents-scrap-walker-v3.webp',
  cell:256,sourceCell:WALKER_CELL,anchor:WALKER_ANCHOR,display:WALKER_DISPLAY,stride:WALKER_STRIDE,view:walkerView},
 skitter:{key:'yardResidentSkitter',url:'/survival/reclamation-robot-yard/residents-skitter-v1.webp',
  cell:192,sourceCell:SKITTER_CELL,anchor:SKITTER_ANCHOR,display:SKITTER_DISPLAY,stride:SKITTER_STRIDE,view:skitterView},
};
const headingRow:Record<Direction,number>={down:0,'down-left':1,'down-right':1,left:2,right:2,'up-left':3,'up-right':3,up:4};
export const residentImageSources=Object.fromEntries(Object.values(artwork).map(a=>[a.key,a.url]));

function residentBounds(r:YardResident){
 const {anchor,display,sourceCell}=artwork[r.kind];
 return {x:r.x-anchor[0]*display/sourceCell,y:r.y-anchor[1]*display/sourceCell,width:display,height:display};
}

export function visibleResidentImages(residents:readonly YardResident[],view:YardBox){
 const images:Record<string,string>={};
 for(const r of residents){
  if(!yardOverlaps(view,residentBounds(r),450))continue;
  const {key,url}=artwork[r.kind];
  images[key]=url;
 }
 return images;
}

// Steps are registered to distance just like the playable robots. At a station,
// a Walker raises its arm, reaches, holds pressure and retracts. Skitters lower
// and lift their optical assembly to inspect the ground.
function residentFrame(r:YardResident,reduced:boolean){
 if(r.moving)return Math.floor(r.walkDistance/artwork[r.kind].stride)%4;
 if(r.activity!=='work'&&r.activity!=='inspect')return 0;
 if(reduced)return 4;
 const phase=r.activityTime%(r.kind==='skitter'?2.8:2.2);
 if(r.kind==='skitter')return phase<.6?0:phase<1.4?4:phase<2.2?6:7;
 if(r.activity==='inspect')return phase<.45||phase>1.7?0:4;
 return phase<.6||phase>=1.6?4:phase<1.04?5:6;
}

export function residentDrawables(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,
 residents:readonly YardResident[],view:YardBox,reduced:boolean){
 const draws=[];
 for(const r of residents){
  const bounds=residentBounds(r);
  if(!yardOverlaps(view,bounds))continue;
  const a=artwork[r.kind],facing=a.view(r.direction),originalSheet=imgs[facing.key];
  const image=originalSheet??imgs[a.key];
  if(!image)continue;
  const frame=residentFrame(r,reduced),cell=originalSheet?a.sourceCell:a.cell;
  const sx=originalSheet?frame%4*cell:frame*cell,sy=(originalSheet?Math.floor(frame/4):headingRow[r.direction])*cell;
  draws.push({y:r.y,bounds,draw:()=>{
   ctx.save();
   ctx.translate(r.x,r.y);
   drawActorGroundShadow(ctx,0,1,a.display*.17,a.display*.035);
   if(r.kind==='scrap-walker'&&r.activity==='work'&&!r.moving&&imgs.repairHammer){
    const fist=walkerFistOffset(r.direction,frame),side=r.direction.includes('left')?-1:1;
    const angle=side*(frame===4?-.55:frame===5?.68:1.03);
    // Paint the haft first so the same gauntlet that drives the stroke grips it.
    drawRepairHammer(ctx,imgs.repairHammer,{hand:[fist.x,fist.y],angle,flip:side,behind:true,elapsed:-1});
   }
   if(facing.mirror)ctx.scale(-1,1);
   ctx.drawImage(image,sx,sy,cell,cell,-a.anchor[0]*a.display/a.sourceCell,-a.anchor[1]*a.display/a.sourceCell,a.display,a.display);
   ctx.restore();
  }});
 }
 return draws;
}
