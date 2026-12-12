import {drawRepairHammer} from './repair-hammer';
import {drawActorGroundShadow} from './actor-ground-shadow';
import {BRUTE_ANCHOR,BRUTE_CELL,BRUTE_IMAGE_SOURCES,BRUTE_STRIDE,bruteView} from './brute-sprites';
import {SKITTER_ANCHOR,SKITTER_CELL,SKITTER_DISPLAY,SKITTER_STRIDE,skitterView} from './skitter-sprites';
import {WALKER_ANCHOR,WALKER_CELL,WALKER_DISPLAY,WALKER_STRIDE,WALKER_V4_ANCHOR,WALKER_V4_CELL,WALKER_V4_COLS,walkerFistOffset,walkerView,walkerWalkFrame,walkerWalkView} from './walker-sprites';
import type {Direction} from './survival-engine';
import type {YardResident} from './yard-residents';
import {yardOverlaps,type YardBox} from './yard-shell-art';

const artwork={
 // Bind the south-facing page under a separate streaming key so leaving the
 // yard can't evict a combat Brute's sheet. Both aliases share one decode.
 'iron-brute':{key:'yardResidentBrute',url:BRUTE_IMAGE_SOURCES[bruteView('down').key],
  cell:BRUTE_CELL,sourceCell:BRUTE_CELL,anchor:BRUTE_ANCHOR,display:BRUTE_CELL,stride:BRUTE_STRIDE,view:bruteView},
 'scrap-walker':{key:'yardResidentWalker',url:'/survival/reclamation-robot-yard/residents-scrap-walker-v3.webp',
  cell:256,sourceCell:WALKER_CELL,anchor:WALKER_ANCHOR,display:WALKER_DISPLAY,stride:WALKER_STRIDE,view:walkerView},
 skitter:{key:'yardResidentSkitter',url:'/survival/reclamation-robot-yard/residents-skitter-v1.webp',
  cell:192,sourceCell:SKITTER_CELL,anchor:SKITTER_ANCHOR,display:SKITTER_DISPLAY,stride:SKITTER_STRIDE,view:skitterView},
};
const headingRow:Record<Direction,number>={down:0,'down-left':1,'down-right':1,left:2,right:2,'up-left':3,'up-right':3,up:4};
export const yardResidentCarryKey='yardResidentCarry';
export const yardResidentCarryUrl='/survival/reclamation-robot-yard/residents-walker-carry.webp';
export const residentImageSources:Record<string,string>={
 ...Object.fromEntries(Object.values(artwork).map(a=>[a.key,a.url])),
 [yardResidentCarryKey]:yardResidentCarryUrl,
};

export function residentBounds(r:YardResident){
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
export function residentGaitFrame(r:YardResident,reduced:boolean){
 if(reduced||!r.moving)return 0;
 return Math.floor(Math.max(0,r.walkDistance)/artwork[r.kind].stride)%4;
}
function residentFrame(r:YardResident,reduced:boolean){
 if(r.moving)return residentGaitFrame(r,reduced);
 if(r.duty==='lookout')return 0;
 if(r.activity!=='work'&&r.activity!=='inspect')return 0;
 if(reduced)return 4;
 if(r.duty==='release'&&r.activity==='inspect')return 0;
 const phase=r.activityTime%(r.kind==='skitter'?2.8:2.2);
 if(r.kind==='skitter')return phase<.6?0:phase<1.4?4:phase<2.2?6:7;
 if(r.activity==='inspect')return phase<.45||phase>1.7?0:4;
 return phase<.6||phase>=1.6?4:phase<1.04?5:6;
}

const footContacts=[
 [[-25,24],[-25], [24], [24]],
 [[-25,22],[-18],[-25],[-23]],
 [[-28,20],[20],[17],[24]],
 [[-25,19],[-23],[-18],[-16]],
 [[-29,24],[-26],[23],[-25]],
] as const;
function drawResidentFooting(ctx:CanvasRenderingContext2D,r:YardResident,reduced:boolean,mirror:boolean){
 if(r.kind==='iron-brute'){
  drawActorGroundShadow(ctx,0,-5,artwork['iron-brute'].display*.30,artwork['iron-brute'].display*.068);
  return;
 }
 if(r.kind==='skitter'){
  drawActorGroundShadow(ctx,0,1,artwork.skitter.display*.25,artwork.skitter.display*.06);
  return;
 }
 drawActorGroundShadow(ctx,0,1,WALKER_DISPLAY*.18,WALKER_DISPLAY*.043);
 // The smaller contacts favour the foot visibly bearing each gait frame.
 const bearing=footContacts[headingRow[r.direction]][residentGaitFrame(r,reduced)];
 ctx.fillStyle='#14110d4d';
 ctx.beginPath();
 for(const contact of bearing){
  const x=contact*(mirror?-1:1)*WALKER_DISPLAY/256;
  ctx.moveTo(x+12,0);ctx.ellipse(x,0,12,4,0,0,Math.PI*2);
 }
 ctx.fill();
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
 const a=dutyHeading[r.direction]+(reduced?0:Math.sin(phase*3.2)*.10);
 const length=display*.27;
 const power=reduced?.46:Math.min(1,(phase-.6)*5,(2.3-phase)*5);
 if(power<=.002)return;
 ctx.save();ctx.rotate(a);ctx.scale(1,.52);ctx.translate(length*.90,0);ctx.scale(length*.54,length*.54);
 ctx.globalAlpha*=power;
 const pool=ctx.createRadialGradient(0,0,0,0,0,1);
 pool.addColorStop(0,'rgba(255,190,110,.34)');
 pool.addColorStop(.46,'rgba(248,157,71,.18)');
 pool.addColorStop(1,'#f89d4700');
 ctx.fillStyle=pool;
 ctx.fillRect(-1,-1,2,2);
 ctx.restore();
}

// A single fully painted carry cell, not two independent combat/walk
// sprites cropped at the waist. Grip coordinates still use the original
// measured frame 5. Tiny unloading and heading transitions pivot the
// upper chassis above feet that stay on the route.
export function drawYardResidentCarry(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,
 r:YardResident,reduced:boolean,grip:{dx:number;dy:number}){
 const a=artwork['scrap-walker'],facing=walkerView(r.direction),bounds=residentBounds(r),carry=imgs[yardResidentCarryKey];
 const original=imgs[facing.key],fallback=imgs[a.key];
 const image=carry??original??fallback;
 if(!image)return;
 const cell=carry?192:original?a.sourceCell:a.cell;
 const sx=carry?residentGaitFrame(r,reduced)*cell:original?cell:5*cell;
 const sy=(original&&!carry?1:headingRow[r.direction])*cell;
 const fist=walkerFistOffset(r.direction,5),fistY=fist.y;
 const limit=(a:number,m:number)=>Math.max(-m,Math.min(m,a));
 const shear=!reduced&&fistY<-1?limit(grip.dx/fistY,.31):0;
 const squish=1+(!reduced&&fistY<-1?limit(grip.dy/fistY,.18):0);
 const top=bounds.y-r.y,bottom=top+bounds.height;
 const left=Math.min(bounds.x+top*shear,bounds.x+bottom*shear,r.x-WALKER_DISPLAY*.18);
 const right=Math.max(bounds.x+bounds.width+top*shear,bounds.x+bounds.width+bottom*shear,r.x+WALKER_DISPLAY*.18);
 const upper=Math.min(r.y+top*squish,r.y-WALKER_DISPLAY*.043);
 const lower=Math.max(r.y+bottom*squish,r.y+1+WALKER_DISPLAY*.043);
 return {bounds:{x:left,y:upper,width:right-left,height:lower-upper},draw:()=>{
  ctx.save();ctx.translate(r.x,r.y);
  drawResidentFooting(ctx,r,reduced,facing.mirror);
  // Turn the body to follow the continuously moving cargo grip. The shear
  // goes to zero at foot level, so the sprite cannot drag its planted boots.
  if(shear||squish!==1)ctx.transform(1,0,shear,squish,0,0);
  if(facing.mirror)ctx.scale(-1,1);
  ctx.drawImage(image,sx,sy,cell,cell,bounds.x-r.x,bounds.y-r.y,bounds.width,bounds.height);
  ctx.restore();
 }};
}

export function residentDrawables(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,
 residents:readonly YardResident[],view:YardBox,reduced:boolean){
 const draws=[];
 for(const r of residents){
  const bounds=residentBounds(r);
  if(!yardOverlaps(view,bounds))continue;
  const a=artwork[r.kind],facing=a.view(r.direction),originalSheet=imgs[facing.key];
  const walkV4Sheet=r.kind==='scrap-walker'&&r.moving&&!reduced?imgs[walkerWalkView(r.direction).key]:undefined;
  const image=walkV4Sheet??originalSheet??imgs[a.key];
  if(!image)continue;
  const frame=walkV4Sheet?walkerWalkFrame(r.walkDistance):residentFrame(r,reduced);
  const cell=walkV4Sheet?WALKER_V4_CELL:originalSheet?a.sourceCell:a.cell;
  const cols=walkV4Sheet?WALKER_V4_COLS:4;
  const sx=walkV4Sheet||originalSheet?frame%cols*cell:frame*cell;
  const sy=(walkV4Sheet||originalSheet?Math.floor(frame/cols):headingRow[r.direction])*cell;
  const drawAnc=walkV4Sheet?WALKER_V4_ANCHOR:a.anchor;
  const drawScaleCell=walkV4Sheet?WALKER_V4_CELL:a.sourceCell;
  const mirror=facing.mirror||r.id==='gate-east';
  draws.push({y:r.y,bounds,draw:()=>{
   ctx.save();
   ctx.translate(r.x,r.y);
   drawResidentFooting(ctx,r,reduced,mirror);
   drawSkitterInspection(ctx,r,a.display,reduced);
   if(r.kind==='scrap-walker'&&r.activity==='work'&&!r.moving&&
      (r.duty===undefined||r.duty==='hammer')&&imgs.repairHammer){
    const fist=walkerFistOffset(r.direction,frame),side=r.direction.includes('left')?-1:1;
    const angle=side*(frame===4?-.55:frame===5?.68:1.03);
    // Paint the haft first so the same gauntlet that drives the stroke grips it.
    drawRepairHammer(ctx,imgs.repairHammer,{hand:[fist.x,fist.y],angle,flip:side,behind:true,elapsed:-1});
   }
   if(mirror)ctx.scale(-1,1);
   ctx.drawImage(image,sx,sy,cell,cell,-drawAnc[0]*a.display/drawScaleCell,-drawAnc[1]*a.display/drawScaleCell,a.display,a.display);
   ctx.restore();
  }});
 }
 return draws;
}
