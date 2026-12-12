import {trainBlocked,trainCrossed} from './terrace-cycle';
import {depotGateBlocked,depotGatesCrossed} from './depot-gates';
export {depotMainGateOpen} from './depot-gates';
import type {World} from './survival-engine';
import {YARD_SHELL_OUTLINE,yardShellBlocked,yardShellContains,yardShellCrossed} from './yard-shell-collision';
import {robotYardBlocked,robotYardCrossed} from './robot-yard-fixtures';
import {nearbyClearGround} from './nearby-clear-ground';
import {CULVERT,YARD_HATCH,WEST_WALL,EAST_WALL,WEST_GATE,EAST_GATE} from './railworks-survey';
import {depotLength,depotPoint,shopSurveyPoint,yardLine,yardPoint,yardUnit} from './depot-space';
export {depotLength,depotPoint} from './depot-space';
export {DEPOT_RAIL} from './depot-rail-plan';
import {usesPaintedHomeTerrain} from './terrain-art';
import {pointInPolygon} from './world-plan-geometry';
import type {PlanPoint} from './world-master-plan';
import type {Placement,WorldLayout} from './world-layout';

type Point={x:number;y:number};
// One survey of the actual Drive Shop painting is used by walls, navigation,
// roof reveal, shelter and artwork. The open door's sill is pixel (550,1139).
const shopPixel=depotLength(1570/1600);
const frontDoor=shopSurveyPoint(9820,-2780);
const shopPoint=(u:number,v:number):Point=>({x:frontDoor.x+(u-550)*shopPixel,y:frontDoor.y+(v-1139)*shopPixel});
const shopLine=(pixels:PlanPoint[])=>pixels.map(([u,v])=>shopPoint(u,v));
export const DEPOT_SHOP_ART_BOUNDS={...shopPoint(0,0),width:1600*shopPixel,height:1240*shopPixel};
export const DEPOT_SHOP_FLOOR=shopLine([[306,1120],[1214,1189],[1540,725],[700,657]]);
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
 mainGate:yardPoint(716,964),breach:CULVERT,serviceGate:YARD_HATCH,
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
export const DEPOT_OUTLINE=YARD_SHELL_OUTLINE;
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
export function depotTerrainBlocked(x:number,y:number,radius:number){
 return yardShellBlocked(x,y,radius)||robotYardBlocked(x,y,radius);
}
export function depotBlocked(x:number,y:number,radius:number,w?:World){
 return depotTerrainBlocked(x,y,radius)||depotGateBlocked(w,x,y,radius)||trainBlocked(w,x,y,radius);
}
export function depotCrossed(ax:number,ay:number,bx:number,by:number,radius:number,w?:World){
 return yardShellCrossed(ax,ay,bx,by,radius)||robotYardCrossed(ax,ay,bx,by,radius)||depotGatesCrossed(w,ax,ay,bx,by,radius)||trainCrossed(w,ax,ay,bx,by,radius);
}
/** A fixture can cover a saved position on either terrace. Resolve on that
 * side of the masonry, even if the opposite landing is closer in screen space. */
export function clearDepotLanding(p:Point,radius:number,blocked:(x:number,y:number)=>boolean){
 const covered=robotYardBlocked(p.x,p.y,radius);
 const keepTerrace=covered&&!yardShellBlocked(p.x,p.y,radius);
 return nearbyClearGround(p,(x,y)=>blocked(x,y)||(keepTerrace&&yardShellCrossed(p.x,p.y,x,y,radius)),covered?256*yardUnit:480);
}
export function depotCoversPlacement(p:Placement){
 return yardShellContains(p.x,p.y);
}
export function depotEnabled(layout?:WorldLayout){
 return !!layout&&usesPaintedHomeTerrain(layout.terrainImage);
}
export function depotServiceGateOpen(w:{patchQuest?:{servoClaimed?:boolean;servoInstalled?:boolean}}){
 return !!(w.patchQuest?.servoClaimed||w.patchQuest?.servoInstalled);
}
