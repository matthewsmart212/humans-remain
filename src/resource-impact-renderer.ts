import {drawRootVegetable,provisionImageKey} from './food-provisions-art';
import {facing,type World} from './survival-engine';
import {fieldToolContact} from './field-pose';
import {recentResourceImpact,type ResourceImpact} from './resource-impacts';

type Ctx=CanvasRenderingContext2D;
type Face=readonly number[];
const splinter=[-1,-.14,-.61,-.43,.72,-.23,1,.06,.45,.1,.61,.22,-.75,.31];
const grain=[-.92,-.15,-.6,-.39,.72,-.22,.95,.04,-.38,-.06];
const shard=[-.98,.12,-.63,-.57,.26,-.73,.92,-.09,.52,.57,-.62,.42];
const facet=[-.92,.04,-.6,-.54,.26,-.7,.81,-.18,.17,-.08,-.56,.21];
const spark=[-.98,0,.22,-.98,.83,-.58,1,0,.62,.84];
const palettes={
 wood:['#743c24','#de8844','#ffe2a0'],
 stone:['#483e37','#918674','#e6debe'],
 iron:['#443530','#ad6841','#f9c183'],
 soil:['#4a2b18','#88522e','#dca266'],
 leaf:['#474322','#80913e','#d3cb69'],
};

function face(ctx:Ctx,points:Face,color:string){
 ctx.beginPath();ctx.moveTo(points[0],points[1]);
 for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
 ctx.closePath();ctx.fillStyle=color;ctx.fill();
}

/** Long, tapered wood grain or a fractured face with a narrow shadow edge. */
function chips(ctx:Ctx,hit:ResourceImpact,t:number,seed:number){
 const material=hit.material;
 if(material==='repair')return;
 const soil=material==='potato'||material==='carrot',wood=material==='wood';
 const count=soil?4:hit.final?8:5,base=ctx.globalAlpha;
 for(let i=0;i<count;i++){
  const age=t-(i%3)*.009;
  const life=(soil?.31:.43)-(i%4)*.022;
  if(age<0||age>=life)continue;
  const phase=seed+i*2.4,sign=i%2?1:-1;
  const speed=sign*(55+52*Math.cos(phase)+(i%3)*18);
  const rise=(soil?130:104)+Math.sin(phase)*43;
  const x=speed*age*(soil?.71:1),y=-rise*age+(soil?340:435)*age*age;
  const leaf=soil&&i===1,long=leaf||wood;
  const colors=palettes[leaf?'leaf':soil?'soil':material],shape=long?splinter:shard;
  const size=(leaf?6:soil?3.1:wood?5.6:4)*(.80+.24*Math.sin(i*5+seed))*(hit.final?1.17:1);
  ctx.save();ctx.translate(x,y);ctx.rotate(phase+sign*age*(leaf?4:10));
  ctx.globalAlpha=base*Math.min(1,(life-age)*9);
  ctx.scale(size,size*(leaf?1.52:1));
  face(ctx,shape,colors[0]);
  ctx.translate(.06,-.13);ctx.scale(.92,.80);
  face(ctx,shape,colors[1]);face(ctx,long?grain:facet,colors[2]);
  ctx.restore();
 }
}

/** Warm steel or cool flint. A tiny hot core gives way to tapering,
 * gravity-bent flecks, with a wider, longer fan on the finishing blow. */
function sparks(ctx:Ctx,hit:ResourceImpact,t:number,seed:number){
 const cool=hit.material==='stone',base=ctx.globalAlpha;
 const light=cool?'#ecfaff':'#fff3ca',hot=cool?'#a1d6ef':'#ffc261';
 const flash=1-t/(hit.final?.15:.095);
 if(flash>0){
  const r=hit.final?28:19,glow=ctx.createRadialGradient(0,0,0,0,0,r);
  glow.addColorStop(0,light);glow.addColorStop(.26,hot+'bb');glow.addColorStop(1,hot+'00');
  ctx.globalAlpha=base*.88*flash;ctx.fillStyle=glow;ctx.fillRect(-r,-r,r*2,r*2);
 }
 const count=hit.final?10:hit.material==='repair'?6:4;
 for(let i=0;i<count;i++){
  const life=(hit.final?.36:.25)-.024*(i%4);
  if(t>=life)continue;
  const theta=seed+i*2.4,angle=theta+.26*Math.cos(theta*2);
  const speed=(hit.final?172:136)+46*Math.sin(i*17+seed);
  const vx=Math.cos(angle)*speed,vy=Math.sin(angle)*speed*.71-54;
  const x=vx*t,y=vy*t+260*t*t,fade=1-t/life;
  const length=1+fade*(hit.final?6:4);
  ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(vy+520*t,vx));
  ctx.globalAlpha=base*Math.min(1,fade*2);
  ctx.scale(length,.6+.8*fade);face(ctx,spark,hot);
  ctx.scale(.71,.61);face(ctx,spark,light);ctx.restore();
 }
}

/** Render once in world space, outside any mirrored scenery or pickup outline.
 * No wall clock or draw-time accumulation, even if a paused frame is replayed. */
export function drawResourceImpact(ctx:Ctx,w:World,imgs:Record<string,HTMLImageElement>){
 const hit=recentResourceImpact(w);if(!hit)return;
 const t=(w.tick-hit.tick)/60,seed=(hit.tick%37)*.67;
 ctx.save();
 const swing=hit.swing;
 if(hit.material==='repair'){
  const head=fieldToolContact(hit.direction);
  ctx.translate(hit.x+head.x,hit.y+head.y);
 }else if(swing){
  // The closest ground point can project right onto the survivor's head.
  // Start at the painted edge and bias at most 5 units into the material.
  const direction=facing(Math.cos(swing.angle),Math.sin(swing.angle));
  const head=fieldToolContact(direction,hit.material==='wood'?34:39);
  const x=swing.x+head.x,y=swing.y+head.y,dx=hit.x-x,dy=hit.y-y;
  const k=5/Math.max(5,Math.hypot(dx,dy));
  ctx.translate(x+dx*k,y+dy*k);
 }else ctx.translate(hit.x,hit.y);
 if(hit.material==='repair'||hit.material==='stone'||hit.material==='iron')sparks(ctx,hit,t,seed);
 chips(ctx,hit,t,seed);
 if((hit.material==='potato'||hit.material==='carrot')&&t<.38){
  const image=imgs[provisionImageKey(hit.material)];
  if(image){
   // The same hand-height destination and gentle toss as picked fruit.
   const u=t/.38;
   const x=(w.player.x-hit.x)*u,y=(w.player.y-hit.y-40)*u-Math.sin(u*Math.PI)*32;
   ctx.globalAlpha*=Math.min(1,(1-u)*3);
   drawRootVegetable(ctx,image,hit.material,x,y);
  }
 }
 ctx.restore();
}
