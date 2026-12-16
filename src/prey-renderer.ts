import {drawActorGroundShadow} from './actor-ground-shadow';
import {collapseTime,type PreyMotion} from './prey-motion';
import {preyMesh,preyPose,type PreyPose} from './prey-rig';
import type {Animal} from './survival-engine';
import type {DeerMotion} from './camp-deer';

type Context=CanvasRenderingContext2D&{drawTexturedMesh?:(image:HTMLImageElement,mesh:ReturnType<typeof preyMesh>)=>void};
const tau=Math.PI*2;

function dust(ctx:Context,x:number,y:number,dx:number,dy:number,u:number,size:number,wet:boolean){
 if(u<0||u>=1)return;
 ctx.save();
 for(let i=-1;i<=1;i++){
  const drift=(i===0?20:12)*u*size,spread=i*(3+9*u)*size;
  const r=(i===0?4:2.6)*size*(.6+u);
  ctx.globalAlpha=(1-u)*(wet?.27:.45);ctx.fillStyle=wet?'#95b7a6':i===0?'#cea66d':'#f2d292';
  ctx.beginPath();
  ctx.ellipse(x-dx*drift-dy*spread,y-dy*drift+dx*spread-Math.sin(u*Math.PI)*5*size,r,r*.64,0,0,tau);
  ctx.fill();
 }
 ctx.restore();
}

/** A tapered highlight. The Skia canvas subset does not rotate ellipses. */
function streak(ctx:Context,x:number,y:number,dx:number,dy:number,length:number,width:number){
 ctx.beginPath();ctx.moveTo(x,y);
 ctx.lineTo(x-dx*length*.24-dy*width,y-dy*length*.24+dx*width);
 ctx.lineTo(x-dx*length,y-dy*length);
 ctx.lineTo(x-dx*length*.24+dy*width,y-dy*length*.24-dx*width);
 ctx.closePath();ctx.fill();
}

function startledFeathers(ctx:Context,a:Animal,m:PreyMotion,t:number){
 const u=(t-(m.hitAt??-Infinity))/.21;
 if(u<0||u>=1)return;
 ctx.save();ctx.globalAlpha=1-u*u;
 for(const side of [-1,1]){
  const x=a.x+side*(11+19*u),y=a.y-24-16*Math.sin(u*2.4)+side*5;
  const turn=side*(.62+u*2.45),dx=Math.cos(turn),dy=Math.sin(turn);
  ctx.fillStyle='#8d4928';streak(ctx,x,y,dx,dy,10,2.8);
  ctx.fillStyle='#ffdfae';streak(ctx,x,y-.6,dx,dy,8,1.8);
 }
 ctx.restore();
}

function chargeWake(ctx:Context,a:Animal,m:DeerMotion,t:number,wet:boolean){
 const attack=m.retaliation;if(!attack)return;
 const dx=Math.cos(attack.angle),dy=Math.sin(attack.angle),elapsed=t-attack.since;
 if(attack.phase==='warn'){
  dust(ctx,a.x+dx*14,a.y+dy*7,dx,dy,(elapsed-.255)/.28,1.2,wet);
  return;
 }
 ctx.save();
 for(let i=0;i<4;i++){
  const side=(i%2?-1:1)*(18+3*i),flicker=.5+.5*Math.sin(elapsed*32+i*4);
  const x=a.x-dy*side-dx*i*7,y=a.y-52+dx*side-dy*i*7;
  ctx.globalAlpha=.32+.43*flicker;ctx.fillStyle=i<2?'#fff1c2':'#eeb569';
  streak(ctx,x,y,dx,dy,(55+26*flicker)*(1-Math.max(0,dy)*.32),i<2?1.9:1.2);
 }
 ctx.restore();
}

// The antlers change orientation as the stag dips between the two poses.
// Coordinates mark the outside tine of each view in the 224px sheet.
const tine=[[54,95],[54,81],[51,58],[64,73],[95,61]];
const loweredTine=[[66,108],[52,92],[53,93],[65,99],[177,109]];
function stagGlint(ctx:Context,m:DeerMotion,p:PreyPose,t:number){
 if(!m.retaliation||p.frame<10||p.frame>11)return;
 const u=(t-m.retaliation.since-.255)/.295;
 if(u<0||u>1)return;
 const at=(p.frame===10?tine:loweredTine)[p.row],x=at[0]+p.x,y=at[1]+p.nod;
 const glow=Math.sin(u*Math.PI);
 ctx.save();ctx.globalAlpha=glow*.24;ctx.fillStyle='#ffb448';
 ctx.beginPath();ctx.ellipse(x,y,12,12,0,0,tau);ctx.fill();
 ctx.globalAlpha=glow;ctx.fillStyle='#fff4ce';
 for(let i=0;i<4;i++){
  const angle=.23+i*Math.PI*.5;
  streak(ctx,x,y,Math.cos(angle),Math.sin(angle),(i%2?17:11)*glow,2.65);
 }
 ctx.restore();
}

function contact(ctx:Context,strike:NonNullable<DeerMotion['strike']>,t:number){
 const u=(t-strike.at)/.215;
 if(u<0||u>=1)return;
 ctx.save();ctx.globalAlpha=1-u;
 for(let i=0;i<8;i++){
  const angle=strike.angle+i*tau/8,dx=Math.cos(angle),dy=Math.sin(angle);
  const length=i%2?12:20,radius=length+u*28;
  ctx.fillStyle=i%2?'#ffb354':'#fff4ca';
  streak(ctx,strike.x+radius*dx,strike.y-35+radius*dy,dx,dy,length*(1-u),3.25*(1-u));
 }
 ctx.restore();
}

export function drawPrey(ctx:Context,image:HTMLImageElement,a:Animal,m:PreyMotion,t:number,
 frame:number,cell:number,anchor:readonly number[],scale:number,mirror:boolean,
 reduced:boolean,wet:boolean){
 const p=preyPose(m,frame,t,scale),age=t-(m.deadAt??-Infinity);
 const alpha=a.hp>0?1:Math.max(0,Math.min(1,(2-age)/.6));
 const ground=age-collapseTime(p.kind);
 const radius=p.deer?(p.flat?32:24):p.bird?15:16;
 const air=reduced?0:p.air;
 ctx.save();ctx.globalAlpha=alpha*(1-air*.41);
 drawActorGroundShadow(ctx,a.x,a.y+1,radius*(1-air*.19)*(ground>=0?1.28:1),p.deer?8:5);
 ctx.globalAlpha=alpha;
 if(!reduced){
  const print=m.footfall;
  if(print&&a.hp>0)dust(ctx,print.x,print.y,print.dx,print.dy,(t-print.at)/(p.bird?.13:p.deer?.24:.19),p.bird?.66:p.deer?1.3:.82,wet);
  if(ground>=0&&ground<.3){
   for(const side of [-1,1])dust(ctx,a.x+side*radius*.61,a.y,-side,0,ground/.3,p.deer?1.5:.76,wet);
  }
  if(p.bird)startledFeathers(ctx,a,m,t);
  if(a.deer&&a.hp>0)chargeWake(ctx,a,a.deer,t,wet);
 }
 ctx.save();ctx.translate(a.x,a.y);ctx.scale(mirror?-scale:scale,scale);ctx.translate(-anchor[0],-anchor[1]);
 if(ctx.drawTexturedMesh&&!reduced&&(frame!==15||ground<.14)){
  ctx.drawTexturedMesh(image,preyMesh(m,p,cell));
 }else{
  ctx.drawImage(image,frame%4*cell,Math.floor(frame/4)*cell,cell,cell,frame<12?p.x:0,0,cell,cell);
 }
 if(!reduced&&p.warn&&a.deer&&a.hp>0)stagGlint(ctx,a.deer,p,t);
 ctx.restore();
 if(!reduced&&a.deer?.strike)contact(ctx,a.deer.strike,t);
 ctx.restore();
}
