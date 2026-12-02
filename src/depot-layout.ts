import {polygonCollider} from './scene-collision';
import {CULVERT,YARD_HATCH,YARD_OUTLINE,WEST_WALL,EAST_WALL,WEST_GATE,EAST_GATE,FREIGHT_GATE,TERRACES,STORE_FENCES} from './railworks-survey';
import {hitCollider,type Collider} from './camp-collision';
import {depotLength,depotPoint,shopSurveyPoint,yardLine,yardPoint} from './depot-space';
import {DEPOT_RAIL_STOPS,depotTrackClearance,depotTurnoutClearance} from './depot-rail-plan';
export {depotLength,depotPoint} from './depot-space';
export {DEPOT_RAIL} from './depot-rail-plan';
import {usesPaintedHomeTerrain} from './terrain-art';
import {pointInPolygon} from './world-plan-geometry';
import type {PlanPoint} from './world-master-plan';
import type {Placement,WorldLayout} from './world-layout';

type Point={x:number;y:number};
type Rect=Point&{width:number;height:number};

const rect=(x:number,y:number,width:number,height:number):Rect=>({
 ...depotPoint(x,y),width:depotLength(width),height:depotLength(height),
});

// One survey of the actual Drive Shop painting is used by walls, navigation,
// roof reveal, shelter and artwork. The open door's sill is pixel (550,1139).
const shopPixel=depotLength(1570/1600);
const frontDoor=shopSurveyPoint(9820,-2780);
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
 mainGate:yardPoint(654,890),breach:CULVERT,serviceGate:YARD_HATCH,
 searchTower:yardPoint(717,850),
 workshopDoor:frontDoor,scanner:shopSurveyPoint(10060,-2810),cabinet:shopSurveyPoint(10515,-3100),
 cabinetApproach:shopSurveyPoint(10515,-3020),yardkeeper:shopSurveyPoint(10202,-2990),
 receiverApproach:shopSurveyPoint(9955,-3000),serviceHatch:serviceDoor,westRoad:yardPoint(530,990),
 chargingYard:yardPoint(790,565),scrapYard:yardPoint(225,578),vehicleApron:yardPoint(1150,586),
};
export const DEPOT_PATROLS={
 'outer-west':yardLine([[559,918],[563,925]]),
 'outer-east':yardLine([[771,920],[757,926]]),
 'yard-west':yardLine([[303,560],[358,570]]),
 'yard-east':yardLine([[1010,487],[1110,470]]),
};
export const DEPOT_OUTLINE=YARD_OUTLINE;
export const DEPOT_FENCE=[WEST_WALL,EAST_WALL];
export const DEPOT_MAIN_BARRIER=[WEST_GATE,EAST_GATE];
export const DEPOT_GATE_CONTROL=yardPoint(699,865);
export const DEPOT_WORKSHOP={...shopPoint(306,657),width:(1540-306)*shopPixel,height:(1189-657)*shopPixel};
export const DEPOT_PATHS={
 hatch:[YARD_HATCH,yardPoint(196,604)],
 shaft:[yardPoint(425,943),yardPoint(344,914),yardPoint(300,896),CULVERT],
 main:[...yardLine([[655,983],[655,891],[665,810],[665,648],[690,575]]),frontDoor],
 scrap:yardLine([[196,604],[362,613],[510,610],[665,648]]),
 service:[serviceDoor,yardPoint(530,487),yardPoint(449,403),yardPoint(446,301),yardPoint(446,233),yardPoint(774,222),yardPoint(774,160)],
};
export const DEPOT_RECEIVER_BERTHS=[[9724,-2905],[9855,-3015],[9950,-3120]].map(([x,y])=>shopSurveyPoint(x,y));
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
const outlinePairs:PlanPoint[]=DEPOT_OUTLINE.map(p=>[p.x,p.y]);
const envelope=rect(2800,-6350,10200,7700);
const approachBounds=envelope;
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
 // The top stores are fenced. The pedestrian opening sits at the striped gate.
 ...edges(STORE_FENCES[0],7,'upper-stores-west-'),
 ...edges(STORE_FENCES[1],7,'upper-stores-east-'),
 ...TERRACES.flatMap((line,i)=>edges(line,12,'terrace-'+i+'-')),
 ...annexes.flatMap((line,i)=>edges(line,10,'depot-annex-wall-'+i+'-')),
 ...DEPOT_FENCE.flatMap((line,i)=>edges(line,9,'depot-fence-'+i+'-')),
 ...walls.flatMap((line,i)=>edges(line,12,'depot-wall-'+i+'-')),
 plank(DEPOT_POINTS.cabinet,39,19,'depot-cabinet'),
 ...DEPOT_RECEIVER_BERTHS.map((p,i)=>plank(p,63,21,'depot-receiver-'+i)),
 ...DEPOT_RAIL_STOPS.map(({foot,dx,dy},i)=>{
  const half=depotLength(48);
  return segment({x:foot.x-dy*half,y:foot.y+dx*half},{x:foot.x+dy*half,y:foot.y-dx*half},depotLength(9),'depot-buffer-'+i);
 }),
];
// The cases inside the upper fence are fixed parts of the painted survey.
const storeCases = [
 [[1057.6,139.4],[1070.8,135.8],[1088.8,136.5],[1089.8,140.1],
  [1081,143.6],[1075.5,142.9],[1070.2,144.5],[1058.9,142.4]],
 [[1291.3,141.6],[1278.4,138],[1260.8,138.7],[1259.9,142.3],
  [1268.5,145.8],[1273.8,145.1],[1279,146.7],[1290,144.6]],
 [[1253,170.8],[1261.4,168.1],[1272.7,169.5],[1273,173.3],[1264.2,176.4],[1253,174.9]],
].map((outline,i)=>polygonCollider(outline.map(([u,v])=>{
 const {x,y}=yardPoint(u,v);
 return [x,y];
}),'upper-stores-case-'+i));
const barriers=[...edges(DEPOT_MAIN_BARRIER,10,'depot-main-gate'),...edges(FREIGHT_GATE,10,'freight-grille')];
export function depotBlocked(x:number,y:number,radius:number,mainGateOpen:boolean,surveyedCases=false){
 if(!intersects(envelope,x,y,radius))return false;
 return (!mainGateOpen&&barriers.some(c=>hitCollider(c,x,y,radius)))||fixed.some(c=>hitCollider(c,x,y,radius))
   ||(surveyedCases&&storeCases.some(c=>hitCollider(c,x,y,radius)));
}

/** Only environmental placements from the original world planting are cleared.
 * Never remove an editor placement, mutate the owner's layout or uproot the island. */
const shaftClearings=[DEPOT_PATHS.shaft,DEPOT_PATHS.hatch].flatMap(path=>edges(path,115,'shaft-clearing'));
const clearings:Collider[]=Object.entries(DEPOT_PATHS).flatMap(([name,path])=>edges(path,name==='main'?155:68,'clearing-'+name));
export function depotCoversPlacement(p:Placement){

 const surveyedPlant=/^(world-plant-v\d+-|woodland-zone[s]?-|wild-(potato|carrot)-v\d+-|forage-v\d+-)/.test(p.id);
 // Older editor exports may already contain part of the former depot belt.
 if(!surveyedPlant&&!p.id.startsWith('reclamation-approach-plant-'))return false;
 if(depotTrackClearance(p,depotLength(p.solid?112:72))||depotTurnoutClearance(p,p.assetId.startsWith('art_tree_')))return true;
 // Keep both gate silhouettes and the sightline to the latch clear at walking zoom.
 if(p.solid){
  const approach=yardPoint(655,931);
  if(Math.abs(p.x-approach.x)<depotLength(640)&&Math.abs(p.y-approach.y)<depotLength(201))return true;
 }
 if(shaftClearings.some(c=>hitCollider(c,p.x,p.y,1)))return true;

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
