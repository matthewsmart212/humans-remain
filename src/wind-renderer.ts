import {drawWindCut} from './wind-range';
import {windRotorAngle} from './wind-contacts';
import {windCrag} from './wind-peaks';
import {windCover,drawPipeBanks} from './wind-landscape';
import {drawTree} from './tree-chopping';
import {answerLamp,drawRescueLine} from './wind-line';
import {answerAge,windBellStrike} from './wind-bell';
import {drawActorGroundShadow} from './actor-ground-shadow';
import type {LightViewport,CampLight} from './lighting-model';
import type {World} from './survival-engine';
import {WIND_ROTOR,WIND_LAMP,WIND_HARNESS} from './wind-art';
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
 if(id==='wind-bell'){
  drawSchoolBell(ctx,w,b,im);
  const age=answerAge(w),q=w.progression?.windPass;
  const frozen=!q?.answered&&!q?.harness;
  if(frozen||age<.68&&!w.weather?.reducedMotion){
   ctx.save();ctx.translate(b.x+.495*b.width,b.y+.535*b.height);ctx.scale(p.scale,p.scale);
   const t=frozen?0:age/.68;
   ctx.globalAlpha*=1-t;
   for(let i=-3;i<4;i++){
    const x=i*12*(1+t*.62),y=10-Math.abs(i)*1.5+t*t*(45+7*(i+3));
    ctx.beginPath();ctx.moveTo(x-9,y-4);ctx.lineTo(x-6,y+4);ctx.lineTo(x-1,y+16+11*Math.cos(3*i));ctx.lineTo(x+8,y-7);
    ctx.closePath();ctx.fillStyle='#9bdbf0cc';ctx.fill();
    ctx.lineWidth=1.8;ctx.strokeStyle='#e6f9ff';ctx.stroke();
   }
   ctx.restore();
  }
  return;
 }
 if(id==='wind-steps'&&drawWindCut(ctx,p,imgs))return;
 if(id==='wind-steps'||id==='wind-slab'||id==='wind-pipe'){
  ctx.drawImage(im,b.x,b.y,b.width,b.height);
  if(id==='wind-pipe')drawPipeBanks(ctx,p,imgs);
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
  if(mountain)ctx.drawImage(im,b.x,b.y,b.width,b.height);
  else drawTree(ctx,im,w,p);
  ctx.restore();
  return;
 }
 const width=b.width*(pump ? .61 : post ? .48 : 1);
 const progress=w.progression?.windPass;
 drawActorGroundShadow(ctx,p.x,p.y-width*.05,width*.62,width*.16);
 ctx.drawImage(im,b.x,b.y,b.width,b.height);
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
 if(id==='wind-bench'&&p.id===id)drawRescueLine(ctx,w,p,imgs[assetImageKey(WIND_HARNESS)]);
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
  for(let i=0;i<6;i++){
   const f=(time*.37+i/6)%1;
   ctx.strokeStyle='rgba(241,251,255,'+(.55*(1-f))+')';ctx.lineWidth=3.6;
   const sx=i*15-36+Math.sin(f*5+i)*6,sy=32-100*f;
   ctx.beginPath();ctx.moveTo(sx,sy);ctx.quadraticCurveTo(sx-13,sy-11,sx+3,sy-26);ctx.stroke();
  }
  for(let i=0;i<3;i++){
   const t=(time*1.5+i/3)%1;
   ctx.strokeStyle='rgba(205,247,226,'+(.88*(1-t))+')';ctx.lineWidth=1.5;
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
