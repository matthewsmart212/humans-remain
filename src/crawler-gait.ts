import type {Direction} from './survival-engine';
import {BOMBER_DISPLAY,BOMBER_STRIDE} from './bomber-sprites';
import {SKITTER_DISPLAY,SKITTER_STRIDE} from './skitter-sprites';

// Painted cuts from the neutral cell. Each perimeter runs around a ball joint,
// the greave and the tip. A little overlap at the joint hides the rotating seam.
// Coordinates are in the original 384px art, including on the half-size Yard page.
type Point={x:number;y:number};
type Mesh={positions:Point[];uv:Point[];indices:number[]};
type Surface=CanvasRenderingContext2D&{drawTexturedMesh?:(image:HTMLImageElement,mesh:Mesh)=>void};
type Plate={x:number;y:number;tx:number;ty:number;pair:number;outline:number[]};
const leg=(pair:number,x:number,y:number,tx:number,ty:number,...outline:number[]):Plate=>({pair,x,y,tx,ty,outline});
const shell=(...outline:number[])=>leg(-1,192,178,192,178,...outline);
type View='down'|'down-left'|'right'|'up-right'|'up';
const source:Record<Direction,View>={down:'down','down-left':'down-left','down-right':'down-left',left:'right',right:'right','up-left':'up-right','up-right':'up-right',up:'up'};
const diagonal=Math.SQRT1_2;
const heading:Record<View,[number,number]>={down:[0,1],'down-left':[-diagonal,diagonal],right:[1,0],'up-right':[diagonal,-diagonal],up:[0,-1]};

const skitter:Record<View,Plate[]>={
 down:[
  leg(1,103,153,75,235, 82,126,112,133,123,151,103,201,85,244,55,244,57,161),
  leg(0,265,117,289,184, 256,94,289,90,303,146,296,177,275,177,248,123),
  shell(125,83,272,81,272,133,256,157,279,177,315,179,310,195,279,206,274,280,151,286,148,230,112,227,115,198,110,177,99,156,105,130),
  leg(0,125,215,105,315, 106,192,133,196,145,213,135,267,120,324,83,329,81,258),
  leg(1,301,184,326,289, 287,165,315,155,346,212,346,299,312,300,287,229),
 ],
 'down-left':[
  leg(1,121,140,77,217, 68,123,129,114,132,151,114,188,89,198,80,212,76,223,61,224),
  leg(0,264,115,303,185, 250,94,288,79,321,169,315,198,285,179,268,152,246,118),
  shell(124,85,259,74,275,128,262,150,268,168,282,174,281,181,286,204,253,214,228,282,119,283,126,228,101,212,119,180,106,142),
  leg(0,109,206,85,314, 85,203,103,187,124,190,130,211,126,229,112,280,92,323,62,324,61,256),
  leg(1,268,196,304,306, 254,178,282,170,325,221,317,322,287,318,253,229),
 ],
 right:[
  leg(1,118,161,72,249, 89,128,124,128,127,173,93,238,71,262,52,251,54,183),
  leg(0,285,189,320,276, 269,173,296,160,334,208,336,289,310,284,281,244,271,207),
  shell(116,96,289,103,281,179,295,210,279,217,297,284,166,285,157,226,125,219,101,191,108,136),
  leg(0,143,207,124,316, 120,186,151,189,164,209,152,270,139,325,100,327,101,251),
 ],
 'up-right':[
  leg(1,115,120,71,189, 74,102,121,94,130,127,112,157,90,179,65,203,52,187),
  leg(0,243,85,267,145, 221,59,275,56,288,145,265,149,249,141,228,100),
  shell(107,90,245,60,244,115,253,149,275,155,291,151,285,178,263,205,252,234,231,224,215,217,191,221,147,234,106,211,94,192,112,161,109,154,99,137),
  leg(0,105,195,70,288, 101,175,117,177,127,196,96,280,74,300,52,295,45,226,80,192),
  leg(1,203,220,214,316, 182,202,206,201,220,208,244,276,225,326,192,327,177,258),
  leg(1,280,169,315,260, 262,150,301,148,336,217,334,275,301,270,259,186),
 ],
 up:[
  leg(1,104,144,67,219, 58,109,114,116,116,154,89,200,69,234,47,224),
  leg(0,274,146,309,216, 259,122,294,117,329,188,319,232,289,209,259,158),
  shell(121,87,251,90,283,130,264,164,270,181,283,226,225,265,143,266,93,221,103,181,88,153,97,121),
  leg(0,110,211,81,315, 89,209,101,192,119,194,134,215,107,296,86,328,56,324,59,249),
  leg(1,267,212,296,315, 250,193,282,189,321,244,317,325,285,328,239,242),
 ],
};
const bomber:Record<View,Plate[]>={
 down:[
  leg(0,286,212,288,258, 273,203,306,188,324,247,287,269,269,238),
  shell(53,40,340,39,330,193,288,221,256,239,219,253,200,273,146,264,118,231,87,215),
  leg(0,108,221,115,293, 90,205,113,210,127,225,129,314,60,296,62,239),
  leg(1,248,234,235,305, 237,221,258,220,278,249,273,310,208,322,220,252),
 ],
 'down-left':[
  leg(0,294,211,311,265, 271,206,307,186,335,234,318,282,286,268,262,227),
  shell(76,45,335,43,314,198,280,226,237,247,210,248,154,263,114,242,94,219,65,186),
  leg(0,95,222,105,289, 68,215,96,209,125,239,113,303,56,294,54,240),
  leg(1,221,242,186,309, 201,239,219,227,237,237,247,304,170,324,174,270),
 ],
 right:[
  leg(1,293,219,304,268, 271,223,309,210,325,255,306,288,269,242),
  shell(42,53,343,71,329,181,285,245,242,241,215,263,139,272,84,223,53,193),
  leg(1,102,227,93,294, 72,209,108,211,121,233,110,308,57,303,47,250),
  leg(0,232,243,271,303, 210,239,224,225,281,251,289,316,239,317,204,276),
 ],
 'up-right':[
  leg(1,297,199,307,261, 300,185,316,183,347,213,317,276,277,237,275,221),
  leg(0,95,215,90,280, 72,206,86,195,114,231,103,293,42,269,46,227),
  shell(47,45,329,46,308,198,277,225,226,261,211,248,130,257,92,235,69,185),
  leg(1,201,240,175,311, 179,238,196,223,217,227,231,296,179,329,155,315,160,265),
 ],
 up:[
  leg(1,128,143,109,187, 83,107,126,114,117,163,98,191,84,181),
  leg(0,281,139,298,181, 268,119,300,103,322,163,288,194,273,168),
  shell(96,60,311,55,274,136,275,157,295,181,285,232,253,257,229,267,162,263,114,240,98,197,117,149,117,124),
  leg(0,117,228,109,304, 98,207,126,215,140,237,117,319,68,300,67,245),
  leg(1,284,243,296,309, 265,233,286,221,322,252,329,311,282,322,250,272),
 ],
};

const TAU=Math.PI*2;
type Crawler='skitter'|'scrap-bomber';
export type CrawlPose={x:number;y:number;roll:number;cycle:number;reach:number;lift:number};
/** Linear travel drives the feet. Resting servos can turn the shell but can't
 * wind up a stride while the pathfinder is blocked. Pose is in source pixels. */
export function crawlPose(kind:Crawler,distance?:number,time=0,id=0,reduced=false):CrawlPose{
 const fast=kind==='skitter';
 if(distance===undefined){
  const pulse=time*(fast?3.35:2.45)+id*1.7;
  return {x:reduced?0:2*Math.sin(pulse*.61),y:reduced?0:3.6*Math.sin(pulse),
   roll:reduced?0:(fast?.032:.020)*Math.sin(pulse*.5),cycle:0,reach:0,lift:0};
 }
 const stride=fast?SKITTER_STRIDE:BOMBER_STRIDE,cycle=(Math.max(0,distance)/(4*stride))%1;
 const sway=reduced?0:Math.sin(cycle*TAU);
 return {x:sway*(fast?2.9:2.1),y:-sway*sway*(fast?5.8:4.5),roll:sway*(fast?.041:.028),
  cycle,reach:stride*384/(fast?SKITTER_DISPLAY:BOMBER_DISPLAY),lift:(fast?20:17)*(reduced?.4:1)};
}

/** Both the physical assembly and the post-lighting glass use this pivot. */
export function placeCrawlerShell(ctx:CanvasRenderingContext2D,pose:Pick<CrawlPose,'x'|'y'|'roll'>){
 ctx.translate(192+pose.x,184+pose.y);ctx.rotate(pose.roll);ctx.translate(-192,-184);
}

type Rig=Mesh&{sx:number;sy:number;cell:number};
const rigs=new WeakMap<Plate[],Rig[]>();
function createRig(parts:Plate[],sx:number,sy:number,cell:number){
 const rig:Rig={sx,sy,cell,positions:[],uv:[],indices:[]};
 function add(x:number,y:number){rig.positions.push({x,y});rig.uv.push({x:sx+x*cell/384,y:sy+y*cell/384})}
 for(const {outline,x,y,tx,ty} of parts){
  const centre=rig.positions.length;
  add((x+tx)*.5,(y+ty)*.5);
  for(let j=0;j<outline.length;j+=2){
   add(outline[j],outline[j+1]);rig.indices.push(centre,centre+1+j/2,centre+1+(j+2)%outline.length/2);
  }
 }
 const pages=rigs.get(parts);
 if(pages)pages.push(rig);else rigs.set(parts,[rig]);
 return rig;
}

// The stance half travels backwards at ground speed. The recovery half lifts
// the opposite pair and returns it with matching touchdown/liftoff velocities.
function drawRig(ctx:Surface,image:HTMLImageElement,parts:Plate[],view:View,pose:CrawlPose,sx:number,sy:number,cell:number){
 // Compact Yard pages and full combat pages can coexist on screen.
 const rig=rigs.get(parts)?.find(page=>page.sx===sx&&page.sy===sy&&page.cell===cell)??createRig(parts,sx,sy,cell);
 const [dx,dy]=heading[view],cos=Math.cos(pose.roll),sin=Math.sin(pose.roll);
 ctx.save();placeCrawlerShell(ctx,pose);
 let index=0;
 for(const {x,y,tx,ty,pair,outline} of parts){
  let a=1,b=0,c=0,d=1;
  if(pair!==-1){
   const step=(pose.cycle+pair*.5)%1,q=Math.max(0,2*step-1);
   const sweep=step<.5?1-4*step:-1+q*(-2+q*(12-8*q));
   const length=Math.hypot(tx-x,ty-y),u=(tx-x)/length,v=(ty-y)/length;
   const travel=Math.min(pose.reach,length<60?length*.2:length*.47)*sweep;
   // Solve from the planted claw back into the rocked shell's local space.
   const fx=tx-192-pose.x+dx*travel,fy=ty-184-pose.y+dy*travel-Math.min(pose.lift,length*.2)*Math.sin(Math.PI*q)**2;
   const vx=192+cos*fx+sin*fy-x,vy=184-sin*fx+cos*fy-y,h=Math.hypot(vx,vy);
   const ux=vx/h,uy=vy/h,projection=Math.min(1.23,Math.max(.69,h/length));
   // Rotate about the knee. Only length foreshortens, never blade width.
   a=projection*ux*u+uy*v;b=projection*uy*u-ux*v;c=projection*ux*v-uy*u;d=projection*uy*v+ux*u;
  }
  if(ctx.drawTexturedMesh){
   for(let j=-2;j<outline.length;j+=2){
    const px=j<0?(tx-x)*.5:outline[j]-x,py=j<0?(ty-y)*.5:outline[j+1]-y,point=rig.positions[index++];
    point.x=x+a*px+c*py;point.y=y+b*px+d*py;
   }
  }else{
   ctx.save();ctx.translate(x,y);ctx.transform(a,b,c,d,0,0);ctx.translate(-x,-y);
   ctx.beginPath();ctx.moveTo(outline[0],outline[1]);
   for(let i=2;i<outline.length;i+=2)ctx.lineTo(outline[i],outline[i+1]);
   ctx.closePath();ctx.clip();ctx.drawImage(image,sx,sy,cell,cell,0,0,384,384);ctx.restore();
  }
 }
 // One textured draw for the complete articulated sprite. Skia consumes the
 // positions immediately; UVs and indices stay resident between steps.
 ctx.drawTexturedMesh?.(image,rig);ctx.restore();
}

/** Origin at top left, display 384×384, mirror already applied. */
export function drawSkitterGait(ctx:Surface,image:HTMLImageElement,sx:number,sy:number,cell:number,direction:Direction,distance?:number,pose=crawlPose('skitter',distance)){
 const view=source[direction];drawRig(ctx,image,skitter[view],view,pose,sx,sy,cell);
}
export function drawBomberGait(ctx:Surface,image:HTMLImageElement,direction:Direction,pose:CrawlPose){
 const view=source[direction];drawRig(ctx,image,bomber[view],view,pose,0,0,384);
}
