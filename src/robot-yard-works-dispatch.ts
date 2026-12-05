import {yardRailOperationAt} from './robot-yard-rail-operations';
import {yardWorksAt} from './robot-yard-works-cycle';
import type {YardBox} from './yard-shell-art';

type Pin=readonly [number,number];
type Aspect='hold'|'outbound'|'inbound';
// Read directly from the 700 x 530 proof of Signal Office. All offsets
// are normalized, so the streamed building and overview atlas agree.
const W=700,H=530,pin=[450,95] as const;
const blade:readonly Pin[]=[
 [437.5,88.5],[456,82.5],[548.5,44],[555,42.25],[560.5,43.25],
 [565,51.5],[564.5,66.5],[558.5,70],[459.5,107.5],[447,111],
 [440,107],[437,100],
];
// Full source knockout includes three pixels of antialias/surface halo
// above the travelling blade beyond the stationary mast.
const opening:readonly Pin[]=[
 [437,87],[453,81],[470,71],[549,40],[557,39],[564,40],
 [568,49],[568,69],[560,73],[460,108],[447,112],[438,108],[436,101],
];
const mastFill:readonly Pin[]=[
 [437,86],[450,81],[460,75],[465,76],[466.5,91],[462,108],[449,112],[440,110],[436,104],
];

const ease=(a:number,b:number,t:number)=>{
 const p=Math.max(0,Math.min(1,(t-a)/(b-a)));
 return p*p*(3-2*p);
};

/**
 * The signal box grants points authority before the shunt moves. The
 * mast lamp shows which route is set, not a second independent timer.
 * Reduced motion retains a readable, closed horizontal stop aspect.
 */
export function yardWorksDispatchAt(seconds:number,reducedMotion=false){
 const t=Number.isFinite(seconds)?seconds:0;
 const rail=yardRailOperationAt(reducedMotion?0:t),works=yardWorksAt(t,reducedMotion);
 let aspect:Aspect='hold',open=0;
 if(!reducedMotion){
  if(rail.phase==='load'&&rail.phaseTime>=11.4){
   aspect='outbound';open=ease(11.4,12.6,rail.phaseTime);
  }else if(rail.phase==='depart'){
   aspect='outbound';open=1;
  }else if(rail.phase==='outside'&&rail.phaseTime<1.2){
   aspect='outbound';open=1-ease(0,1.2,rail.phaseTime);
  }else if(rail.phase==='outside'&&rail.phaseTime>=9.5){
   aspect='inbound';open=ease(9.5,10.8,rail.phaseTime);
  }else if(rail.phase==='return'){
   aspect='inbound';open=1-ease(16.9,18,rail.phaseTime);
  }
 }
 // Source artwork is 20° up. At hold the blade is horizontal; at
 // authority it lifts clear like an upper-quadrant semaphore.
 const angle=(20-37*open)*Math.PI/180;
 const office=works.stations.dispatch.active?.73:works.stations.inspection.active?.46:.21;
 return {aspect,open,angle,office};
}

const dispatchPolys=new WeakMap<YardBox,{cutout:readonly (readonly {x:number;y:number}[])[];mast:readonly {x:number;y:number}[];blade:readonly {x:number;y:number}[]}>();
function dispatchShapes(b:YardBox){
 let cached=dispatchPolys.get(b);
 if(cached)return cached;
 const map=(pts:readonly Pin[],reverse=false)=>pts.map((_,i)=>{
  const [u,v]=pts[reverse?pts.length-i-1:i];
  return {x:b.x+u/W*b.width,y:b.y+v/H*b.height};
 });
 cached={
  cutout:[map([[0,0],[W,0],[W,H],[0,H]]),map(opening,true)],
  mast:map(mastFill),
  blade:map(blade),
 };
 dispatchPolys.set(b,cached);
 return cached;
}
function trace(ctx:CanvasRenderingContext2D,points:readonly {x:number;y:number}[]){
 for(let i=0;i<points.length;i++){
  const p=points[i];
  if(i===0)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);
 }
 ctx.closePath();
}
function clipPoly(ctx:CanvasRenderingContext2D,points:readonly {x:number;y:number}[],draw:()=>void){
 const native=ctx as CanvasRenderingContext2D&{clipStaticPolygon?:(pts:readonly {x:number;y:number}[])=>void};
 ctx.save();
 if(native.clipStaticPolygon)native.clipStaticPolygon(points);
 else{ctx.beginPath();trace(ctx,points);ctx.clip()}
 draw();ctx.restore();
}

function lens(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number,color:string,level:number){
 if(level<=.002)return;
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
 ctx.globalAlpha*=level;
 const bloom=ctx.createRadialGradient(0,0,0,0,0,2.35);
 bloom.addColorStop(0,color);bloom.addColorStop(.35,color+'45');
 bloom.addColorStop(1,color+'00');ctx.fillStyle=bloom;ctx.fillRect(-2.4,-2.4,4.8,4.8);
 ctx.globalAlpha*=.9;
 ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(0,0,1,.85,0,0,Math.PI*2);ctx.fill();
 ctx.restore();
}

export function drawYardWorksDispatch(ctx:CanvasRenderingContext2D,b:YardBox,seconds:number,reducedMotion:boolean,drawOriginalFixture:()=>void){
 const mode=yardWorksDispatchAt(seconds,reducedMotion);
 const shapes=dispatchShapes(b);
 const point=([u,v]:Pin)=>[b.x+u/W*b.width,b.y+v/H*b.height] as const;
 // Start with the unmodified painted tower minus only the arm silhouette.
 const native=ctx as CanvasRenderingContext2D&{clipStaticCompoundPath?:(rings:readonly (readonly {x:number;y:number}[])[])=>void};
 ctx.save();
 if(native.clipStaticCompoundPath)native.clipStaticCompoundPath(shapes.cutout);
 else{ctx.beginPath();trace(ctx,shapes.cutout[0]);trace(ctx,shapes.cutout[1]);ctx.clip()}
 drawOriginalFixture();ctx.restore();
 // Fill the narrow hidden part of the mast from its own undamaged lower
 // ironwork. The bracket and the painted red hinge cover the splice.
 clipPoly(ctx,shapes.mast,()=>{
  ctx.translate(0,-34/H*b.height);drawOriginalFixture();
 });
 const [px,py]=point(pin);
 ctx.save();
 ctx.translate(px,py);ctx.rotate(mode.angle);ctx.translate(-px,-py);
 clipPoly(ctx,shapes.blade,drawOriginalFixture);
 ctx.restore();
 // The old circular pin remains over travelling steel at the exact pivot.
 const [capx,capy]=point([450,95]),rx=7/W*b.width,ry=6/H*b.height;
 ctx.save();ctx.beginPath();ctx.ellipse(capx,capy,rx,ry,0,0,Math.PI*2);ctx.clip();drawOriginalFixture();ctx.restore();
 // Shade only existing lenses. No flashing windows or unregistered bloom.
 const [lx,ly]=point([447.3,63.3]);
 const signal=mode.aspect==='hold'?'#e36c44':mode.aspect==='inbound'?'#e0ab58':'#b9d98d';
 lens(ctx,lx,ly,2.8/W*b.width,2.4/H*b.height,signal,.24+.53*(mode.aspect==='hold'?1:mode.open));
 if(!reducedMotion&&mode.office>.30){
  const [wx,wy]=point([259,274]);
  lens(ctx,wx,wy,6.7/W*b.width,4.2/H*b.height,'#f7b659',mode.office*.23);
 }
}
