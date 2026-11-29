import {hitCollider,type Collider} from './camp-collision';
import {EAST_TERRAIN_SCALE} from './east-approach';
import {HOME_TERRAIN,usesPaintedHomeTerrain} from './terrain-art';
import {pointInPolygon} from './world-plan-geometry';
import type {PlanPoint} from './world-master-plan';
import type {Placement,WorldLayout} from './world-layout';

type Point={x:number;y:number};
type Rect=Point&{width:number;height:number};

/** All authored locations below use the camp master plan's source pixels. */
export const depotLength=(sourcePixels:number)=>sourcePixels*EAST_TERRAIN_SCALE;
export const depotPoint=(x:number,y:number):Point=>({
 x:depotLength(x-HOME_TERRAIN.border),y:depotLength(y-HOME_TERRAIN.border),
});
const points=(source:readonly PlanPoint[])=>source.map(([x,y])=>depotPoint(x,y));
const rect=(x:number,y:number,width:number,height:number):Rect=>({
 ...depotPoint(x,y),width:depotLength(width),height:depotLength(height),
});

export const DEPOT_POINTS={
 mainGate:depotPoint(9070,-1210),breach:depotPoint(8350,-2040),serviceGate:depotPoint(8550,-2900),
 workshopDoor:depotPoint(9820,-2780),scanner:depotPoint(9900,-2835),cabinet:depotPoint(10170,-3150),
 cabinetApproach:depotPoint(10170,-3070),yardkeeper:depotPoint(9920,-3090),
 receiverApproach:depotPoint(9624,-2990),serviceHatch:depotPoint(9460,-3150),westRoad:depotPoint(5900,-1900),
 chargingYard:depotPoint(10060,-2190),scrapYard:depotPoint(8880,-2430),vehicleApron:depotPoint(10945,-1710),
};
export const DEPOT_PATROLS={
 'outer-west':points([[8110,-1480],[8155,-1810]]),
 'outer-east':points([[9180,-955],[9340,-675]]),
 'yard-west':points([[8990,-2180],[8990,-2510]]),
 'yard-east':points([[10210,-1870],[10490,-1740]]),
};
export const DEPOT_OUTLINE=points([[8350,-2460],[8770,-3380],[9450,-3675],[10570,-3630],[11450,-2630],
 [11400,-1550],[11060,-1060],[9300,-1050],[8740,-1440],[8350,-1930]]);
// Ends of each run are the physical jambs. The breach and front gate are always open.
export const DEPOT_FENCE=[
 points([[8350,-2130],[8350,-2460],[8500,-2790]]),
 points([[8600,-3010],[8770,-3380],[9450,-3675],[10570,-3630],[11450,-2630],
  [11400,-1550],[11060,-1060],[9300,-1050],[9200,-1120]]),
 points([[8930,-1307],[8740,-1440],[8350,-1930]]),
];
export const DEPOT_SERVICE_BARRIER=[DEPOT_FENCE[0][2],DEPOT_FENCE[1][0]];
export const DEPOT_WORKSHOP=rect(9460,-3260,1020,480);
export const DEPOT_PATHS={
 main:points([[8400,-450],[8700,-750],[9070,-1210],[9470,-1540],[9600,-1770],[9490,-2010],[9480,-2540],[9780,-2690],[9820,-2780]]),
 scrap:points([[8700,-750],[8420,-1230],[8100,-1440],[8170,-1740],[8350,-2040],[8740,-2130],[9190,-2115],[9490,-2010]]),
 service:points([[10170,-3070],[10065,-3130],[10010,-3130],[9640,-3150],[9460,-3150],[9100,-3100],[8790,-3030],[8550,-2900],[8240,-2730],[7880,-2540],[7460,-2360],[6940,-2170],[6430,-2070],[5900,-1900]]),
};
export const DEPOT_RAIL=[
 points([[11100,-4300],[12200,-3000],[12400,-1000],[12100,1500]]),
 points([[12400,-1000],[11300,-1200],[10500,-1200]]),
 // The depot's working spur leaves the reserved cross-yard siding and skirts the pine island.
 points([[11300,-1200],[11825,-1600],[12000,-2740],[11970,-3570],[11850,-3650]]),
];
export const DEPOT_CHARGERS=points([-2350,-2090].flatMap(y=>[9770,9940,10110,10280,10450].map(x=>[x,y] as const)));
export const DEPOT_VANS=points([[10890,-1900],[11015,-1620],[10840,-1430],[9700,-1455]]);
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
 return p.x>=b.x&&p.x<=b.x+b.width&&p.y>=b.y&&p.y<=b.y+b.height;
}
export function depotWorkshopCutaway(player:Point){
 return inDepotWorkshop(player)||Math.hypot(player.x-DEPOT_POINTS.workshopDoor.x,player.y-DEPOT_POINTS.workshopDoor.y)<depotLength(165);
}
export function depotInPineIsland(p:Point){
 const {x,y,rx,ry}=DEPOT_PINE_ISLAND;
 return ((p.x-x)/rx)**2+((p.y-y)/ry)**2<=1;
}
const outlinePairs:PlanPoint[]=DEPOT_OUTLINE.map(p=>[p.x,p.y]);
const envelope=rect(7760,-3890,4520,3800);
const approachBounds=rect(5850,-3890,6430,3800);
function intersects(r:Rect,x:number,y:number,radius:number){
 return x+radius>=r.x&&x-radius<=r.x+r.width&&y+radius>=r.y&&y-radius<=r.y+r.height;
}
const segment=(a:Point,b:Point,r:number,id:string):Collider=>({shape:'segment',id,x:a.x,y:a.y,ex:b.x,ey:b.y,r});
const edges=(line:Point[],r:number,id:string):Collider[]=>line.slice(1).map((b,i)=>segment(line[i],b,depotLength(r),id+i));
const plank=(p:Point,hw:number,hh:number,id:string):Collider=>({shape:'rect',id,...p,hw:depotLength(hw),hh:depotLength(hh)});
// The parts cage opens on its eastern end. Claiming the drive releases the west wicket
// and workshop hatch together so the return leaves directly through the receiver aisle.
export const DEPOT_CAGE_RAIL=[
 points([[10010,-3260],[10010,-3205]]),
 points([[10010,-3055],[10010,-2960],[10335,-2960]]),
];
export const DEPOT_CAGE_WICKET=points([[10010,-3205],[10010,-3055]]);
export const DEPOT_WORKSHOP_HATCH=points([[9460,-3225],[9460,-3075]]);
const walls=[
 points([[9695,-2780],[9460,-2780],[9460,-3075]]),
 points([[9460,-3225],[9460,-3260],[10480,-3260],[10480,-2780],[9945,-2780]]),
];
const fixed:Collider[]=[
 ...DEPOT_FENCE.flatMap((line,i)=>edges(line,9,'depot-fence-'+i+'-')),
 ...DEPOT_CAGE_RAIL.flatMap((line,i)=>edges(line,6,'depot-cage-'+i+'-')),
 ...walls.flatMap((line,i)=>edges(line,12,'depot-wall-'+i+'-')),
 ...DEPOT_CHARGERS.map((p,i)=>plank(p,28,18,'charger-'+i)),
 ...DEPOT_VANS.map((p,i)=>plank(p,64,29,'depot-van-'+i)),
 plank(DEPOT_POINTS.cabinet,39,19,'depot-cabinet'),
 plank(depotPoint(8795,-2475),112,51,'depot-crusher'),
 plank(depotPoint(8650,-2420),58,22,'depot-wreck-crate'),
 plank(depotPoint(9130,-1835),48,37,'depot-searchlight'),
 plank(depotPoint(10870,-2540),141,53,'depot-dock'),
 plank(depotPoint(9528,-2990),48,92,'depot-receivers'),
 plank(depotPoint(8714,-2690),14,12,'depot-gantry-west'),
 plank(depotPoint(8973,-2690),14,12,'depot-gantry-east'),
 plank(depotPoint(11975,-2500),49,142,'depot-rail-wagon'),
 plank(depotPoint(10740,-3155),135,46,'depot-substation'),
 plank(depotPoint(9025,-2885),85,30,'depot-annex-store'),
];
const barriers=[...edges(DEPOT_SERVICE_BARRIER,10,'depot-service-gate'),...edges(DEPOT_WORKSHOP_HATCH,12,'depot-workshop-hatch'),...edges(DEPOT_CAGE_WICKET,6,'depot-cage-wicket')];
export function depotBlocked(x:number,y:number,radius:number,serviceGateOpen:boolean){
 if(!intersects(envelope,x,y,radius))return false;
 return (!serviceGateOpen&&barriers.some(c=>hitCollider(c,x,y,radius)))||fixed.some(c=>hitCollider(c,x,y,radius));
}

/** Only environmental placements from the original world planting are cleared.
 * Never remove an editor placement, mutate the owner's layout or uproot the island. */
const clearings:Collider[]=Object.entries(DEPOT_PATHS).flatMap(([name,path])=>edges(path,name==='main'?155:68,'clearing-'+name));
export function depotCoversPlacement(p:Placement){
 if(!intersects(approachBounds,p.x,p.y,0)||depotInPineIsland(p))return false;
 if(!/^(world-plant-v\d+-|woodland-zone[s]?-|wild-(potato|carrot)-v\d+-|forage-v\d+-)/.test(p.id))return false;
 return pointInPolygon([p.x,p.y],outlinePairs)||clearings.some(c=>hitCollider(c,p.x,p.y,1));
}
export function depotEnabled(layout?:WorldLayout){
 return !!layout&&usesPaintedHomeTerrain(layout.terrainImage);
}
export function depotServiceGateOpen(w:{patchQuest?:{servoClaimed?:boolean;servoInstalled?:boolean}}){
 return !!(w.patchQuest?.servoClaimed||w.patchQuest?.servoInstalled);
}
