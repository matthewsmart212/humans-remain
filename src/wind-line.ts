import {placementPoint,type Placement} from './world-layout';
import type {World} from './survival-engine';
import {answerAge,LINE_SECONDS} from './wind-bell';
import {windTurn} from './wind-moment';
import {drawWindStone} from './wind-peaks';
import {windTimberFilter} from './yard-approach';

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
// Match the supports to the bench's weathered backboard. Snow collects
// on the horizontal members, leaving the running cable clear.
function timber(c:Brush,wood:HTMLImageElement|undefined,x:number,y:number,X:number,Y:number,size:number){
 const span=Math.hypot(X-x,Y-y);
 c.save();c.translate(x,y);c.rotate(Math.atan2(Y-y,X-x));
 c.fillStyle='#2a1a16';c.fillRect(-2,-size*.5-2,span+4,size+4);
 if(wood){
  c.save();c.filter=windTimberFilter;
  c.drawImage(wood,30,17,154,27,0,-size*.5,span,size);
  c.restore();
 }
 else beam(c,0,0,span,0,size,'#70422a');
 beam(c,0,-size*.39,span,-size*.39,1.5,'#efb9719e');
 if(Math.abs(Y-y)<size){
  c.translate(0,-size*.5);
  c.fillStyle='#a1b8cf';c.beginPath();c.moveTo(-2,1);
  c.quadraticCurveTo(span*.23,-11,span*.62,-4);
  c.quadraticCurveTo(span*.83,-6,span+1,0);c.fill();
  c.fillStyle='#f6f9ff';c.beginPath();c.moveTo(-1,-1);
  c.quadraticCurveTo(span*.2,-11,span*.64,-4);c.fill();
 }
 c.restore();
}
function wheel(c:Brush,x:number,y:number,r:number){
 for(const [s,col] of [[1,'#211411'],[.84,'#b2834b'],[.64,'#50301e'],[.26,'#f6c678']] as const)disc(c,x,y,s*r,col);
 if(r>8){
  c.lineWidth=r*.12;c.beginPath();c.arc(x,y,r*.73,2.96,4.94);
  c.strokeStyle='#ffe7a8';c.stroke();
  c.beginPath();c.arc(x,y,r*.73,.12,1.74);c.strokeStyle='#723920';c.stroke();
  disc(c,x,y,r*.13,'#442818');
 }
 disc(c,x-r*.45,y-r*.55,r*.1,'#ffdfa3');
}
function halo(c:Brush,x:number,y:number,r:number,opacity:number){
 c.save();c.translate(x,y);c.scale(r,r);c.globalAlpha*=opacity;
 const glow=c.createRadialGradient(0,0,0,0,0,1);
 glow.addColorStop(0,'#fff7c8');glow.addColorStop(.26,'#ffce64b8');
 glow.addColorStop(.55,'#ffa03165');glow.addColorStop(1,'#fb822800');
 c.fillStyle=glow;c.fillRect(-1,-1,2,2);c.restore();
}
function glint(c:Brush,x:number,y:number,r:number){
 if(r<1)return;
 beam(c,x-r,y,x+r,y,1.6,'#ffdc8d');
 beam(c,x,y-r*1.3,x,y+r*1.3,1.6,'#fff6d4');
 disc(c,x,y,r*.24,'#fffdeb');
}
function pennant(c:Brush,x:number,y:number,time:number){
 const fold=5*Math.sin(time*4.1),tip=7*Math.sin(time*4.1-1.9)+3*Math.sin(time*7.8);
 c.save();c.translate(x,y);
 c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(21,fold,45,8+tip);
 c.lineTo(32,13+tip);c.lineTo(42,23+tip);c.quadraticCurveTo(19,17+fold,0,15);
 c.closePath();c.fillStyle='#ac3827';c.fill();
 c.lineWidth=1.5;c.strokeStyle='#571d16';c.stroke();
 c.beginPath();c.moveTo(0,5);c.quadraticCurveTo(17,5+fold,34,11+tip);
 c.strokeStyle='#eca365';c.stroke();c.restore();
}
// The same quadratic is used for the wire and its travelling snatch block.
// Positions are in the bench's local frame, with the upper end on the scarp.
export function drawRescueLine(c:Brush,w:World,socket:Placement,kit?:HTMLImageElement,wood?:HTMLImageElement,bank?:HTMLImageElement){
 const {x,y,scale}=socket;
 const age=answerAge(w),q=w.progression?.windPass;
 const reduced=w.weather?.reducedMotion;
 c.save();c.translate(x,y);c.scale(scale,scale);
 c.lineCap='round';
 const a=106,b=-176,X=answerLamp.x+26,Y=answerLamp.y-1;
 const carrying=q?.answered&&!q.harness&&age>=3.61;
 const t=carrying&&!reduced?clamp((age-3.61)/(LINE_SECONDS-3.61)):1;
 const u=t*t*(3-2*t),v=1-u;
 // Both ends stay pinned as the sling loads the middle of the span.
 const midX=(a+X)*.5,midY=-226+64*u*v;
 // A-frame, bracing and retaining pins.
 timber(c,wood,149,-8,128,-184,17);timber(c,wood,133,-126,90,-174,10);
 timber(c,wood,78,-176,159,-176,14);
 for(let i=0;i<3;i++)beam(c,120,-162+i*5,139,-164+i*5,4,i===1?'#55351d':'#bc995b');
 wheel(c,131,-175,6);
 // Set the far end into a projecting shelf. Split the drift at the
 // upright so its foot disappears into the same snow as the ridge.
 if(bank)drawWindStone(c,bank,'drift',socket.y,X-64,Y+4,218,82);
 timber(c,wood,X+8,Y+61,X,Y-28,10);
 if(bank)drawWindStone(c,bank,'drift',socket.y,X-23,Y+42,73,28);
 timber(c,wood,X-33,Y-18,X+23,Y-22,9);
 for(const [width,offset,colour] of [[5,1,'#251917'],[2,-1,'#c39660'],[2,-13,'#34211b']] as const){
  c.strokeStyle=colour;c.lineWidth=width;c.beginPath();c.moveTo(a,b+offset);
  c.quadraticCurveTo(midX,midY+offset,X,Y+offset);c.stroke();
 }
 wheel(c,a,b,14);wheel(c,X,Y,9);
 pennant(c,X+8,Y-25,reduced?0:w.tick/60);
 const lx=X-26,ly=Y+1;
 beam(c,lx,Y-17,lx,ly,3,'#271a13');
 disc(c,lx,ly-7,10,'#43261b');
 c.fillStyle='#372317';c.fillRect(lx-10,ly-8,20,23);
 c.fillStyle='#975224';c.fillRect(lx-7,ly-7,14,17);
 beam(c,lx-9,ly-8,lx+9,ly-8,3,'#cc9053');
 beam(c,lx-10,ly+12,lx+10,ly+12,3,'#ad713a');
 const lit=q?.answered&&age>=answerLamp.at;
 if(lit){
  // Each answering note catches in the glass, then the lamp burns steadily.
  const beat=reduced?0:clamp(1-Math.min(Math.abs(age-2.97),Math.abs(age-3.71))/.34);
  const flash=beat*beat*(3-2*beat);
  halo(c,lx,ly,58+flash*86,.66+.29*flash);
  disc(c,lx,ly,6.8,'#fff2a1');
  glint(c,lx,ly,flash*27);
 }
 if(carrying&&kit){
  const dx=a*u+X*v,dy=b*u*u+2*midY*u*v+Y*v*v;
  // Keep the survivor readable when they step right under the delivered kit.
  if(t>.8){
   const [cx,cy]=placementPoint(socket,x+dx*scale,y+(dy+85)*scale);
   const d=Math.hypot(w.player.x-cx,w.player.y-60-cy);
   const f=clamp((120-d)/73);
   c.globalAlpha*=1-.76*f*f*(3-2*f)*clamp((t-.8)*5);
  }
  c.translate(dx,dy-7);
  wheel(c,0,0,10);
  const tail=Math.max(0,age-LINE_SECONDS);
  // The stop and the damped swing meet at the same angle and zero angular speed.
  if(!reduced&&tail<3)c.rotate(t<1?.27*Math.sin(t*Math.PI*1.5):
   -.27*Math.exp(-tail*3)*(Math.cos(tail*10)+.3*Math.sin(tail*10)));
  const size=1-v*.54;
  c.scale(size,size);
  beam(c,0,0,0,33,5,'#462717');beam(c,-1,3,-1,31,2,'#edbb6c');
  beam(c,0,29,-27,49,4,'#41231b');beam(c,0,29,27,49,4,'#41231b');
  const pulse=reduced?0:clamp(1-Math.abs(age-LINE_SECONDS-.08)/.46);
  halo(c,0,92,103+25*pulse,.72+.28*pulse);
  c.drawImage(kit,-64,29,128,134);
  glint(c,8,74,16*pulse);
  if(!reduced)glint(c,-24,59,10*clamp(1-Math.abs(tail-.48)/.29));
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
