import type {Animal} from './survival-engine';
import type {PredatorMotion} from './camp-predators';
import type {PredatorPose} from './predator-pose';
import type {PREDATOR_IMAGES} from './predator-art';

type Context=CanvasRenderingContext2D;
const tau=2*Math.PI;
const cream='#fff5ce',amber='#ffb344',ice='#c6f5ff';
function mote(ctx:Context,x:number,y:number,rx:number,ry:number){
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,tau);ctx.fill();
}
function spark(ctx:Context,x:number,y:number,angle:number,length:number,r:number){
 const dx=Math.cos(angle),dy=Math.sin(angle);
 ctx.beginPath();ctx.moveTo(x,y);
 ctx.lineTo(x+dx*length*.27-dy*r,y+dy*length*.27+dx*r);
 ctx.lineTo(x+dx*length,y+dy*length);
 ctx.lineTo(x+dx*length*.27+dy*r,y+dy*length*.27-dx*r);
 ctx.closePath();ctx.fill();
}

function scuff(ctx:Context,x:number,y:number,angle:number,u:number,scale:number,wet:boolean){
 if(u<0||u>=1)return;
 const dx=Math.cos(angle),dy=Math.sin(angle),alpha=ctx.globalAlpha;
 ctx.save();
 for(let i=0;i<5;i++){
  const trail=(6+i*4)*u*scale,spread=(i%2?-1:1)*(2+i+11*u)*scale;
  const px=x-dx*trail+dy*spread,py=y-dy*trail-dx*spread*.5;
  const lift=Math.sin(u*Math.PI)*(5+i)*scale;
  ctx.globalAlpha=alpha*(1-u)*(i>2?.82:.37);
  ctx.fillStyle=wet?(i>2?'#bce4df':'#99b7ab'):i>2?'#774e2a':i===1?'#f3d492':'#ceaa76';
  const r=scale*(i>2?1.7:2+u*5);
  mote(ctx,px,py-lift,r,r*(i>2?1:.64));
 }
 ctx.restore();
}

/** Ground and speed effects are behind the body. A footfall is a captured
 * position, whereas the slipstream follows the committed heading. */
export function predatorWake(ctx:Context,a:Animal,m:PredatorMotion,t:number,p:PredatorPose,wet:boolean){
 if(a.hp<=0){
  const u=(p.dead-.24)/.33,size=m.kind==='boar'?1.65:1.25;
  scuff(ctx,a.x-18,a.y,0,u,size,wet);
  scuff(ctx,a.x+18,a.y,Math.PI,u,size,wet);
  return;
 }
 const step=m.footfall;
 if(step)scuff(ctx,step.x,step.y,step.angle,(t-step.at)/.235,step.heavy?1.55:1,wet);
 const age=t-m.since,wolf=m.kind==='wolf',heavy=wolf?m.wolf?.attack==='lunge':m.boar?.attack==='charge';
 const dx=Math.cos(m.angle),dy=Math.sin(m.angle);
 if(m.state==='warn'&&p.warning>0)
  scuff(ctx,a.x+dx*17,a.y+dy*6,m.angle,p.warning,wolf?.72:1.24,wet);
 if(m.state==='recover'&&heavy&&t>=((m.wolf??m.boar)?.flinchUntil??0))
  scuff(ctx,a.x+dx*11,a.y+dy*6,m.angle+Math.PI,(age-(wolf?.09:0))/.27,wolf?1.1:1.55,wet);
 if(m.state!=='attack'||!heavy)return;
 const alpha=ctx.globalAlpha;
 ctx.save();
 for(let i=0;i<4;i++){
  const u=.5+.5*Math.sin(age*33+i*4),side=(i%2?1:-1)*(20+i*3);
  const x=a.x+dy*side-dx*i*9,y=a.y-32-p.air*7-dx*side-dy*i*9;
  ctx.globalAlpha=alpha*(.3+.45*u);
  ctx.fillStyle=i<2?cream:wolf?ice:amber;
  spark(ctx,x,y,m.angle+Math.PI,35+34*u,i<2?2.2:1.25);
 }
 ctx.restore();
}

// Source-local coordinates from the inked paintings, *before* mirroring.
// Wolf eye or boar tusk during commitment, then muzzle during the strike.
// Hidden features in the reverse view get no glint.
const marks:Record<keyof typeof PREDATOR_IMAGES,number[][]>={
 wolfUp:[[0,0],[24,-164],[28,-164],[14,-128]],
 boarUp:[[0,-130],[31,-164],[34,-149],[31,-161]],
 wolfLeft:[[-56,-38],[-67,-79],[-65,-58],[-62,-40]],
 wolfDownLeft:[[-51,-37],[-68,-61],[-64,-32],[-61,-42]],
 wolfUpLeft:[[0,0],[-71,-105],[-66,-78],[-68,-78]],
 wolfDown:[[-14,-32],[0,-45],[0,-44],[0,-15]],
 boarLeft:[[-44,-23],[-46,-33],[-41,-28],[-38,-32]],
 boarDownLeft:[[-47,-21],[-70,-30],[-38,-30],[-44,-63]],
 boarUpLeft:[[-66,-77],[-72,-68],[-77,-72],[-65,-118]],
 boarDown:[[-29,-30],[-32,-41],[-37,-26],[-33,-40]],
};

export function predatorGlint(ctx:Context,key:keyof typeof PREDATOR_IMAGES,m:PredatorMotion,p:PredatorPose){
 const at=marks[key][0];
 if(at[0]===0||p.warning<=0)return;
 const wolf=m.kind==='wolf',u=Math.sin(Math.PI*p.warning),alpha=ctx.globalAlpha;
 const x=at[0],y=at[1]+p.weight;
 ctx.save();ctx.globalAlpha=alpha*.36*u;ctx.fillStyle=wolf?amber:'#ffd279';
 mote(ctx,x,y,15*u,15*u);
 ctx.globalAlpha=alpha*u;ctx.fillStyle=cream;
 for(let i=0;i<4;i++)spark(ctx,x,y,i*tau/4-.27,(i%2?9:16)*u,2.6);
 ctx.restore();
}

/** Two converging crescents as the jaws close, one low-to-high sweep
 * for the tusks. Follow the muzzle through contact and follow-through. */
export function predatorSlash(ctx:Context,key:keyof typeof PREDATOR_IMAGES,m:PredatorMotion,frame:number,t:number,p:PredatorPose){
 const wolf=m.kind==='wolf',close=wolf?m.wolf?.attack==='bite':m.boar?.attack==='gore';
 const age=t-m.since,release=wolf?.06:.1;
 let u=0;
 if(m.state==='attack'&&close)u=age/(release+.095);
 else if(m.state==='recover'&&m.contactAt===m.since)u=close?(age+release)/(release+.095):age/.16;
 else return;
 if(u>=1||frame<12||frame>15)return;
 const [x,y]=marks[key][frame-12];
 const slope=m.direction==='down'?-tau/4:m.direction==='up'?tau/4:
  m.direction.startsWith('down-')?-.49:m.direction.startsWith('up-')?.52:0;
 ctx.save();
 ctx.translate(x,y);ctx.rotate(slope-(p.registration?.[2]??0));
 const alpha=ctx.globalAlpha*(1-u*u);
 for(let i=0;i<(wolf?2:1);i++){
  ctx.save();
  ctx.scale(1,i===0?1:-1);
  const tip=(wolf?15:10)+u*(wolf?25:43);
  for(let pass=0;pass<2;pass++){
   const width=(pass?3:9)*(1-u*.4);
   ctx.globalAlpha=alpha*(pass?1:.56);
   ctx.fillStyle=pass?cream:wolf?ice:amber;
   ctx.beginPath();ctx.moveTo(8,wolf?25:37);
   ctx.quadraticCurveTo(-33,21,-tip,wolf?10-15*u:2-36*u);
   ctx.quadraticCurveTo(-33+width,21-width,8,wolf?25:37);
   ctx.fill();
  }
  ctx.restore();
 }
 ctx.restore();
}

/** The burst is reserved for successful damage, never a dodge or a miss. */
export function predatorImpact(ctx:Context,m:PredatorMotion,t:number){
 const hit=m.strike;
 if(!hit)return;
 const u=(t-hit.at)/.21;
 if(u<0||u>=1)return;
 ctx.save();
 ctx.globalAlpha*=.82*(1-u);
 for(let i=0;i<8;i++){
  const angle=hit.angle+i*tau/8+.2,r=9+24*u,large=i%2===0;
  ctx.fillStyle=large?cream:m.kind==='wolf'?ice:amber;
  spark(ctx,hit.x+Math.cos(angle)*r,hit.y-32+Math.sin(angle)*r,angle,(large?20:11)*(1-u),large?2.9:1.75);
 }
 ctx.restore();
}
