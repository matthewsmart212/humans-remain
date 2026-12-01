import {DEPOT_POINTS,DEPOT_RECEIVER_BERTHS,DEPOT_SHOP_ART_BOUNDS,DEPOT_SHOP_FLOOR,depotLength} from './depot-layout';
import type {World} from './survival-engine';

type Point={x:number;y:number};
const metal='#292e2a',brass='#b48a51',ivory='#e6d8b8',enamel='#315e56';
function path(ctx:CanvasRenderingContext2D,points:readonly Point[]){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath()}
function segment(ctx:CanvasRenderingContext2D,a:Point,b:Point,color:string,width:number){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke()}
function rivet(ctx:CanvasRenderingContext2D,x:number,y:number,r=2){
 ctx.fillStyle='#171e1a';ctx.beginPath();ctx.arc(x,y+1,r+.5,0,Math.PI*2);ctx.fill();
 ctx.fillStyle=brass;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
 segment(ctx,{x:x-r*.45,y:y-r*.15},{x:x+r*.45,y:y-r*.15},'#e6bb78',.7);
}
/** A repair gear and three inward-facing jaws: the hall's restoration seal. */
function restorationSeal(ctx:CanvasRenderingContext2D,x:number,y:number,r:number){
 ctx.save();ctx.translate(x,y);
 ctx.strokeStyle=brass;ctx.lineWidth=r*.13;ctx.beginPath();ctx.arc(0,0,r*.91,0,Math.PI*2);ctx.stroke();
 for(let i=0;i<12;i++){
  const a=i*Math.PI/6;segment(ctx,{x:Math.cos(a)*r*.91,y:Math.sin(a)*r*.91},{x:Math.cos(a)*r*1.1,y:Math.sin(a)*r*1.1},brass,r*.13);
 }
 ctx.strokeStyle=ivory;ctx.lineWidth=r*.14;
 for(let i=0;i<3;i++){
  ctx.save();ctx.rotate(i*Math.PI*2/3);ctx.beginPath();ctx.moveTo(-r*.28,-r*.57);ctx.lineTo(0,-r*.57);ctx.lineTo(0,-r*.26);ctx.stroke();ctx.restore();
 }
 ctx.fillStyle='#e6b86a';ctx.beginPath();ctx.arc(0,0,r*.16,0,Math.PI*2);ctx.fill();ctx.restore();
}
// Single-path engraved lettering stays identical in Canvas and native Skia,
// including offline first launch before a font file has loaded.
const letterShapes:Record<string,string>={
 A:'0,7 0,2 2.5,0 5,2 5,7|0,4.2 5,4.2',B:'0,7 0,0 4,0 5,1 5,2.6 4,3.5 0,3.5|4,3.5 5,4.5 5,6 4,7 0,7',
 C:'5,0 1,0 0,1 0,6 1,7 5,7',D:'0,7 0,0 3.5,0 5,1.5 5,5.5 3.5,7 0,7',E:'5,0 0,0 0,7 5,7|0,3.5 4,3.5',F:'5,0 0,0 0,7|0,3.5 4,3.5',
 G:'5,1 4,0 1,0 0,1 0,6 1,7 5,7 5,4 2.8,4',H:'0,0 0,7|5,0 5,7|0,3.5 5,3.5',I:'.5,0 4.5,0|2.5,0 2.5,7|.5,7 4.5,7',J:'0,5 0,6 1,7 4,7 5,6 5,0',
 K:'0,0 0,7|5,0 0,3.5 5,7',L:'0,0 0,7 5,7',M:'0,7 0,0 2.5,3 5,0 5,7',N:'0,7 0,0 5,7 5,0',O:'1,0 4,0 5,1 5,6 4,7 1,7 0,6 0,1 1,0',
 P:'0,7 0,0 4,0 5,1 5,3 4,4 0,4',Q:'1,0 4,0 5,1 5,6 4,7 1,7 0,6 0,1 1,0|3,5 5.6,7.5',R:'0,7 0,0 4,0 5,1 5,3 4,4 0,4|2.5,4 5,7',
 S:'5,0 1,0 0,1 0,2.5 1,3.5 4,3.5 5,4.5 5,6 4,7 0,7',T:'0,0 5,0|2.5,0 2.5,7',U:'0,0 0,6 1,7 4,7 5,6 5,0',V:'0,0 2.5,7 5,0',W:'0,0 1,7 2.5,4 4,7 5,0',X:'0,0 5,7|5,0 0,7',Y:'0,0 2.5,3.5 5,0|2.5,3.5 2.5,7',Z:'0,0 5,0 0,7 5,7',
 '0':'1,0 4,0 5,1 5,6 4,7 1,7 0,6 0,1 1,0|1,6 4,1','1':'1,1 2.5,0 2.5,7|.5,7 4.5,7','2':'0,1 1,0 4,0 5,1 5,2 0,7 5,7','3':'0,0 5,0 5,7 0,7|2,3.5 5,3.5',
 '4':'0,0 0,4 5,4|4,0 4,7','5':'5,0 0,0 0,3.5 4,3.5 5,4.5 5,6 4,7 0,7','6':'5,0 1,0 0,1 0,6 1,7 4,7 5,6 5,4 4,3 0,3','7':'0,0 5,0 1,7','8':'1,0 4,0 5,1 5,6 4,7 1,7 0,6 0,1 1,0|0,3.5 5,3.5','9':'5,4 1,4 0,3 0,1 1,0 4,0 5,1 5,6 4,7 0,7',
 '/':'0,7 5,0','-':'0,3.5 5,3.5',
};
const lettering=new Map(Object.entries(letterShapes).map(([letter,shape])=>[letter,shape.split('|').map(stroke=>stroke.split(' ').map(point=>point.split(',').map(Number)))]));
function fittedText(ctx:CanvasRenderingContext2D,text:string,x:number,y:number,size:number,width:number){
 const unit=size/7,nominal=(text.length*6.8-1.8)*unit,stretch=Math.min(1,width/Math.max(1,nominal));
 ctx.save();ctx.translate(x-nominal*stretch/2,y-size);ctx.scale(unit*stretch,unit);
 ctx.strokeStyle=ctx.fillStyle;ctx.lineWidth=.64;ctx.beginPath();
 [...text].forEach((letter,i)=>{for(const stroke of lettering.get(letter)??[]){stroke.forEach(([a,b],j)=>j?ctx.lineTo(a+i*6.8,b):ctx.moveTo(a+i*6.8,b))}});
 ctx.stroke();ctx.restore();
}
function nameplate(ctx:CanvasRenderingContext2D,width:number,height:number){
 path(ctx,[{x:9,y:0},{x:width-9,y:0},{x:width,y:9},{x:width,y:height-9},{x:width-9,y:height},{x:9,y:height},{x:0,y:height-9},{x:0,y:9}]);
 const paint=ctx.createLinearGradient(0,0,0,height);paint.addColorStop(0,'#527367');paint.addColorStop(.22,enamel);paint.addColorStop(1,'#213d37');
 ctx.fillStyle=paint;ctx.fill();ctx.strokeStyle='#382f23';ctx.lineWidth=7;ctx.stroke();ctx.strokeStyle=brass;ctx.lineWidth=2;ctx.stroke();
 segment(ctx,{x:12,y:6},{x:width-12,y:6},'#d9b57b8c',1);
 for(const [x,y] of [[8,10],[width-8,10],[8,height-10],[width-8,height-10]])rivet(ctx,x,y,2.2);
 // A few rubbed enamel edges belong to this plate, rather than a uniform clean frame.
 for(const [x,y,l] of [[24,3,14],[width*.64,3,10],[width-26,height-3,9],[8,height*.51,3]])segment(ctx,{x,y},{x:x+l,y},'#dbc49170',1);
}
/** Coordinates match the existing roof canvas, before its surveyed transform. */
export function drawRestorationRoofCrest(ctx:CanvasRenderingContext2D){
 ctx.save();ctx.translate(484,685);ctx.transform(1,.005,0,.9,0,0);
 ctx.fillStyle='#252c26';ctx.beginPath();ctx.arc(0,0,34,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#8d6b43';ctx.lineWidth=3;ctx.stroke();restorationSeal(ctx,0,0,23);
 for(const x of [-53,53]){segment(ctx,{x,y:-4},{x:x<0?-33:33,y:-4},'#705239',6);rivet(ctx,x,-4,3)}ctx.restore();
}
/** The lintel carries a legible crafted sign at ordinary walking zoom. */
export function drawRestorationHallSign(ctx:CanvasRenderingContext2D,b=DEPOT_SHOP_ART_BOUNDS){
 ctx.save();ctx.translate(b.x,b.y);ctx.scale(b.width/1600,b.height/1240);ctx.transform(1,.065,0,1,409,787);
 ctx.fillStyle='#211c16a0';ctx.fillRect(1,6,289,82);nameplate(ctx,286,78);
 ctx.fillStyle=ivory;fittedText(ctx,'RESTORATION',143,36,29,246);
 segment(ctx,{x:57,y:45},{x:229,y:45},'#b6a0788c',1);
 ctx.fillStyle='#c5c3a4';fittedText(ctx,'H A L L  /  0 4',143,64,16,214);ctx.restore();
}
const floorPoint=(u:number,v:number):Point=>{
 const [a,b,c,d]=DEPOT_SHOP_FLOOR;
 return{x:(a.x+(b.x-a.x)*u)*(1-v)+(d.x+(c.x-d.x)*u)*v,y:(a.y+(b.y-a.y)*u)*(1-v)+(d.y+(c.y-d.y)*u)*v};
};
function floorLine(ctx:CanvasRenderingContext2D,u:number,v0:number,v1:number,color:string,width:number){segment(ctx,floorPoint(u,v0),floorPoint(u,v1),color,depotLength(width))}
const normalized=(p:Point)=>({x:(p.x-DEPOT_SHOP_ART_BOUNDS.x)/DEPOT_SHOP_ART_BOUNDS.width*1600,y:(p.y-DEPOT_SHOP_ART_BOUNDS.y)/DEPOT_SHOP_ART_BOUNDS.height*1240});
function serviceGauge(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,needle:number){
 ctx.fillStyle='#2b2b23';ctx.beginPath();ctx.arc(x,y,r+2,0,Math.PI*2);ctx.fill();ctx.strokeStyle=brass;ctx.lineWidth=2;ctx.stroke();
 ctx.fillStyle='#d5c7a2';ctx.beginPath();ctx.arc(x,y,r-2,0,Math.PI*2);ctx.fill();
 for(let i=0;i<7;i++){
  const a=-Math.PI*.87+i*Math.PI*.74/3;segment(ctx,{x:x+Math.cos(a)*(r-5),y:y+Math.sin(a)*(r-5)},{x:x+Math.cos(a)*(r-2),y:y+Math.sin(a)*(r-2)},'#4b4f3b',1);
 }
 segment(ctx,{x,y},{x:x+Math.cos(needle)*(r-5),y:y+Math.sin(needle)*(r-5)},'#6d3323',1.7);
 ctx.fillStyle='#8d5b34';ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fill();
}
/** Painted inlays and wall-bound hardware leave the entire central aisle open. */
export function drawRestorationHallFloor(ctx:CanvasRenderingContext2D,w:World){
 ctx.save();path(ctx,DEPOT_SHOP_FLOOR);ctx.clip();
 for(const u of [.43,.76]){
  floorLine(ctx,u,.07,.89,'#1d292428',7);
  floorLine(ctx,u,.07,.89,'#ccb17d50',1.6);
  for(let i=0;i<12;i++){
   const v=.08+i*.068;segment(ctx,floorPoint(u-.007,v),floorPoint(u+.007,v),'#e0c28b63',depotLength(1.4));
  }
 }
 // Three sunk verdigris sockets frame the rescue cradles without adding bodies.
 DEPOT_RECEIVER_BERTHS.forEach((p,i)=>{
  ctx.save();ctx.translate(p.x-depotLength(92),p.y+depotLength(11));ctx.transform(1,.075,-.63,.72,0,0);ctx.scale(depotLength(1),depotLength(1));
  ctx.fillStyle='#192f2c70';ctx.fillRect(-5,-27,192,57);
  ctx.strokeStyle='#92784b9c';ctx.lineWidth=2;ctx.strokeRect(-5,-27,192,57);
  segment(ctx,{x:2,y:-23},{x:179,y:-23},'#d8bb7b74',1);
  ctx.fillStyle='#e6d8b8a8';fittedText(ctx,`R / 0${i+1}`,91,22,15,105);
  for(const x of [8,174])rivet(ctx,x,21,1.7);ctx.restore();
  const active=!!w.depotRaid?.bayActive,steady=w.weather?.reducedMotion;
  const pulse=active&&!steady ? .08*Math.sin(w.tick/60*1.4+i) : 0;
  const x=p.x-depotLength(87),y=p.y-depotLength(12),r=depotLength(12);
  const light=ctx.createRadialGradient(x,y,0,x,y,r);
  light.addColorStop(0,active?'#d7ebbd9c':'#f0bf6980');light.addColorStop(1,'#9ab89a00');
  ctx.save();ctx.globalAlpha*=.92+pulse;ctx.fillStyle=light;ctx.fillRect(x-r,y-r,r*2,r*2);ctx.restore();
 });
 // A flush service seal at the threshold is paint, not another piece of clutter.
 const stamp=floorPoint(.59,.12);ctx.save();ctx.translate(stamp.x,stamp.y);ctx.transform(1,.075,-.63,.72,0,0);ctx.scale(depotLength(1),depotLength(1));
 ctx.globalAlpha=.26;restorationSeal(ctx,0,0,29);ctx.restore();ctx.restore();
}
/** A pressure manifold and restoration ledger occupy an existing back-wall niche. */
export function drawRestorationHallLedger(ctx:CanvasRenderingContext2D,w:World){
 const b=DEPOT_SHOP_ART_BOUNDS;
 ctx.save();ctx.translate(b.x,b.y);ctx.scale(b.width/1600,b.height/1240);ctx.transform(1,.075,0,1,1122,595);
 ctx.fillStyle='#302a21b0';ctx.fillRect(-4,-3,140,73);
 nameplate(ctx,132,65);
 ctx.fillStyle=ivory;fittedText(ctx,'RECOVERY MANIFOLD',66,14,10,106);
 const active=!!w.depotRaid?.bayActive,seconds=w.weather?.reducedMotion?0:w.tick/60;
 serviceGauge(ctx,26,35,12,-2.3+(active ? .36 : 0)+.025*Math.sin(seconds*.65));
 serviceGauge(ctx,63,35,12,-1.5+(active ? .42 : 0)+.025*Math.sin(seconds*.55+2));
 for(let i=0;i<3;i++){
  ctx.fillStyle='#152820';ctx.fillRect(89,24+i*10,25,5);
  ctx.fillStyle=active?'#a7c896':'#ac854b';ctx.fillRect(90,25+i*10,active?20-i*3:7+i*2,3);
 }
 segment(ctx,{x:17,y:56},{x:115,y:56},'#8d79545e',1);
 ctx.fillStyle='#c9c6a4';fittedText(ctx,active?'RESTORATION CIRCUIT / LIVE':'MANUAL SERVICE / STANDBY',66,61,6.5,106);
 ctx.restore();
 // Copper feed follows the wall behind the cabinet. It never crosses the aisle.
 const c=normalized(DEPOT_POINTS.cabinet);
 ctx.save();ctx.translate(b.x,b.y);ctx.scale(b.width/1600,b.height/1240);
 segment(ctx,{x:1140,y:660},{x:c.x-24,y:c.y-150},metal,6);
 segment(ctx,{x:1140,y:659},{x:c.x-24,y:c.y-151},'#a77b468c',2);ctx.restore();
}
