import {referenceFoundry as furnace,referenceMine as shaft,referenceSorter} from './robot-yard-reference';
import {yardPoint,yardUnit as U} from './depot-space';
import {drawActorGroundShadow} from './actor-ground-shadow';
import {yardWorksAt,type YardWorksPose} from './robot-yard-works-cycle';
import {yardOverlaps,type YardBox} from './yard-shell-art';
import {residentImageSources} from './yard-resident-art';

type Images=Record<string,HTMLImageElement>;
type Draw={y:number;bounds:YardBox;draw:()=>void};
type Pin=readonly [number,number];
const names=['ref-flames','ref-wheel','skip','ore','plates','housing','cage','conveyor','wheel','ram','ladle','ruts','ash','oil','motorcart','motorcart-front','fan-blades','chuck'] as const;
type Piece=typeof names[number];
const key=(id:Piece|string)=>'robot-yard:works-'+id;
const root='/survival/reclamation-robot-yard/works-';
export const yardWorksImageSources=Object.fromEntries(names.map(id=>[key(id),root+id+'.webp']));
const box=(u:number,v:number,w:number,h:number):YardBox=>({...yardPoint(u,v),width:w*U,height:h*U});
const unit=(v:number)=>Math.min(1,Math.max(0,v));
const lerp=(a:number,b:number,t:number)=>a+(b-a)*unit(t);
const blend=(a:Pin,b:Pin,t:number):Pin=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t)];
function at(atoms:readonly (readonly [number,Pin])[],progress:number):Pin {
 for(let i=1;i<atoms.length;i++){
  const [to,b]=atoms[i],[from,a]=atoms[i-1];
  if(progress<=to)return blend(a,b,(progress-from)/(to-from));
 }
 return atoms[atoms.length-1][1];
}
const mine=box(shaft.x,shaft.y,shaft.width,shaft.height),works=box(furnace.x-20,furnace.y-25,furnace.width+40,furnace.height+60);
const mineSlot=box(shaft.slotMin,shaft.slotTop,shaft.slotMax-shaft.slotMin,shaft.slotBase-shaft.slotTop+2);
const forge=box(345,343,304,51),lift=box(808,221,48,88);
const quality=box(1100,118,157,130),release=box(729,415,429,340);
const parcelAperture=box(833.7,231,13.7,78);
const inspection:Pin=[1172,216],storage:Pin=[1230,199],staging:Pin=[972,639];
const parcelUpper:Pin=[840.5,238],parcelLower:Pin=[840.5,300];
const sortedAt:Pin=referenceSorter;

const resources:readonly [readonly string[],YardBox][]=[
 [['skip','ore','ref-wheel'],mine],
 [['ore'],box(804,514,91,53)],
 [['ore','conveyor','ladle','ash','fan-blades','ref-flames'],works],
 [['plates','housing','ram','ash','chuck'],forge],
 [['plates','housing','cage'],lift],
 [['plates','housing'],quality],
 [['plates','cage','ruts','oil'],release],
 [['ruts'],box(283,692,188,161)],
 [['oil'],box(850,716,110,45)],
 [['fan-blades'],box(1080,313,30,30)],
];

export function visibleYardWorksSources(view:YardBox){
 const visible:Record<string,string>={};
 for(const [items,region] of resources)if(yardOverlaps(view,region,175)){
  for(const id of items)visible[key(id)]=yardWorksImageSources[key(id)];
  visible[key('motorcart')]=yardWorksImageSources[key('motorcart')];
  visible[key('motorcart-front')]=yardWorksImageSources[key('motorcart-front')];
  visible['robot-yard:factory-handcart']='/survival/reclamation-robot-yard/factory-handcart.webp';
  visible.yardResidentWalker=residentImageSources.yardResidentWalker;
  visible.yardResidentSkitter=residentImageSources.yardResidentSkitter;
 }
 return visible;
}

// Old buildings and the new shops are joined by handling routes, not floating
// merchandise. Loading paths are authored as survey pins. The covered parts of
// the runs disappear under steel where the route goes behind occupied buildings.
type Payload={kind:'ore'|'plates'|'housing';pin:Pin;depth:number;width:number;height:number;
 mount?:'cart'|'cage';light?:number;clip?:YardBox;heading?:Pin;park?:Pin};
const oreLanding:Pin=[shaft.slotX,shaft.slotTop+4],intake:Pin=[914,396];
export function yardWorksPayloads(pose:YardWorksPose):Payload[]{
 const result:Payload[]=[];
 const {ore,mine:m}=pose;
 if(ore.visible){
  if(ore.station==='mine'){
   const v=lerp(shaft.slotBase,shaft.slotTop+4,m.trackProgress);
   result.push({kind:'ore',pin:[shaft.slotX,v-5],depth:shaft.slotBase+12,width:19,height:10,clip:mineSlot});
  }else if(ore.station==='ore-intake'){
   // The ore leaves the skip and runs through the enclosed head transfer,
   // briefly out of sight behind the tower and retaining face. It emerges
   // on the working terrace into the feeder on the furnace's right.
   if(ore.progress<=.13||ore.progress>=.64){
    const pin=at([[0,oreLanding],[.13,[735,453]],[.64,[821,404]],[1,intake]],ore.progress);
    result.push({kind:'ore',pin,depth:ore.progress<.13?shaft.slotBase+12:pin[1]+5,width:14,height:8});
   }
  }else{
   const pin=blend(intake,[902,393],ore.progress*4);
   result.push({kind:'ore',pin,depth:406,width:12,height:7,clip:box(900,378,37,26)});
  }
 }
 for(const p of pose.products){
  const plate=p.kind==='plates',kind=plate?'plates':'housing',t=p.progress;
  if(!p.visible||p.station==='external')continue; // batch consumed by the rail buffer at this exact handoff
  const cell:Pin=plate?[368,370]:[628,369];
  let pin:Pin,depth:number,mount:Payload['mount'],light:number|undefined,heading:Pin|undefined,park:Pin|undefined;
  const movement=(path:readonly (readonly [number,Pin])[])=>{
   const a=at(path,t-.003),b=at(path,t+.003);
   heading=[b[0]-a[0],b[1]-a[1]];
   return at(path,t);
  };
  switch(p.station){
   case 'plates-line':
   case 'actuator-line': {
    // The parts form on their own tools. A low automatic tray carries them
    // along the middle-tiers; the lift cabin takes over beside the public stair.
    const apron:Pin=plate?[368,393]:[628,392];
    const blank:Pin=plate?[861,398]:[886,398];
    // On-screen casting output is the same material which reaches the
    // respective machine. Give the two carts separate loading lanes.
    pin=movement([[0,blank],[.023,blank],[.047,[blank[0],plate?411:416]],[.26,apron],
      [.31,cell],[.40,cell],[.45,apron],[.61,[783,409]],[.67,[783,335]],
      [.72,parcelLower],[.79,parcelUpper],[.805,[867,240]],[.97,[1155,239]],[1,inspection]]);
    if(t>.04&&t<.26||t>.45&&t<.72||t>.79&&t<.988)mount='cart';
    if(t>=.26&&t<=.45)park=apron;
    else if(t>=.72&&t<=.79)mount='cage';
    depth=mount==='cage'?309:t>=.30&&t<=.415?371:pin[1]+5;
    light=t<.27?Math.max(.08,1-t*3.1):t<.415?.14:0;
    break;
   }
   case 'inspection':
    pin=inspection;depth=233;light=.17;break;
   case 'archive':
    pin=movement([[0,inspection],[.18,[1182,211]],[.76,storage],[1,storage]]);
    depth=pin[1]+10;mount=t>.15&&t<.63?'cart':undefined;break;
   case 'dispatch':
    // Return through the same enclosed parcel cage, then enter the broad
    // under-deck chute beside the mine headframe. No prop is drawn above
    // the chute roof; the payload reappears at its near-side station.
    if(t>=.51&&t<.56)continue;
    pin=movement([[0,inspection],[.07,[1153,238]],[.30,[859,237]],[.33,parcelUpper],
      [.40,parcelLower],[.44,[783,332]],[.485,[779,402]],[.51,[739,442]],[.56,[987,540]],
      [.62,sortedAt],[.72,[1001,591]],[.82,[1011,623]],[.96,[991,648]],[1,staging]]);
    mount=t>=.33&&t<=.40?'cage':t<.30||t>.4&&t<.485||t>.63&&t<.96?'cart':undefined;
    depth=mount==='cage'?309:pin[1]+5;
    break;
   default:continue;
  }
  result.push({kind,pin,depth,mount,light,width:p.station==='inspection'?(plate?16:21):plate?12:10.4,height:p.station==='inspection'?(plate?11:15):plate?10:10.5,heading,park,
   clip:mount==='cage'?parcelAperture:undefined});
 }
 return result;
}

function clipBox(ctx:CanvasRenderingContext2D,{x,y,width,height}:YardBox){
 ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+width,y);ctx.lineTo(x+width,y+height);
 ctx.lineTo(x,y+height);ctx.closePath();ctx.clip();
}
function centered(ctx:CanvasRenderingContext2D,image:HTMLImageElement,x:number,y:number,width:number,height:number){
 ctx.drawImage(image,x-width/2,y-height/2,width,height);
}
function bounded(draws:Draw[],view:YardBox,bounds:YardBox,depth:number,draw:()=>void){
 if(yardOverlaps(view,bounds))draws.push({y:yardPoint(0,depth).y,bounds,draw});
}
function sprite(ctx:CanvasRenderingContext2D,images:Images,s:Piece,x:number,y:number,w:number,h:number){
 const image=images[key(s)];
 if(image)centered(ctx,image,x,y,w*U,h*U);
}
function motorcart(ctx:CanvasRenderingContext2D,images:Images,x:number,y:number,heading:Pin=[1,0]){
 const [dx,dy]=heading;
 const facingDown=dy>0&&Math.abs(dy)>.88*Math.abs(dx);
 ctx.save();ctx.translate(x,y);
 if(facingDown){
  drawActorGroundShadow(ctx,0,6*U,6.8*U,3.4*U);
  sprite(ctx,images,'motorcart-front',0,3.9*U,12.8,18.2);
 }else{
  const sign=dx<0?-1:1;
  const pitch=Math.min(.17,Math.max(-.17,dy/Math.max(.1,Math.abs(dx))*.12));
  drawActorGroundShadow(ctx,0,6.3*U,12.4*U,2.8*U);
  ctx.transform(sign,pitch,0,1,0,0);
  sprite(ctx,images,'motorcart',3.1*U,3.4*U,26.2,11.8);
 }
 ctx.restore();
}
function glow(ctx:CanvasRenderingContext2D,x:number,y:number,r:number,color:string,power:number,vertical=1){
 if(power<=0)return;
 ctx.save();ctx.translate(x,y);ctx.scale(1,vertical);
 const light=ctx.createRadialGradient(0,0,0,0,0,r);
 light.addColorStop(0,'rgba('+color+','+power+')');
 light.addColorStop(.26,'rgba('+color+','+(.60*power)+')');
 light.addColorStop(.68,'rgba('+color+','+(.11*power)+')');
 light.addColorStop(1,'rgba('+color+',0)');
 ctx.fillStyle=light;ctx.fillRect(-r,-r,2*r,2*r);ctx.restore();
}
function speck(i:number){return ((Math.imul(i+4357,1597334677)>>>10)&1023)/1023}
function soot(ctx:CanvasRenderingContext2D,x:number,y:number,clock:number,power:number){
 for(let i=0;i<5;i++){
  const t=(clock*.58+i*.19)%1+.0001;
  glow(ctx,x+(t*2.5+Math.sin(i+clock)*t)*U,y-t*22*U,(1.7+t*4)*U,
   '173,162,145',.23*Math.max(power,.28)*(1-t)**1.6);
 }
}
function slag(ctx:CanvasRenderingContext2D,x:number,y:number,clock:number,power:number){
 const count=11;
 for(let i=0;i<count;i++){
  const a=(clock*(2.65+speck(i)*.8)+i/count)%1;
  if(a>.71)continue;
  const dx=(speck(i*3)-.4)*25,dy=7+speck(i*6+4)*15;
  const sx=x+dx*a*U,sy=y+(-dy*a+a*a*23)*U;
  ctx.fillStyle='rgba(255,'+(160+Math.floor(speck(i+8)*75))+',69,'+(1-a/.74)*power+')';
  ctx.beginPath();ctx.ellipse(sx,sy,(.35+speck(i)*.34)*U,.35*U,0,0,Math.PI*2);ctx.fill();
 }
}

// Traced conduit routes are built from small strips of actual painted steel.
// The narrow darker shoulder sits under the textured support, not on top of
// the player. The two hoists and near transfer positions supply readable depth.
const oreBed=box(899,385,58,14);
const groundWear:readonly [Piece,YardBox,number][]=[
 ['ruts',box(1110,515,148,160),.58],
 ['ruts',box(902,548,190,132),.34],
 ['ruts',box(283,692,188,161),.47],
 ['ash',box(784,386,118,34),.56],
 ['ash',box(308,380,353,23),.39],
 ['oil',box(935,495,48,24),.53],
 ['oil',box(853,728,102,39),.59],
 ['oil',box(1159,645,96,37),.64],
];
export function drawYardWorksGround(ctx:CanvasRenderingContext2D,images:Images,view:YardBox){
 for(const [name,b,a] of groundWear){
  const image=images[key(name)];
  if(!image||!yardOverlaps(view,b))continue;
  ctx.save();ctx.globalAlpha*=a;ctx.drawImage(image,b.x,b.y,b.width,b.height);ctx.restore();
 }
 if(yardOverlaps(view,oreBed)&&images[key('conveyor')]){
  ctx.drawImage(images[key('conveyor')],oreBed.x,oreBed.y,oreBed.width,oreBed.height);
 }
}

export function yardWorksDrawables(ctx:CanvasRenderingContext2D,images:Images,view:YardBox,clock:number,reduced:boolean):Draw[]{
 const draws:Draw[]=[];
 if(!resources.some(([,b])=>yardOverlaps(view,b,96)))return draws;
 const shift=yardWorksAt(clock,reduced),t=reduced?0:Math.max(0,clock),m=shift.mine;
 bounded(draws,view,mine,shaft.slotBase+11,()=>{
  const wheel=images[key('ref-wheel')];
  if(wheel){
   const {x,y}=yardPoint(shaft.wheelX,shaft.wheelY);
   ctx.save();clipBox(ctx,box(shaft.wheelX-24,shaft.wheelY-28,48,34));
   ctx.translate(x,y);ctx.scale(1,1.27);ctx.rotate(m.trackProgress*Math.PI*3.6);
   centered(ctx,wheel,0,0,shaft.wheelRadius*2*U,shaft.wheelRadius*2*U);ctx.restore();
  }
  if(m.phase==='hidden')return;
  const x=yardPoint(shaft.slotX,0).x;
  const yp=yardPoint(0,lerp(shaft.slotBase,shaft.slotTop+4,m.trackProgress)).y;
  ctx.save();clipBox(ctx,mineSlot);
  ctx.lineWidth=.72*U;ctx.strokeStyle='#594739';
  for(const dx of [-3.8,3.8]){
   ctx.beginPath();ctx.moveTo(x+dx*U,mineSlot.y);ctx.lineTo(x+dx*U,yp-3*U);ctx.stroke();
  }
  sprite(ctx,images,'skip',x,yp,25,17.9);
  ctx.restore();
 });
 bounded(draws,view,works,furnace.stageDepth,()=>{
  const fire=yardPoint(furnace.fireX,furnace.fireY);
  const hot=shift.furnace.heat;
  glow(ctx,fire.x,fire.y+6*U,24*U,'255,127,46',.47*hot,.43);
  glow(ctx,fire.x,fire.y-1*U,13*U,'255,131,41',.91*hot,.91);
  glow(ctx,fire.x,fire.y-2*U,4.8*U,'255,218,106',.92*hot,.72);
  const flame=images[key('ref-flames')];
  if(flame&&hot>.25){
   const frame=reduced?1:Math.floor(t*6)%4;
   ctx.save();clipBox(ctx,box(furnace.fireX-22,furnace.fireY-17,45,25));
   ctx.globalAlpha*=Math.min(.94,hot*1.18);
   ctx.drawImage(flame,frame*240,0,240,154,fire.x-23*U,fire.y-19*U,46*U,28*U);
   ctx.restore();
  }
  if(!reduced&&(shift.furnace.phase==='charge'||shift.furnace.phase==='pour'))slag(ctx,fire.x+U,fire.y,t,hot*.9);
  if(!reduced&&(shift.furnace.phase==='pour'||shift.furnace.phase==='reset'&&shift.furnace.progress<.42)){
   const pour=shift.furnace.phase==='pour';
   const p=pour?shift.furnace.progress:1-shift.furnace.progress/.42;
   const at=yardPoint(furnace.fireX+7*p,furnace.fireY+5+22*p);
   const mold=yardPoint(p<.67?861:886,398);
   const lift=Math.sin(p*Math.PI)*.22;
   ctx.save();ctx.translate(at.x,at.y-3.5*U);ctx.rotate(-lift);
   sprite(ctx,images,'ladle',0,0,12,9.8);ctx.restore();
   glow(ctx,at.x,at.y-4*U,7*U,'255,132,32',.66,.61);
   if(pour&&p>.29&&p<.87){
    const power=Math.sin(Math.PI*(p-.29)/.58);
    glow(ctx,mold.x,mold.y+U,9*U,'251,140,26',.54*power,.51);
    slag(ctx,mold.x,mold.y,t+.27,.98*power);
   }
  }
 });
 bounded(draws,view,box(819,216,149,85),408,()=>{
  if(reduced)return;
  const chimney=yardPoint(881,251),second=yardPoint(966,285);
  soot(ctx,chimney.x,chimney.y,t,shift.furnace.heat);
  if(shift.furnace.heat>.44)soot(ctx,second.x,second.y,t+.35,shift.furnace.heat*.75);
 });
 // Painted press die travels into the actual gap only while the material
 // is held on its bed. The contact spark sits at the die, not above the roof.
 for(const [id,u,v] of [['plates-line',368,368],['actuator-line',628,366]] as const){
  const station=shift.stations[id],cell=box(u-18,v-20,36,37);
  if(!station.active||station.progress<.305||station.progress>.42)continue;
  bounded(draws,view,cell,v+7,()=>{
   const p=yardPoint(u,v),press=station.progress-.305;
   const engage=unit(press/.024)*(1-unit((press-.072)/.039));
   if(id==='plates-line')sprite(ctx,images,'ram',p.x,p.y-(8-engage*5.5)*U,8.1,6.4);
   else sprite(ctx,images,'chuck',p.x,p.y-(6.25-engage*3.9)*U,9.55,4.4);
   glow(ctx,p.x,p.y+1.2*U,6.4*U,'251,168,90',engage*.28,.6);
   if(!reduced&&engage>.78)slag(ctx,p.x,p.y,t,id==='plates-line'?.66:.9);
  });
 }
 // Machine intensity is stateful: the inspection lamp follows a measured
 // batch. Discrete pulses and arc effects are suppressed in reduced motion.
 if(!reduced)for(const [u,v,w,h,depth] of [[771,359,32,29,389]] as const){
  bounded(draws,view,box(u,v-12,w,h+12),depth,()=>{
   const art=images[key('fan-blades')],p=yardPoint(u+w*.277,v+h*.551);
   if(!art)return;
   const rx=w*.218*U,ry=h*.257*U;
   const angle=t*(depth===389?2.8+shift.furnace.heat*2.2:5.1);
   ctx.save();ctx.translate(p.x,p.y);ctx.scale(1,ry/rx);
   ctx.beginPath();ctx.ellipse(0,0,rx,rx,0,0,2*Math.PI);ctx.clip();
   ctx.rotate(angle);centered(ctx,art,0,0,2.11*rx,2.11*rx);ctx.restore();
  });
 }
 const qc=shift.stations.inspection;
 bounded(draws,view,quality,234,()=>{
  const p=yardPoint(1161+qc.progress*23,214);
  for(const x of [1143,1200]){
   const lamp=yardPoint(x,166),floor=yardPoint(x,208);
   glow(ctx,lamp.x,lamp.y,8*U,'106,195,234',.71,.61);
   glow(ctx,floor.x,floor.y,23*U,'102,178,222',qc.active?.29:.15,.55);
  }
  if(qc.active){
   glow(ctx,p.x,p.y,19*U,'112,212,241',.61,.58);
   if(!reduced)glow(ctx,p.x,p.y,4.4*U,'186,238,255',.61,.25);
  }
 });
 // Environmental stock is separate from the single moving ore batch.
 bounded(draws,view,box(804,514,91,53),569,()=>{
  for(const u of [820,849]){
   const p=yardPoint(u,541);
   sprite(ctx,images,'ore',p.x,p.y,25,16);
  }
 });
 for(const cargo of yardWorksPayloads(shift)){
  const [u,v]=cargo.pin,{x,y}=yardPoint(u,v);
  if(cargo.park){
   const [pu,pv]=cargo.park,p=yardPoint(pu,pv);
   bounded(draws,view,box(pu-17,pv-11,34,23),pv+6,()=>motorcart(ctx,images,p.x,p.y,[1,0]));
  }
  bounded(draws,view,box(u-19,v-19,38,37),cargo.depth,()=>{
   if(cargo.clip){ctx.save();clipBox(ctx,cargo.clip)}
   if(cargo.mount==='cage')sprite(ctx,images,'cage',x,y-1.2*U,11.2,14.3);
   if(cargo.mount==='cart')motorcart(ctx,images,x,y,cargo.heading);
   sprite(ctx,images,cargo.kind,x,y,cargo.width,cargo.height);
   if(cargo.light)glow(ctx,x,y+2.5*U,6*U,'255,176,102',cargo.light*.43,.54);
   if(cargo.clip)ctx.restore();
  });
 }
 return draws;
}
