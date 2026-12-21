import {placementPoint,type Placement} from './world-layout';
import type {World} from './survival-engine';
import {answerAge,LINE_SECONDS} from './wind-bell';
import {windTurn} from './wind-moment';

export const answerLamp={x:545,y:-455,at:2.89};
type Brush=CanvasRenderingContext2D;
const tau=Math.PI*2;
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
function disc(c:Brush,x:number,y:number,r:number,color:string){
 c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,tau);c.fill();
}
function beam(c:Brush,x:number,y:number,X:number,Y:number,width:number,paint:string){
 c.strokeStyle=paint;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();
}
function timber(c:Brush,x:number,y:number,X:number,Y:number,size:number){
 beam(c,x,y,X,Y,size+4,'#2a1a16');
 beam(c,x,y,X,Y,size,'#70422a');
 beam(c,x-2,y-1,X-2,Y-1,size*.46,'#99613a');
 beam(c,x-4,y-2,X-4,Y-2,2,'#dfa25e');
}
function wheel(c:Brush,x:number,y:number,r:number){
 for(const [s,col] of [[1,'#211411'],[.84,'#b2834b'],[.64,'#50301e'],[.26,'#f6c678']] as const)disc(c,x,y,s*r,col);
}
// The same quadratic is used for the wire and its travelling snatch block.
// Positions are in the bench's local frame, with the upper end on the scarp.
export function drawRescueLine(c:Brush,w:World,socket:Placement,kit?:HTMLImageElement){
 const {x,y,scale}=socket;
 const age=answerAge(w),q=w.progression?.windPass;
 const reduced=w.weather?.reducedMotion;
 c.save();c.translate(x,y);c.scale(scale,scale);
 c.lineCap='round';
 const a=106,b=-176,X=answerLamp.x+26,Y=answerLamp.y-1;
 const midX=(a+X)*.5,midY=-226;
 // A-frame, bracing and retaining pins.
 timber(c,149,-8,128,-184,17);timber(c,133,-126,90,-174,10);
 timber(c,78,-176,159,-176,14);
 for(let i=0;i<3;i++)beam(c,120,-162+i*5,139,-164+i*5,4,i===1?'#55351d':'#bc995b');
 wheel(c,131,-175,6);
 timber(c,X+8,Y+61,X,Y-28,10);
 timber(c,X-33,Y-18,X+23,Y-22,9);
 for(const [width,offset,colour] of [[5,1,'#251917'],[2,-1,'#c39660'],[2,-13,'#34211b']] as const){
  c.strokeStyle=colour;c.lineWidth=width;c.beginPath();c.moveTo(a,b+offset);
  c.quadraticCurveTo(midX,midY+offset,X,Y+offset);c.stroke();
 }
 wheel(c,a,b,14);wheel(c,X,Y,9);
 // A little torn red pennant at the far socket.
 c.fillStyle='#a73022';c.beginPath();c.moveTo(X+8,Y-25);c.lineTo(X+52,Y-11);
 c.lineTo(X+38,Y-9);c.lineTo(X+43,Y+1);c.lineTo(X+8,Y-10);c.fill();
 const lx=X-26,ly=Y+1;
 beam(c,lx,Y-17,lx,ly,3,'#271a13');
 c.fillStyle='#372317';c.fillRect(lx-10,ly-11,20,26);
 c.fillStyle='#975224';c.fillRect(lx-6,ly-7,12,17);
 if(q?.answered&&age>=answerLamp.at){
  const glow=reduced?0:Math.max(0,1-Math.min(Math.abs(age-2.93),Math.abs(age-3.68))*2.1);
  for(const [r,colour] of [[55,'#ff9e3233'],[30,'#ffad2a6b'],[14,'#ffe08d'],[8,'#fffbe0']] as const)
   disc(c,lx,ly,r*(1+glow),colour);
 }
 if(q?.answered&&!q.harness&&kit&&age>=3.61){
  const t=reduced?1:clamp((age-3.61)/(LINE_SECONDS-3.61));
  const v=1-t*t*(3-2*t);
  const u=1-v,dx=a*u+X*v,dy=b*u*u+2*midY*u*v+Y*v*v;
  // Keep the survivor readable when they step right under the delivered kit.
  if(t===1){
   const [cx,cy]=placementPoint(socket,x+dx*scale,y+(dy+85)*scale);
   const d=Math.hypot(w.player.x-cx,w.player.y-60-cy);
   const f=clamp((120-d)/73);
   c.globalAlpha*=1-.76*f*f*(3-2*f);
  }
  c.translate(dx,dy-7);
  wheel(c,0,0,10);
  const tail=Math.max(0,age-LINE_SECONDS);
  if(!reduced&&tail<3)c.rotate(t<1?Math.sin(t*Math.PI*1.6)*.28:-.266*Math.exp(-tail*3)*Math.cos(tail*10));
  const size=1-v*.54;
  c.scale(size,size);
  beam(c,0,0,0,33,5,'#462717');beam(c,-1,3,-1,31,2,'#edbb6c');
  beam(c,0,29,-28,41,4,'#41231b');beam(c,0,29,28,41,4,'#41231b');
  const pulse=reduced?0:Math.sin(Math.min(6,age-LINE_SECONDS)*Math.PI);
  disc(c,0,92,74+pulse*4,'#ffad3644');disc(c,0,92,60,'#ffd78399');
  c.drawImage(kit,-64,29,128,134);
  for(let i=0;i<4;i++){
   const sx=i%2?52:-48,sy=44+i*31;
   const len=3+(1+pulse*(i%2?1:-1))*3;
   beam(c,sx-len,sy,sx+len,sy,2,'#fff1ad');beam(c,sx,sy-len*1.25,sx,sy+len*1.25,2,'#fff6d4');
  }
  wheel(c,0,29,6);
 }
 c.restore();
}

// Warm flecks peel off the buckle once, even if the player steps away.
export function drawBuckleFlash(c:Brush,w:World){
 const turn=windTurn(w);
 if(turn?.site!=='bench'||w.weather?.reducedMotion)return;
 const age=(w.tick-turn.at)/60;
 if(age<.42||age>2.25)return;
 c.save();c.translate(w.player.x,w.player.y-52);
 for(let i=0;i<19;i++){
  const a=tau*i/19,t=clamp((age-.42-i%4*.08)/1.58);
  const r=(1-(1-t)**3)*(55+i%5*11);
  c.globalAlpha=Math.sin(Math.PI*t);
  const x=Math.cos(a)*r,y=Math.sin(a)*r*.64-49*t;
  disc(c,x,y,6,'#ffae3b55');disc(c,x,y,2.4,'#ffe297');
 }
 c.restore();
}
