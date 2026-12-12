import {drawActorGroundShadow} from './actor-ground-shadow';
import {yardPoint,yardUnit as U} from './depot-space';
import {yardOverlaps,type YardBox} from './yard-shell-art';
import {yardRailGauge,yardRailNormal,yardRailPerspective,legacyRailSurvey as yardRailSurvey} from './robot-yard-track';

const region={...yardPoint(290,535),width:210*U,height:247*U};
const key='robot-yard:traction-hood'; // the actual painted locomotive, also used for headstock trim
const line=yardRailSurvey[0];
const yardBranch=line.slice(0,line.findIndex(([,v])=>v>=761)+1);
const station=yardBranch.map(([u,v],i)=>i?Math.hypot(u-yardBranch[i-1][0],(v-yardBranch[i-1][1])/yardRailPerspective):0);
for(let i=1;i<station.length;i++)station[i]+=station[i-1];
const extent=station[line.findIndex(([,v])=>v>=740)];
const smooth=(p:number)=>{const v=Math.min(1,Math.max(0,p));return v*v*(3-2*v)};
function along(distance:number){
 // The first pair may still be inside the painted doorway at the start of
 // the move. Continue the surveyed sill tangent there under its occlusion.
 const i=Math.max(1,station.findIndex(s=>s>=distance));
 const a=yardBranch[i-1],b=yardBranch[i],f=(distance-station[i-1])/(station[i]-station[i-1]);
 const du=b[0]-a[0],dv=b[1]-a[1],u=a[0]+du*f,v=a[1]+dv*f;
 const {nx,ny}=yardRailNormal(du,dv,distance,0);
 return {u,v,near:{u:u-nx*yardRailGauge*.5,v:v-ny*yardRailGauge*.5}};
}
export function referenceServiceShuntAt(t:number,reduced=false){
 const time=(((t+9)%51)+51)%51;
 // Not attached to the main shuttle. This engine never reaches the turnout:
 // it noses out to the inspection marks and backs into the working shop.
 const p=reduced?.28:time<8?0:time<20?smooth((time-8)/12):time<31?1:1-smooth((time-31)/11);
 const distance=Math.min(extent,.7+(extent-.7)*p);
 const {u,v}=along(distance);
 return {p,u,v,rearAxle:along(distance-9).near,frontAxle:along(distance+9).near};
}
export function yardReferenceShunterDrawables(ctx:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,view:YardBox,seconds:number,reduced:boolean){
 const image=images[key];
 if(!image||!yardOverlaps(view,region))return [];
 const {p,u,v,rearAxle,frontAxle}=referenceServiceShuntAt(seconds,reduced);
 const footing=yardPoint(u,v);
 // Register the actual painted wheel contacts on the same projected rail
 // heads as the sleepers. Keep the vertical axis upright when the lane
 // steepens on approach to the paved yard.
 const rear=yardPoint(rearAxle.u,rearAxle.v),front=yardPoint(frontAxle.u,frontAxle.v);
 const sxRear=481/600,syRear=533/625,sxFront=346/600,syFront=602/625;
 const h=60*U,xx=(front.x-rear.x)/(sxFront-sxRear),
  xy=(front.y-rear.y-(syFront-syRear)*h)/(sxFront-sxRear);
 const x=rear.x-xx*sxRear,y=rear.y-xy*sxRear-h*syRear;
 // Compress only the moving wheelbase to the projected axle chord. Keep
 // the cab and front counterweight rectangular, or the whole locomotive
 // thins into a strip as it turns onto the steeper part of the sill.
 const shellXX=-Math.max(42*U,Math.min(56*U,-xx)),shellXY=xy*.66;
 const axleMid=(sxRear+sxFront)*.5,shellX=x+(xx-shellXX)*axleMid,shellY=y+(xy-shellXY)*axleMid;
 const limX=Math.min(x,x+xx,shellX,shellX+shellXX),limY=Math.min(y,y+xy,shellY,shellY+shellXY);
 const bounds={x:limX,y:limY,width:Math.max(x,x+xx,shellX,shellX+shellXX)-limX,
  height:Math.max(y,y+xy,shellY,shellY+shellXY)-limY+h};
 if(!yardOverlaps(view,bounds))return [];
 return [{y:footing.y+2*U,bounds,draw:()=>{
  ctx.save();
  if(p<.67){
   // Clip the rear of the engine against the registered shed opening until
   // the actual rail-fed chassis has cleared its two masonry posts.
   const shape=[[362,614],[395,621],[405,672],[463,702],[461,754],[310,754],[344,678],[351,627]];
   ctx.beginPath();
   for(const [i,[x,y]] of shape.entries()){
    const q=yardPoint(x,y);
    if(i)ctx.lineTo(q.x,q.y);else ctx.moveTo(q.x,q.y);
   }
   ctx.closePath();ctx.clip();
  }
  drawActorGroundShadow(ctx,footing.x,footing.y-3*U,20*U,6*U);
  const seam=[[0,.98],[.53,.98],[.53,.882],[.68,.798],[.89,.704],[1,.656]];
  const drawPart=(matrix:[number,number,number,number],points:number[][])=>{
   ctx.save();ctx.transform(matrix[0],matrix[1],0,h,matrix[2],matrix[3]);
   ctx.beginPath();points.forEach(([i,j],n)=>n?ctx.lineTo(i,j):ctx.moveTo(i,j));
   ctx.closePath();ctx.clip();ctx.drawImage(image,0,0,1,1);ctx.restore();
  };
  drawPart([xx,xy,x,y],[...seam,[1,1],[0,1]]);
  drawPart([shellXX,shellXY,shellX,shellY],[...seam,[1,0],[0,0]]);
  ctx.restore();
 }}];
}
