import {yardRailCycleSeconds} from './robot-yard-rail-operations';
import type {YardBox} from './yard-shell-art';

type Pin=readonly [number,number];

// Registration follows the existing transparent 377 × 400 preview. Because the
// exact same source is clipped at both zooms, the base and masonry never shift.
const W=377,H=400;
const mainPin=[142,195] as const;
const lowerClevis=[230,227] as const;
const upperClevis=[296,104] as const;
const arm:readonly Pin[]=[[105,169],[119,147],[257,22],[272,1],[320,0],
 [341,11],[374,14],[377,24],[377,83],[337,96],[327,91],[319,112],[307,121],
 [268,121],[171,212],[140,227],[113,215]];
const piston:readonly Pin[]=[[228,243],[211,233],[218,200],[237,163],[248,123],
 [270,94],[312,104],[311,117],[293,159],[263,223],[254,241]];
const plinth:readonly Pin[]=[[0,400],[0,279],[48,253],[71,224],[76,147],[97,124],
 [128,124],[116,143],[103,161],[120,173],[151,154],[170,153],[181,172],
 [198,228],[211,235],[215,218],[224,213],[248,225],[268,231],[288,246],
 [334,258],[377,302],[377,400]];

const smooth=(lo:number,hi:number,t:number)=>{
 const a=Math.max(0,Math.min(1,(t-lo)/(hi-lo)));
 return a*a*(3-2*a);
};

/** A two-position inspection sweep, with a deliberate pause on each stop. */
export function yardPivotAngleAt(seconds:number,reducedMotion=false){
 if(reducedMotion||!Number.isFinite(seconds))return 0;
 const time=((seconds%yardRailCycleSeconds)+yardRailCycleSeconds)%yardRailCycleSeconds;
 const align=smooth(13.1,15.0,time)*(1-smooth(19.5,21.7,time));
 const check=smooth(16.7,17.5,time)*(1-smooth(18.3,19.2,time));
 return (11*align-4*check)*Math.PI/180;
}

const pivotPolys=new WeakMap<YardBox,{piston:readonly {x:number;y:number}[];arm:readonly {x:number;y:number}[];plinth:readonly {x:number;y:number}[]}>();
function pivotShapes(b:YardBox){
 let cached=pivotPolys.get(b);
 if(cached)return cached;
 const map=(pts:readonly Pin[])=>pts.map(([u,v])=>({x:b.x+u/W*b.width,y:b.y+v/H*b.height}));
 cached={piston:map(piston),arm:map(arm),plinth:map(plinth)};
 pivotPolys.set(b,cached);
 return cached;
}
function slice(ctx:CanvasRenderingContext2D,points:readonly {x:number;y:number}[],draw:()=>void){
 const native=ctx as CanvasRenderingContext2D&{clipStaticPolygon?:(pts:readonly {x:number;y:number}[])=>void};
 ctx.save();
 if(native.clipStaticPolygon)native.clipStaticPolygon(points);
 else{
  ctx.beginPath();
  for(let i=0;i<points.length;i++){
   const p=points[i];
   if(i===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
  }
  ctx.closePath();ctx.clip();
 }
 draw();ctx.restore();
}

function pivotRig(b:YardBox,angle:number){
 const point=([u,v]:Pin)=>({x:b.x+u/W*b.width,y:b.y+v/H*b.height});
 const root=point(mainPin),lower=point(lowerClevis),upper=point(upperClevis);
 const cos=Math.cos(angle),sin=Math.sin(angle);
 const rotate=(p:{x:number;y:number})=>{
  const x=p.x-root.x,y=p.y-root.y;
  return {x:root.x+x*cos-y*sin,y:root.y+x*sin+y*cos};
 };
 const moving=rotate(upper);
 const shaft0=Math.atan2(upper.y-lower.y,upper.x-lower.x);
 const shaft1=Math.atan2(moving.y-lower.y,moving.x-lower.x);
 const extend=Math.hypot(moving.x-lower.x,moving.y-lower.y)/Math.hypot(upper.x-lower.x,upper.y-lower.y);
 return {point,root,lower,rotate,shaft0,shaft1,extend};
}
/** Use the painted sweep for viewport registration, not the idle sprite rectangle. */
export function yardPivotArmBounds(b:YardBox,seconds:number,reducedMotion=false):YardBox{
 const angle=yardPivotAngleAt(seconds,reducedMotion);
 if(Math.abs(angle)<.0001)return b;
 const {point,lower,rotate,shaft0,shaft1,extend}=pivotRig(b,angle);
 const c0=Math.cos(shaft0),s0=Math.sin(shaft0),c1=Math.cos(shaft1),s1=Math.sin(shaft1);
 const ram=piston.map(p=>{
  const q=point(p),dx=q.x-lower.x,dy=q.y-lower.y;
  const x=(dx*c0+dy*s0)*extend,y=-dx*s0+dy*c0;
  return {x:lower.x+x*c1-y*s1,y:lower.y+x*s1+y*c1};
 });
 const pins=[{x:b.x,y:b.y},{x:b.x+b.width,y:b.y+b.height},...arm.map(p=>rotate(point(p))),...ram];
 const x=Math.min(...pins.map(p=>p.x)),y=Math.min(...pins.map(p=>p.y));
 return {x,y,width:Math.max(...pins.map(p=>p.x))-x,height:Math.max(...pins.map(p=>p.y))-y};
}

/** Paint the two moving sections through the original fixture draw, so both
 * high-res and atlas art retain the same chips, rust, clearances and lighting. */
export function drawYardPivotArm(ctx:CanvasRenderingContext2D,b:YardBox,seconds:number,reducedMotion:boolean,draw:()=>void){
 const angle=yardPivotAngleAt(seconds,reducedMotion);
 if(Math.abs(angle)<.0001){draw();return}
 const {root,lower,shaft0,shaft1,extend}=pivotRig(b,angle);
 const shapes=pivotShapes(b);
 // First extend the ram along its own axis; its two painted ends stay pinned.
 ctx.save();
 ctx.translate(lower.x,lower.y);ctx.rotate(shaft1);ctx.scale(extend,1);ctx.rotate(-shaft0);ctx.translate(-lower.x,-lower.y);
 slice(ctx,shapes.piston,draw);
 ctx.restore();
 // The heavy upper arm revolves on the large pin, behind its fixed guard.
 ctx.save();
 ctx.translate(root.x,root.y);ctx.rotate(angle);ctx.translate(-root.x,-root.y);
 slice(ctx,shapes.arm,draw);
 ctx.restore();
 slice(ctx,shapes.plinth,draw);
}
