import {drawWindCut} from './wind-range';
import {windRotorAngle,drawWindFootingEdges} from './wind-contacts';
import {windCrag,drawWindCrag} from './wind-peaks';
import {drawWindBed,drawWindFrost} from './wind-weathering';
import {windTimberFilter} from './yard-approach';
import {windCover,drawPipeBanks} from './wind-landscape';
import {drawTree} from './tree-chopping';
import {answerLamp,drawRescueLine} from './wind-line';
import {answerAge,windBellStrike} from './wind-bell';
import {drawActorGroundShadow} from './actor-ground-shadow';
import type {LightViewport,CampLight} from './lighting-model';
import type {World} from './survival-engine';
import {WIND_ROTOR,WIND_LAMP,WIND_HARNESS,WIND_VERGE} from './wind-art';
import {assetImageKey} from './world-assets';
import {placementPoint,placementArtPoint,type Placement,type WorldLayout} from './world-layout';

// Match the lamp mounts in normalized sprite coordinates, including editor transforms.
const mounts:Record<string,[number,number,number]>={
 'wind-post':[.095,.366,425], 'wind-pump':[.505,.35,435],
 'wind-bell':[.124,.545,485], 'wind-tent':[.277,.57,380], 'wind-tank':[.174,.475,335],
};
const posts=new WeakMap<WorldLayout,Placement[]>();
export function windLights(layout:WorldLayout,view:LightViewport,w?:World):CampLight[]{
 let lamps=posts.get(layout);
 if(!lamps){
  lamps=layout.items.filter(p=>p.id==='wind-bench'&&p.assetId==='wind-bench'||Object.hasOwn(mounts,p.assetId));
  posts.set(layout,lamps);
 }
 const out:CampLight[]=[];
 // Moonlight on the exposed summit, above the reachable terrace.
 if(view.y< -12910&&view.x< -2010&&view.x+view.width> -2960)
  out.push({x:-2470,y:-13404,radius:490,strength:.78});
 for(const p of lamps){
  if(p.assetId==='wind-bench'){
   // Enable the far pool once, then leave it steady so the two answering
   // flashes can animate on top without rebuilding the night mask.
   if(!w?.progression?.windPass?.answered||answerAge(w)<answerLamp.at)continue;
   const [x,y]=placementPoint(p,p.x+answerLamp.x*p.scale,p.y+answerLamp.y*p.scale);
   const radius=345*p.scale;
   if(x+radius>=view.x&&y+radius>=view.y&&x-radius<=view.x+view.width&&y-radius<=view.y+view.height)
    out.push({x,y,radius,strength:1});
   continue;
  }
  const [u,v,r]=mounts[p.assetId];
  const radius=r*p.scale;
  if(p.x+radius*2<view.x||p.y+radius<view.y||p.x-radius*2>view.x+view.width||p.y-radius*3>view.y+view.height)continue;
  const {x,y}=placementArtPoint(p,u,v);
  if(x+radius>=view.x&&y+radius>=view.y&&x-radius<=view.x+view.width&&y-radius<=view.y+view.height)
   out.push({x,y,radius,strength:.96});
 }
 return out;
}

type Box={x:number;y:number;width:number;height:number};
// Kit’s cup at the harness bench and its schoolmates on the cistern lip.
// Work inside the fixture’s transform so the rims stay seated under flips,
// rotations, depth fades and editor resizes. The origin is the base of the cup.
function enamelCup(ctx:CanvasRenderingContext2D,b:Box,u:number,v:number,size:number,full:boolean,reverse=false){
 ctx.save();
 ctx.translate(b.x+u*b.width,b.y+v*b.height);
 ctx.scale((reverse?-1:1)*size,size);
 function oval(x:number,y:number,rx:number,ry:number,paint:string){
  ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=paint;ctx.fill();
 }
 oval(2,1,13,3.5,'#261509a8');
 ctx.beginPath();ctx.ellipse(10,-9,5,5.5,0,0,Math.PI*2);
 ctx.strokeStyle='#461c0f';ctx.lineWidth=4;ctx.stroke();
 ctx.strokeStyle='#df6033';ctx.lineWidth=2;ctx.stroke();
 ctx.beginPath();ctx.moveTo(-10,-17);ctx.lineTo(-9,-2);
 ctx.quadraticCurveTo(0,3,9,-2);ctx.lineTo(10,-17);ctx.closePath();
 ctx.fillStyle='#992613';ctx.fill();ctx.strokeStyle='#35170f';ctx.lineWidth=1.6;ctx.stroke();
 oval(-2,-10,6,8,'#cf3b19');
 ctx.fillStyle='#ff9651';ctx.fillRect(-6,-13,2,8);
 oval(0,-17,11.5,4.7,'#4f2b1c');
 oval(0,-17,10.5,3.8,'#ffe2a8');
 oval(0,-17,8.6,2.4,full?'#57938c':'#5e3124');
 // Flecks of exposed metal below the rolled cream rim.
 ctx.fillStyle='#482019';ctx.fillRect(3,-14,3,3);ctx.fillRect(1,-12,2,1);
 ctx.fillStyle='#ffeab1';ctx.fillRect(-7,-20,4,1.5);
 if(full)ctx.fillRect(-3,-17,5,1.5);
 ctx.restore();
}
type FlagBrush=CanvasRenderingContext2D&{drawTexturedMesh?:(im:HTMLImageElement,mesh:{
 positions:{x:number;y:number}[];uv:{x:number;y:number}[];indices:number[]
})=>void};
// Pin the lantern, pole and rock pile. Only the fabric beyond the
// lashing can flex. Nearby pennants catch the same passing gust.
function drawPennant(ctx:FlagBrush,im:HTMLImageElement,b:Box,post:boolean,t:number){
 if(!ctx.drawTexturedMesh||!t){ctx.drawImage(im,b.x,b.y,b.width,b.height);return}
 const phase=t*4.5-b.x*.007+b.y*.003;
 const gust=.61+.31*Math.sin(t*1.67-b.x*.004)+.08*Math.cos(t*3.9);
 const positions=[],uv=[],indices=[];
 const xs=post?[0,.36,.55,.7,.85,1]:[0,.58,.7,.8,.9,1];
 const ys=post?[0,.20,.26,.55,1]:[0,.26,.42,.55,1];
 for(let j=0;j<ys.length;j++)for(let i=0;i<xs.length;i++){
  const u=xs[i],v=ys[j],loose=Math.max(0,(u-xs[1])/(1-xs[1]));
  const fabric=post?j===2||j===3:j<3;
  const flex=fabric?loose*gust:0;
  const wave=phase-5.1*loose;
  positions.push({x:b.x+b.width*(u+flex*.025*Math.cos(wave)),
   y:b.y+b.height*(v+flex*(.047*Math.sin(wave)+.017*Math.cos(1.83*wave)))});
  uv.push({x:u*(post?256:190),y:v*(post?335:163)});
  if(i&&j){
   const k=positions.length-1;
   const above=k-xs.length;
   indices.push(above-1,above,k,above-1,k,k-1);
  }
 }
 ctx.drawTexturedMesh(im,{positions,uv,indices});
}
// During a strike, separate the suspended bronze from the fixed timber and
// rope in the same texture. Idle and reduced-motion use a single draw.
function drawSchoolBell(ctx:CanvasRenderingContext2D,w:World,b:Box,im:HTMLImageElement){
 const at=windBellStrike(w),age=at===undefined?Infinity:(w.tick-at)/60;
 for(const u of [.17,.825])drawActorGroundShadow(ctx,b.x+b.width*u,b.y+b.height*.939,b.width*.155,b.height*.065);
 if(age<0||age>=2.5||w.weather?.reducedMotion){
  ctx.drawImage(im,b.x,b.y,b.width,b.height);
  return;
 }
 ctx.save();
 ctx.translate(b.x,b.y);ctx.scale(b.width/384,b.height/384);
 const slice=(x:number,y:number,width:number,height:number)=>ctx.drawImage(im,x,y,width,height,x,y,width,height);
 slice(0,0,384,135);slice(0,135,139,84);slice(0,219,384,165);
 slice(139,135,6,38);slice(236,135,148,72);slice(225,207,159,12);
 ctx.translate(190,135);
 ctx.rotate(.29*Math.sin(age*10.2)*Math.exp(-age*1.9));
 ctx.translate(-190,-135);
 slice(145,135,91,38);slice(139,173,97,34);slice(139,207,86,12);
 ctx.restore();
}
export function drawWindFixture(ctx:CanvasRenderingContext2D,w:World,p:Placement,b:Box,im:HTMLImageElement,
 imgs:Record<string,HTMLImageElement>,time:number){
 const id=p.assetId,post=id==='wind-post',pump=id==='wind-pump';
 if(w.weather?.reducedMotion)time=0;
 if(id==='wind-bell'){
  ctx.save();ctx.filter=windTimberFilter;
  drawSchoolBell(ctx,w,b,im);
  ctx.restore();
  drawWindFrost(ctx,p,b,imgs,time);
  drawWindFootingEdges(ctx,p,imgs);
  const age=answerAge(w),q=w.progression?.windPass;
  const frozen=!q?.answered&&!q?.harness;
  if(frozen||age<.68&&!w.weather?.reducedMotion){
   ctx.save();ctx.translate(b.x+.495*b.width,b.y+.535*b.height);ctx.scale(p.scale,p.scale);
   const t=frozen?0:age/.68;
   // Hold the ice to the lip until the first swing fractures it.
   if(t)ctx.translate(21*Math.sin(6*t)*(1-t),-11*Math.sin(Math.PI*t));
   ctx.globalAlpha*=1-t*t;
   for(let i=-3;i<4;i++){
    const x=i*12*(1+t*1.08),y=7-Math.abs(i)*1.7+t*t*(92+7*(i+3));
    const h=[9,21,14,29,10,6,17][i+3],tip=x+2*Math.sin(i*19);
    ctx.beginPath();ctx.moveTo(x-8,y-2);ctx.lineTo(x-4,y+5);ctx.lineTo(tip,y+h);
    ctx.lineTo(x+4,y+4);ctx.lineTo(x+8,y-3);ctx.lineTo(x-1,y-5);
    ctx.closePath();ctx.fillStyle='#5688a3c9';ctx.fill();
    ctx.beginPath();ctx.moveTo(x-7,y-1);ctx.lineTo(x-2,y+3);ctx.lineTo(tip,y+h);
    ctx.lineTo(x+1,y+1);ctx.lineTo(x+7,y-2);
    ctx.fillStyle='#bae2efde';ctx.fill();
    ctx.lineWidth=1.2;ctx.strokeStyle='#e6f9ff';ctx.stroke();
   }
   ctx.restore();
  }
  return;
 }
 if(id==='wind-steps'&&drawWindCut(ctx,p,imgs))return;
 if(id==='wind-steps'||id==='wind-slab'||id==='wind-pipe'){
  if(id==='wind-steps')ctx.drawImage(im,b.x,b.y,b.width,b.height);
  else drawWindBed(ctx,p,b,im);
  if(id==='wind-pipe'){
   drawWindFrost(ctx,p,b,imgs,time);
   drawPipeBanks(ctx,p,imgs);
  }
  return;
 }
 const mountain=windCrag(id);
 if(mountain||id==='wind-spruce'||id==='wind-fir'){
  const width=b.width;
  ctx.save();
  if(mountain){
   ctx.save();ctx.globalAlpha*=.48;
   drawActorGroundShadow(ctx,p.x,p.y-width*.062,width*.51,width*.105);
   ctx.restore();
  }
  ctx.globalAlpha*=windCover(p,b,w.player);
  if(mountain)drawWindCrag(ctx,im,p,b,time);
  else drawTree(ctx,im,w,p);
  ctx.restore();
  return;
 }
 const width=b.width*(pump ? .61 : post ? .48 : 1);
 const progress=w.progression?.windPass;
 if(id!=='wind-cairn')drawActorGroundShadow(ctx,p.x,p.y-width*.05,width*.62,width*.16);
 if(post||id==='wind-cairn')drawPennant(ctx,im,b,post,time);
 else{
  // Keep the grade on the painted surfaces. Snow, water, lamp and
  // rescue-line details above them have their own colours.
  const timber=pump||id==='wind-tank'||id==='wind-tent'||id==='wind-spring'||id==='wind-bench';
  if(timber){ctx.save();ctx.filter=windTimberFilter}
  ctx.drawImage(im,b.x,b.y,b.width,b.height);
  if(timber)ctx.restore();
 }
 drawWindFrost(ctx,p,b,imgs,time);
 if(id==='wind-satchel'){
  // A matching strip of the school scarf, knotted around the handle.
  ctx.save();ctx.translate(b.x,b.y);ctx.scale(b.width/192,b.height/192);
  ctx.beginPath();ctx.moveTo(115,10);ctx.lineTo(136,5);ctx.lineTo(145,27);
  ctx.lineTo(166,39);ctx.lineTo(180,73);ctx.lineTo(161,65);ctx.lineTo(153,78);
  ctx.lineTo(140,42);ctx.lineTo(119,32);ctx.closePath();
  ctx.fillStyle='#a7281a';ctx.fill();ctx.strokeStyle='#461711';ctx.lineWidth=4;ctx.stroke();
  ctx.fillStyle='#f45325';ctx.fillRect(120,11,14,9);
  ctx.strokeStyle='#f0bc7c';ctx.lineWidth=5;ctx.beginPath();
  ctx.moveTo(150,53);ctx.lineTo(168,46);ctx.moveTo(153,61);ctx.lineTo(171,54);ctx.stroke();
  ctx.restore();
 }
 if(id==='wind-bench'&&p.id===id)drawRescueLine(ctx,w,p,imgs[assetImageKey(WIND_HARNESS)],im,imgs[assetImageKey(WIND_VERGE)]);
 drawWindFootingEdges(ctx,p,imgs);
 if(id==='wind-bench'&&(progress?.answered||progress?.harness))enamelCup(ctx,b,.135,.57,b.width/186,!!progress?.tank);
 if(id==='wind-spring'){
  if(!progress?.cup)enamelCup(ctx,b,.20,.592,b.width/252,!!progress?.tank,true);
  enamelCup(ctx,b,.335,.639,b.width/239,!!progress?.tank);
 }
 ctx.save();
 if(pump){
  const wheel=imgs[assetImageKey(WIND_ROTOR)];
  if(wheel){
   // Front-on axle, with the blade circle foreshortened in the vertical plane.
   ctx.translate(b.x+b.width*.505,b.y+b.height*.35);
   ctx.scale(b.width/550,b.height/788*.93);
   if(progress?.pump)ctx.rotate(windRotorAngle(time));
   ctx.filter=windTimberFilter;
   ctx.drawImage(wheel,-267,-275,534,550);
  }
 }else if(post){
  const x=b.x+b.width*.095,y=b.y+b.height*.366;
  for(const [r,c] of [[.14,'#ffb44222'],[.072,'#ffc04b5c'],[.031,'#ffe492']] as const){
   ctx.beginPath();ctx.arc(x,y,r*b.width*(1+.055*Math.sin(time*6)),0,Math.PI*2);ctx.fillStyle=c;ctx.fill();
  }
 }else if(id==='wind-spring'&&progress?.tank){
  // Flow starts only when the upstream valve is open.
  ctx.translate(b.x+b.width*.488,b.y+b.height*.382);
  ctx.scale(b.width/239,b.height/189);
  ctx.lineCap='round';
  for(const [weight,color] of [[7,'#478e93cc'],[3,'#b7ecdddc']] as const){
   ctx.lineWidth=weight;ctx.strokeStyle=color;
   ctx.beginPath();ctx.moveTo(0,1);ctx.quadraticCurveTo(-3,8,-2,26);ctx.stroke();
  }
  // Short highlights travel with the water. The mist lifts and
  // disperses instead of appearing at full opacity on every loop.
  for(let i=0;i<3;i++){
   const drop=(time*2.1+i/3)%1;
   ctx.fillStyle='#ecfffd';ctx.fillRect(-2*drop-1,2+drop*20,1.8,4);
  }
  const drift=20+12*Math.sin(.95*time-p.x*.002+p.y*.0013);
  for(let i=0;i<6;i++){
   const f=(time*(.33+.065*Math.sin(3.7*i))+i/6)%1;
   const curl=9*Math.sin(4*f+i),sx=i*15-36+curl+f*f*drift,sy=32-f*(77+15*Math.cos(i));
   ctx.strokeStyle='rgba(241,251,255,'+(.32*Math.sin(Math.PI*f))+')';ctx.lineWidth=2.3+3*f;
   ctx.beginPath();ctx.moveTo(sx,sy);ctx.quadraticCurveTo(sx-9+curl,sy-8,sx+drift*f*.6,sy-13-15*f);ctx.stroke();
  }
  for(let i=0;i<3;i++){
   const t=(time*1.5+i/3)%1;
   ctx.strokeStyle='rgba(205,247,226,'+(.72*Math.sin(Math.PI*t))+')';ctx.lineWidth=1.5;
   ctx.beginPath();ctx.ellipse(-2,27,3+t*24,2+t*6,0,0,Math.PI*2);ctx.stroke();
  }
 }
 ctx.restore();
 if(!post&&mounts[id]){
  const [u,v]=mounts[id],x=b.x+b.width*u,y=b.y+b.height*v;
  const lamp=imgs[assetImageKey(WIND_LAMP)];
  const r=(pump?21:14)*p.scale;
  if(lamp){
   ctx.save();
   ctx.drawImage(lamp,x-r,y-r*1.12,r*2,r*2.24);
   if(pump&&progress?.pump||id==='wind-tank'&&progress?.tank){
    ctx.fillStyle='#ffca5066';
    ctx.beginPath();ctx.arc(x,y,r*(1+.32*Math.cos(time*3.32)),0,Math.PI*2);ctx.fill();
   }
   ctx.restore();
  }
 }
}
