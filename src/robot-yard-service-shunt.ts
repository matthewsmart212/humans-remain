import {drawActorGroundShadow} from './actor-ground-shadow';
import {yardPoint,yardUnit as U} from './depot-space';
import {yardOverlaps,type YardBox} from './yard-shell-art';
import {yardRailSurvey} from './robot-yard-track';

const region={...yardPoint(321,598),width:134*U,height:160*U};
const key='robot-yard:traction-hood'; // the actual painted locomotive, also used for headstock trim
const line=yardRailSurvey[0];
const yardBranch=line.slice(0,line.findIndex(([,v])=>v>=740)+1);
const station=yardBranch.map(([u,v],i)=>i?Math.hypot(u-yardBranch[i-1][0],v-yardBranch[i-1][1]):0);
for(let i=1;i<station.length;i++)station[i]+=station[i-1];
const extent=station.at(-1)!;
const smooth=(p:number)=>{const v=Math.min(1,Math.max(0,p));return v*v*(3-2*v)};
export function referenceServiceShuntAt(t:number,reduced=false){
 const time=(((t+9)%51)+51)%51;
 // Not attached to the main shuttle. This engine never reaches the turnout:
 // it noses out to the inspection marks and backs into the working shop.
 const p=reduced?.28:time<8?0:time<20?smooth((time-8)/12):time<31?1:1-smooth((time-31)/11);
 const distance=Math.min(extent,.7+(extent-.7)*p);
 const i=Math.max(1,station.findIndex(s=>s>=distance));
 const a=yardBranch[i-1],b=yardBranch[i],f=(distance-station[i-1])/(station[i]-station[i-1]);
 return {p,u:a[0]+(b[0]-a[0])*f,v:a[1]+(b[1]-a[1])*f};
}
export function yardReferenceShunterDrawables(ctx:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,view:YardBox,seconds:number,reduced:boolean){
 const image=images[key];
 if(!image||!yardOverlaps(view,region))return [];
 const {p,u,v}=referenceServiceShuntAt(seconds,reduced);
 const footing=yardPoint(u,v);
 const w=55*U,h=60*U;
 const bounds={x:footing.x-w*.55,y:footing.y-h*.85,width:w,height:h};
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
  ctx.translate(footing.x,footing.y);
  ctx.scale(-1,1);
  ctx.drawImage(image,-w*.57,-h*.89,w,h);
  ctx.restore();
 }}];
}
