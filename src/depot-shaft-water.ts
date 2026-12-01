type Point={x:number;y:number};
type Drain={mouth:Point;impact:Point;width:number};

/** Surveyed at the dark lip and the painted impact pool, in source pixels.
 * These pins move with the art crop rather than an approximate channel line. */
export const DEPOT_SHAFT_DRAINS:readonly Drain[]=[
 {mouth:{x:312,y:682},impact:{x:317,y:731},width:5.8},
 {mouth:{x:550,y:566},impact:{x:553,y:611},width:5.4},
 {mouth:{x:745,y:460},impact:{x:748,y:512},width:5.0},
 {mouth:{x:911,y:376},impact:{x:914,y:423},width:5.4},
 {mouth:{x:1214,y:227},impact:{x:1217,y:270},width:4.8},
 {mouth:{x:1268,y:198},impact:{x:1270,y:246},width:4.1},
];
const fract=(value:number)=>value-Math.floor(value);

export function depotShaftJetPoint(drain:Drain,progress:number,seconds:number,seed:number):Point{
 const sway=Math.sin(progress*Math.PI)*(.75*Math.sin(seconds*4.2-progress*8+seed)+.4*Math.sin(seconds*8.1+progress*13));
 return{x:drain.mouth.x+(drain.impact.x-drain.mouth.x)*progress+sway,y:drain.mouth.y+(drain.impact.y-drain.mouth.y)*progress};
}
function ellipse(ctx:CanvasRenderingContext2D,x:number,y:number,rx:number,ry:number){
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
}
function jetPath(ctx:CanvasRenderingContext2D,drain:Drain,start:number,end:number,time:number,seed:number,segments=8){
 ctx.beginPath();
 for(let i=0;i<=segments;i++){
  const p=depotShaftJetPoint(drain,start+(end-start)*i/segments,time,seed);
  if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);
 }
}

/** A cohesive jet starts inside the painted pipe, breaks into faster strands,
 * then makes foam, outward rings and streaks carried down the drainage gutter. */
export function drawDepotShaftDrain(ctx:CanvasRenderingContext2D,drain:Drain,time:number,seed:number,reduced:boolean){
 const {impact,mouth,width}=drain;
 const clock=reduced?2.75:time;
 ctx.save();
 const alpha=ctx.globalAlpha;
 // A darker wet edge seats the new moving water in its existing painted stream.
 ctx.globalAlpha=alpha*.62;ctx.strokeStyle='#2c655b';ctx.lineWidth=width+1.7;
 jetPath(ctx,drain,0,.98,clock,seed);ctx.stroke();
 ctx.globalAlpha=alpha;ctx.strokeStyle='#8dbda5';ctx.lineWidth=width*.68;ctx.stroke();
 ctx.strokeStyle='#e2edd1';ctx.lineWidth=1.5;
 // Overlapping highlights accelerate through the lower half, creating a
 // connected flow with irregular torn edges instead of a single falling dash.
 for(let i=0;i<5;i++){
  const phase=fract(clock*1.85+i*.237+seed*.117);
  const start=phase*phase*.92,end=Math.min(1,start+.14+.07*Math.sin(i+seed));
  ctx.globalAlpha=alpha*(.34+.34*Math.sin(phase*Math.PI));
  jetPath(ctx,drain,start,end,clock,seed+i*.07,3);ctx.stroke();
 }
 // The mouth stays solidly connected while strands separate just above impact.
 ctx.strokeStyle='#d4e6c6';ctx.lineWidth=1.9;ctx.globalAlpha=alpha*.72;
 ctx.beginPath();ctx.moveTo(mouth.x-.9,mouth.y);ctx.lineTo(mouth.x-.4,mouth.y+7);ctx.stroke();
 ctx.fillStyle='#c4dfbc';
 for(let i=0;i<4;i++){
  const phase=fract(clock*2.2+i*.271+seed*.09);
  const t=.58+phase*.4,p=depotShaftJetPoint(drain,t,clock,seed);
  ctx.globalAlpha=alpha*.8*(1-phase);
  ellipse(ctx,p.x+Math.sin(i*2.7+clock*3)*2.4,p.y,1.0,2.6);ctx.fill();
 }
 // Wet pool and low, irregular spray. Everything stays inside the gutter;
 // no collision or decorative obstacle is added to the walkway.
 ctx.globalAlpha=alpha*.20;ctx.fillStyle='#ddedca';
 ellipse(ctx,impact.x,impact.y,8.5,2.8);ctx.fill();
 ctx.fillStyle='#d2e6c6';
 for(let i=0;i<5;i++){
  const phase=fract(clock*1.35+i*.219+seed*.13),side=i%2?1:-1;
  const x=impact.x+side*(1+phase*(6+i*.7));
  const y=impact.y-2-Math.sin(phase*Math.PI)*(5+i*.6)+phase*3;
  ctx.globalAlpha=alpha*.70*(1-phase);
  ellipse(ctx,x,y,.8+phase*.45,1.4-phase*.3);ctx.fill();
 }
 ctx.strokeStyle='#bfd7b0';ctx.lineWidth=1.05;
 for(let i=0;i<3;i++){
  const phase=fract(clock*.95+i/3+seed*.19);
  ctx.globalAlpha=alpha*.62*(1-phase);
  ellipse(ctx,impact.x-phase*2,impact.y+phase,4+phase*20,1.4+phase*6.2);ctx.stroke();
 }
 // Small foam commas peel away toward the outflow, connecting each splash
 // with the larger gutter current rather than leaving isolated animated dots.
 ctx.strokeStyle='#b4cfaa';ctx.lineWidth=1.4;
 for(let i=0;i<4;i++){
  const phase=fract(clock*.57+i*.25+seed*.17),x=impact.x-phase*72,y=impact.y+phase*36;
  ctx.globalAlpha=alpha*.52*(1-phase);
  ctx.beginPath();ctx.moveTo(x-3,y+1.5);ctx.lineTo(x+1.2,y-1);ctx.lineTo(x+5,y-1.9);ctx.stroke();
 }
 ctx.restore();
}

function clipChannel(ctx:CanvasRenderingContext2D,offset:number,left:number,right:number){
 ctx.beginPath();ctx.moveTo(left,offset-left*.5-12);ctx.lineTo(right,offset-right*.5-12);
 ctx.lineTo(right,offset-right*.5+12);ctx.lineTo(left,offset-left*.5+12);ctx.closePath();ctx.clip();
}

export function drawDepotShaftCurrent(ctx:CanvasRenderingContext2D,offset:number,left:number,right:number,time:number,seed:number,visibleLeft=left,visibleRight=right){
 ctx.save();clipChannel(ctx,offset,left,right);
 const span=right-left,alpha=ctx.globalAlpha;
 for(let i=0;i<23;i++){
  const phase=fract(i*.618033+time*.036+seed*.153),x=right-phase*span;
  if(x<visibleLeft-30||x>visibleRight+30)continue;
  const y=offset-x*.5+Math.sin(i*4.7)*7;
  const drift=Math.sin(time*2.6+i*3.7),length=12+(i%4)*5;
  ctx.globalAlpha=alpha*(.16+.15*(.5+.5*Math.sin(time*2+i)));
  ctx.strokeStyle=i%4===0?'#e7c77b':'#a5d4b8';ctx.lineWidth=i%3===0?1.8:1.25;
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-length*.45,y+length*.225+drift*1.8);ctx.lineTo(x-length,y+length*.5);ctx.stroke();
 }
 ctx.restore();
}
