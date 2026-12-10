import {yardDispatchCrew,yardDispatchHaul,yardDispatchTracks,yardEmptyDispatchCart} from './robot-yard-dispatch-crew';
import {yardWorksMotionFxDrawables} from './robot-yard-motion-fx';
import {yardDownhillArtSources,visibleYardDownhillSources,yardDownhillDrawables} from './robot-yard-downhill-art';
import {yardDownhillReceivePins,yardDownhillTablePin} from './robot-yard-downhill-line';
import {yardOreConveyorDrawables,visibleYardOreConveyorSources,yardOreConveyorImageSources} from './robot-yard-ore-conveyor';
import {yardIngotCastingDrawables,yardIngotCastingSources} from './robot-yard-ingot-casting';
import {yardMineLiftAt,mineSkipContact,mineSkipPaint,mineLiftDepth} from './robot-yard-mine-lift';
import {refPin,refV,referenceFoundry as furnace,referenceMine as shaft,referenceSorter,lowerPlateTool,lowerActuatorTool,lowerPlateBed,lowerActuatorBed,lowerPartStorage,lowerPressApron,lowerPickupLight,lowerPressLights,yardFinishedPlate,yardFinishedHousing,yardPlateStagingPin} from './robot-yard-reference';
import {yardPoint,yardUnit as U} from './depot-space';
import {drawActorGroundShadow} from './actor-ground-shadow';
import {yardWorksAt,yardWorksCadenceSeconds,yardWorksPhaseOffsetSeconds,type YardWorksPose} from './robot-yard-works-cycle';
import {yardOverlaps,type YardBox} from './yard-shell-art';
import {residentDrawables,residentImageSources,yardResidentCarryKey,yardResidentCarryUrl} from './yard-resident-art';
import {drawYardWorksHauler,yardWorksHaulAt,type YardWorksHaul} from './robot-yard-works-haul';
import {yardCampIngotWorldImage} from './robot-yard-ingot-art';
import {yardPickupCrewDistance,yardPickupCrewFacing,yardPickupCrewIdleAt,yardPickupCrewIds,yardPickupCrewKinds,yardPickupCrewRoutes} from './robot-yard-pickup-crew';

type Images=Record<string,HTMLImageElement>;
type Draw={y:number;bounds:YardBox;draw:()=>void;occludes?:(bounds:YardBox)=>boolean};
type Pin=readonly [number,number];
const names=['press-apron','mine-cage','mine-cage-empty','mine-lamp','ref-flames','ref-wheel','skip','ore','ingot','plates','housing','cage','conveyor','wheel','ram','ladle','ruts','ash','oil','motorcart','motorcart-front','fan-blades','chuck'] as const;
type Piece=typeof names[number];
const key=(id:Piece|string)=>'robot-yard:works-'+id;
const root='/survival/reclamation-robot-yard/works-';
export const yardWorksImageSources:Record<string,string>={...Object.fromEntries(names.map(id=>[key(id),root+id+'.webp'])),
 ...yardOreConveyorImageSources,...yardIngotCastingSources,...yardDownhillArtSources,
 [key('ingot')]:yardCampIngotWorldImage};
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
const forge=box(723,523,219,114);
const quality=box(942,525,132,106),release=box(729,415,429,340);
const inspection=referenceSorter,storage=lowerPartStorage,staging=yardPlateStagingPin;

const resources:readonly [readonly string[],YardBox][]=[
 [['mine-cage','mine-cage-empty','mine-lamp','skip','ore','ref-wheel'],mine],
 [['ore'],box(804,514,91,53)],
 [['ore','conveyor','ladle','ash','fan-blades','ref-flames'],works],
 [['plates','housing','ingot','ram','ash','chuck','press-apron','mine-lamp'],forge],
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
  visible[yardResidentCarryKey]=yardResidentCarryUrl;
  visible.yardResidentSkitter=residentImageSources.yardResidentSkitter;
 }
 Object.assign(visible,visibleYardOreConveyorSources(view),visibleYardDownhillSources(view));
 if(yardOverlaps(view,works,175))Object.assign(visible,yardIngotCastingSources);
 if(visible[key('ingot')])visible[key('ingot')]=yardCampIngotWorldImage;
 return visible;
}

// Old buildings and the new shops are joined by handling routes, not floating
// merchandise. Loading paths are authored as survey pins. The covered parts of
// the runs disappear under steel where the route goes behind occupied buildings.
type Payload={kind:'ore'|'plates'|'housing';pin:Pin;depth:number;width:number;height:number;
 material?:'ingot'|'finished';artPin?:Pin;mount?:'cart'|'cage';light?:number;clip?:YardBox;heading?:Pin;park?:Pin;haul?:YardWorksHaul};
// Both tools dwell fully closed before retracting. Change the one workpiece
// under the closed tool; the carrier should never leave with a false output.
const pressStart=.305;
export const yardWorksMaterialContact=.337;
export function yardWorksToolEngagement(progress:number){
 const time=progress-pressStart;
 return unit(time/.024)*(1-unit((time-.072)/.039));
}
// Register the open mouths and foreground depth to their lower press/lathe
// fixture sprites, rather than the porter footing on the approach apron.
const cells={
 'plates-line':{floor:lowerPlateTool,bed:lowerPlateBed,depth:lowerPlateTool[1]-40+48*.93,
  mouth:box(753.3,560.7,21.1,17.4),openOffset:-10.7,throw:7.1,size:[8.1,6.4]},
 'actuator-line':{floor:lowerActuatorTool,bed:lowerActuatorBed,depth:lowerActuatorTool[1]-38+49*.92,
  mouth:box(793.3,573.2,25,13.6),openOffset:-7.2,throw:4.3,size:[9.55,4.4]},
} as const;
const ease=(t:number)=>{const p=unit(t);return p*p*(3-2*p)};
export function yardWorksPayloadSprite(payload:Pick<Payload,'kind'|'material'>):Piece{
 return payload.material==='ingot'?'ingot':payload.kind;
}
export function yardWorksPayloads(pose:YardWorksPose):Payload[]{
 const result:Payload[]=[];
 // The shaft and cast line each own their actual material in their own draw
 // pass. This pass begins when the two cast ingots are level with the molds.
 for(const p of pose.products){
  const plate=p.kind==='plates',kind=plate?'plates':'housing',t=p.progress;
  if(!p.visible||p.station==='external'||p.station==='cooling')continue; // batch consumed by the rail buffer at this exact handoff
  let material:NonNullable<Payload['material']>='finished';
  let pin:Pin,depth:number,mount:Payload['mount'],light:number|undefined,heading:Pin|undefined,park:Pin|undefined,haul:YardWorksHaul|undefined,artPin:Pin|undefined,clip:YardBox|undefined;
  let route:readonly (readonly [number,Pin])[]=[];
  const movement=(path:typeof route)=>{
   route=path;
   const a=at(path,t-.003),b=at(path,t+.003);
   heading=[b[0]-a[0],b[1]-a[1]];
   return at(path,t);
  };
  type GripOptions=Pick<Parameters<typeof yardWorksHaulAt>[0],'walkerId'|'gaitOffset'|'pickupDirection'|'departAt'|'arriveAt'>;
  const handle=(id:string,start:number,end:number,points:readonly Pin[],mode:'carry'|'cart'='carry',transfer?:number,grip?:GripOptions)=>
   yardWorksHaulAt({id:kind+'-'+id,start,end,route:points,mode,transfer,...grip},t,s=>at(route,s));
  switch(p.station){
   case 'plates-line':
   case 'actuator-line': {
    const {floor:cell,bed,depth:fixtureDepth,mouth}=cells[p.station];
    // No raw ingot renders here until the cooling line releases it at
    // the same pickup pocket. Feed and tool pressure each own one token.
    if(t<yardWorksMaterialContact)material='ingot';
    const blank=yardDownhillReceivePins[plate?'plates':'actuator'];
    const apron:Pin=[cell[0],cell[1]+10];
    pin=movement([[0,blank],[.045,blank],[.262,apron],[.31,cell],[.40,cell],
      [.447,apron],[.92,inspection],[1,inspection]]);
    const id=p.kind,crew=yardPickupCrewRoutes[id],walkerId=yardPickupCrewIds[id];
    // The stable waiting porter closes its already registered grip at the
    // exact ownership frame. Keep the previous loaded walking window.
    haul=handle('cast',0,.262,crew.inbound,'carry',undefined,{
     walkerId,gaitOffset:yardPickupCrewDistance(id,'raw'),pickupDirection:yardPickupCrewFacing[id],
     departAt:(.045+(.262-.045)*.1)/.262,arriveAt:(.262-(.262-.045)*.11)/.262,
    })??handle('machine',.447,.94,crew.outbound,'carry',undefined,{
     walkerId,gaitOffset:yardPickupCrewDistance(id,'finished'),
    });
    depth=pin[1]+4;
    if(t>=.262&&t<.447){
     const seat=ease((t-.262)/(.31-.262))*(1-ease((t-.40)/(.447-.40)));
     artPin=[pin[0]+(bed[0]-cell[0])*seat,pin[1]+(bed[1]-cell[1])*seat];
     depth=Math.max(depth,fixtureDepth+.08);
     // The bed owns the piece while seated; its aperture prevents a wide
     // housing brushing over the frame, without clipping it during transfer.
     if(t>=.31&&t<=.40){clip=mouth;depth=fixtureDepth+.08}
    }
    light=t<.30?Math.max(.08,.29-t*.5):t<.415?.14:0;
    break;
   }
   case 'inspection':
    pin=inspection;depth=571;light=.17;break;
   case 'archive':
    pin=movement([[0,inspection],[.15,inspection],[.82,storage],[1,storage]]);
    haul=yardDispatchHaul('archive',t,p=>at(route,p));
    depth=pin[1]+5;break;
   case 'dispatch':
    // Lower-floor inspection feeds the existing cart and rail loader.
    // No hidden shuttle or covered chute is left connected to the mine.
    pin=movement([[0,inspection],[.22,inspection],[.47,[1073,573]],
      [.68,[1080,622]],[.88,staging],[1,staging]]);
    haul=yardDispatchHaul('sort',t,p=>at(route,p))??yardDispatchHaul('cart',t,p=>at(route,p))??
     yardDispatchHaul('pack',t,p=>at(route,p));
    depth=pin[1]+5;
    break;
   default:continue;
  }
  if(haul){pin=haul.cargo;depth=Math.max(haul.foot[1],haul.bed?haul.bed[1]+6:haul.foot[1])+.7}
  const {width,height}=material==='ingot'?{width:10.4,height:5.6}:plate?yardFinishedPlate:yardFinishedHousing;
  result.push({kind,material,pin,depth,mount,light,width,height,heading,park,haul,artPin,clip});
 }
 return result;
}

export function yardWorksPickupCrewAt(pose:YardWorksPose,cargo=yardWorksPayloads(pose),reduced=false){
 return yardPickupCrewKinds.map(kind=>{
  const haul=reduced?undefined:cargo.find(c=>c.haul?.walker.id===yardPickupCrewIds[kind])?.haul;
  return {walker:haul?.walker??yardPickupCrewIdleAt(kind,pose.time,reduced),haul};
 });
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
 if(power<=0||r<=0)return;
 ctx.save();ctx.translate(x,y);ctx.scale(r,r*vertical);
 ctx.globalAlpha*=power;
 const light=ctx.createRadialGradient(0,0,0,0,0,1);
 light.addColorStop(0,'rgba('+color+',1)');
 light.addColorStop(.26,'rgba('+color+',.6)');
 light.addColorStop(.68,'rgba('+color+',.11)');
 light.addColorStop(1,'rgba('+color+',0)');
 ctx.fillStyle=light;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
function speck(i:number){return ((Math.imul(i+4357,1597334677)>>>10)&1023)/1023}
function soot(ctx:CanvasRenderingContext2D,x:number,y:number,clock:number,power:number){
 const heat=Math.max(power,.26);
 // Layered dark charcoal furnace smoke & ash plumes drifting gently northeast
 for(let i=0;i<7;i++){
  const t=(clock*.46+i/7)%1+.0001;
  const drift=(t*4.6+Math.sin(i*1.9+clock*1.1)*t*1.6)*U;
  const lift=t*29*U;
  const r=(1.9+t*5.4)*U;
  glow(ctx,x+drift,y-lift,r,'92,80,70',.34*heat*(1-t)**1.35,.84);
  glow(ctx,x+drift*.85,y-lift*.92,r*.68,'165,150,132',.20*heat*(1-t)**1.6,.82);
 }
 // Subtle glowing chimney embers lifting out of the stack while smelting hot
 if(power>.52){
  for(let i=0;i<4;i++){
   const t=(clock*(1.15+speck(i+4)*.45)+i*.27)%1;
   const ex=x+(Math.sin(clock*3.2+i*2.5)*2.1+t*2.8)*U;
   const ey=y-(1.5+t*18)*U;
   ctx.fillStyle=`rgba(255,${150+Math.floor(speck(i+9)*75)},58,${(1-t)*power*.85})`;
   ctx.beginPath();ctx.ellipse(ex,ey,.36*U,.36*U,0,0,Math.PI*2);ctx.fill();
  }
 }
}
function slag(ctx:CanvasRenderingContext2D,x:number,y:number,clock:number,power:number){
 const count=14;
 for(let i=0;i<count;i++){
  const a=(clock*(2.65+speck(i)*.8)+i/count)%1;
  if(a>.74)continue;
  const dx=(speck(i*3)-.42)*27,dy=8+speck(i*6+4)*16;
  const sx=x+dx*a*U,sy=y+(-dy*a+a*a*23)*U;
  ctx.fillStyle='rgba(255,'+(162+Math.floor(speck(i+8)*80))+',69,'+(1-a/.76)*power+')';
  ctx.beginPath();ctx.ellipse(sx,sy,(.38+speck(i)*.36)*U,.36*U,0,0,Math.PI*2);ctx.fill();
 }
}

// Traced conduit routes are built from small strips of actual painted steel.
// The narrow darker shoulder sits under the textured support, not on top of
// the player. The two hoists and near transfer positions supply readable depth.
const cartRoute=yardDispatchTracks.cart.path;
const cartDockPads=[cartRoute[0],cartRoute[cartRoute.length-1]].map(([x,y])=>box(x-18,y-7,36,15));
const cartWheelWear=box(1057,581,36,47);
// Dust from unloading and boot wear bridge the landing and the raised tool pad.
// Keep this in the floor pass: no new texture, collider or foreground occlusion.
const [landingU,landingV]=yardDownhillTablePin;
const groundWear:readonly [Piece,YardBox,number][]=[
 ['ruts',box(1110,515,148,160),.58],
 ['ruts',box(902,548,190,132),.22],
 ['ruts',box(283,692,188,161),.47],
 ['ash',box(784,386,118,34),.46],
 ['ash',box(landingU-19,landingV-1,47,32),.29],
 ['ash',box(landingU-32,landingV+17,40,22),.17],
 ['ash',box(308,380,353,23),.39],
 ['oil',box(935,495,48,24),.53],
 ['oil',box(853,728,102,39),.59],
 ['oil',box(1159,645,96,37),.64],
];
export function drawYardWorksGround(ctx:CanvasRenderingContext2D,images:Images,view:YardBox){
 const apron=box(lowerPressApron.x,lowerPressApron.y,lowerPressApron.width,lowerPressApron.height);
 const bed=images[key('press-apron')];
 if(bed&&yardOverlaps(view,apron))ctx.drawImage(bed,apron.x,apron.y,apron.width,apron.height);
 // Matching stoned set-down pads and compressed dirt make the open packing
 // lane legible as a place the cart actually uses, without blocking walkers.
 const wheelDust=images[key('ruts')];
 if(wheelDust&&yardOverlaps(view,cartWheelWear)){
  const b=cartWheelWear;
  ctx.save();
  ctx.globalAlpha*=.36;
  ctx.drawImage(wheelDust,b.x,b.y,b.width,b.height);
  ctx.restore();
 }
 if(bed)for(const mark of cartDockPads)if(yardOverlaps(view,mark)){
  ctx.save();
  // Soft rounded compaction footprint so staging spots blend naturally into yard soil
  ctx.beginPath();
  ctx.ellipse(mark.x+mark.width*.5,mark.y+mark.height*.5,mark.width*.48,mark.height*.46,0,0,Math.PI*2);
  ctx.clip();
  ctx.globalAlpha*=.38;
  ctx.drawImage(bed,mark.x,mark.y,mark.width,mark.height);
  ctx.restore();
 }
 for(const [name,b,a] of groundWear){
  const image=images[key(name)];
  if(!image||!yardOverlaps(view,b))continue;
  ctx.save();ctx.globalAlpha*=a;ctx.drawImage(image,b.x,b.y,b.width,b.height);ctx.restore();
 }
}

export function yardWorksDrawables(ctx:CanvasRenderingContext2D,images:Images,view:YardBox,clock:number,reduced:boolean):Draw[]{
 const draws:Draw[]=[];
 if(!resources.some(([,b])=>yardOverlaps(view,b,96))&&!Object.keys(visibleYardOreConveyorSources(view)).length&&!Object.keys(visibleYardDownhillSources(view)).length)return draws;
 const shift=yardWorksAt(clock,reduced),t=reduced?0:Math.max(0,clock);
 const m=yardMineLiftAt(shift,reduced);
 draws.push(...yardOreConveyorDrawables(ctx,images,view,shift,clock,reduced),
  ...yardIngotCastingDrawables(ctx,images,view,shift,clock,reduced),
  ...yardWorksMotionFxDrawables(ctx,view,shift,reduced,yardWorksMaterialContact),
  ...yardDownhillDrawables(ctx,images,view,shift.time,reduced,
   Math.floor((t+yardWorksPhaseOffsetSeconds)/yardWorksCadenceSeconds)));
 bounded(draws,view,mine,mineLiftDepth,()=>{
  // The original sheave rim and bearing are retained; animate only their
  // inset behind the hub, not a generic wheel over the painted housing.
  const wheel=images[key('ref-wheel')];
  if(wheel){
   const p=yardPoint(shaft.wheelX,shaft.wheelY);
   ctx.save();ctx.translate(p.x,p.y);
   const px=U;
   ctx.beginPath();ctx.moveTo(-11*px,-21*px);ctx.lineTo(12*px,-21*px);
   ctx.lineTo(12*px,-3*px);ctx.lineTo(1.4*px,-3*px);ctx.lineTo(1.4*px,21*px);
   ctx.lineTo(-11*px,21*px);ctx.closePath();ctx.clip();ctx.scale(.48,1);
   ctx.beginPath();ctx.arc(0,0,shaft.wheelRadius*U,0,Math.PI*2);ctx.clip();
   ctx.rotate(m.wheelRadians);centered(ctx,wheel,0,0,shaft.wheelRadius*2*U,shaft.wheelRadius*2*U);
   ctx.restore();
  }
  const foot=yardPoint(m.u,m.v);
  ctx.save();clipBox(ctx,mineSlot);
  // Subtle subterranean amber lamp glow rising out of the dark mine shaft pit
  const pit=yardPoint(shaft.slotX,shaft.slotBase-16);
  glow(ctx,pit.x,pit.y,17*U,'255,148,58',.16+.14*Math.sin(t*1.6+1),.85);
  // Painted wire ropes terminate on each visible lifting ear, not at
  // a fixed distance above the skip. Outline and highlight give depth.
  ctx.lineCap='round';
  const newCage=images[key(m.loaded?'mine-cage':'mine-cage-empty')]??images[key('mine-cage')];
  for(const [side,dy] of newCage?[[-1,-mineSkipPaint.height/2+3],[1,-mineSkipPaint.height/2+3]]:[[-1,-6.3],[1,-8.7]]){
   const fixed=yardPoint(shaft.slotX+side*4.6,shaft.slotTop);
   const lug=yardPoint(...mineSkipContact(m,side*(newCage?4.6:8.2),dy));
   for(const [paint,width,off] of [['#2c251f',1.55,0],['#82694f',.88,0],['#c9ab82',.36,-.29]] as const){
    ctx.lineWidth=width*U;ctx.strokeStyle=paint;
    ctx.beginPath();ctx.moveTo(fixed.x+off*U,fixed.y);ctx.lineTo(lug.x+off*U,lug.y);ctx.stroke();
   }
   ctx.fillStyle='#ba986a';ctx.beginPath();ctx.ellipse(lug.x-.25*U,lug.y-.5*U,.74*U,.95*U,0,0,Math.PI*2);ctx.fill();
  }
  ctx.translate(foot.x,foot.y);ctx.rotate(m.tilt);
  if(newCage)centered(ctx,newCage,0,0,mineSkipPaint.width*U,mineSkipPaint.height*U);
  else sprite(ctx,images,'skip',0,0,mineSkipPaint.width,mineSkipPaint.height);
  ctx.restore();
  const [lu,lv]=refPin(256,301),lamp=yardPoint(lu,lv);
  glow(ctx,lamp.x,lamp.y,7.6*U,'255,170,80',.42,.76);
 });
 if(m.reserve&&m.tipTravel>=0){
  const p=m.tipTravel;
  // Reserve trips discharge into the same receiving hopper. There is
  // no lower chute, and the primary ore charge still has only one owner.
  const start=mineSkipContact(m,9,-15);
  const frac=Math.min(1,p/.44);
  const pin=blend(start,refPin(491,302),frac);
  if(p<.46)bounded(draws,view,box(pin[0]-13,pin[1]-11,26,22),mineLiftDepth+1,()=>{
   const im=images[key('ore')];
   if(!im)return;
   for(const [dx,dy,sc,spin] of [[-3.6,-2.1,.66,-1.6],[3.1,1.1,.58,2.0],[0,0,1,1.1]] as const){
    const c=yardPoint(pin[0]+dx*(.55+.45*frac),pin[1]+dy*(.5+.5*frac));
    ctx.save();ctx.translate(c.x,c.y);ctx.rotate(frac*spin*2.2);
    centered(ctx,im,0,0,13*sc*U,8*sc*U);
    ctx.restore();
   }
  });
 }
 bounded(draws,view,works,furnace.stageDepth,()=>{
  const fire=yardPoint(furnace.fireX,furnace.fireY);
  const hot=shift.furnace.heat;
  const pulse=reduced?1:.92+.08*Math.sin(t*9.4);
  glow(ctx,fire.x,fire.y+6*U,26*U,'255,127,46',.54*hot*pulse,.45);
  glow(ctx,fire.x,fire.y-1*U,14.5*U,'255,134,42',.95*hot*pulse,.90);
  glow(ctx,fire.x,fire.y-2*U,5.4*U,'255,224,116',.96*hot*pulse,.74);
  const flame=images[key('ref-flames')];
  // Keep furnace hearth flames roaring behind the crucible throughout smelting & pouring!
  if(flame&&hot>.22){
   const frame=reduced?1:Math.floor(t*7.5)%4;
   ctx.save();clipBox(ctx,box(furnace.fireX-22,furnace.fireY-17,45,25));
   ctx.globalAlpha*=Math.min(.96,hot*1.22);
   ctx.drawImage(flame,frame*240,0,240,154,fire.x-23*U,fire.y-19*U,46*U,28*U);
   ctx.restore();
  }
  if(!reduced&&(shift.furnace.phase==='charge'||shift.furnace.phase==='smelt'))
   slag(ctx,fire.x+U,fire.y,t,hot*(shift.furnace.phase==='charge'?.95:.55));
  // Spin the foundry's left air-intake blower impeller — speeds up dynamically as furnace heat rises!
  const fan=images[key('fan-blades')];
  if(fan){
   const fu=furnace.x+(26.5/842)*furnace.width,fv=furnace.y+(337/451)*furnace.height;
   const rx=(19.5/842)*furnace.width*U,ry=(22.5/451)*furnace.height*U;
   const fc=yardPoint(fu,fv);
   ctx.save();
   ctx.translate(fc.x,fc.y);
   ctx.beginPath();ctx.ellipse(0,0,rx,ry,0,0,Math.PI*2);ctx.clip();
   ctx.fillStyle='#16100b';ctx.fillRect(-rx,-ry,rx*2,ry*2);
   ctx.scale(rx/ry,1);
   ctx.rotate(reduced?.35:t*(3.8+hot*8.5));
   centered(ctx,fan,0,0,ry*2.02,ry*2.02);
   ctx.restore();
  }
 });
 bounded(draws,view,box(furnace.x,refV(-85),furnace.width,82),furnace.stageDepth,()=>{
  if(reduced)return;
  const chimney=yardPoint(...refPin(1061,-26));
  soot(ctx,chimney.x,chimney.y,t,shift.furnace.heat);
 });
 // These are the visible sources of the lower terrace's night pools:
 // bracket lanterns hang from the press frames and the pickup-belt shoe.
 for(const [i,{mount,floor}] of [lowerPickupLight,...lowerPressLights].entries()){
  const image=images[key('mine-lamp')],at=yardPoint(...mount);
  bounded(draws,view,box(mount[0]-7,mount[1]-8,14,18),floor[1]+.1,()=>{
   if(image)centered(ctx,image,at.x,at.y,11*U,10.6*U);
   glow(ctx,at.x+2.2*U,at.y+2*U,8.5*U,'255,176,81',i===0?.44:.32,.77);
  });
 }
 // Keep the press stamping ram & rotary mill chuck continuously mounted on
 // their steel drive shafts inside the open throats (no popping in/out),
 // plunging cleanly onto the workpiece during engagement with hot contact glow.
 for(const id of ['plates-line','actuator-line'] as const){
  const station=shift.stations[id],cell=cells[id];
  const isPress=id==='plates-line';
  const engage=station.active&&station.progress>=pressStart&&station.progress<=.42
   ?yardWorksToolEngagement(station.progress):0;
  bounded(draws,view,cell.mouth,cell.depth+.18,()=>{
   const p=yardPoint(cell.bed[0],cell.bed[1]);
   const idleBreath=reduced||engage>0?0:Math.sin(t*(isPress?2.1:2.6)+(isPress?0:1.7))*.22;
   const dy=(cell.openOffset+idleBreath+engage*cell.throw)*U;
   const headY=p.y+dy;
   ctx.save();clipBox(ctx,cell.mouth);
   // Forged vertical piston/spindle rod connecting the moving die cleanly to the upper crown
   const rodW=(isPress?2.6:3.1)*U,rodTop=cell.mouth.y-2*U,rodH=Math.max(0,headY-rodTop);
   const rodGrad=ctx.createLinearGradient(p.x-rodW*.5,0,p.x+rodW*.5,0);
   rodGrad.addColorStop(0,'#271d16');rodGrad.addColorStop(.32,'#8b755b');
   rodGrad.addColorStop(.62,'#5e4938');rodGrad.addColorStop(1,'#1e1611');
   ctx.fillStyle=rodGrad;
   ctx.fillRect(p.x-rodW*.5,rodTop,rodW,rodH);
   ctx.strokeStyle='#19120d';ctx.lineWidth=.38*U;
   ctx.strokeRect(p.x-rodW*.5,rodTop,rodW,rodH);
   if(engage>.42){
    glow(ctx,p.x,p.y-.8*U,(isPress?8.2:9.0)*U,isPress?'255,176,78':'255,192,108',engage*.52,.55);
   }
   sprite(ctx,images,isPress?'ram':'chuck',p.x,headY,cell.size[0],cell.size[1]);
   // Crisp spinning cutter glint on the rotary mill chuck while machining the billet
   if(!isPress&&!reduced&&engage>.35){
    const phase=(t*18)%1;
    ctx.strokeStyle=`rgba(255,232,175,${engage*.68})`;
    ctx.lineWidth=.42*U;
    for(let k=0;k<3;k++){
     const gx=p.x+(-3.2+((phase+k/3)%1)*6.4)*U;
     ctx.beginPath();ctx.moveTo(gx,headY+1.1*U);ctx.lineTo(gx+.9*U,headY+1.9*U);ctx.stroke();
    }
   }
   ctx.restore();
  });
 }

 const qc=shift.stations.inspection;
 bounded(draws,view,quality,574,()=>{
  // Animated roller sheen waves & motor status lamp on the lower-sorter inspection deck
  const beltLeft=yardPoint(976.5,563.5),beltRight=yardPoint(1011.5,563.5);
  const motorLamp=yardPoint(1017.2,562.2);
  if(qc.active&&!reduced){
   const wave=(t*2.6)%1;
   for(let i=0;i<7;i++){
    const f=(i+.5)/7;
    const dist=Math.abs(((f-wave+1)%1)-.5);
    const glint=Math.max(0,1-dist*4.8);
    if(glint<=.02)continue;
    const rx=beltLeft.x+(beltRight.x-beltLeft.x)*f;
    ctx.strokeStyle=`rgba(235,212,175,${glint*.46})`;
    ctx.lineWidth=.85*U;
    ctx.beginPath();ctx.moveTo(rx-1.2*U,beltLeft.y-3.4*U);ctx.lineTo(rx+1.1*U,beltLeft.y+2.5*U);ctx.stroke();
   }
  }
  // Subtle status indicator on the sorter drive motor (steady amber idle, bright cyan-gold scanning)
  glow(ctx,motorLamp.x,motorLamp.y,(qc.active?3.6:2.2)*U,qc.active?'132,226,255':'255,168,72',qc.active?.58:.32,.85);
  if(!qc.active)return;
  const scanX=inspection[0]-5.5+Math.sin(qc.progress*Math.PI*2)*5.2;
  const p=yardPoint(scanX,inspection[1]-2.4);
  glow(ctx,p.x,p.y,15.5*U,'106,204,242',.68,.50);
  if(!reduced){
   glow(ctx,p.x,p.y,5.0*U,'196,244,255',.68,.28);
   ctx.strokeStyle='rgba(174,242,255,.72)';ctx.lineWidth=.58*U;
   ctx.beginPath();ctx.moveTo(p.x-2.4*U,p.y-3.5*U);ctx.lineTo(p.x+2.4*U,p.y+2.4*U);ctx.stroke();
  }
 });
 const payloads=yardWorksPayloads(shift);
 const pickupCrew=yardWorksPickupCrewAt(shift,payloads,reduced);
 const working=new Set(payloads.map(c=>c.haul?.walker.id));
 draws.push(...residentDrawables(ctx,images,yardDispatchCrew(shift.time,reduced).filter(r=>!working.has(r.id)),view,reduced));
 const emptyCart=yardEmptyDispatchCart(shift.time,reduced);
 if(!working.has(emptyCart.walker.id))draws.push(...drawYardWorksHauler(ctx,images,view,emptyCart,reduced));
 draws.push(...residentDrawables(ctx,images,pickupCrew.filter(c=>!c.haul).map(c=>c.walker),view,reduced));
 for(const cargo of payloads){
  const [u,v]=cargo.artPin??cargo.pin,{x,y}=yardPoint(u,v);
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
