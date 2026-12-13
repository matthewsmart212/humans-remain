import {timeOf,type World} from './survival-engine';
import {placementBounds,type Placement} from './world-layout';

type Ctx=CanvasRenderingContext2D;
const turn=2*Math.PI;
function oval(ctx:Ctx,x:number,y:number,rx:number,ry:number,colour:string){
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,turn);ctx.fillStyle=colour;ctx.fill();
}

// Painted forewings and scalloped hindwings fold together around the body.
function butterfly(ctx:Ctx,t:number,honey:boolean,wild=false){
 const phase=(t/(honey?11.7:9.8)+(honey?.48:0))%1;
 // Pause on a corner post for the last part of each trip.
 const u=Math.min(1,phase*1.2),angle=u*turn-Math.sin(u*turn);
 const flight=Math.min(1,Math.sin(u*Math.PI)*3),across=Math.sin(angle);
 const width=106+26*Math.sin(2*angle),depth=honey?99:-92;
 const x=(honey?444:211)+across*width;
 const y=(honey?248:438)+depth*(1-Math.cos(angle))+across*29;
 const dx=width*Math.cos(angle)+52*across*Math.cos(2*angle),dy=depth*across+29*Math.cos(angle);
 const height=flight*(29+13*Math.sin(2.1*t)+4*Math.sin(8*t));
 const spread=.35+.36*flight+(.11+.18*flight)*Math.sin(t*(honey?30:26)+1.2*Math.sin(t*4));
 ctx.save();
 oval(ctx,x+height*.13,y,6+spread*5,3,'#3017074d');
 ctx.translate(x,y-height);
 ctx.rotate(Math.atan2(dx,-dy)+.23*Math.sin(t*3)*flight);
 const size=honey?.87:1;
 ctx.scale(size,size);
 for(let side=-1;side<=1;side+=2){
  ctx.save();ctx.scale(spread*side,1);ctx.translate(0,spread*2-2);
  ctx.beginPath();ctx.moveTo(0,-2);ctx.lineTo(7,-8);ctx.lineTo(12,-9);ctx.lineTo(14,-6);
  ctx.lineTo(12,0);ctx.lineTo(9,2);ctx.lineTo(9,6);ctx.lineTo(5,8);ctx.lineTo(0,4);
  ctx.closePath();ctx.fillStyle='#462c1b';ctx.fill();
  oval(ctx,5,3.6,3.3,3,wild?'#469797':honey?'#e99137':'#dcc17e');
  ctx.beginPath();ctx.moveTo(.6,-1);ctx.lineTo(8,-7);ctx.lineTo(11,-6);
  ctx.lineTo(10,-1);ctx.lineTo(2,3);ctx.closePath();ctx.fillStyle=wild?'#a4e6dc':honey?'#ffd76e':'#fff8ce';ctx.fill();
  oval(ctx,7,-2,1,1,'#694522');
  ctx.restore();
 }
 oval(ctx,0,0,1.45,5,'#371f15');
 ctx.restore();
}

const daylight=(w:World,night:number)=>Math.max(0,1-night*1.8-(w.weather?.rain??0)*2);

// A lone blue visits the wildflowers by the spawn path before the first repair.
export function drawMeadowButterfly(ctx:Ctx,w:World,night:number){
 const light=daylight(w,night);
 if(!light)return;
 ctx.save();ctx.globalAlpha*=light;
 ctx.translate(w.camp.hearth.x-463,w.camp.hearth.y-728);
 butterfly(ctx,timeOf(w)+2,false,true);
 ctx.restore();
}

export function drawGardenLife(ctx:Ctx,w:World,p:Placement,night:number){
 const light=daylight(w,night);
 if(!light)return;
 const b=placementBounds(p),t=timeOf(w);
 ctx.save();ctx.globalAlpha*=light;ctx.translate(b.x,b.y);ctx.scale(b.width/720,b.height/720);
 butterfly(ctx,t,false);butterfly(ctx,t,true);
 ctx.restore();
}

export function drawWellLife(ctx:Ctx,w:World,p:Placement,night:number){
 // On the 800 × 742 oak well, just 30px separate the hanging pail and the
 // near rim. Keep both the drop and the widening rings inside that gap.
 const b=placementBounds(p),t=timeOf(w);
 ctx.save();ctx.translate(b.x,b.y);ctx.scale(b.width/800,b.height/742);
 const light=ctx.globalAlpha*(1-.6*night);
 for(let i=0;i<3;i++){
  const a=2.6*t+i*2.1;
  ctx.globalAlpha=light*(.19+.18*Math.sin(a));
  oval(ctx,292+i*54+Math.cos(a)*7,i===1?555:540,9+4*Math.sin(a),1.3,'#a3dfef');
 }
 const age=t%3.25-.66;
 if(age<0){
  const fall=Math.max(0,1+age/.23);
  ctx.globalAlpha=light*(1+age/.66);
  oval(ctx,338,532+15*fall*fall,3.8,4+fall*2,'#89c8e0');
  oval(ctx,337,531+15*fall*fall,1.8,2.5,'#fffde1');
 }else{
  for(let i=0;i<2;i++){
   const u=(age-i*.25)/1.21;
   if(u<0||u>=1)continue;
   const r=3+50*u*(2-u);
   ctx.globalAlpha=light*(1-u)*(.84-.3*i);
   ctx.beginPath();ctx.ellipse(338,547,r,r*.22,0,0,turn);
   ctx.lineWidth=1.9;ctx.strokeStyle='#a9e3ef';ctx.stroke();
  }
 }
 ctx.restore();
}
