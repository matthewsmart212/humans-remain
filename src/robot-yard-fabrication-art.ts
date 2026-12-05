import {drawActorGroundShadow} from './actor-ground-shadow';
import {yardPoint,yardUnit} from './depot-space';
import {factoryShiftAt,factoryWeldPoint} from './robot-yard-fabrication-cycle';
import {residentDrawables,residentImageSources} from './yard-resident-art';
import {walkerFistOffset} from './walker-sprites';
import {yardOverlaps,type YardBox} from './yard-shell-art';

type Images=Record<string,HTMLImageElement>;
type Draw={y:number;bounds:YardBox;draw:()=>void};
type Cart=ReturnType<typeof factoryShiftAt>['cart'];
const cartKey='robot-yard:factory-handcart';
const art='/survival/reclamation-robot-yard/factory-handcart.webp';
const workRegion={...yardPoint(685,630),width:248*yardUnit,height:157*yardUnit};
// The slot sits five survey units above the fixture's ground pin. A spot
// on its near lip is visible beside the fabricated bogie instead of under it.
const seam={x:factoryWeldPoint.x+3.5*yardUnit,y:factoryWeldPoint.y-5*yardUnit};
const weldBounds={x:seam.x-19*yardUnit,y:seam.y-15*yardUnit,width:38*yardUnit,height:31*yardUnit};

export const factoryYardImageSources={[cartKey]:art};
const visibleSources={...factoryYardImageSources,yardResidentWalker:residentImageSources.yardResidentWalker};
export function visibleFactoryYardImageSources(view:YardBox){
 return yardOverlaps(view,workRegion,145)?visibleSources:{};
}

// Raw transparent art: (213, 150) is the bed centre of 370 × 278,
// and the near wheel line is at ~228. Place from this pin, not image centre.
const bedX=213/370,bedY=150/278;
const cartWidth=34*yardUnit,cartHeight=25*yardUnit;
function cartBody(c:Cart){
 const sign=c.heading.x<0?-1:1;
 const shear=c.heading.y*.12;
 const left=c.x-cartWidth*(sign===1?bedX:1-bedX);
 return {x:left,y:c.deckY-cartHeight*bedY-Math.abs(shear)*cartWidth*.6,
  width:cartWidth,height:cartHeight+Math.abs(shear)*cartWidth*1.2};
}
function drawCart(ctx:CanvasRenderingContext2D,image:HTMLImageElement,c:Cart) {
 const sign=c.heading.x<0?-1:1;
 const shear=c.heading.y*.12;
 ctx.save();
 drawActorGroundShadow(ctx,c.x,c.y+yardUnit,cartWidth*.51,3.8*yardUnit);
 ctx.translate(c.x,c.deckY);
 // Follow changes in ground pitch without lifting the wheel/handle as a
 // whole with a 2D rotation, and do not move the cargo attachment point.
 ctx.transform(sign,shear*sign,0,1,0,0);
 ctx.drawImage(image,-cartWidth*bedX,-cartHeight*bedY,cartWidth,cartHeight);
 ctx.restore();
}

const rand=(seed:number)=>((Math.imul(seed^0x4afc55ad,0x45d9f3b)>>>8)&0xffff)/0xffff;
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const frequency=34,lifetime=.27;

/** Deterministic short-lived slag. A new spark is only born in an active arc:
 * sampling recent emission keeps the final sparks falling when the arc stops. */
export function factorySlagAt(seconds:number,reducedMotion=false){
 if(reducedMotion||!Number.isFinite(seconds))return [];
 const frame=Math.floor(seconds*frequency);
 const first=Math.ceil((seconds-lifetime)*frequency);
 return Array.from({length:frame-first+1},(_,i)=>{
  const seed=first+i,time=seed/frequency,age=seconds-time;
  const strength=factoryShiftAt(time).weldStrength;
  if(strength<=.05||rand(seed*13+1)>strength+.15)return null;
  const xSpeed=(rand(seed*13+2)-.49)*118,ySpeed=-22-rand(seed*13+3)*56;
  const gravity=255,progress=clamp(age/(.15+rand(seed*13+4)*.12));
  if(progress>=1)return null;
  const travel=(s:number)=>({u:s*xSpeed,v:s*ySpeed+.5*gravity*s*s});
  const head=travel(age),tail=travel(Math.max(0,age-.026-.017*rand(seed*13+7)));
  return {x:head.u,y:head.v,tailX:tail.u,tailY:tail.v,alpha:(1-progress)*Math.min(1,.24+strength*.85)};
 }).filter((particle):particle is NonNullable<typeof particle>=>particle!==null);
}
function drawWeld(ctx:CanvasRenderingContext2D,strength:number,slag:ReturnType<typeof factorySlagAt>){
 const u=yardUnit;
 ctx.save();ctx.translate(seam.x,seam.y);
 if(strength>0){
  ctx.save();ctx.globalAlpha*=strength;ctx.scale(8*u,8*u);
  const arc=ctx.createRadialGradient(0,0,0,0,0,1);
  arc.addColorStop(0,'rgba(225,240,255,.86)');
  arc.addColorStop(.21,'rgba(131,189,227,.44)');
  arc.addColorStop(.6,'rgba(76,126,183,.1)');
  arc.addColorStop(1,'rgba(56,101,155,0)');
  ctx.fillStyle=arc;ctx.fillRect(-1,-1,2,2);ctx.restore();
  ctx.fillStyle='rgba(255,246,217,'+(.8*strength)+')';
  ctx.beginPath();ctx.ellipse(0,0,.58*u,.40*u,0,0,Math.PI*2);ctx.fill();
 }
 ctx.lineCap='round';
 for(const p of slag){
  ctx.strokeStyle='rgba(255,165,73,'+p.alpha+')';
  ctx.lineWidth=.37*u;ctx.beginPath();
  ctx.moveTo(p.tailX*u,p.tailY*u);ctx.lineTo(p.x*u,p.y*u);ctx.stroke();
  ctx.fillStyle='rgba(255,226,169,'+p.alpha+')';
  ctx.beginPath();ctx.ellipse(p.x*u,p.y*u,.38*u,.31*u,0,0,Math.PI*2);ctx.fill();
 }
 ctx.restore();
}

// Keep the same precise strike-frame knuckle registration as the Walker's
// existing painted pose. A ceramic handle and narrow rod read as a tool,
// but the highlight belongs only to the end touching the workpiece.
function tackTool(ctx:CanvasRenderingContext2D,hand:{x:number;y:number}) {
 const d=Math.hypot(seam.x-hand.x,seam.y-hand.y);if(d<1)return;
 const dx=(seam.x-hand.x)/d,dy=(seam.y-hand.y)/d;
 const p=(a:number)=>[hand.x+dx*d*a,hand.y+dy*d*a] as const;
 const stroke=(a:number,b:number,color:string,width:number)=>{
  ctx.strokeStyle=color;ctx.lineWidth=width*yardUnit;ctx.beginPath();ctx.moveTo(...p(a));ctx.lineTo(...p(b));ctx.stroke();
 };
 ctx.save();ctx.lineCap='round';
 stroke(0,.41,'#352c23',2.55);stroke(.06,.33,'#987d61',1.05);
 stroke(.36,.55,'#b07648',1.05);stroke(.55,1,'#b69462',.55);
 ctx.restore();
}

export function factoryYardDrawables(ctx:CanvasRenderingContext2D,images:Images,view:YardBox,seconds:number,reducedMotion=false):Draw[]{
 if(!yardOverlaps(view,workRegion))return [];
 const pose=factoryShiftAt(seconds,reducedMotion),cart=cartBody(pose.cart),draws:Draw[]=[];
 const image=images[cartKey];
 if(image&&yardOverlaps(view,cart))draws.push({y:pose.cart.depth,bounds:cart,draw:()=>drawCart(ctx,image,pose.cart)});
 const porter=pose.phase==='weld'&&!reducedMotion?{...pose.porter,activityTime:1.2}:pose.porter;
 const crew=residentDrawables(ctx,images,[porter],view,reducedMotion);
 if(pose.phase==='weld'&&!reducedMotion&&crew.length&&yardOverlaps(view,weldBounds)){
  const fist=walkerFistOffset(porter.direction,6);
  const hand={x:porter.x+fist.x,y:porter.y+fist.y};
  const bounds={x:Math.min(hand.x,seam.x),y:Math.min(hand.y,seam.y)-3*yardUnit,
   width:Math.abs(hand.x-seam.x)+2*yardUnit,height:Math.abs(hand.y-seam.y)+6*yardUnit};
  draws.push({y:porter.y-.45*yardUnit,bounds,draw:()=>tackTool(ctx,hand)});
 }
 draws.push(...crew);
 if(!reducedMotion&&yardOverlaps(view,weldBounds)&&(pose.weldStrength||factoryShiftAt(seconds-lifetime).phase==='weld')){
  const slag=factorySlagAt(seconds),strength=pose.weldStrength;
  if(strength||slag.length)
   draws.push({y:seam.y+15*yardUnit,bounds:weldBounds,draw:()=>drawWeld(ctx,strength,slag)});
 }
 return draws;
}
