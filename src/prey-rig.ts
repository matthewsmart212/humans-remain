import type {Vec} from './survival-engine';
import {collapseTime,preyKind,preyStride,strideLength,type PreyMotion} from './prey-motion';
import {PREY_GAIT,PREY_ROW} from './prey-registration';

const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const pulse=(time:number,centre:number,width:number)=>Math.max(0,1-Math.abs(time-centre)/width);
const tau=Math.PI*2;

// The source sheets all face left before mirroring. Unit vectors follow
// travel on the ground plane, independently of the visible hop height.
const side=[0,Math.SQRT1_2,1,Math.SQRT1_2,0],fore=[1,Math.SQRT1_2,0,-Math.SQRT1_2,-1];
export function preyPose(m:PreyMotion,frame:number,t:number,scale:number){
 const kind=preyKind(m),bird=kind==='chicken',bunny=kind==='rabbit',deer=!bird&&!bunny;
 const row=PREY_ROW[m.direction],sx=side[row],sy=fore[row],flat=sx>0;
 const moving=frame<8,run=moving&&frame>=4,bound=moving&&(bunny||deer&&run);
 const phase=moving?preyStride(m)%1:0,angle=tau*phase;
 const dead=t-(m.deadAt??-Infinity),hit=t-(m.hitAt??-Infinity);
 const fall=collapseTime(kind),falling=dead<fall;
 const attack=dead===Infinity&&'kind' in m&&m.retaliation;
 const charge=attack&&attack.phase==='charge',warn=attack&&attack.phase==='warn';
 const clock=t+m.seed*.731;

 let x=0,y=0,footX=0,footY=0,extension=0,air=0,nod=0,lean=0;
 if(moving){
  const gait=PREY_GAIT[kind][row],height=gait.y,start=run?4:0;
  const mid=(height[start]+height[start+1]+height[start+2]+height[start+3])*.25;
  const reach=bound?(bunny?run?12:10:11):bird?run?5:3:2.8;
  // Pull the body through one continuous arc across the four silhouettes.
  // The planted feet stay on the floor even when the back compresses.
  const bob=bound?Math.cos(angle):Math.cos(angle*2);
  x=gait.x[frame];y=mid+reach*bob-height[frame];
  if(bound){
   const u=clamp((phase-.13)/.62);
   air=4*u*(1-u);
   const paintedLift=bunny?(frame===2?11:frame===5?4:frame===6?14:0):(frame===5?4:frame===6?12:0);
   footY=paintedLift-(bunny?run?22:16:18)*air;
  }else if(bird&&run){
   air=(1-bob)*.5;footY=(frame%2?3:0)-air*7;
  }
  // Move the supporting limb against travel during each contact exposure.
  const step=phase-Math.round(phase*4)/4;
  // During a bound the push and the landing span two exposures each.
  // Preserve that continuous contact across the frame wrap and let the
  // fore and hind limbs extend independently as the feet leave the floor.
  const track=bound?Math.sin(angle+.78)/tau:step*(.4+.6*Math.cos(step*tau*2)**2);
  const stance=track*strideLength(m)/scale*(1-air)*(bird?.68:bunny?.44:.79);
  footX=stance*sx;footY-=stance*sy*.34;
  if(bound&&flat){
   const slot=frame%4;
   const reach=slot===0?Math.abs(step)*.7:slot===1?Math.min(step,0):
    slot===2?-Math.max(step,0):-Math.min(step,0);
   extension=reach*sx*(deer?110:run?67:28);
  }
  nod=(bird?4:2.5)*Math.sin(angle*(bound?1:2)-.45);
  lean=charge?(flat?-.45:0):bound?-.052*Math.sin(angle):-.026*Math.sin(angle*2);
 }else if(frame<=9){
  const breath=Math.sin(clock*(bunny?5.3:bird?4.45:3.12));
  y=breath*(bird?2.5:bunny?2.8:1.75);
  nod=Math.sin((clock+.12)*(bunny?8:bird?4.45:3.12))*(bird?2.9:1.8);
  lean=bird?.034*Math.sin(clock*3):.024*Math.sin(clock*2);
  // Steering samples already timestamp the last successful step.
  // Let the chest and head come to rest in sequence after stopping.
  const stopped=t-(m.lastFacingSampleAt??-Infinity);
  if(stopped>=0&&stopped<.22){
   const u=stopped/.22,weight=Math.sin(u*tau)*(1-u);
   y+=weight*(deer?5:8);nod+=weight*4;lean-=sx*weight*.06;
  }
 }else if(frame<=11){
  // A deliberate scrape before the charge, a much smaller bite when grazing.
  nod=warn?Math.sin((t-attack.since)*29)*2.5:Math.sin(clock*(bunny?24:bird?17:9))*(bunny?2:2.8);
  if(warn){x=5*sx;footX=6*sx*Math.sin((t-attack.since)*37)}
  if(bird&&flat)x=frame===11?-9:-6;
 }else if(frame<=13){
  const recoil=Math.sin(Math.PI*clamp((falling?dead:hit)/.21));
  x=sx*recoil*(deer?8:10);y=-recoil*(deer?4:7);
  lean=.13*recoil;
 }else if(frame===14){
  // Residual upward momentum, then gravity. The body settles on frame 15.
  const u=clamp((dead/fall-.5)*2);
  y=footY=-(1-u*u)*(deer?14:11);
 }else if(dead<fall+.14){
  y=3.8*Math.sin((dead-fall)*Math.PI/.14);
 }

 const twitch=clock%2.1,beat=pulse(twitch,.27,.12)-.55*pulse(twitch,.48,.115);
 const flick=moving?Math.sin(angle-.85):beat;
 const ears=bunny?(moving?7:14)*flick:deer?3.5*flick:0;
 const wing=bird?(moving?Math.sin(angle*2+.25)*(run?9:4):6*beat):0;
 const tail=moving?Math.sin(angle*(bird?2:1)-1.15)*5:beat*(bunny?4:6);
 return {frame,kind,moving,bird,bunny,deer,row,flat,charge,warn,x,y,footX,footY,extension,air,nod,lean,ears,wing,tail};
}
export type PreyPose=ReturnType<typeof preyPose>;

type Mesh={positions:Vec[];uv:Vec[];indices:number[]};
const grid=10,indices:number[]=[];
for(let i=0;i<grid;i++)for(let j=0;j<grid;j++){
 const n=i*(grid+1)+j;
 indices.push(n,n+1,n+grid+1,n+1,n+grid+2,n+grid+1);
}
const cache=new WeakMap<PreyMotion,Mesh>();

/** A single native draw. The vertices and UVs are reused by this actor.
 * Positions are cell-local, before the renderer applies scale and mirror. */
export function preyMesh(m:PreyMotion,p:PreyPose,cell:number):Mesh{
 let mesh=cache.get(m);
 if(!mesh){
  const points=()=>Array.from({length:(grid+1)**2},()=>({x:0,y:0}));
  mesh={positions:points(),uv:points(),indices};cache.set(m,mesh);
 }
 const {frame,flat,bird,bunny,deer}=p,sourceX=frame%4*cell,sourceY=Math.floor(frame/4)*cell;
 const hingeX=flat?.42:.5,hingeY=bird?.56:bunny?.52:.55;
 const s=Math.sin(p.lean),c=Math.cos(p.lean)-1;
 for(let i=0;i<=grid;i++){
  const v=i/grid,ankle=clamp((v-(deer?.62:.69))/(deer?.26:.17));
  for(let j=0;j<=grid;j++){
   const u=j/grid,n=i*(grid+1)+j,uv=mesh.uv[n],pos=mesh.positions[n];
   uv.x=sourceX+.5+u*(cell-1);uv.y=sourceY+.5+v*(cell-1);
   let dx=p.x+(p.footX+p.extension*Math.max(-1,Math.min(1,(u-.5)*5)))*ankle,dy=p.y*(1-ankle)+p.footY*ankle;
   if(frame<=13){
    const head=clamp(((p.charge?.735:.7)-v)*(p.charge?3.6:4))*(flat?clamp((.65-u)*5):1);
    const hx=Math.max(-.25,u-hingeX)*cell,hy=(v-hingeY)*cell;
    dx+=(hx*c-hy*s)*head;
    dy+=((hx*s+hy*c)*(flat?1:.16)+p.nod+(p.charge&&!flat?(p.row===0?15:-3):0))*head;
    if(bird){
     const spread=flat?pulse(u,.65,.21):pulse(Math.abs(u-.5),.25,.16);
     dy-=spread*pulse(v,.54,.25)*p.wing;
     dx+=clamp((.38-v)*6)*head*p.wing*.46;
    }else if(bunny){
     // The two ears have separate roots. The nearer ear trails the head.
     const tip=clamp((.46-v)*3.2);
     dx+=tip*p.ears*(u<.49?-.66:1);
     dy+=tip*Math.abs(p.ears)*(u<.49?.15:.36);
    }else if(p.kind==='doe'){
     dy+=head*clamp((.36-v)*6)*p.ears*(u<.43?-1:1);
    }
    const tail=flat?clamp((u-.64)*7)*pulse(v,bird?.43:.51,.28)
     :p.row===4?pulse(u,.5,.19)*pulse(v,.7,.18):0;
    dy+=tail*p.tail;
   }
   pos.x=u*cell+dx;pos.y=v*cell+dy;
  }
 }
 return mesh;
}
