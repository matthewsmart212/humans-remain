import {yardExportDock} from './robot-yard-export-dock';
import {referenceOreBins,referenceShaftCrates,referenceCastCart,lowerPlateTool,lowerActuatorTool,lowerPartStorage,downhillSupportFeet,referenceFoundry,referenceMine,oreConveyorSupportFeet} from './robot-yard-reference';
import {yardWorksStaging} from './robot-yard-works-staging';
import {hitCollider, type Collider} from './camp-collision';
import {yardPoint, yardUnit} from './depot-space';
import {segmentIntersection} from './world-plan-geometry';

type Pixel = [number, number];
type Footprint = Extract<Collider, {shape:'polygon'}>;
type Box = {x:number; y:number; width:number; height:number};
type Outline = Pixel[];
export type RobotYardFixture = {
  id:string; key:string; url:string; bounds:Box; depth:number;
  footprints:Footprint[];
};

const root = '/survival/reclamation-robot-yard/';
function footprints(id:string, bounds:Box, polygons:Outline[]):Footprint[] {
  return polygons.map((outline,i) => {
    const points = outline.map(([x,y]):Pixel =>
      [bounds.x+x*bounds.width, bounds.y+y*bounds.height]);
    const xs=points.map(p=>p[0]), ys=points.map(p=>p[1]);
    const l=Math.min(...xs), r=Math.max(...xs), t=Math.min(...ys), b=Math.max(...ys);
    return {shape:'polygon', id:id+'-'+i, points, x:(l+r)/2, y:(t+b)/2, hw:(r-l)/2, hh:(b-t)/2};
  });
}

// Coordinates and dimensions are pixels of the 1536 × 1024 masonry survey.
// All contacts are traced on the same tight sprite used by the overview atlas.
function fixture(id:string, art:string, left:number, top:number, width:number, height:number,
  body:Outline[], depthFraction:number):RobotYardFixture {
  const bounds = {...yardPoint(left,top), width:width*yardUnit, height:height*yardUnit};
  return {id, key:'robot-yard:'+art, url:root+art+'.webp', bounds,
    depth:bounds.y+bounds.height*depthFraction, footprints:footprints(id,bounds,body)};
}

const lampBase:Outline = [[.13,.975],[.46,.962],[.84,.973],[.91,.989],[.54,1],[.13,.991]];
function lamp(id:string,x:number,bottom:number,height:number) {
  const width=height*211/1675;
  return fixture(id,'yard-lamp',x-width/2,bottom-height,width,height,[lampBase],.99);
}

// Front posts divide four open working stalls; the player can stand between
// their bases and the rear wall. The same post widths clip their painted faces.
export const repairBayPosts:ReadonlyArray<readonly [number,number]>=[
  [.043,.074],[.267,.298],[.493,.525],[.719,.752],[.956,.986],
];
const repairBayContacts:Outline[]=[
  [[.014,.60],[.985,.60],[.985,.797],[.014,.797]],
  ...repairBayPosts.map(([l,r]):Outline=>[[l,.80],[r,.80],[r,.996],[l,.996]]),
];

export const robotYardFixtures:RobotYardFixture[] = [
  fixture('dispatch-office','signal-box',333,68,234,164,[
    [[.025,.75],[.46,.66],[.71,.71],[.75,.88],[.61,.925],[.605,.85],[.527,.859],[.527,.946],[.29,.985],[.04,.927]],
    [[.70,.75],[.78,.70],[.992,.899],[.989,.94],[.912,.955],[.72,.845]],
  ],.931),
  fixture('dispatch-bench','bench-and-poppies',308,197,72,40,[
    [[.12,.777],[.674,.671],[.918,.737],[.90,.865],[.318,.975],[.112,.903]],
  ],.878),
  fixture('semaphore-lookout','ref-signal-tower',566,37,89,170,[
    [[.12,.88],[.40,.85],[.46,.97],[.12,.98]],
    [[.57,.86],[.86,.84],[.92,.97],[.62,.99]],
  ],.966),
  fixture('dispatch-board','dispatch-noticeboard',662,145,67,57,[
    [[.083,.917],[.813,.899],[.866,.918],[.873,.973],[.083,.957]],
  ],.937),
  lamp('dispatch-lamp',712,171,85),
  fixture('restoration-hall','restoration-hall',826.55,71.1892,319.9,165.2,[
    [[.012,.696],[.36,.541],[.717,.504],[.953,.659],[.979,.809],
     [.917,.864],[.727,.904],[.667,.973],[.461,.98],[.461,.864],[.25,.864],[.25,.987],[.086,.919],[.016,.858]],
  ],.949),

  fixture('mechanical-bay','ref-assembly-bay',272,271,404,118,repairBayContacts,.797),
  // A deliberately side-loaded lean-to: its big south elevation is brick,
  // while the control bench opens east to the service aisle. Leave the small
  // diagonal apron between transformer and end post clear for access.
  fixture('electrical-bay','ref-electrical',1054,263,230,114,[
    [[.018,.696],[.51,.65],[.68,.73],[.71,.85],[.59,.945],[.04,.96]],
    [[.94,.65],[.988,.67],[.99,.955],[.91,.98],[.874,.88],[.88,.72]],
  ],.90),
  lamp('workshop-lamp',1294,373,78),

  // Two bays are live production stalls. The other two remain open to walk in.
  // All coordinates are survey pixels and the footprint is only the pedestal.
  fixture('plates-press','works-press',344,330,47,48,[
    [[.08,.71],[.83,.68],[.96,.93],[.61,.99],[.10,.91]],
  ],.93),
  fixture('actuator-cell','works-lathe',603,331,49,49,[
    [[.10,.67],[.80,.67],[.98,.91],[.62,.97],[.06,.90]],
  ],.92),
  // A mine skip lifts through the old retaining face. Only the ground shoes
  // and upper landing structure collide; there is no new walkable wall gap.
  fixture('lower-plates-press','works-press-iron',lowerPlateTool[0]-24,lowerPlateTool[1]-40,47,48,[
    [[.08,.71],[.83,.68],[.96,.93],[.61,.99],[.10,.91]],
  ],.93),
  fixture('lower-actuator-cell','works-lathe-iron',lowerActuatorTool[0]-25,lowerActuatorTool[1]-38,49,49,[
    [[.10,.67],[.80,.67],[.98,.91],[.62,.97],[.06,.90]],
  ],.92),
  fixture('lower-actuator-stock','ref-drive-rack',lowerPartStorage[0]-24,lowerPartStorage[1]-31,48,39,[
    [[.12,.64],[.85,.64],[.94,.92],[.12,.95]],
  ],.91),
  fixture('mine-headframe','ref-mine',referenceMine.x,referenceMine.y,referenceMine.width,referenceMine.height,[
    [[.024,.94],[.33,.94],[.33,.99],[.025,.99]],
    [[.69,.94],[.97,.94],[.97,.99],[.69,.99]],
  ],.981),
  fixture('ore-foundry','ref-foundry',referenceFoundry.x,referenceFoundry.y,referenceFoundry.width,referenceFoundry.height,[
    [[.03,.80],[.25,.80],[.66,.81],[.97,.79],[.97,.86],[.60,.87],[.04,.856]],
  ],.907),
  // Upper parcel lift structure hugs the retaining wall and its existing
  // collision, keeping both faces of the public stair unobstructed.
  fixture('freight-elevator','works-parcel-lift',828,216,29,92,[
    [[.08,.86],[.28,.86],[.29,.99],[.07,.98]],
    [[.70,.86],[.94,.86],[.96,.99],[.70,.99]],
  ],.955),
  fixture('calibration-annex','ref-qc-frame',1105,135,134,99,[
    [[.03,.80],[.14,.78],[.15,.949],[.02,.95]],
    [[.84,.80],[.96,.78],[.984,.95],[.85,.953]],
    [[.30,.845],[.66,.845],[.676,.902],[.599,.946],[.318,.938]],
  ],.973),
  fixture('drive-parts-storage','ref-drive-rack',1210,180,58,37,[
    [[.04,.70],[.96,.68],[.96,.95],[.11,.96]],
  ],.925),
  fixture('dispatch-staging','works-bins',960,626,38,26,[
    [[.06,.70],[.88,.64],[.96,.90],[.06,.94]],
  ],.92),
  fixture('mine-ore-reserve','ref-ore-bins',referenceOreBins.x,referenceOreBins.y,referenceOreBins.width,referenceOreBins.height,[
    [[.06,.70],[.88,.64],[.96,.90],[.06,.94]],
  ],.92),
  fixture('mine-spare-crates','ref-shaft-crates',referenceShaftCrates.x,referenceShaftCrates.y,referenceShaftCrates.width,referenceShaftCrates.height,[
    [[.10,.60],[.87,.58],[.94,.89],[.16,.93]],
  ],.87),
  fixture('export-packhouse','ref-drive-rack',1266,542,104,66,[
    [[.035,.69],[.89,.61],[.99,.76],[.95,.97],[.13,.925]],
  ],.911),
  fixture('foundry-casting-molds','works-molds',referenceCastCart.x,referenceCastCart.y,referenceCastCart.width,referenceCastCart.height,[
    [[.18,.82],[.34,.82],[.34,.88],[.18,.90]],
    [[.72,.79],[.91,.79],[.90,.88],[.72,.90]],
  ],.87),
  fixture('lower-sorter','works-conveyor',974,551,48,21,[
    [[.05,.65],[.93,.61],[.99,.87],[.59,.94],[.04,.86]],
  ],.86),


  fixture('press-stock','ref-plate-stock',394,337,57,44,[
    [[.05,.70],[.86,.70],[.97,.90],[.82,.96],[.08,.94]],
  ],.875),
  fixture('actuator-stock','ref-drive-rack',536,343,65,41,[
    [[.05,.67],[.86,.68],[.97,.87],[.78,.97],[.09,.94]],
  ],.912),
  fixture('front-stock-west','ref-plate-stock',224,808,108,68,[
    [[.09,.72],[.88,.68],[.946,.93],[.14,.96]],
  ],.914),
  fixture('front-stock-crates','ref-crate-bank',498,807,111,70,[
    [[.07,.63],[.93,.64],[.967,.925],[.12,.96]],
  ],.916),
  fixture('front-stock-drive','ref-drive-rack',736,816,102,53,[
    [[.06,.68],[.87,.67],[.963,.895],[.10,.936]],
  ],.894),
  fixture('front-stock-east','ref-drive-rack',967,829,111,62,[
    [[.07,.68],[.94,.67],[.97,.90],[.11,.946]],
  ],.918),
  fixture('front-stock-cases','ref-crate-bank',1110,816,92,53,[
    [[.08,.62],[.91,.61],[.969,.91],[.15,.96]],
  ],.916),
  lamp('exterior-sort-lamp',1265,577,88),
  // The shunter's front axle sits at survey (374.1,682.6) between the open doors.
  fixture('engine-house','engine-house',190.4,518.6,270.2,173.6,[
    [[.012,.673],[.241,.518],[.682,.511],[.967,.712],[.987,.87],
     [.901,.91],[.845,.981],[.795,.979],[.768,.92],[.622,.948],[.596,.902],[.574,.859],
     [.534,.86],[.534,.939],[.486,.99],[.339,.964],[.112,.927],[.022,.858]],
  ],.934),
  fixture('service-ventilation','works-vent',148,553,45,62,[
    [[.05,.86],[.86,.84],[.91,.98],[.06,.98]],
  ],.92),
  // Former human metal shop with an open mouth onto the service apron.
  // Keep the two jambs and workshop equipment solid independently; neither
  // reaches into the trolley lane or the north-south pedestrian bypass.
  fixture('fabrication-shed','fabrication-shed',694,649,112,91,[
    [[.09,.685],[.33,.688],[.57,.713],[.97,.785],[.972,.868],[.841,.946],[.780,.985],[.766,.856],[.539,.834],[.38,.771],[.175,.801],[.125,.89],[.061,.892]],
    [[.07,.804],[.133,.801],[.13,.888],[.105,.901],[.066,.890]],
  ],.85),
  fixture('fabrication-jig','fabrication-jig',787,727,35,24,[
    [[.018,.693],[.436,.592],[.944,.668],[.991,.87],[.737,.982],[.058,.842]],
  ],.87),
  // The hanging load stays above the siding. Both concrete feet have their own contacts.
  fixture('overhead-gantry','gantry',822.069,556.2444,228.9,187.6,[
    [[.003,.819],[.162,.712],[.25,.72],[.25,.83],[.11,.947],[.006,.929]],
    [[.746,.794],[.884,.738],[.989,.79],[.998,.92],[.899,.992],
     [.788,.975],[.786,.923],[.744,.914]],
  ],.927),
  fixture('crane-service-arm','pivot-machine',1091,657,77,85,[
    [[.02,.797],[.73,.74],[.893,.778],[.819,.979],[.035,.946]],
  ],.928),
  fixture('crane-tool-chest','teal-tool-chest',1194,690,68,53,[
    [[.037,.711],[.782,.604],[.977,.659],[.893,.957],[.779,.986],[.034,.902]],
  ],.92),
];

for(const stock of yardWorksStaging)robotYardFixtures.push(fixture(stock.id,stock.art,stock.left,stock.top,stock.width,stock.height,stock.body,stock.depthFraction));

export const robotYardImageSources = Object.fromEntries(robotYardFixtures.map(f=>[f.key,f.url]));
const bodies = robotYardFixtures.flatMap(f=>f.footprints);
for(const [index,[u,v]] of oreConveyorSupportFeet.entries()){
 // The bolted cast feet are quite narrow in the side-on projection.
 const span=index===0?6.2:5.4;
 const origin=yardPoint(u-span-2.3,v-2);
 const base={...origin,width:(span*2+4.6)*yardUnit,height:4.6*yardUnit};
 bodies.push(...footprints('ore-trestle-foot-'+index,base,[
  [[.02,.12],[.26,.02],[.26,.96],[.01,.94]],
  [[.74,.12],[.98,.02],[.99,.96],[.75,.94]],
 ]));
}
for(const [i,[u,v]] of downhillSupportFeet.entries()){
 const b={...yardPoint(u-3.5,v-2),width:7*yardUnit,height:5*yardUnit};
 bodies.push(...footprints('ingot-belt-shoe-'+i,b,[[[0,0],[1,0],[1,1],[0,1]]]));
}
// Exterior hopper is ordinary solid scenery, but its raised throat can
// overhang the working area. Register only the feet planted on the ground.
const receiverFoot={x:yardExportDock.bin.x-18*yardUnit,y:yardExportDock.bin.y+10*yardUnit,
 width:29*yardUnit,height:12*yardUnit};
bodies.push(...footprints('exterior-receiving-hopper',receiverFoot,[
 [[.08,.28],[.95,.14],[.98,.77],[.83,.98],[.12,.90],[.02,.62]],
]));
const topLeft = yardPoint(0,0), bottomRight = yardPoint(1536,1201);
function outside(l:number,t:number,r:number,b:number) {
  return r<topLeft.x || l>bottomRight.x || b<topLeft.y || t>bottomRight.y;
}
function overlaps(s:Footprint,l:number,t:number,r:number,b:number) {
  return s.x+s.hw>=l && s.x-s.hw<=r && s.y+s.hh>=t && s.y-s.hh<=b;
}
// The fixture footprints never move. Look up just the survey squares crossed
// by the actor or navigation edge before testing the original polygons.
const cellSize=64*yardUnit;
const columns=Math.floor((bottomRight.x-topLeft.x)/cellSize)+1;
const rows=Math.floor((bottomRight.y-topLeft.y)/cellSize)+1;
const column=(x:number)=>Math.max(0,Math.min(columns-1,Math.floor((x-topLeft.x)/cellSize)));
const row=(y:number)=>Math.max(0,Math.min(rows-1,Math.floor((y-topLeft.y)/cellSize)));
const cells:Footprint[][]=Array.from({length:columns*rows},()=>[]);
for(const s of bodies){
  for(let y=row(s.y-s.hh);y<=row(s.y+s.hh);y++){
    for(let x=column(s.x-s.hw);x<=column(s.x+s.hw);x++)cells[y*columns+x].push(s);
  }
}
function anyFootprint(l:number,t:number,r:number,b:number,hits:(s:Footprint)=>boolean){
  const lastX=column(r),lastY=row(b),firstX=column(l);
  for(let y=row(t);y<=lastY;y++){
    for(let x=firstX;x<=lastX;x++){
      for(const s of cells[y*columns+x])if(overlaps(s,l,t,r,b)&&hits(s))return true;
    }
  }
  return false;
}
export function robotYardBlocked(x:number,y:number,r:number) {
  if(outside(x-r,y-r,x+r,y+r))return false;
  return anyFootprint(x-r,y-r,x+r,y+r,s=>hitCollider(s,x,y,r));
}
export function robotYardCrossed(ax:number,ay:number,bx:number,by:number,r:number) {
  const l=Math.min(ax,bx)-r, t=Math.min(ay,by)-r, right=Math.max(ax,bx)+r, b=Math.max(ay,by)+r;
  if(outside(l,t,right,b))return false;
  const start:Pixel=[ax,ay], end:Pixel=[bx,by], dx=bx-ax, dy=by-ay, length2=dx*dx+dy*dy;
  return anyFootprint(l,t,right,b,s=>{
    if(hitCollider(s,ax,ay,r)||hitCollider(s,bx,by,r))return true;
    for(let i=0,j=s.points.length-1;i<s.points.length;j=i++){
      const p=s.points[i];
      if(segmentIntersection(start,end,s.points[j],p))return true;
      const u=Math.max(0,Math.min(1,((p[0]-ax)*dx+(p[1]-ay)*dy)/(length2||1)));
      if((ax+u*dx-p[0])**2+(ay+u*dy-p[1])**2<=r*r)return true;
    }
    return false;
  });
}
