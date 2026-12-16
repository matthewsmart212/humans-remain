import type {Direction,Enemy} from './survival-engine';
import {YARDKEEPER_PRESS as press} from './depot-raid-state';
import {bruteView} from './brute-sprites';
import {canPose,drawPose,ease,onPose,type Pose} from './mechanical-pose';
import {filings,scuff} from './mechanical-effects';

const columns:Record<Direction,number>={'down':0,'down-left':1,'down-right':1,'left':2,'right':2,'up-left':3,'up-right':3,'up':4};
const cell=288,scale=1.28,stride=34,turn=2*Math.PI;
// The two LEDs are only exposed in the three forward views. On the side
// impact key the shoulder assembly uses the same torso as the wind-up.
const lights:number[][][]=[
 [[132,158,157,158],[116,152,136,158],[193,149,203,147]],
 [[135,132,158,132],[108,134,129,140],[191,135,196,134]],
 [[129,150,154,150],[110,143,130,148],[190,147,199,147]],
 [[132,166,156,166],[111,154,133,158],[190,147,199,147]],
];
const overhead=[[50,98],[56,88],[99,85],[211,90],[236,88]];
const impact=[[65,262],[55,256],[203,260],[228,231],[218,252]];

export function yardkeeperRow(e:Enemy,now:number){
 const b=e.brute!,age=now-b.since;
 if(b.phase==='melee-windup')return age<.13?0:2;
 if(b.phase==='melee-strike'||(b.phase==='slam-recover'&&age<.42)||b.phase==='stagger')return 3;
 const u=(e.walkDistance??0)/stride%2;
 return e.moving&&u>.23&&u<.77?1:0;
}

export function yardkeeperPose(e:Enemy,now:number,row:number):Pose{
 const b=e.brute!,age=Math.max(0,now-b.since),column=columns[b.direction];
 const dx=Math.cos(b.angle)*(bruteView(b.direction).mirror?-1:1),dy=Math.sin(b.angle);
 let lean=0,dip=0,pressY=0,handX=0,boot=0,swing=0;
 if(b.phase==='melee-windup'){
  // Brace, load the piston, then start the downstroke immediately before
  // impact. The actual hit tests on the first simulation step of strike.
  if(row===0){dip=8*ease(age/.13);pressY=-dip*2}
  else{
   const raise=ease((age-.13)/.29),drive=ease((age-press.windup+.1)/.1);
   lean=dx*(-7*raise+12*drive);
   dip=3-6*raise+9*drive;
   pressY=13-24*raise+28*drive;
   handX=dx*10*drive;
  }
 }else if(b.phase==='melee-strike'){
  const ring=Math.sin(age*36)*Math.exp(-age*13);
  lean=dx*(7+6*ring);dip=10*ring;
 }else if(b.phase==='slam-recover'){
  const raise=ease((age-.12)/.34);
  dip=-6*raise;lean=dx*7*(1-raise);pressY=row===3?-11*raise:0;
 }else if(b.phase==='stagger'){
  lean=-dx*13*Math.sin(age*26)*Math.exp(-age*6);
  dip=-dy*lean*.6;
 }else if(e.moving){
  const u=(e.walkDistance??0)/stride,rise=Math.sin(Math.PI*(u%1)),side=u%2<1?1:-1;
  // Counter the height already in the lifted boot key; articulate the other
  // boot on the return step instead of repeating a single-foot march.
  lean=side*rise*6;
  dip=-10*rise+row*15;
  swing=side*rise;
  boot=side*(.5-u%1)*stride/scale;
  pressY=-swing*6;
 }else{
  const beat=now*2.7+e.id*.93;
  dip=Math.sin(beat)*3.6;lean=Math.cos(beat*.71)*2.8;
  pressY=Math.sin(beat-.9)*4;
 }
 return (x,y)=>{
  const arm=row===2?ease((165-y)/62):ease((column>2?x-171:115-x)/47)*ease((y-126)/72);
  const leg=ease((y-176)/68)*(1-arm),side=1-2*ease((x-110)/74);
  return {
   x:x+lean*(1-leg)+handX*arm+dx*boot*leg*side,
   y:y+dip*(1-leg)+pressY*arm+dy*boot*leg*side*.62-(row?0:Math.max(0,-swing*side)*leg*15),
  };
 };
}

function clipPart(ctx:CanvasRenderingContext2D,poly:number[]){
 ctx.beginPath();ctx.moveTo(poly[0],poly[1]);
 for(let i=2;i<poly.length;i+=2)ctx.lineTo(poly[i],poly[i+1]);
 ctx.closePath();ctx.clip();
}
// In the painted profile the press landed *behind* the back heel. Re-seat
// the actual foreground arm at its shoulder, over the unobscured pair of
// boots from the preceding cel. Both side headings share this assembly.
function sideContact(ctx:CanvasRenderingContext2D,sheet:HTMLImageElement,pose?:Pose){
 ctx.save();
 clipPart(ctx,[0,119,120,122,141,110,158,95,288,95,288,288,0,288]);
 drawPose(ctx,sheet,2*cell,2*cell,cell,pose);
 ctx.restore();
 const p=onPose(pose,133,130,cell);
 ctx.save();ctx.translate(p.x,p.y);ctx.rotate(-.31);ctx.scale(-1,1.01);ctx.translate(-114,-127);
 clipPart(ctx,[40,118,77,116,94,86,124,96,146,107,153,127,141,150,126,158,116,172,
  109,191,109,211,123,216,135,237,135,267,28,267,28,115]);
 drawPose(ctx,sheet,2*cell,3*cell,cell);
 ctx.restore();
}

export function drawYardkeeper(ctx:CanvasRenderingContext2D,sheet:HTMLImageElement,direction:Direction,row:number,pose?:Pose,disabled=false){
 const col=columns[direction],profile=col===2&&row===3&&!disabled;
 ctx.save();ctx.scale(bruteView(direction).mirror?-scale:scale,scale);ctx.translate(-144,-264);
 if(profile)sideContact(ctx,sheet,pose);
 else drawPose(ctx,sheet,col*cell,row*cell,cell,pose);
 if(disabled&&col<3){
  const lamps=col===2?[197,141,208,139]:lights[row][col];
  for(let i=0;i<lamps.length;i+=2){
   const p=onPose(pose,lamps[i],lamps[i+1],cell);
   ctx.fillStyle='#241616';ctx.beginPath();ctx.ellipse(p.x,p.y,5,5,0,0,turn);ctx.fill();
  }
 }
 ctx.restore();
}
export function yardkeeperCollapse(age:number):Pose{
 const drop=ease(age/.34),bounce=Math.sin(Math.max(0,age-.34)*26)*Math.exp(-Math.max(0,age-.34)*11);
 return (x,y)=>{
  const upper=ease((264-y)/146);
  return{x:x+upper*drop*25,y:y+upper*(drop*30+5*bounce+(x-144)*.17*drop)};
 };
}

export function drawYardkeeperEffects(ctx:CanvasRenderingContext2D,e:Enemy,t:number,reduced:boolean){
 const b=e.brute!,col=columns[b.direction],row=yardkeeperRow(e,t),age=t-b.since;
 const pose=canPose(ctx,reduced,e.flashUntil>t)?yardkeeperPose(e,t,row):undefined;
 const sx=bruteView(b.direction).mirror?-scale:scale;
 const point=(x:number,y:number)=>{
  const p=onPose(pose,x,y,cell);
  return{x:e.x+(p.x-144)*sx,y:e.y+(p.y-264)*scale};
 };
 const warm=b.phase==='melee-windup'?ease(age/press.windup):0;
 const lenses=lights[row][col]??[];
 ctx.save();
 for(let i=0;i<lenses.length;i+=2){
  const {x,y}=point(lenses[i],lenses[i+1]),r=11+warm*9;
  const halo=ctx.createRadialGradient(x,y,0,x,y,r);
  halo.addColorStop(0,'#ff5627ae');halo.addColorStop(1,'#ff351400');
  ctx.fillStyle=halo;ctx.fillRect(x-r,y-r,r*2,r*2);
  ctx.fillStyle=warm>.7?'#fff4bd':'#ff8662';
  ctx.beginPath();ctx.ellipse(x,y,2.5,2.5,0,0,turn);ctx.fill();
 }
 if(row===2){
  const [u,v]=overhead[col],{x,y}=point(u,v),r=28+warm*25;
  const glow=ctx.createRadialGradient(x,y,0,x,y,r);
  glow.addColorStop(0,'#ffcd7880');glow.addColorStop(1,'#ff672900');
  ctx.fillStyle=glow;ctx.fillRect(x-r,y-r,2*r,2*r);
  if(!reduced&&age>press.windup-.11){
   const length=ease((age-press.windup+.11)/.11)*102;
   ctx.strokeStyle='#ffd181b2';ctx.lineWidth=2;ctx.beginPath();
   for(const lane of [-20,12,22]){
    ctx.moveTo(x+lane,y+24);ctx.lineTo(x+lane+sx*length*.16,y+24+length*(lane===12?.7:1));
   }
   ctx.stroke();
  }
 }
 ctx.restore();
}
export function drawPressContact(ctx:CanvasRenderingContext2D,x:number,y:number,direction:Direction,angle:number,id:number,age:number,reduced:boolean){
 const [u,v]=impact[columns[direction]],sx=bruteView(direction).mirror?-scale:scale;
 const px=x+(u-144)*sx,py=y+(v-264)*scale;
 if(!reduced)scuff(ctx,px,py,angle,age/.4,68);
 filings(ctx,px,py,angle,id,age/.34,62,reduced);
}
