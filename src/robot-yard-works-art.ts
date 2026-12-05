import {yardOreConveyorDrawables,visibleYardOreConveyorSources,yardOreConveyorImageSources} from './robot-yard-ore-conveyor';
import {yardIngotCastPins,yardIngotCastingDrawables,yardIngotCastingSources} from './robot-yard-ingot-casting';
import {yardMineLiftAt,mineSkipContact,mineSkipPaint,mineLiftDepth} from './robot-yard-mine-lift';
import {furnaceU,referenceFoundry as furnace,referenceMine as shaft,referenceSorter} from './robot-yard-reference';
import {yardPoint,yardUnit as U} from './depot-space';
import {drawActorGroundShadow} from './actor-ground-shadow';
import {yardWorksAt,type YardWorksPose} from './robot-yard-works-cycle';
import {yardOverlaps,type YardBox} from './yard-shell-art';
import {residentImageSources} from './yard-resident-art';
import {drawYardWorksHauler,yardWorksHaulAt,type YardWorksHaul} from './robot-yard-works-haul';

type Images=Record<string,HTMLImageElement>;
type Draw={y:number;bounds:YardBox;draw:()=>void};
type Pin=readonly [number,number];
const names=['mine-cage','mine-lamp','ref-flames','ref-wheel','skip','ore','ingot','plates','housing','cage','conveyor','wheel','ram','ladle','ruts','ash','oil','motorcart','motorcart-front','fan-blades','chuck'] as const;
type Piece=typeof names[number];
const key=(id:Piece|string)=>'robot-yard:works-'+id;
const root='/survival/reclamation-robot-yard/works-';
export const yardWorksImageSources:Record<string,string>={...Object.fromEntries(names.map(id=>[key(id),root+id+'.webp'])),
 ...yardOreConveyorImageSources,...yardIngotCastingSources};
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
const inspection:Pin=[1172,216],storage:Pin=[1222,207],staging:Pin=[972,639];
const parcelUpper:Pin=[840.5,238],parcelLower:Pin=[840.5,300];
const sortedAt:Pin=referenceSorter;

const resources:readonly [readonly string[],YardBox][]=[
 [['mine-cage','mine-lamp','skip','ore','ref-wheel'],mine],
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
 Object.assign(visible,visibleYardOreConveyorSources(view));
 if(yardOverlaps(view,works,175))Object.assign(visible,yardIngotCastingSources);
 return visible;
}

// Old buildings and the new shops are joined by handling routes, not floating
// merchandise. Loading paths are authored as survey pins. The covered parts of
// the runs disappear under steel where the route goes behind occupied buildings.
type Payload={kind:'ore'|'plates'|'housing';pin:Pin;depth:number;width:number;height:number;
 material?:'ingot'|'finished';mount?:'cart'|'cage';light?:number;clip?:YardBox;heading?:Pin;park?:Pin;haul?:YardWorksHaul};
// Both tools dwell fully closed before retracting. Change the one workpiece
// under the closed tool; the carrier should never leave with a false output.
const pressStart=.305;
export const yardWorksMaterialContact=.337;
export function yardWorksToolEngagement(progress:number){
 const time=progress-pressStart;
 return unit(time/.024)*(1-unit((time-.072)/.039));
}
export function yardWorksPayloadSprite(payload:Pick<Payload,'kind'|'material'>):Piece{
 return payload.material==='ingot'?'ingot':payload.kind;
}
export function yardWorksPayloads(pose:YardWorksPose):Payload[]{
 const result:Payload[]=[];
 // The shaft and cast line each own their actual material in their own draw
 // pass. This pass begins when the two cast ingots are level with the molds.
 for(const p of pose.products){
  const plate=p.kind==='plates',kind=plate?'plates':'housing',t=p.progress;
  if(!p.visible||p.station==='external')continue; // batch consumed by the rail buffer at this exact handoff
  const cell:Pin=plate?[368,370]:[628,369];
  let material:NonNullable<Payload['material']>='finished';
  let pin:Pin,depth:number,mount:Payload['mount'],light:number|undefined,heading:Pin|undefined,park:Pin|undefined,haul:YardWorksHaul|undefined;
  let route:readonly (readonly [number,Pin])[]=[];
  const movement=(path:typeof route)=>{
   route=path;
   const a=at(path,t-.003),b=at(path,t+.003);
   heading=[b[0]-a[0],b[1]-a[1]];
   return at(path,t);
  };
  const handle=(id:string,start:number,end:number,points:readonly Pin[],mode:'carry'|'cart'='carry',transfer?:number)=>
   yardWorksHaulAt({id:kind+'-'+id,start,end,route:points,mode,transfer},t,s=>at(route,s));
  switch(p.station){
   case 'plates-line':
   case 'actuator-line': {
    // A Walker brings the cast billet, not a pre-existing finished part.
    // Ground-level handling stays with a worker; only the fixed conveyors
    // and lift take over on their machine beds/landings.
    if(t<yardWorksMaterialContact)material='ingot';
    const apron:Pin=plate?[368,383]:[628,382];
    const blank:Pin=yardIngotCastPins[plate?0:1];
    // On-screen casting output is the same material which reaches the
    // respective machine. Give the two carts separate loading lanes.
    pin=movement([[0,blank],[.048,blank],[.26,apron],
      [.31,cell],[.40,cell],[.45,apron],[.61,[783,409]],[.67,[783,335]],
      [.72,parcelLower],[.79,parcelUpper],[.805,[867,240]],[.97,[1155,239]],[1,inspection]]);
    haul=handle('cast',.048,.263,plate?
     [[furnaceU(875),412],[825,412],[825,396],[377,396]]:[[furnaceU(900),412],[829,412],[829,396],[638,396]])??
     handle('machine',.447,.604,plate?[[376,396],[752,396],[776,407]]:[[637,407],[753,407],[776,407]])??
     handle('calibration',.800,.987,plate?[[863,239],[1158,239],[1166,236]]:[[863,248],[1158,248],[1166,248]]);
    if(t>=.72&&t<=.79)mount='cage';
    depth=mount==='cage'?309:t<.048?405.5:t>=.30&&t<=.415?371:pin[1]+5;
    light=t<.27?Math.max(.08,1-t*3.1):t<.415?.14:0;
    break;
   }
   case 'inspection':
    pin=inspection;depth=233;light=.17;break;
   case 'archive':
    pin=movement([[0,inspection],[.18,[1182,211]],[.76,storage],[1,storage]]);
    haul=handle('archive',.045,.83,[[1163,239],[1208,237],[1210,226]]);
    depth=pin[1]+10;break;
   case 'dispatch':
    // Return through the same enclosed parcel cage, then enter the broad
    // under-deck chute beside the mine headframe. No prop is drawn above
    // the chute roof; the payload reappears at its near-side station.
    if(t>=.51&&t<.56)continue;
    pin=movement([[0,inspection],[.07,[1153,238]],[.30,[859,237]],[.33,parcelUpper],
      [.40,parcelLower],[.44,[783,332]],[.485,[779,402]],[.51,[739,442]],[.56,[987,540]],
      [.62,sortedAt],[.638,[997,568]],[.700,[1073,573]],[.875,[1080,622]],[1,staging]]);
    haul=handle('dispatch-upper',.054,.314,[[1162,238],[867,239]])??
     handle('dispatch-sort-pickup',.638,.700,[[997,575],[1059,577]],'carry',.19)??
     handle('dispatch-ground',.700,.875,[[1073,578],[1077,601],[1080,627]],'cart')??
     handle('dispatch-stock-carry',.875,1,[[1090,630],[1005,636],[1002,643]]);
    mount=t>=.33&&t<=.40?'cage':undefined;
    depth=mount==='cage'?309:pin[1]+5;
    break;
   default:continue;
  }
  if(haul){pin=haul.cargo;depth=Math.max(haul.foot[1],haul.bed?haul.bed[1]+6:haul.foot[1])+.7}
  result.push({kind,material,pin,depth,mount,light,
   width:material==='ingot'?10.4:p.station==='inspection'?(plate?16:21):plate?12:10.4,
   height:material==='ingot'?5.6:p.station==='inspection'?(plate?11:15):plate?10:10.5,heading,park,haul,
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
}

export function yardWorksDrawables(ctx:CanvasRenderingContext2D,images:Images,view:YardBox,clock:number,reduced:boolean):Draw[]{
 const draws:Draw[]=[];
 if(!resources.some(([,b])=>yardOverlaps(view,b,96))&&!Object.keys(visibleYardOreConveyorSources(view)).length)return draws;
 const shift=yardWorksAt(clock,reduced),t=reduced?0:Math.max(0,clock);
 const m=yardMineLiftAt(shift,reduced);
 draws.push(...yardOreConveyorDrawables(ctx,images,view,shift,clock,reduced),
  ...yardIngotCastingDrawables(ctx,images,view,shift,clock,reduced));
 bounded(draws,view,mine,mineLiftDepth,()=>{
  // Use the painted wheel on the real axle; never spin the tower or its railings.
  const wheel=images[key('ref-wheel')];
  if(wheel){
   const {x,y}=yardPoint(shaft.wheelX,shaft.wheelY);
   ctx.save();ctx.translate(x,y);
   // The near axle bearing and visible groove wall are not moving parts.
   ctx.beginPath();ctx.moveTo(-12*U,-27*U);ctx.lineTo(12*U,-27*U);
   ctx.lineTo(12*U,-5*U);ctx.lineTo(3*U,-5*U);ctx.lineTo(3*U,25*U);
   ctx.lineTo(-12*U,25*U);ctx.closePath();ctx.clip();
   ctx.scale(1,2.25);ctx.beginPath();ctx.arc(0,0,shaft.wheelRadius*U,0,Math.PI*2);ctx.clip();
   ctx.rotate(m.wheelRadians);
   centered(ctx,wheel,0,0,shaft.wheelRadius*2*U,shaft.wheelRadius*2*U);ctx.restore();
  }
  const foot=yardPoint(m.u,m.v);
  ctx.save();clipBox(ctx,mineSlot);
  // Painted wire ropes terminate on each visible lifting ear, not at
  // a fixed distance above the skip. Outline and highlight give depth.
  ctx.lineCap='round';
  const newCage=images[key('mine-cage')];
  for(const [side,dy] of newCage?[[-1,-6.7],[1,-6.7]]:[[-1,-6.3],[1,-8.7]]){
   const fixed=yardPoint(shaft.slotX+side*7.7,shaft.slotTop);
   const lug=yardPoint(...mineSkipContact(m,side*(newCage?10.7:8.2),dy));
   for(const [paint,width,off] of [['#2c251f',1.55,0],['#82694f',.88,0],['#c9ab82',.36,-.29]] as const){
    ctx.lineWidth=width*U;ctx.strokeStyle=paint;
    ctx.beginPath();ctx.moveTo(fixed.x+off*U,fixed.y);ctx.lineTo(lug.x+off*U,lug.y);ctx.stroke();
   }
   ctx.fillStyle='#ba986a';ctx.beginPath();ctx.ellipse(lug.x-.25*U,lug.y-.5*U,.74*U,.95*U,0,0,Math.PI*2);ctx.fill();
  }
  ctx.translate(foot.x,foot.y);ctx.rotate(m.tilt);
  sprite(ctx,images,newCage?'mine-cage':'skip',0,0,mineSkipPaint.width,mineSkipPaint.height);
  if(m.loaded){
   // Ore rides in the mouth of the same rotating skip, above the lip.
   const ore=images[key('ore')];
   if(ore)centered(ctx,ore,7*m.oreBias*U,(-3.7-2.3*m.oreBias)*U,16.4*U,9.5*U);
  }
  ctx.restore();
  const dock=yardPoint(shaft.slotX+11,shaft.slotTop+6);
  glow(ctx,dock.x,dock.y,8*U,'255,174,78',m.travel>.92?.46:.18,.6);
  for(const v of [[shaft.slotX-22,shaft.slotTop-11],[shaft.slotX+19,shaft.slotTop-10]] as const){
   const side=yardPoint(...v);
   const lamp=images[key('mine-lamp')];
   if(lamp){ctx.save();ctx.translate(side.x,side.y-1.5*U);ctx.scale(v[0]>shaft.slotX?-1:1,1);
    centered(ctx,lamp,0,0,9.2*U,8.8*U);ctx.restore();}
   glow(ctx,side.x,side.y+2*U,7*U,'255,170,80',.48,.69);
  }
 });
 if(m.reserve&&m.tipTravel>=0){
  const p=m.tipTravel;
  // A brief visible drop into the enclosed side chute, and an unloading
  // drop over the stock bin. There is no second furnace token in this run.
  const start=mineSkipContact(m,7,-6);
  const pin=p<.23?blend(start,[735,475],p/.23):blend([830,529],[849,541],(p-.72)/.28);
  if(p<.23||p>.72){
   const pos=yardPoint(...pin);
   bounded(draws,view,box(pin[0]-10,pin[1]-8,20,17),mineLiftDepth+1,()=>sprite(ctx,images,'ore',pos.x,pos.y,13,8));
  }
 }
 bounded(draws,view,works,furnace.stageDepth,()=>{
  const fire=yardPoint(furnace.fireX,furnace.fireY);
  const hot=shift.furnace.heat;
  glow(ctx,fire.x,fire.y+6*U,24*U,'255,127,46',.47*hot,.43);
  glow(ctx,fire.x,fire.y-1*U,13*U,'255,131,41',.91*hot,.91);
  glow(ctx,fire.x,fire.y-2*U,4.8*U,'255,218,106',.92*hot,.72);
  const flame=images[key('ref-flames')];
  const casting=shift.time>=27.72&&shift.time<31.18;
  if(flame&&hot>.25&&!casting){
   const frame=reduced?1:Math.floor(t*6)%4;
   ctx.save();clipBox(ctx,box(furnace.fireX-22,furnace.fireY-17,45,25));
   ctx.globalAlpha*=Math.min(.94,hot*1.18);
   ctx.drawImage(flame,frame*240,0,240,154,fire.x-23*U,fire.y-19*U,46*U,28*U);
   ctx.restore();
  }
  if(!reduced&&shift.furnace.phase==='charge')slag(ctx,fire.x+U,fire.y,t,hot*.9);

 });
 bounded(draws,view,box(furnaceU(819),216,149,85),408,()=>{
  if(reduced)return;
  const chimney=yardPoint(furnaceU(881),251),second=yardPoint(furnaceU(966),285);
  soot(ctx,chimney.x,chimney.y,t,shift.furnace.heat);
  if(shift.furnace.heat>.44)soot(ctx,second.x,second.y,t+.35,shift.furnace.heat*.75);
 });
 // Painted press die travels into the actual gap only while the material
 // is held on its bed. The contact spark sits at the die, not above the roof.
 for(const [id,u,v] of [['plates-line',368,368],['actuator-line',628,366]] as const){
  const station=shift.stations[id],cell=box(u-18,v-20,36,37);
  if(!station.active||station.progress<.305||station.progress>.42)continue;
  bounded(draws,view,cell,v+7,()=>{
   const p=yardPoint(u,v),engage=yardWorksToolEngagement(station.progress);
   if(id==='plates-line')sprite(ctx,images,'ram',p.x,p.y-(8-engage*6.5)*U,8.1,6.4);
   else sprite(ctx,images,'chuck',p.x,p.y-(6.25-engage*8.4)*U,9.55,4.4);
   glow(ctx,p.x,p.y+1.2*U,6.4*U,'251,168,90',engage*.28,.6);
   if(!reduced&&engage>.78)slag(ctx,p.x,p.y,t,id==='plates-line'?.66:.9);
  });
 }
 // Machine intensity is stateful: the inspection lamp follows a measured
 // batch. Discrete pulses and arc effects are suppressed in reduced motion.
 if(!reduced)for(const [u,v,w,h,depth] of [[furnaceU(771),359,32,29,389]] as const){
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
  if(cargo.haul)draws.push(...drawYardWorksHauler(ctx,images,view,cargo.haul,reduced));
  if(cargo.park){
   const [pu,pv]=cargo.park,p=yardPoint(pu,pv);
   bounded(draws,view,box(pu-17,pv-11,34,23),pv+6,()=>motorcart(ctx,images,p.x,p.y,[1,0]));
  }
  bounded(draws,view,box(u-19,v-19,38,37),cargo.depth,()=>{
   if(cargo.clip){ctx.save();clipBox(ctx,cargo.clip)}
   if(cargo.mount==='cage')sprite(ctx,images,'cage',x,y-1.2*U,11.2,14.3);
   if(cargo.mount==='cart')motorcart(ctx,images,x,y,cargo.heading);
   sprite(ctx,images,yardWorksPayloadSprite(cargo),x,y,cargo.width,cargo.height);
   if(cargo.light)glow(ctx,x,y+2.5*U,6*U,'255,176,102',cargo.light*.43,.54);
   if(cargo.clip)ctx.restore();
  });
 }
 return draws;
}
