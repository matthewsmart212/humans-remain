import {timeOf,type World} from './survival-engine';
import {placementBounds,type Placement} from './world-layout';

type Ctx=CanvasRenderingContext2D;
const turn=2*Math.PI;
function oval(ctx:Ctx,x:number,y:number,rx:number,ry:number,colour:string){
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,turn);ctx.fillStyle=colour;ctx.fill();
}

// Separate jointed fore- and hindwings. The dark margins and paired
// cream windows remain legible at the size of a flower in the garden.
type Wing=readonly (readonly [number,number])[];
const fore=[[0,-2],[5,-6.5],[10,-9.2],[13,-9],[14.2,-6.5],[13.6,-3.7],[12,-2.8],[12.2,-1.7],[9.8,.5],[3,3],[0,3]] as const;
const forePanel=[[.7,-1.5],[5.7,-5.5],[9.2,-7.1],[11,-6.4],[10,-2.2],[7.5,.1],[1,2.4]] as const;
const hind=[[0,.6],[8,-2],[10,2.6],[9.7,5],[8.4,5.4],[8.2,6.8],[6.7,7],[6,8.1],[3.3,7.2],[0,3]] as const;
const hindPanel=[[.6,1.8],[7,-.6],[8.4,2.6],[7.1,5.6],[5.1,6.3],[2.1,4.7]] as const;
const ink='#39231b';
function paintWing(ctx:Ctx,points:Wing,colour:string){
 ctx.beginPath();ctx.moveTo(points[0][0],points[0][1]);
 for(let i=1;i<points.length;i++)ctx.lineTo(points[i][0],points[i][1]);
 ctx.closePath();ctx.fillStyle=colour;ctx.fill();
}
function butterfly(ctx:Ctx,t:number,honey:boolean,wild=false){
 const phase=(t/(honey?11.7:9.8)+(honey?.48:0))%1;
 // Settle gently on a post, then breathe the wings while perched.
 const u=Math.min(1,phase*1.2),angle=u*turn-Math.sin(u*turn);
 const lift=Math.min(1,Math.sin(u*Math.PI)*3),flight=lift*lift*(3-2*lift),across=Math.sin(angle);
 const width=106+26*Math.sin(2*angle),depth=honey?99:-92;
 const x=(honey?444:211)+across*width;
 const y=(honey?248:438)+depth*(1-Math.cos(angle))+across*29;
 const dx=width*Math.cos(angle)+52*across*Math.cos(2*angle),dy=depth*across+29*Math.cos(angle);
 const beat=t*(honey?29:wild?25:27)+1.2*Math.sin(t*4);
 const height=flight*(29+13*Math.sin(2.1*t)+4*Math.sin(8*t)-1.3*Math.sin(beat));
 const bank=.14*flight*Math.sin(2*angle+1.1);
 const open=(.45+.17*Math.sin(t*3.4))*(1-flight)+.63*flight;
 const spread=open+.35*flight*Math.sin(beat),trailing=open+.31*flight*Math.sin(beat-.58);
 ctx.save();
 ctx.save();ctx.globalAlpha*=1-.36*flight;
 oval(ctx,x+height*.13,y,5+spread*5,2.3+flight,'#3017074d');
 ctx.restore();
 ctx.translate(x,y-height);
 ctx.rotate(Math.atan2(dx,-dy)+.21*Math.sin(t*3)*flight);
 const size=honey?.87:1;
 ctx.scale(size,size);
 for(let side=-1;side<=1;side+=2){
  const offset=side*bank;
  ctx.save();ctx.scale(side*(trailing-offset),1);ctx.rotate(.18*(trailing-.5));
  paintWing(ctx,hind,ink);paintWing(ctx,hindPanel,wild?'#469797':honey?'#e99137':'#d8ad65');
  oval(ctx,6,4.5,1.44,1.15,ink);oval(ctx,6.25,4.45,.61,.59,'#ffe4a2');
  ctx.restore();
  ctx.save();ctx.scale(side*(spread-offset),1);ctx.rotate(.32*(spread-.72));
  paintWing(ctx,fore,ink);paintWing(ctx,forePanel,wild?'#94dedc':honey?'#ffd76e':'#fff8ce');
  ctx.strokeStyle=wild?'#39666d':'#884928';ctx.lineWidth=.65;ctx.beginPath();
  ctx.moveTo(.7,1.2);ctx.lineTo(6.3,-2.2);ctx.lineTo(9.8,-6.9);
  ctx.moveTo(6.3,-2.2);ctx.lineTo(10,-2.4);ctx.stroke();
  oval(ctx,11.9,-6.6,.85,.88,'#ffefd1');oval(ctx,11.5,-4.35,.68,.63,'#ffefd1');
  ctx.restore();
 }
 ctx.strokeStyle=ink;ctx.lineWidth=.84;ctx.beginPath();
 ctx.moveTo(-2.5,-7);ctx.lineTo(0,-3.4);ctx.lineTo(2.5,-7);ctx.stroke();
 oval(ctx,0,.8,1.31,4.8,ink);oval(ctx,0,-3.2,1.6,1.6,ink);
 oval(ctx,-.34,-1,.53,1.9,wild?'#8cb6b0':'#dcb069');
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
