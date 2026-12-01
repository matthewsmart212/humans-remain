import {drawDepotHatches} from './depot-shaft';
import {DEPOT_WAGONS} from './depot-rail-plan';
import {drawDepotRails} from './depot-rail-renderer';
import {depotCabinetUnlocked} from './depot-raid-state';
import {drawDepotLeafFloor} from './depot-autumn';
import {type DepotImage} from './depot-art';
import {addDepotFence,addDepotGateDoors,clipDepotGatePier,drawDepotFenceShadows,drawDepotGatePier,eastGateFoot,westGateFoot} from './depot-perimeter';
import {DEPOT_VIEW_BOUNDS,depotOverlaps,depotTerrainVisible,drawDepotSurface} from './depot-ground';
import {DEPOT_SHOP_ART_BOUNDS,DEPOT_SHOP_FLOOR,DEPOT_CHARGERS,DEPOT_RECEIVER_BERTHS,DEPOT_POINTS,DEPOT_YARD_FIXTURES,DEPOT_VANS,depotEnabled,depotServiceGateOpen,depotLength,depotPoint,depotWorkshopReveal} from './depot-layout';
import {PATCH_SCENERY_FRAMES} from './patch-art';
import type {World} from './survival-engine';
import type {FoliageViewport} from './foliage-renderer';

type Point={x:number;y:number};
type Box=Point&{width:number;height:number};
type Crop=readonly [number,number,number,number];
type Images=Record<string,HTMLImageElement>;
type Draw={y:number;layer?:number;draw:()=>void};
type Prop={art:DepotImage;foot:Point;bounds:Box;crop?:Crop;flip?:boolean;angle?:number};

function sprite(art:DepotImage,foot:Point,w:number,h:number,u=.5,v=.92,options:Pick<Prop,'flip'|'crop'|'angle'>={}):Prop{
 const width=depotLength(w),height=depotLength(h);
 return {art,foot,bounds:{x:foot.x-u*width,y:foot.y-v*height,width,height},...options};
}
const at=(x:number,y:number)=>depotPoint(x,y);
const tower=DEPOT_POINTS.searchTower;
const props:Prop[]=[
 // Distinct landmarks at the entry, winding station and wheel loading dock.
 sprite('depotWorksFixtures',DEPOT_YARD_FIXTURES.entranceSign,216,216*356/420,.50,.95,{crop:[3,3,420,356]}),
 sprite('depotWorksFixtures',DEPOT_YARD_FIXTURES.cableReel,110,110*339/300,.5,.90,{crop:[429,3,300,339]}),
 sprite('depotWorksFixtures',DEPOT_YARD_FIXTURES.wheelTrolley,143,143*344/380,.5,.85,{crop:[735,3,380,344]}),
 sprite('depotPier',westGateFoot,263,346,.28,.955),
 sprite('depotPierEast',eastGateFoot,221,346,.63,.95),
 sprite('depotTower',tower,221,424,.50,.947),
 sprite('depotPress',at(8600,-2615),345,310,.5,.87),
 sprite('depotGantry',at(8830,-2565),463,385,.5,.93),
 sprite('depotRack',at(8810,-2440),232,150,.5,.87),
 sprite('depotCrusher',at(8475,-2365),225,166,.5,.83),
 sprite('depotStore',at(8555,-1880),331,331,.5,.83),
 // Two sections of track serve the depot. One car stands at the dockside crane.
 sprite('depotDock',at(10870,-2540),563,372,.55,.86),
 ...DEPOT_WAGONS.map(w=>sprite('depotRailWagon',w.center,w.width,w.width*900/390,.55,.50,{angle:w.angle})),
 sprite('depotSubstation',at(10940,-3135),370,328,.5,.944),
 sprite('depotShed',at(9930,-1287),326,244,.5,.89),
 sprite('depotServiceCart',at(10405,-2470),275,173,.52,.86),
 sprite('depotYardVehicles',DEPOT_YARD_FIXTURES.dockLift,234,234*327/370,.62,.84,{crop:[4,4,370,327]}),
 sprite('depotYardVehicles',DEPOT_YARD_FIXTURES.scrapTruck,307,307*313/450,.50,.83,{crop:[378,4,450,313]}),
 ...DEPOT_VANS.map((p,i)=>sprite('depotVan',p,369,216,.55,.77,{flip:i===0})),
 ...DEPOT_CHARGERS.map(p=>sprite('depotCharger',p,81,154,.5,.94)),
 ...DEPOT_CHARGERS.map((p,i)=>sprite('depotIdleUnit',{x:p.x-depotLength(22),y:p.y+depotLength(108)},i===1?157:140,i===1?108:97,.5,.86,{flip:i===2})),
];
const bayFloor=DEPOT_CHARGERS.map(p=>({x:p.x-depotLength(110),y:p.y-depotLength(45),width:depotLength(213),height:depotLength(230)}));
// Real salvage and cable-works props. Group parts into working islands and
// leave the three authored routes through this section free of visual clutter.
const salvage:[DepotImage,number,number,number,number][]=[
 ['depotPipes',8520,-2470,76,60],['depotSheets',8470,-2550,65,49],
 ['depotSalvage',8645,-2360,51,40],['depotPipes',8710,-2410,81,64],
 ['depotSheets',8650,-2495,66,51],['depotSalvage',8410,-1380,47,37],
];
for(const [art,x,y,w,h] of salvage)props.push(sprite(art,at(x,y),w,h,.5,.8));
const furniture={
 lamp:[8,8,177,528],freight:[236,8,498,457],tank:[752,8,498,403],
} as const;
const lampFeet=[[8845,-2705],[9820,-2505],[10475,-2675],[11015,-2285],[10840,-1470],[10065,-1280],[8770,-1920],[10960,-3235]] as const;
function siteDetail(kind:keyof typeof furniture,x:number,y:number,width:number,flip=false){
 const crop=furniture[kind];
 return sprite('depotYardDetails',at(x,y),width,width*crop[3]/crop[2],kind==='lamp'?(flip ? .34 : .66):.5,kind==='lamp'?.95:.86,{crop,flip});
}
props.push(...lampFeet.map(([x,y],i)=>siteDetail('lamp',x,y,53,i%2===0)),
 siteDetail('tank',10830,-1310,250),siteDetail('tank',10645,-2787,212,true),
 siteDetail('freight',8735,-2510,90),siteDetail('freight',8575,-1995,91),
 siteDetail('freight',9045,-2220,101),siteDetail('freight',11040,-2590,135),
 siteDetail('freight',10955,-2580,99,true),siteDetail('freight',10864,-2320,88),
 siteDetail('freight',10530,-1550,98),siteDetail('freight',10070,-1250,98),
 siteDetail('freight',10526,-2700,112),siteDetail('freight',9380,-2695,94,true));
type Tool=keyof typeof PATCH_SCENERY_FRAMES;
function tool(kind:Tool,x:number,y:number,width:number){
 const crop=PATCH_SCENERY_FRAMES[kind];
 return sprite('depotTools',at(x,y),width,width*crop[3]/crop[2],.5,.88,{crop});
}
props.push(tool('sign',9370,-1580,58),tool('sign',8310,-1970,58),tool('parcel',10630,-2470,73),
 tool('gear',8740,-2380,42),tool('brake',8510,-1450,43),tool('parcel',10910,-3080,64),
 tool('ropeDrag',8400,-1890,98),tool('slack',8490,-1850,130),tool('slack',10250,-2390,119),
 tool('taut',8605,-2490,115),tool('gear',10624,-2605,37),tool('parcel',9845,-1302,68));

// Lay each charging lead from its pylon foot to the parked unit. The middle
// lead is coiled on the opposite side; all three sit beneath boots and wheels.
const chargingLeads=DEPOT_CHARGERS.map((p,i)=>{
 const length=depotLength(i===1?115:125),crop=PATCH_SCENERY_FRAMES.slack;
 const foot={x:p.x+depotLength(13),y:p.y-depotLength(4)};
 const bounds={x:foot.x,y:foot.y-depotLength(10),width:length,height:depotLength(i===1?22:31)};
 const prop={art:'depotTools',foot,bounds,crop,angle:i===1?1.66:1.84} satisfies Prop;
 const viewBounds={x:foot.x-depotLength(55),y:foot.y-depotLength(10),width:depotLength(95),height:depotLength(140)};
 return {prop,viewBounds};
});

const contactSize:Partial<Record<DepotImage,readonly [number,number]>>={
 depotYardVehicles:[.35,.095],depotWorksFixtures:[.39,.056],depotPier:[.22,.043],depotPierEast:[.27,.043],depotVan:[.38,.10],depotCharger:[.38,.048],depotTower:[.37,.055],
 depotCrusher:[.36,.086],depotSubstation:[.38,.065],depotRack:[.39,.070],depotDock:[.4,.065],
 depotGantry:[.40,.04],depotShed:[.31,.07],depotStore:[.33,.063],depotIdleUnit:[.34,.084],depotServiceCart:[.33,.063],
 depotPress:[.40,.082],depotYardDetails:[.30,.042],depotRailWagon:[.33,.069],
};
type SilhouetteContext=CanvasRenderingContext2D&{drawDepotShadow?:(image:HTMLImageElement,bounds:Box,crop:Crop|undefined,opacity:number)=>void};
function castShadow(ctx:SilhouetteContext,image:HTMLImageElement,p:Prop,strength:number){
 if(!ctx.drawDepotShadow)return;
 const {x,y}=p.foot,b=p.bounds;
 ctx.save();
 if(p.angle){ctx.translate(x,y);ctx.rotate(p.angle);ctx.translate(-x,-y)}
 // Sunlight strikes the northwest side. Project the silhouette onto the ground
 // about its own footing, preserving open gantry trusses and tall lamp shapes.
 ctx.transform(1,0,-.31,-.20,.31*y,1.20*y);
 if(p.flip){ctx.translate(b.x*2+b.width,0);ctx.scale(-1,1)}
 if(p.art==='depotPier'||p.art==='depotPierEast')clipDepotGatePier(ctx,p.art,b);
 ctx.drawDepotShadow(image,b,p.crop,strength*ctx.globalAlpha);ctx.restore();
}
function drawContacts(ctx:SilhouetteContext,images:Images,w:World,view:FoliageViewport){
 ctx.save();
 const daylight=1-(w.nightAmount??(w.phase==='night'?1:0))*.83;
 for(const p of props){
  const size=contactSize[p.art];
  if(!size||!depotOverlaps(view,p.bounds,95))continue;
  const image=images[p.art];if(!image)continue;
  castShadow(ctx,image,p,.25*daylight);
  const width=p.bounds.width*size[0],height=p.bounds.height*size[1];
  for(const [scale,color] of [[1,'#22282024'],[.69,'#22241d32']] as const){
   ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(p.foot.x,p.foot.y,width*scale,height*scale,0,0,Math.PI*2);ctx.fill();
  }
 }
 // Cutaway changes the player's view. The building continues shading the apron.
 if(depotOverlaps(view,exteriorBounds,130)){
  for(const part of workshopShadows){
   const image=images[part.art];
   if(image)castShadow(ctx,image,part,.16*daylight);
  }
 }
 ctx.restore();
}
function drawProp(ctx:CanvasRenderingContext2D,images:Images,p:Prop){
 const im=images[p.art];if(!im)return;
 const b=p.bounds;
 if(p.art==='depotPier'||p.art==='depotPierEast'){
  drawDepotGatePier(ctx,im,p.art,b);return;
 }
 ctx.save();
 if(p.angle){ctx.translate(p.foot.x,p.foot.y);ctx.rotate(p.angle);ctx.translate(-p.foot.x,-p.foot.y)}
 if(p.flip){ctx.translate(b.x*2+b.width,0);ctx.scale(-1,1)}
 if(p.crop)ctx.drawImage(im,...p.crop,b.x,b.y,b.width,b.height);
 else ctx.drawImage(im,b.x,b.y,b.width,b.height);
 ctx.restore();
}

function line(ctx:CanvasRenderingContext2D,a:Point,b:Point,width:number,color:string){
 ctx.beginPath();ctx.strokeStyle=color;ctx.lineWidth=width;ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
}
function markings(ctx:CanvasRenderingContext2D,view:FoliageViewport){
 // Open-front bays: broken hazard paint flanks each pylon and runs to its charge unit.
 ctx.save();ctx.setLineDash([27,3,10,5,57,2,19,4]);ctx.lineWidth=depotLength(4.1);
 for(const b of bayFloor)if(depotOverlaps(view,b)){
  ctx.strokeStyle='#d4a446ad';ctx.beginPath();
  ctx.moveTo(b.x+b.width*.32,b.y+b.height);ctx.lineTo(b.x,b.y+b.height);ctx.lineTo(b.x,b.y);
  ctx.lineTo(b.x+b.width*.37,b.y);ctx.moveTo(b.x+b.width*.73,b.y);
  ctx.lineTo(b.x+b.width,b.y);ctx.lineTo(b.x+b.width,b.y+b.height*.82);ctx.stroke();
  ctx.strokeStyle='#d8a33b99';ctx.lineWidth=depotLength(5);
  for(let j=0;j<5;j++){
   const x=b.x+depotLength(13+j*14),y=b.y+b.height-depotLength(15);
   line(ctx,{x,y},{x:x+depotLength(13),y:y-depotLength(19)},depotLength(5),'#cf9a46a5');
  }
 }
 ctx.restore();
}

const pedestal=sprite('depotSwitch',DEPOT_POINTS.scanner,47,107,.48,.96);
// Each floor socket and its docked rescue robot share a painted 410px cell.
const receiverProps=DEPOT_RECEIVER_BERTHS.map((foot,i)=>
 sprite('depotReceivers',foot,203,203,.51,.82,{crop:[i*410,0,410,410]}));
const baySpares=siteDetail('freight',10412,-3125,93);
const cabinetConduit={...tool('slack',10577,-3121,129),angle:-.08};
const bayFloorDetails:Prop[]=[
 // Grease below the receiver skids, a service trench below the cabinet and
 // scuffed grip paint at the entrance keep the mechanics clear of the aisle.
 sprite('depotGroundDetails',at(9795,-2910),159,87,.5,.5,{crop:[0,512,512,512]}),
 sprite('depotGroundDetails',at(10518,-3070),141,61,.5,.5,{crop:[512,0,512,512]}),
 sprite('depotGroundScatter',at(10025,-3025),83,40,.5,.5,{crop:[240,240,240,240]}),
 sprite('depotGroundScatter',at(10315,-3004),73,37,.5,.5,{crop:[240,240,240,240],flip:true}),
];
const cableCover=sprite('depotWorkshopSigns',at(10583,-3124),65,28,.5,.77,{crop:[152,136,240,105]});
const cabinet=sprite('depotCabinet',DEPOT_POINTS.cabinet,124,176,.52,.985);
const cabinetPilot={
 x:cabinet.bounds.x+cabinet.bounds.width*.838,
 y:cabinet.bounds.y+cabinet.bounds.height*.246,
};
// The painted floor, fixed masonry and removable roof share a single survey.
const exteriorBounds=DEPOT_SHOP_ART_BOUNDS;
const roofCrop:Crop=[0,0,1424,1105];
// Register three painted masonry feet to the floor survey, rather than stretching
// the roof to a nominal canvas (which shifts the threshold and foundation).
const roofPins=[[244,1016],[1085,1061],[1392,630]];
const [pa,pb,pc]=roofPins,da=[306,1120],db=[1214,1189],dc=[1540,725];
const ux=pb[0]-pa[0],uy=pb[1]-pa[1],vx=pc[0]-pa[0],vy=pc[1]-pa[1],det=ux*vy-uy*vx;
const ax=((db[0]-da[0])*vy-(dc[0]-da[0])*uy)/det,bx=(-(db[0]-da[0])*vx+(dc[0]-da[0])*ux)/det;
const ay=((db[1]-da[1])*vy-(dc[1]-da[1])*uy)/det,by=(-(db[1]-da[1])*vx+(dc[1]-da[1])*ux)/det;
const roofMatrix=[ax,ay,bx,by,da[0]-ax*pa[0]-bx*pa[1],da[1]-ay*pa[0]-by*pa[1]] as const;
const roofBounds=exteriorBounds;

const workshopShadows:Prop[]=[
 {art:'depotWorkshop',bounds:roofBounds,crop:roofCrop,foot:DEPOT_POINTS.workshopDoor},
 {art:'depotWorkshopWings',bounds:exteriorBounds,foot:DEPOT_POINTS.workshopDoor},
];
const emptyCabinet:Prop={...cabinet,art:'depotEmptyCabinet'};
const lens={x:tower.x+depotLength(44),y:tower.y-depotLength(363)};
function workshopReveal(w:World,images?:Readonly<Record<string,unknown>>){
 return (!images||images.depotInterior&&images.depotWorkshopWings)?depotWorkshopReveal(w.player):0;
}
const mountShadows=[
 ...receiverProps.map(prop=>({prop,x:0,y:0,rx:.38,ry:.10})),
 {prop:cabinet,x:.025,y:-.025,rx:.48,ry:.12},
 {prop:pedestal,x:.035,y:-.015,rx:.40,ry:.09},
 {prop:baySpares,x:.02,y:-.02,rx:.46,ry:.14},
];
// Soft reflected light and cool wall contact give the service floor depth.
// These are painted onto the floor: the central aisle stays entirely walkable.
function drawWorkshopFloorLight(ctx:CanvasRenderingContext2D,w:World){
 const [frontWest,frontEast,backEast,backWest]=DEPOT_SHOP_FLOOR;
 ctx.save();ctx.beginPath();
 ctx.moveTo(frontWest.x,frontWest.y);
 for(const p of [frontEast,backEast,backWest])ctx.lineTo(p.x,p.y);
 ctx.closePath();ctx.clip();
 const ambient=ctx.createLinearGradient(backWest.x,backWest.y,frontWest.x,frontWest.y);
 ambient.addColorStop(0,'#14232740');ambient.addColorStop(.20,'#1a24221c');ambient.addColorStop(.70,'#19211d00');
 ctx.fillStyle=ambient;ctx.fillRect(exteriorBounds.x,exteriorBounds.y,exteriorBounds.width,exteriorBounds.height);
 // Keep the light at the wall-side benches and receiver platforms, rather than
 // washing the sunlit walking lane with a full-screen glow.
 for(const [x,y,r] of [[9860,-3070,155],[10235,-3155,175],[10450,-3110,150]]){
  const p=at(x,y),radius=depotLength(r);
  ctx.save();ctx.translate(p.x,p.y);ctx.scale(1,.52);
  const pool=ctx.createRadialGradient(0,0,0,0,0,radius);
  pool.addColorStop(0,w.depotRaid?.bayActive?'#ffd79520':'#ffbf6a16');
  pool.addColorStop(.48,'#ffcb7e0c');pool.addColorStop(1,'#ffcb7e00');
  ctx.fillStyle=pool;ctx.fillRect(-radius,-radius,radius*2,radius*2);ctx.restore();
 }
 ctx.restore();
}
// Fixtures on the exposed floor need the same contact and low-angle window
// shadows as the yard props. The platform and shadows lie below feet.
function drawWorkshopFixturesFloor(ctx:SilhouetteContext,images:Images,w:World){
 ctx.save();
 ctx.globalAlpha*=.68;
 for(const detail of bayFloorDetails)drawProp(ctx,images,detail);
 ctx.restore();
 drawProp(ctx,images,cabinetConduit);
 drawProp(ctx,images,cableCover);
 for(const mount of mountShadows){
  const prop=mount.prop===cabinet&&depotServiceGateOpen(w)?emptyCabinet:mount.prop;
  const im=images[prop.art];
  if(!im)continue;
  const {width,height}=prop.bounds;
  castShadow(ctx,im,prop,.16);
  const rx=width*mount.rx,ry=height*mount.ry;
  ctx.save();
  ctx.translate(prop.foot.x+width*mount.x,prop.foot.y+height*mount.y);
  ctx.scale(rx,ry);
  const shade=ctx.createRadialGradient(0,0,0,0,0,1);
  shade.addColorStop(0,'#261e12a8');shade.addColorStop(.55,'#30251968');shade.addColorStop(1,'#30251900');
  ctx.fillStyle=shade;ctx.fillRect(-1,-1,2,2);ctx.restore();
 }
}

const beamBounds={x:lens.x-depotLength(25),y:lens.y-depotLength(36),width:depotLength(1035),height:depotLength(863)};
function searchBeam(ctx:CanvasRenderingContext2D,w:World,view:FoliageViewport,opacity:number){
 if(!depotOverlaps(view,beamBounds))return;
 const angle=w.weather?.reducedMotion ? .64 : .56+.24*Math.sin(w.tick/60*.33);
 const dx=Math.cos(angle),dy=Math.sin(angle),r=depotLength(920);
 const tip={x:lens.x+dx*r,y:lens.y+dy*r};
 const light=ctx.globalAlpha*opacity;
 ctx.save();ctx.globalAlpha=light*.52;
 // Overlapping translucent cones feather the edges on both Canvas and native Skia.
 const wash=ctx.createLinearGradient(lens.x,lens.y,tip.x,tip.y);
 wash.addColorStop(0,'#ffcb7629');wash.addColorStop(.24,'#ffe3a31a');
 wash.addColorStop(.68,'#ffe5b414');wash.addColorStop(1,'#ffddb500');
 ctx.fillStyle=wash;
 for(let band=0;band<15;band++){
  const half=.125-band*.0071;
  ctx.beginPath();ctx.moveTo(lens.x,lens.y);
  ctx.lineTo(lens.x+Math.cos(angle-half)*r,lens.y+Math.sin(angle-half)*r);
  ctx.lineTo(lens.x+Math.cos(angle+half)*r,lens.y+Math.sin(angle+half)*r);ctx.closePath();ctx.fill();
 }
 ctx.globalAlpha=light;
 ctx.translate(tip.x,tip.y);ctx.rotate(angle*.31);ctx.scale(1,.48);
 const size=depotLength(117),pool=ctx.createRadialGradient(0,0,0,0,0,size);
 pool.addColorStop(0,'#ffe7a71a');pool.addColorStop(.62,'#ffe7a711');pool.addColorStop(1,'#ffe7a700');
 ctx.fillStyle=pool;ctx.fillRect(-size,-size,size*2,size*2);
 ctx.restore();
}
export function drawDepotNightBeam(ctx:CanvasRenderingContext2D,w:World,view:FoliageViewport,amount:number){
 if(amount>0&&!w.scene&&depotEnabled(w.layout))searchBeam(ctx,w,view,amount*.91);
}

export function drawDepotGround(ctx:CanvasRenderingContext2D,images:Images,w:World,view:FoliageViewport){
 const visible=!w.scene&&depotEnabled(w.layout)&&depotTerrainVisible(view,450);
 const nearBay=visible&&(depotWorkshopReveal(w.player)>0||Math.hypot(w.player.x-DEPOT_POINTS.workshopDoor.x,w.player.y-DEPOT_POINTS.workshopDoor.y)<1000);
 const bay=nearBay?(depotServiceGateOpen(w)?'open':'closed'):undefined;
 (ctx as CanvasRenderingContext2D&{requestDepotArtwork?:(visible:boolean,bay?:'open'|'closed')=>void}).requestDepotArtwork?.(visible,bay);
 if(!visible)return;
 drawDepotSurface(ctx,images,view);drawDepotLeafFloor(ctx,images,w,view);
 drawDepotRails(ctx,images.depotTrack,view);markings(ctx,view);drawDepotHatches(ctx,w,images);
 if(images.depotFence)drawDepotFenceShadows(ctx,images.depotFence,w,view);
 for(const lead of chargingLeads)if(depotOverlaps(view,lead.viewBounds,20))drawProp(ctx,images,lead.prop);
 drawContacts(ctx,images,w,view);
 if(depotOverlaps(view,exteriorBounds)){
  if(images.depotInterior){
   const b=exteriorBounds;
   ctx.drawImage(images.depotInterior,b.x,b.y,b.width,b.height);
   drawWorkshopFloorLight(ctx,w);
   drawWorkshopFixturesFloor(ctx,images,w);
  }
 }
}

export function addDepotDrawables(ctx:CanvasRenderingContext2D,images:Images,w:World,view:FoliageViewport,draws:Draw[]){
 if(w.scene||!depotEnabled(w.layout)||!depotOverlaps(view,DEPOT_VIEW_BOUNDS,450))return;
 for(const p of props)if(images[p.art]&&depotOverlaps(view,p.bounds,8))draws.push({y:p.foot.y,draw:()=>drawProp(ctx,images,p)});
 if(images.depotFence)addDepotFence(ctx,images.depotFence,w,view,draws);
 addDepotGateDoors(ctx,images,w,view,draws);
 if(images.depotTower)draws.push({y:tower.y+.01,draw:()=>searchBeam(ctx,w,view,1)});
 if(!depotOverlaps(view,exteriorBounds))return;
 const reveal=workshopReveal(w,images);
 if(images.depotInterior){
  for(const p of [...receiverProps,pedestal,baySpares,(depotServiceGateOpen(w)&&images.depotEmptyCabinet)?emptyCabinet:cabinet])if(images[p.art])draws.push({y:p.foot.y,draw:()=>drawProp(ctx,images,p)});
  if(w.patchQuest?.depotCabinetScanned&&!w.patchQuest.servoClaimed){
   draws.push({y:cabinet.foot.y+.01,draw:()=>{
    const b=cabinet.bounds,r=depotLength(23),{x,y}=cabinetPilot;
    const outline=ctx as CanvasRenderingContext2D&{drawSpriteOutline?:(draw:()=>void,bounds:Box,alpha:number,width:number)=>void};
    const margin=depotLength(5);
    outline.drawSpriteOutline?.(()=>drawProp(ctx,images,cabinet),{x:b.x-margin,y:b.y-margin,width:b.width+margin*2,height:b.height+margin*2},.60,2);
    ctx.save();const halo=ctx.createRadialGradient(x,y,0,x,y,r);
    const unlocked=depotCabinetUnlocked(w);
    halo.addColorStop(0,unlocked?'#e3ffbb':'#ffe397');
    halo.addColorStop(.22,unlocked?'#a2d86dcb':'#ef8a30ad');
    halo.addColorStop(1,unlocked?'#8fbb5c00':'#eb7f2900');
    ctx.fillStyle=halo;ctx.fillRect(x-r,y-r,2*r,2*r);ctx.restore();
   }});
  }
 }
 const b=exteriorBounds,front=DEPOT_POINTS.workshopDoor.y;
 // Masonry and annexes are permanent structure. Only the main roof lifts;
 // fading the masonry hid the entire west annex whenever the player was outside.
 if(images.depotWorkshopWings)draws.push({y:front+.04,draw:()=>{
  ctx.drawImage(images.depotWorkshopWings,b.x,b.y,b.width,b.height);
 }});
 if(reveal<1&&images.depotWorkshop){
  draws.push({y:front+.03,draw:()=>{
   ctx.save();ctx.globalAlpha*=1-reveal;
   ctx.save();ctx.translate(b.x,b.y);ctx.scale(b.width/1600,b.height/1240);ctx.transform(...roofMatrix);
   ctx.drawImage(images.depotWorkshop,0,0);ctx.restore();
   if(images.depotWorkshopSigns){
    // Register the enamel sign on the open bay's lintel, including its slight pitch.
    const width=b.width*.162;
    ctx.transform(1,.065,0,1,b.x+b.width*.258,b.y+b.height*.662);
    ctx.drawImage(images.depotWorkshopSigns,8,8,512,116,0,0,width,width*116/512);
   }
   ctx.restore();
  }});
 }
}

// Light the lamps actually present in the current painting. This also keeps
// the switch, workbench and scavenged cabinet legible in a night cutaway.
const outsideShopLamps=[[.235,.782],[.616,.743],[.718,.834]].map(([u,v])=>({
 x:exteriorBounds.x+exteriorBounds.width*u,y:exteriorBounds.y+exteriorBounds.height*v,radius:174,strength:.74,
}));
const insideShopLamps=[[.535,.464],[.71,.489],[.935,.518]].map(([u,v])=>({
 x:exteriorBounds.x+exteriorBounds.width*u,y:exteriorBounds.y+exteriorBounds.height*v,radius:226,strength:.77,
}));
const cabinetLight={...cabinetPilot,radius:181,strength:.76};
const poweredShopLamps=[...insideShopLamps,cabinetLight];
function workshopLamps(w:World,images?:Readonly<Record<string,unknown>>){
 const reveal=workshopReveal(w,images);
 if(reveal===0)return outsideShopLamps;
 const inside=w.depotRaid?.bayActive?poweredShopLamps:insideShopLamps;
 if(reveal===1)return inside;
 return [
  ...outsideShopLamps.map(l=>({...l,strength:l.strength*(1-reveal)})),
  ...inside.map(l=>({...l,strength:l.strength*reveal})),
 ];
}

export function depotNightLights(w:World,view:FoliageViewport,images?:Readonly<Record<string,unknown>>){
 if(w.scene||!depotEnabled(w.layout)||!depotOverlaps(view,DEPOT_VIEW_BOUNDS))return [];
 return [
  {...lens,radius:190,strength:.75},
  ...[westGateFoot,eastGateFoot].map(p=>({x:p.x,y:p.y-depotLength(281),radius:178,strength:.91})),
  {x:DEPOT_POINTS.workshopDoor.x,y:DEPOT_POINTS.workshopDoor.y-depotLength(115),radius:290,strength:.87},
  ...workshopLamps(w,images),
  ...DEPOT_CHARGERS.map(p=>({x:p.x,y:p.y-depotLength(128),radius:143,strength:.71})),
  ...lampFeet.filter((_,i)=>i%2===1).map(([x,y])=>({...at(x,y-132),radius:137,strength:.68})),
 ];
}

export const depotWeatherShelter:[number,number][]=DEPOT_SHOP_FLOOR.map(({x,y})=>[x,y]);
