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
 if(r.duty==='lookout')return 0;
 if(r.activity!=='work'&&r.activity!=='inspect')return 0;
 if(reduced)return 4;
 if(r.duty==='release'&&r.activity==='inspect')return 0;
 const phase=r.activityTime%(r.kind==='skitter'?2.8:2.2);
 if(r.kind==='skitter')return phase<.6?0:phase<1.4?4:phase<2.2?6:7;
 if(r.activity==='inspect')return phase<.45||phase>1.7?0:4;
 return phase<.6||phase>=1.6?4:phase<1.04?5:6;
}

const dutyHeading:Record<Direction,number>={
 'right':0,'down-right':Math.PI/4,'down':Math.PI/2,'down-left':3*Math.PI/4,'left':Math.PI,
 'up-left':-3*Math.PI/4,'up':-Math.PI/2,'up-right':-Math.PI/4,
};

// A small optical pool touches the floor at the Skitter's assigned worksite;
// lookout stops and idle machines don't emit a fake pulse.
function drawSkitterInspection(ctx:CanvasRenderingContext2D,r:YardResident,display:number,reduced:boolean){
 if(r.kind!=='skitter'||r.moving||!(r.duty==='diagnose'||r.duty==='verify'||r.duty==='controls'||r.duty==='release'&&r.activity==='work'))return;
 const phase=r.activityTime%2.8;
 if(!reduced&&(phase<.6||phase>2.3))return;
 const a=dutyHeading[r.direction]+(reduced?0:Math.sin(phase*3.2)*.11);
 const dx=Math.cos(a),dy=Math.sin(a),length=display*.23;
 ctx.fillStyle=reduced?'rgba(255,193,109,.12)':'rgba(255,193,109,.18)';
 ctx.beginPath();
 ctx.moveTo(dx*display*.10,dy*display*.08);
 ctx.lineTo(dx*length-dy*length*.36,dy*length*.72+dx*length*.26);
 ctx.lineTo(dx*length+dy*length*.36,dy*length*.72-dx*length*.26);
 ctx.closePath();
 ctx.fill();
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
   drawSkitterInspection(ctx,r,a.display,reduced);
   if(r.kind==='scrap-walker'&&r.activity==='work'&&!r.moving&&
      (r.duty===undefined||r.duty==='hammer')&&imgs.repairHammer){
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
