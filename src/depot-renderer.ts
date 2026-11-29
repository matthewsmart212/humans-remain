import {type DepotImage} from './depot-art';
import {DEPOT_VIEW_BOUNDS,depotOverlaps,depotTerrainVisible,drawDepotSurface} from './depot-ground';
import {DEPOT_CAGE_RAIL,DEPOT_CAGE_WICKET,DEPOT_WORKSHOP_HATCH,DEPOT_CHARGERS,DEPOT_FENCE,DEPOT_POINTS,DEPOT_RAIL,DEPOT_SERVICE_BARRIER,DEPOT_VANS,DEPOT_WORKSHOP,depotEnabled,depotServiceGateOpen,depotLength,depotPoint,depotWorkshopCutaway} from './depot-layout';
import {PATCH_SCENERY_FRAMES} from './patch-art';
import type {World} from './survival-engine';
import type {FoliageViewport} from './foliage-renderer';

type Point={x:number;y:number};
type Box=Point&{width:number;height:number};
type Crop=readonly [number,number,number,number];
type Images=Record<string,HTMLImageElement>;
type Draw={y:number;layer?:number;draw:()=>void};
type Prop={art:DepotImage;foot:Point;bounds:Box;crop?:Crop;flip?:boolean;angle?:number};
type Fence={a:Point;b:Point;bounds:Box};

function sprite(art:DepotImage,foot:Point,w:number,h:number,u=.5,v=.92,options:Pick<Prop,'flip'|'crop'|'angle'>={}):Prop{
 const width=depotLength(w),height=depotLength(h);
 return {art,foot,bounds:{x:foot.x-u*width,y:foot.y-v*height,width,height},...options};
}
const at=(x:number,y:number)=>depotPoint(x,y);
const gateWest=DEPOT_FENCE[2][0],gateEast=DEPOT_FENCE[1][DEPOT_FENCE[1].length-1];
const tower=at(9130,-1835);
const props:Prop[]=[
 sprite('depotPier',gateWest,174,236,.24,.98),
 sprite('depotPier',gateEast,174,236,.76,.98,{flip:true}),
 sprite('depotTower',tower,155,341,.48,.96),
 sprite('depotGantry',at(8844,-2673),328,285,.5,.93),
 sprite('depotRack',at(8650,-2420),179,116,.5,.89),
 sprite('depotCrusher',at(8795,-2475),322,238,.5,.83),
 sprite('depotDock',at(10870,-2540),450,297,.55,.86),
 sprite('depotSubstation',at(10740,-3155),443,393,.5,.944),
 sprite('depotStore',at(9025,-2885),289,289,.5,.83),
 sprite('depotRailWagon',at(11975,-2500),178,414,.5,.60,{angle:-.11}),
 sprite('depotShed',at(9590,-1275),262,197,.5,.89),
 ...DEPOT_VANS.map((p,i)=>sprite('depotVan',p,279,163,.55,.77,{flip:i===1})),
 ...DEPOT_CHARGERS.map(p=>sprite('depotCharger',p,65,124,.5,.94)),
];
const bayFloor=DEPOT_CHARGERS.map(p=>({x:p.x-depotLength(68),y:p.y-depotLength(48),width:depotLength(137),height:depotLength(172)}));
for(const i of [1,4,6,8]){
 const p=DEPOT_CHARGERS[i];
 props.push(sprite('depotDormantRobot',{x:p.x+depotLength(21),y:p.y+depotLength(81)},139,139,.5,.89,{flip:i%2===0}));
}
bayFloor.push(...DEPOT_VANS.map(p=>({x:p.x-depotLength(168),y:p.y-depotLength(68),width:depotLength(295),height:depotLength(128)})));
// Real salvage and cable-works props. Group parts into working islands and
// leave the three authored routes through this section free of visual clutter.
const salvage:[DepotImage,number,number,number,number][]=[
 ['depotPipes',8550,-2310,154,122],['depotPipes',8640,-2335,126,100],
 ['depotSheets',9050,-2385,149,118],['depotSalvage',9110,-2430,118,93],
 ['depotSheets',9060,-2510,120,95],['depotSalvage',8595,-2520,124,98],
 ['depotPipes',9180,-2810,102,81],['depotSalvage',8420,-1380,71,56],
];
for(const [art,x,y,w,h] of salvage)props.push(sprite(art,at(x,y),w,h,.5,.8));
type Tool=keyof typeof PATCH_SCENERY_FRAMES;
function tool(kind:Tool,x:number,y:number,width:number){
 const crop=PATCH_SCENERY_FRAMES[kind];
 return sprite('depotTools',at(x,y),width,width*crop[3]/crop[2],.5,.88,{crop});
}
props.push(tool('sign',8840,-1135,70),tool('sign',8310,-1970,58),tool('parcel',10780,-2465,100),
 tool('parcel',10890,-2350,88),tool('gear',8755,-2280,51),tool('brake',8510,-1450,43),
 tool('parcel',10555,-3070,100),tool('parcel',10585,-3010,68),tool('parcel',8949,-2797,78),
 tool('ropeDrag',8400,-1890,98),tool('slack',8490,-1850,130),tool('taut',10410,-2180,90));

const laneWear:Prop[]=[
 {...tool('tread',9000,-1080,130),angle:-.88},{...tool('tread',9058,-1165,108),angle:-.85},
 {...tool('scrape',9130,-1225,137),angle:-.74},{...tool('tread',9228,-1330,114),angle:-.7},
 {...tool('scrape',9475,-1470,122),angle:-.26},{...tool('puddle',8870,-1240,85),angle:.1},
 {...tool('tread',9700,-1375,108),angle:.09},{...tool('scrape',8725,-2260,138),angle:-.4},
];
const contactSize:Partial<Record<DepotImage,readonly [number,number]>>={
 depotPier:[.25,.048],depotVan:[.38,.10],depotCharger:[.38,.048],depotTower:[.37,.055],
 depotCrusher:[.36,.086],depotSubstation:[.38,.065],depotRack:[.39,.070],depotDock:[.4,.065],
 depotStore:[.33,.063],depotDormantRobot:[.25,.048],
};
function drawContacts(ctx:CanvasRenderingContext2D,images:Images,view:FoliageViewport){
 ctx.save();
 for(const p of props){
  const size=contactSize[p.art];
  if(!size||!images[p.art]||!depotOverlaps(view,p.bounds))continue;
  const rx=p.bounds.width*size[0],ry=p.bounds.height*size[1];
  const x=p.foot.x,y=p.foot.y;
  for(const [scale,color] of [[1,'#2629201e'],[.69,'#26251e29']] as const){
   ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(x,y,rx*scale,ry*scale,0,0,Math.PI*2);ctx.fill();
  }
 }
 ctx.restore();
}
function drawProp(ctx:CanvasRenderingContext2D,images:Images,p:Prop){
 const im=images[p.art];if(!im)return;
 const b=p.bounds;
 ctx.save();
 if(p.angle){ctx.translate(p.foot.x,p.foot.y);ctx.rotate(p.angle);ctx.translate(-p.foot.x,-p.foot.y)}
 if(p.flip){ctx.translate(b.x*2+b.width,0);ctx.scale(-1,1)}
 if(p.crop)ctx.drawImage(im,...p.crop,b.x,b.y,b.width,b.height);
 else ctx.drawImage(im,b.x,b.y,b.width,b.height);
 ctx.restore();
}

function makeFence(a:Point,b:Point):Fence[]{
 const count=Math.max(1,Math.round(Math.hypot(b.x-a.x,b.y-a.y)/depotLength(161)));
 const panels:Fence[]=[];
 for(let i=0;i<count;i++){
  const left={x:a.x+(b.x-a.x)*i/count,y:a.y+(b.y-a.y)*i/count};
  const right={x:a.x+(b.x-a.x)*(i+1)/count,y:a.y+(b.y-a.y)*(i+1)/count};
  panels.push({a:left,b:right,bounds:{x:Math.min(left.x,right.x)-12,y:Math.min(left.y,right.y)-140,
   width:Math.abs(left.x-right.x)+24,height:Math.abs(left.y-right.y)+154}});
 }
 return panels;
}
const fences=DEPOT_FENCE.flatMap(line=>line.slice(1).flatMap((b,i)=>makeFence(line[i],b)));
const serviceFence=makeFence(DEPOT_SERVICE_BARRIER[0],DEPOT_SERVICE_BARRIER[1]);
function drawFence(ctx:CanvasRenderingContext2D,image:HTMLImageElement,panel:Fence){
 const [start,end]=panel.a.x<=panel.b.x?[panel.a,panel.b]:[panel.b,panel.a];
 // Shear only the mesh span along its ground line. Every post remains upright.
 // Edge-on bays retain a narrow projected side at the physical wire.
 const span=Math.max(depotLength(13),end.x-start.x);
 const sx=span/(.965-.035),sy=depotLength(111)/.60;
 const shear=(end.y-start.y-sy*(.99-.603))/(.965-.035);
 ctx.save();ctx.transform(sx,shear,0,sy,start.x-sx*.035,start.y-shear*.035-sy*.603);
 ctx.drawImage(image,0,0,1,1);ctx.restore();
}
function line(ctx:CanvasRenderingContext2D,a:Point,b:Point,width:number,color:string){
 ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
}
type Track={start:Point;end:Point;length:number;bounds:Box;nx:number;ny:number};
const tracks:Track[]=DEPOT_RAIL.flatMap(path=>path.slice(1).map((end,i)=>{
 const start=path[i],dx=end.x-start.x,dy=end.y-start.y,length=Math.hypot(dx,dy);
 return {start,end,length,nx:-dy/length,ny:dx/length,bounds:{x:Math.min(start.x,end.x)-60,y:Math.min(start.y,end.y)-60,width:Math.abs(dx)+120,height:Math.abs(dy)+120}};
}));
function drawRails(ctx:CanvasRenderingContext2D,track:HTMLImageElement|undefined,view:FoliageViewport){
 for(const s of tracks){
  if(!depotOverlaps(view,s.bounds))continue;
  const {start:a,end:b,nx,ny,length}=s,dx=(b.x-a.x)/length,dy=(b.y-a.y)/length;
  const shifted=(p:Point,n:number)=>({x:p.x+nx*n,y:p.y+ny*n});
  // Skip sleepers outside the viewport on long pieces of the master rail line.
  const reach=Math.hypot(view.width,view.height)*.5+65;
  const along=(view.x+view.width/2-a.x)*dx+(view.y+view.height/2-a.y)*dy;
  if(track){
   const sections=Math.max(1,Math.round(length/depotLength(182))),pitch=length/sections;
   const first=Math.max(0,Math.floor((along-reach)/pitch)),last=Math.min(sections,Math.ceil((along+reach)/pitch));
   ctx.save();
   ctx.transform(nx,ny,dx,dy,a.x,a.y);
   for(let j=first;j<last;j++)ctx.drawImage(track,-depotLength(61),j*pitch,depotLength(122),pitch+.35);
   ctx.restore();continue;
  }
  const pitch=depotLength(36),first=Math.max(0,Math.floor((along-reach)/pitch)),last=Math.min(Math.ceil(length/pitch),Math.ceil((along+reach)/pitch));
  for(let j=first;j<last;j++){
   const t=(j+.5)*pitch;if(t>=length)break;
   const p={x:a.x+dx*t,y:a.y+dy*t};
   const far=shifted(p,-depotLength(52)),near=shifted(p,depotLength(52));
   line(ctx,far,near,12,'#352d26');line(ctx,{x:far.x,y:far.y-1.8},{x:near.x,y:near.y-1.8},7,j%4===1?'#735d44':'#675741');
  }
  for(const d of [-depotLength(37),depotLength(37)]){
   const u=shifted(a,d),v=shifted(b,d);line(ctx,u,v,7,'#514137');
   line(ctx,{x:u.x-1.1,y:u.y-1.1},{x:v.x-1.1,y:v.y-1.1},2.5,'#b3a98c');
  }
 }
}
function markings(ctx:CanvasRenderingContext2D,view:FoliageViewport){
 ctx.save();ctx.strokeStyle='#cba24d88';ctx.lineWidth=3.5;
 ctx.setLineDash([43,4,17,3,9,2]);
 for(const b of bayFloor)if(depotOverlaps(view,b))ctx.strokeRect(b.x,b.y,b.width,b.height);
 ctx.restore();
}

const pedestal=sprite('depotSwitch',DEPOT_POINTS.scanner,47,107,.48,.96);
const cageRail=DEPOT_CAGE_RAIL.flatMap(line=>line.slice(1).flatMap((b,i)=>makeFence(line[i],b)));
const cageWicket=makeFence(DEPOT_CAGE_WICKET[0],DEPOT_CAGE_WICKET[1]);
const hatchGate=makeFence(DEPOT_WORKSHOP_HATCH[0],DEPOT_WORKSHOP_HATCH[1]);
function safetyRail(ctx:CanvasRenderingContext2D,p:Fence){
 const height=depotLength(47);
 for(const foot of [p.a,p.b]){
  const head={x:foot.x,y:foot.y-height};
  line(ctx,foot,head,7,'#49392a');line(ctx,{x:foot.x-1,y:foot.y-3},head,3,'#b78e4d');
 }
 for(const h of [.52,1]){
  const a={x:p.a.x,y:p.a.y-height*h},b={x:p.b.x,y:p.b.y-height*h};
  line(ctx,a,b,6,'#583e28');line(ctx,{x:a.x,y:a.y-1.5},{x:b.x,y:b.y-1.5},2.5,'#bd965d');
 }
}
const leftBank=sprite('depotReceivers',at(9528,-2990),258,259,.34,.84);
const cabinet=sprite('depotCabinet',DEPOT_POINTS.cabinet,85,175,.5,.96);
const hallWidth=depotLength(1146),hallHeight=hallWidth*980/1280;
// Both paintings share the projected south sill, 92% down the texture.
const workshopBounds={x:DEPOT_WORKSHOP.x+(DEPOT_WORKSHOP.width-hallWidth)/2,
 y:DEPOT_WORKSHOP.y+DEPOT_WORKSHOP.height-hallHeight*.92,width:hallWidth,height:hallHeight};
const emptyCabinet:Prop={...cabinet,art:'depotEmptyCabinet'};
const lens={x:tower.x+depotLength(29.5),y:tower.y-depotLength(295)};
function showCutaway(w:World){
 return depotWorkshopCutaway(w.player)||(depotServiceGateOpen(w)&&Math.hypot(w.player.x-DEPOT_POINTS.serviceHatch.x,w.player.y-DEPOT_POINTS.serviceHatch.y)<depotLength(150));
}
const beamBounds={x:lens.x-depotLength(24),y:lens.y-depotLength(185),width:depotLength(705),height:depotLength(730)};
function searchBeam(ctx:CanvasRenderingContext2D,w:World,view:FoliageViewport,opacity:number){
 if(!depotOverlaps(view,beamBounds))return;
 const angle=w.weather?.reducedMotion ? .4 : .38+.48*Math.sin(w.tick/60*.33);
 const dx=Math.cos(angle),dy=Math.sin(angle),r=depotLength(630);
 ctx.save();ctx.globalAlpha*=opacity;
 const gradient=ctx.createLinearGradient(lens.x,lens.y,lens.x+dx*r,lens.y+dy*r);
 gradient.addColorStop(0,'#ffd59129');gradient.addColorStop(.30,'#ffe9b91b');gradient.addColorStop(.78,'#ffe9bd0a');gradient.addColorStop(1,'#fff3d000');
 ctx.fillStyle=gradient;
 for(const half of [.123,.098,.077,.052]){
  ctx.beginPath();ctx.moveTo(lens.x,lens.y);
  ctx.lineTo(lens.x+Math.cos(angle-half)*r,lens.y+Math.sin(angle-half)*r);
  ctx.lineTo(lens.x+Math.cos(angle+half)*r,lens.y+Math.sin(angle+half)*r);ctx.closePath();ctx.fill();
 }
 ctx.restore();
}
export function drawDepotNightBeam(ctx:CanvasRenderingContext2D,w:World,view:FoliageViewport,amount:number){
 if(amount>0&&!w.scene&&depotEnabled(w.layout))searchBeam(ctx,w,view,amount*.91);
}

export function drawDepotGround(ctx:CanvasRenderingContext2D,images:Images,w:World,view:FoliageViewport){
 const visible=!w.scene&&depotEnabled(w.layout)&&depotTerrainVisible(view,450);
 (ctx as CanvasRenderingContext2D&{requestDepotArtwork?:(visible:boolean)=>void}).requestDepotArtwork?.(visible);
 if(!visible)return;
 drawDepotSurface(ctx,images,view);drawRails(ctx,images.depotTrack,view);markings(ctx,view);
 ctx.save();ctx.globalAlpha*=.61;
 for(const mark of laneWear)if(depotOverlaps(view,mark.bounds,45))drawProp(ctx,images,mark);
 ctx.restore();drawContacts(ctx,images,view);
 if(images.depotInterior&&depotOverlaps(view,workshopBounds)&&showCutaway(w)){
  const b=workshopBounds,im=images.depotInterior;
  if(!depotServiceGateOpen(w))ctx.drawImage(im,b.x,b.y,b.width,b.height);
  else{
   const top=DEPOT_WORKSHOP_HATCH[0].y,bottom=DEPOT_WORKSHOP_HATCH[1].y;
   const sill=DEPOT_WORKSHOP.x+depotLength(27);
   // Open the west jamb in the registered cutaway painting and reveal the gravel outside.
   const strips=[[b.x,b.y,b.width,top-b.y],[sill,top,b.x+b.width-sill,bottom-top],[b.x,bottom,b.width,b.y+b.height-bottom]];
   for(const [x,y,width,height] of strips)ctx.drawImage(im,(x-b.x)*1280/b.width,(y-b.y)*980/b.height,width*1280/b.width,height*980/b.height,x,y,width,height);
  }
 }
}

export function addDepotDrawables(ctx:CanvasRenderingContext2D,images:Images,w:World,view:FoliageViewport,draws:Draw[]){
 if(w.scene||!depotEnabled(w.layout)||!depotOverlaps(view,DEPOT_VIEW_BOUNDS,450))return;
 for(const p of props)if(images[p.art]&&depotOverlaps(view,p.bounds,8))draws.push({y:p.foot.y,draw:()=>drawProp(ctx,images,p)});
 if(images.depotFence){
  const addPanel=(p:Fence)=>{if(depotOverlaps(view,p.bounds)){
   // At an oblique bay, use the feet on the survivor's column to sort its wire.
   const t=Math.max(0,Math.min(1,(w.player.x-p.a.x)/(p.b.x-p.a.x||1)));
   const y=Math.abs(p.a.x-p.b.x)<14?(p.a.y+p.b.y)/2:p.a.y+(p.b.y-p.a.y)*t;
   draws.push({y,draw:()=>drawFence(ctx,images.depotFence,p)});
  }};
  fences.forEach(addPanel);
  if(!depotServiceGateOpen(w))serviceFence.forEach(addPanel);
 }
 if(images.depotTower)draws.push({y:tower.y+.01,draw:()=>searchBeam(ctx,w,view,1)});
 if(!depotOverlaps(view,workshopBounds))return;
 if(showCutaway(w)){
  for(const p of [leftBank,pedestal,(depotServiceGateOpen(w)&&images.depotEmptyCabinet)?emptyCabinet:cabinet])if(images[p.art])draws.push({y:p.foot.y,draw:()=>drawProp(ctx,images,p)});
  const addRail=(rail:Fence)=>draws.push({y:(rail.a.y+rail.b.y)/2,draw:()=>safetyRail(ctx,rail)});
  cageRail.forEach(addRail);
  if(!depotServiceGateOpen(w)){cageWicket.forEach(addRail);hatchGate.forEach(addRail)}
  if(w.patchQuest?.depotCabinetScanned&&!w.patchQuest.servoClaimed){
   draws.push({y:cabinet.foot.y+.01,draw:()=>{
    const b=cabinet.bounds,r=depotLength(22),x=b.x+b.width*.76,y=b.y+b.height*.25;
    ctx.save();const halo=ctx.createRadialGradient(x,y,0,x,y,r);
    halo.addColorStop(0,'#fff5bd');halo.addColorStop(.2,'#ffc954aa');halo.addColorStop(1,'#ffb94e00');
    ctx.fillStyle=halo;ctx.fillRect(x-r,y-r,2*r,2*r);ctx.restore();
   }});
  }
 }else if(images.depotWorkshop){
  const b=workshopBounds;draws.push({y:DEPOT_WORKSHOP.y+DEPOT_WORKSHOP.height,draw:()=>ctx.drawImage(images.depotWorkshop,b.x,b.y,b.width,b.height)});
 }
}

export function depotNightLights(w:World,view:FoliageViewport){
 if(w.scene||!depotEnabled(w.layout)||!depotOverlaps(view,DEPOT_VIEW_BOUNDS))return [];
 return [
  {...lens,radius:190,strength:.75},
  ...[gateWest,gateEast].map(p=>({x:p.x,y:p.y-depotLength(153),radius:178,strength:.88})),
  {x:DEPOT_POINTS.workshopDoor.x,y:DEPOT_POINTS.workshopDoor.y-depotLength(115),radius:260,strength:.84},
  ...[0,4,7].map(i=>({x:DEPOT_CHARGERS[i].x,y:DEPOT_CHARGERS[i].y-depotLength(91),radius:115,strength:.64})),
 ];
}

export const depotWeatherShelter:[number,number][]=[
 [workshopBounds.x,workshopBounds.y+workshopBounds.height*.26],
 [workshopBounds.x+workshopBounds.width,workshopBounds.y+workshopBounds.height*.23],
 [workshopBounds.x+workshopBounds.width,workshopBounds.y+workshopBounds.height*.91],
 [workshopBounds.x,workshopBounds.y+workshopBounds.height*.91],
];
