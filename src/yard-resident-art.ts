import {drawRepairHammer} from './repair-hammer';
import {drawActorGroundShadow} from './actor-ground-shadow';
import {BRUTE_ANCHOR,BRUTE_CELL,BRUTE_IMAGE_SOURCES,BRUTE_STRIDE,bruteView} from './brute-sprites';
import {SKITTER_ANCHOR,SKITTER_CELL,SKITTER_DISPLAY,SKITTER_STRIDE,skitterView,skitterEyes} from './skitter-sprites';
import {WALKER_ANCHOR,WALKER_CELL,WALKER_DISPLAY,WALKER_STRIDE,WALKER_V4_ANCHOR,WALKER_V4_CELL,WALKER_V4_COLS,
 WALKER_IMAGE_SOURCES,walkerAttackView,walkerFistOffset,walkerView,walkerWalkFrame,walkerWalkView} from './walker-sprites';
import {canPose,drawPose,onPose,type Pose} from './mechanical-pose';
import {drawSkitterGait} from './crawler-gait';
import {walkerWalkJoints} from './walker-motion';
import {drawBenchChips,drawResidentDetails,machinistStroke,residentRestPose} from './yard-resident-motion';
import walkerAtlas from '../public/survival/scrap-walker-v3/v4-atlas.json';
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
const benchSheet=walkerAttackView('up').key;
const fitterSheet=walkerAttackView('right').key;
const walkAlias=(key:string)=>'yardResident-'+key;
export const residentImageSources:Record<string,string>={
 ...Object.fromEntries(Object.values(artwork).map(a=>[a.key,a.url])),
 [yardResidentCarryKey]:yardResidentCarryUrl,
 yardResidentMachinist:WALKER_IMAGE_SOURCES[benchSheet],
 yardResidentFitter:WALKER_IMAGE_SOURCES[fitterSheet],
 ...Object.fromEntries(Object.entries(WALKER_IMAGE_SOURCES).filter(([key])=>key.startsWith('walker4-walk-')).map(([key,url])=>[walkAlias(key),url])),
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
  // A depot alias keeps this page independent from combat eviction. It is
  // already in the offline bundle, and only needed in the Restoration Hall.
  if(r.id==='hall-machinist')images.yardResidentMachinist=residentImageSources.yardResidentMachinist;
  if(r.id==='salvage-fitter')images.yardResidentFitter=residentImageSources.yardResidentFitter;
  if(r.kind==='scrap-walker'&&r.moving){
   const walk=walkerWalkView(r.direction).key;
   images[walkAlias(walk)]=WALKER_IMAGE_SOURCES[walk];
  }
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
 if(r.kind==='skitter')return phase<.52?0:phase<.83?4:phase<1.3?5:phase<2.1?6:phase<2.54?7:0;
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

function inspecting(r:YardResident){
 return r.kind==='skitter'&&!r.moving&&(r.duty==='diagnose'||r.duty==='verify'||r.duty==='controls'||r.duty==='release'&&r.activity==='work');
}

// A small optical pool touches the floor at the Skitter's assigned worksite.
function drawSkitterInspection(ctx:CanvasRenderingContext2D,r:YardResident,frame:number,cell:number,motion:Pose|undefined,reduced:boolean){
 const phase=r.activityTime%2.8;
 if(!reduced&&(phase<.6||phase>2.3))return;
 const a=dutyHeading[r.direction]+(reduced?0:Math.sin((phase-.6)*3.7)*.48);
 const length=SKITTER_DISPLAY*.37;
 const power=reduced?.46:Math.min(1,(phase-.6)*5,(2.3-phase)*5);
 if(power<=.002)return;
 const x=Math.cos(a)*length,y=Math.sin(a)*length*.54;
 ctx.save();
 ctx.globalAlpha*=power;
 const lens=skitterEyes(r.direction,frame)[0];
 if(lens&&!reduced){
  const eye=onPose(motion,lens[0]*cell/SKITTER_CELL,lens[1]*cell/SKITTER_CELL,cell);
  const px=(eye.x/cell-SKITTER_ANCHOR[0]/SKITTER_CELL)*SKITTER_DISPLAY*(skitterView(r.direction).mirror?-1:1);
  const py=(eye.y/cell-SKITTER_ANCHOR[1]/SKITTER_CELL)*SKITTER_DISPLAY;
  // A short fan, painted behind the chassis. When looking away the hidden
  // lens projects no line through its own armour.
  ctx.fillStyle='#ffcc751f';ctx.beginPath();
  ctx.moveTo(px,py);ctx.lineTo(x-13,y);ctx.lineTo(x+13,y);ctx.closePath();ctx.fill();
  ctx.strokeStyle='#ffdc99bc';ctx.lineWidth=1.35;
  ctx.beginPath();ctx.moveTo(x-11,y);ctx.lineTo(x+11,y);ctx.stroke();
 }
 ctx.translate(x,y);ctx.scale(length*.46,length*.23);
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

// A 32-frame extension is available at the two repair stations. Leave the
// authored lever, weld and carrying contacts on their measured legacy keys.
function serviceArm(r:YardResident,imgs:Record<string,HTMLImageElement>,hammer:boolean){
 if(r.moving||r.kind!=='scrap-walker')return;
 const up=r.direction==='up'&&(hammer||r.id==='hall-machinist'&&r.duty==='diagnose');
 const side=r.id==='salvage-fitter'&&r.direction==='left'&&(r.duty==='diagnose'||r.duty==='verify');
 if(!up&&!side)return;
 const image=up?imgs.yardResidentMachinist??imgs[benchSheet]:imgs.yardResidentFitter??imgs[fitterSheet];
 if(!image)return;
 // Don't start an extension that would be cut short by departure.
 const settling=r.remaining>0&&r.remaining+r.activityTime%2.2<2.03;
 const stroke=machinistStroke(settling?0:r.activityTime);
 return {image,anchor:walkerAtlas.attackAnchors[up?'up':'right'],stroke};
}

export function residentDrawables(ctx:CanvasRenderingContext2D,imgs:Record<string,HTMLImageElement>,
 residents:readonly YardResident[],view:YardBox,reduced:boolean,seconds=0){
 const draws=[];
 for(const r of residents){
  const bounds=residentBounds(r);
  // Include the projected floor pool when only the edge of a station is visible.
  const scan=inspecting(r);
  if(scan){bounds.x-=8;bounds.width+=16;bounds.height+=20}
  if(!yardOverlaps(view,bounds))continue;
  const a=artwork[r.kind],facing=a.view(r.direction),originalSheet=imgs[facing.key];
  const walk=r.kind==='scrap-walker'&&r.moving&&!reduced?walkerWalkView(r.direction).key:undefined;
  const walkV4Sheet=walk?imgs[walk]??imgs[walkAlias(walk)]:undefined;
  const hammer=r.kind==='scrap-walker'&&r.activity==='work'&&!r.moving&&(r.duty===undefined||r.duty==='hammer');
  const press=reduced?undefined:serviceArm(r,imgs,hammer);
  const stroke=press?.stroke;
  const advanced=walkV4Sheet??press?.image;
  const image=advanced??originalSheet??imgs[a.key];
  if(!image)continue;
  const frame=stroke?.frame??(walkV4Sheet?walkerWalkFrame(r.walkDistance):residentFrame(r,reduced));
  const cell=advanced?WALKER_V4_CELL:originalSheet?a.sourceCell:a.cell;
  const cols=advanced?WALKER_V4_COLS:4;
  const sx=advanced||originalSheet?frame%cols*cell:frame*cell;
  const sy=(advanced||originalSheet?Math.floor(frame/cols):headingRow[r.direction])*cell;
  const drawAnc=press?.anchor??(walkV4Sheet?WALKER_V4_ANCHOR:a.anchor);
  const drawScaleCell=advanced?WALKER_V4_CELL:a.sourceCell;
  const mirror=facing.mirror||r.id==='gate-east';
  draws.push({y:r.y,bounds,draw:()=>{
   ctx.save();
   ctx.translate(r.x,r.y);
   drawResidentFooting(ctx,r,reduced,mirror);
   const motion=!canPose(ctx,reduced)?undefined:
    walkV4Sheet&&walk?walkerWalkJoints(walk,frame):residentRestPose(r,cell,frame,seconds);
   if(scan)drawSkitterInspection(ctx,r,frame,cell,motion,reduced);
   if(hammer&&imgs.repairHammer){
    const fist=stroke?.fist??walkerFistOffset(r.direction,frame),side=r.direction.includes('left')?-1:1;
    const angle=stroke?.angle??side*(frame===4?-.55:frame===5?.68:1.03);
    // Paint the haft first so the same gauntlet that drives the stroke grips it.
    drawRepairHammer(ctx,imgs.repairHammer,{hand:[fist.x,fist.y],angle,flip:side,behind:true,elapsed:-1});
    if(stroke)drawBenchChips(ctx,stroke,r.activityTime);
   }
   if(mirror)ctx.scale(-1,1);
   ctx.translate(-drawAnc[0]*a.display/drawScaleCell,-drawAnc[1]*a.display/drawScaleCell);
   if(r.kind==='skitter'&&r.moving&&!reduced){
    ctx.scale(a.display/SKITTER_CELL,a.display/SKITTER_CELL);
    drawSkitterGait(ctx,image,0,sy,cell,r.direction,r.walkDistance);
   }else{
    ctx.scale(a.display/cell,a.display/cell);
    drawPose(ctx,image,sx,sy,cell,motion);
    if(motion&&!r.moving)drawResidentDetails(ctx,r,frame,cell,motion,seconds);
   }
   ctx.restore();
  }});
 }
 return draws;
}
