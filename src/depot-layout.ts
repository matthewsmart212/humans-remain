import {hitCollider,type Collider} from './camp-collision';
import {depotLength,depotPoint} from './depot-space';
import {DEPOT_RAIL_STOPS,DEPOT_WAGONS,depotTrackClearance,depotTurnoutClearance} from './depot-rail-plan';
export {depotLength,depotPoint} from './depot-space';
export {DEPOT_RAIL} from './depot-rail-plan';
import {usesPaintedHomeTerrain} from './terrain-art';
import {pointInPolygon} from './world-plan-geometry';
import type {PlanPoint} from './world-master-plan';
import type {Placement,WorldLayout} from './world-layout';

type Point={x:number;y:number};
type Rect=Point&{width:number;height:number};

const points=(source:readonly PlanPoint[])=>source.map(([x,y])=>depotPoint(x,y));
const rect=(x:number,y:number,width:number,height:number):Rect=>({
 ...depotPoint(x,y),width:depotLength(width),height:depotLength(height),
});

// One survey of the actual Drive Shop painting is used by walls, navigation,
// roof reveal, shelter and artwork. The open door's sill is pixel (550,1139).
const shopPixel=depotLength(1570/1600);
const frontDoor=depotPoint(9820,-2780);
const shopPoint=(u:number,v:number):Point=>({x:frontDoor.x+(u-550)*shopPixel,y:frontDoor.y+(v-1139)*shopPixel});
const shopLine=(pixels:PlanPoint[])=>pixels.map(([u,v])=>shopPoint(u,v));
export const DEPOT_SHOP_ART_BOUNDS={...shopPoint(0,0),width:1600*shopPixel,height:1240*shopPixel};
export const DEPOT_SHOP_FLOOR=shopLine([[306,1120],[1214,1189],[1540,725],[700,657]]);
const [frontWest,frontEast,backEast,backWest]=DEPOT_SHOP_FLOOR;
const frontOpening=shopLine([[425,1129],[681,1149]]);
const serviceOpening=shopLine([[532,854],[619,752]]);
const serviceDoor=shopPoint(575.5,803);
const floorPairs:PlanPoint[]=DEPOT_SHOP_FLOOR.map(p=>[p.x,p.y]);
const distanceToOpening=(p:Point,[a,b]:Point[])=>{
 const dx=b.x-a.x,dy=b.y-a.y;
 const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy)));
 return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
};

export const DEPOT_POINTS={
 mainGate:depotPoint(9070,-1210),breach:depotPoint(8350,-2040),serviceGate:depotPoint(8550,-2900),
 searchTower:depotPoint(8150,-1300),
 workshopDoor:frontDoor,scanner:depotPoint(10060,-2810),cabinet:depotPoint(10515,-3100),
 cabinetApproach:depotPoint(10515,-3020),yardkeeper:depotPoint(10202,-2990),
 receiverApproach:depotPoint(9955,-3000),serviceHatch:serviceDoor,westRoad:depotPoint(5900,-1900),
 chargingYard:depotPoint(10060,-2190),scrapYard:depotPoint(8880,-2430),vehicleApron:depotPoint(10945,-1710),
};
// Shared ground pins for the sign feet and the two heavy maintenance fixtures.
export const DEPOT_YARD_FIXTURES={
 entranceSign:depotPoint(8660,-1194),
 cableReel:depotPoint(10690,-2370),
 wheelTrolley:depotPoint(10948,-2442),
 dockLift:depotPoint(10870,-2220),scrapTruck:depotPoint(8995,-2270),
};
export const DEPOT_PATROLS={
 'outer-west':points([[8110,-1480],[8155,-1810]]),
 'outer-east':points([[9180,-955],[9340,-675]]),
 'yard-west':points([[8990,-2180],[8990,-2510]]),
 'yard-east':points([[10210,-1870],[10490,-1740]]),
};
export const DEPOT_OUTLINE=points([[8350,-2460],[8770,-3380],[9450,-3675],[10570,-3630],[11450,-2630],
 [11400,-1550],[11060,-1060],[9660,-1125],[9360,-1179],[8810,-1247],[8525,-1290],[8420,-1520],[8350,-1930]]);
// Continuous security perimeter. Only the main gate can be opened, from inside.
export const DEPOT_EAST_GATE_PIER=depotPoint(9360,-1179);
export const DEPOT_FENCE=[
 points([[8350,-2130],[8350,-2460],[8500,-2790]]),
 // Former rail openings are sealed by the final runs below.
 points([[8600,-3010],[8770,-3380],[9450,-3675],[10570,-3630],[11108,-3019]]),
 points([[8810,-1247],[8525,-1290],[8420,-1520],[8350,-1930]]),
 points([[11294,-2807],[11450,-2630],[11400,-1550],[11240,-1320]]),
 [...points([[11075,-1082],[11060,-1060],[9660,-1125]]),DEPOT_EAST_GATE_PIER],
];
export const DEPOT_MAIN_BARRIER=[DEPOT_FENCE[2][0],DEPOT_EAST_GATE_PIER];
// Close the old breach, service gate and both rail crossings with matching mesh.
DEPOT_FENCE.push(
 points([[8350,-1930],[8350,-2130]]),
 points([[8500,-2790],[8600,-3010]]),
 points([[11108,-3019],[11294,-2807]]),
 points([[11240,-1320],[11075,-1082]]),
);
export const DEPOT_GATE_CONTROL=depotPoint(9090,-1430);
export const DEPOT_SERVICE_BARRIER=[DEPOT_FENCE[0][2],DEPOT_FENCE[1][0]];
export const DEPOT_WORKSHOP={...shopPoint(306,657),width:(1540-306)*shopPixel,height:(1189-657)*shopPixel};
export const DEPOT_PATHS={
 hatch:points([[8820,-3230],[8820,-3158]]),
 shaft:points([[7880,-2540],[8000,-2930],[8210,-3270],[8510,-3438]]),
 main:points([[8400,-450],[8700,-750],[9070,-1210],[9470,-1540],[9600,-1770],[9490,-2010],[9480,-2540],[9780,-2690],[9820,-2780]]),
 scrap:points([[8700,-750],[8420,-1230],[8100,-1440],[8170,-1740],[8350,-2040],[8740,-2130],[9190,-2115],[9490,-2010]]),
 service:points([[10515,-3020],[10240,-3072],[9926,-3072],[9860,-3066],[9845,-3110],[9740,-3155],[9100,-3100],[8790,-3030],[8550,-2900],[8240,-2730],[7880,-2540],[7460,-2360],[6940,-2170],[6430,-2070],[5900,-1900]]),
};
// Feet of the three numbered rescue cradles, nearest to farthest along the west wall.
export const DEPOT_RECEIVER_BERTHS=points([[9724,-2905],[9855,-3015],[9950,-3120]]);
export const DEPOT_CHARGERS=points([[9900,-2320],[10230,-2170],[10560,-2020]]);
export const DEPOT_DISPATCH_TUG=depotPoint(10715,-1580);
export const DEPOT_WEIGHHOUSE=depotPoint(9700,-1455);
// The photographed ridge-8 pine, boulder and their understorey survive beside the apron.
export const DEPOT_PINE_ISLAND={...depotPoint(11425,-2230),rx:depotLength(355),ry:depotLength(565)};
export const DEPOT_PADS={
 charging:points([[9320,-2470],[10490,-2490],[10750,-2280],[10780,-1950],[10300,-1770],[9450,-1790]]),
 scrap:points([[8480,-2340],[8660,-2830],[9270,-2900],[9330,-2130],[8940,-1930],[8520,-2000]]),
 workshop:points([[9100,-3190],[9350,-3430],[10560,-3330],[10930,-2900],[10590,-2570],[9380,-2630]]),
 vehicle:points([[10390,-2030],[11020,-2030],[11265,-1800],[11110,-1340],[10490,-1370]]),
};

export function inDepotWorkshop(p:Point){
 const b=DEPOT_WORKSHOP;
 return p.x>=b.x&&p.x<=b.x+b.width&&p.y>=b.y&&p.y<=b.y+b.height&&pointInPolygon([p.x,p.y],floorPairs);
}
/** The roof lifts only after feet have passed the front or side sill. */
export function depotWorkshopReveal(player:Point){
 if(!inDepotWorkshop(player))return 0;
 const depth=Math.min(distanceToOpening(player,frontOpening),distanceToOpening(player,serviceOpening));
 const t=Math.min(1,depth/depotLength(61));
 return t*t*(3-2*t);
}
export function depotInPineIsland(p:Point){
 const {x,y,rx,ry}=DEPOT_PINE_ISLAND;
 return ((p.x-x)/rx)**2+((p.y-y)/ry)**2<=1;
}
const outlinePairs:PlanPoint[]=DEPOT_OUTLINE.map(p=>[p.x,p.y]);
const envelope=rect(7760,-4380,4790,6000);
const approachBounds=rect(5850,-3890,6430,3800);
function intersects(r:Rect,x:number,y:number,radius:number){
 return x+radius>=r.x&&x-radius<=r.x+r.width&&y+radius>=r.y&&y-radius<=r.y+r.height;
}
const segment=(a:Point,b:Point,r:number,id:string):Collider=>({shape:'segment',id,x:a.x,y:a.y,ex:b.x,ey:b.y,r});
const edges=(line:Point[],r:number,id:string):Collider[]=>line.slice(1).map((b,i)=>segment(line[i],b,depotLength(r),id+i));
const plank=(p:Point,hw:number,hh:number,id:string):Collider=>({shape:'rect',id,...p,hw:depotLength(hw),hh:depotLength(hh)});
// The service door opens onto the west path. The quest latch remains on the
// outer perimeter. Inside, the full aisle beside the cabinet is traversable.
const walls=[
 [frontOpening[0],frontWest,serviceOpening[0]],
 [serviceOpening[1],backWest,backEast,frontEast,frontOpening[1]],
];
const annexes=[
 shopLine([[306,1120],[34,1060],[55,981],[195,937],[353,1030]]),
 shopLine([[1255,1130],[1360,1102],[1514,1038],[1552,962],[1528,886]]),
];
const fixed:Collider[]=[
 plank(DEPOT_YARD_FIXTURES.entranceSign,82,12,'depot-works-sign'),
 plank(DEPOT_YARD_FIXTURES.cableReel,35,19,'depot-cable-reel'),
 plank(DEPOT_YARD_FIXTURES.wheelTrolley,46,20,'depot-wheel-trolley'),
 ...annexes.flatMap((line,i)=>edges(line,10,'depot-annex-wall-'+i+'-')),
 ...DEPOT_FENCE.flatMap((line,i)=>edges(line,9,'depot-fence-'+i+'-')),
 ...walls.flatMap((line,i)=>edges(line,12,'depot-wall-'+i+'-')),
 ...DEPOT_CHARGERS.map((p,i)=>plank(p,28,19,'charger-'+i)),
 ...DEPOT_CHARGERS.map((p,i)=>plank({x:p.x-depotLength(22),y:p.y+depotLength(108)},51,24,'charging-unit-'+i)),
 plank(DEPOT_DISPATCH_TUG,128,32,'depot-dispatch-tug'),
 plank(DEPOT_WEIGHHOUSE,89,37,'depot-weighhouse'),
 plank(DEPOT_YARD_FIXTURES.dockLift,66,26,'depot-dock-lift'),
 plank(DEPOT_YARD_FIXTURES.scrapTruck,106,34,'depot-scrap-truck'),
 plank(DEPOT_POINTS.cabinet,39,19,'depot-cabinet'),
 plank(depotPoint(8600,-2615),114,48,'depot-press'),
 plank(depotPoint(8475,-2365),85,36,'depot-stripped-hauler'),
 plank(depotPoint(8810,-2440),80,28,'depot-quarantine-cage'),
 plank(DEPOT_POINTS.searchTower,55,36,'depot-searchlight'),
 plank(DEPOT_FENCE[2][0],40,19,'depot-gate-west-jamb'),
 plank(DEPOT_EAST_GATE_PIER,40,19,'depot-gate-east-jamb'),
 plank(depotPoint(10870,-2540),175,55,'depot-dock'),
 ...DEPOT_RECEIVER_BERTHS.map((p,i)=>plank(p,63,21,'depot-receiver-'+i)),
 plank(depotPoint(8650,-2565),15,14,'depot-gantry-west'),
 plank(depotPoint(9010,-2565),15,14,'depot-gantry-east'),
 ...DEPOT_WAGONS.map(w=>segment(w.a,w.b,depotLength(42),w.id)),
 ...DEPOT_RAIL_STOPS.map(({foot,dx,dy},i)=>{
  const half=depotLength(48);
  return segment({x:foot.x-dy*half,y:foot.y+dx*half},{x:foot.x+dy*half,y:foot.y-dx*half},depotLength(9),'depot-buffer-'+i);
 }),
 plank(depotPoint(10940,-3135),114,40,'depot-substation'),
 plank(depotPoint(8555,-1880),101,32,'depot-annex-store'),
 plank(depotPoint(10405,-2470),96,30,'depot-field-workbench'),
 plank(depotPoint(10830,-1310),72,28,'depot-pressure-tank'),
 plank(depotPoint(9930,-1287),81,22,'depot-watch-hut'),
];
const barriers=edges(DEPOT_MAIN_BARRIER,10,'depot-main-gate');
export function depotBlocked(x:number,y:number,radius:number,mainGateOpen:boolean){
 if(!intersects(envelope,x,y,radius))return false;
 return (!mainGateOpen&&barriers.some(c=>hitCollider(c,x,y,radius)))||fixed.some(c=>hitCollider(c,x,y,radius));
}

/** Only environmental placements from the original world planting are cleared.
 * Never remove an editor placement, mutate the owner's layout or uproot the island. */
const shaftClearings=[DEPOT_PATHS.shaft,DEPOT_PATHS.hatch].flatMap(path=>edges(path,115,'shaft-clearing'));
const clearings:Collider[]=Object.entries(DEPOT_PATHS).flatMap(([name,path])=>edges(path,name==='main'?155:68,'clearing-'+name));
export function depotCoversPlacement(p:Placement){
 if(depotInPineIsland(p))return false;
 const surveyedPlant=/^(world-plant-v\d+-|woodland-zone[s]?-|wild-(potato|carrot)-v\d+-|forage-v\d+-)/.test(p.id);
 // Older editor exports may already contain part of the former depot belt.
 if(!surveyedPlant&&!p.id.startsWith('reclamation-approach-plant-'))return false;
 if(depotTrackClearance(p,depotLength(p.solid?112:72))||depotTurnoutClearance(p,p.assetId.startsWith('art_tree_')))return true;
 if(shaftClearings.some(c=>hitCollider(c,p.x,p.y,1)))return true;
 if(!surveyedPlant)return false;
 return intersects(approachBounds,p.x,p.y,0)&&(pointInPolygon([p.x,p.y],outlinePairs)||clearings.some(c=>hitCollider(c,p.x,p.y,1)));
}
export function depotEnabled(layout?:WorldLayout){
 return !!layout&&usesPaintedHomeTerrain(layout.terrainImage);
}
export function depotServiceGateOpen(w:{patchQuest?:{servoClaimed?:boolean;servoInstalled?:boolean}}){
 return !!(w.patchQuest?.servoClaimed||w.patchQuest?.servoInstalled);
}

export const depotMainGateOpen=(w:{gateMotions?:Record<string,{amount:number;target:number}>})=>{
 const motion=w.gateMotions?.['depot-main'];return !!motion&&motion.target===1&&motion.amount>=.85;
};
