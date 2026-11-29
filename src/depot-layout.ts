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
 searchTower:depotPoint(8150,-1300),
 workshopDoor:depotPoint(9820,-2780),scanner:depotPoint(9900,-2835),cabinet:depotPoint(10170,-3150),
 cabinetApproach:depotPoint(10170,-3070),yardkeeper:depotPoint(9920,-3090),
 receiverApproach:depotPoint(9624,-2990),serviceHatch:depotPoint(9460,-3150),westRoad:depotPoint(5900,-1900),
 chargingYard:depotPoint(10060,-2190),scrapYard:depotPoint(8880,-2430),vehicleApron:depotPoint(10945,-1710),
};
// Shared ground pins for the sign feet and the two heavy maintenance fixtures.
export const DEPOT_YARD_FIXTURES={
 entranceSign:depotPoint(8660,-1194),
 cableReel:depotPoint(9575,-2255),
 wheelTrolley:depotPoint(10948,-2442),
};
export const DEPOT_PATROLS={
 'outer-west':points([[8110,-1480],[8155,-1810]]),
 'outer-east':points([[9180,-955],[9340,-675]]),
 'yard-west':points([[8990,-2180],[8990,-2510]]),
 'yard-east':points([[10210,-1870],[10490,-1740]]),
};
export const DEPOT_OUTLINE=points([[8350,-2460],[8770,-3380],[9450,-3675],[10570,-3630],[11450,-2630],
 [11400,-1550],[11060,-1060],[9660,-1125],[9360,-1179],[8810,-1247],[8525,-1290],[8420,-1520],[8350,-1930]]);
// Ends of each run are the physical jambs. The breach and front gate are always open.
export const DEPOT_FENCE=[
 points([[8350,-2130],[8350,-2460],[8500,-2790]]),
 points([[8600,-3010],[8770,-3380],[9450,-3675],[10570,-3630],[11450,-2630],
  [11400,-1550],[11060,-1060],[9660,-1125],[9360,-1179]]),
 points([[8810,-1247],[8525,-1290],[8420,-1520],[8350,-1930]]),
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
 // The depot's loading spur branches west on firm ground before the old pine island.
 points([[11973,-3500],[11570,-3170],[11210,-2810],[11050,-2430]]),
];
export const DEPOT_CHARGERS=points([[9770,-2225],[10065,-2185],[10355,-2150]]);
export const DEPOT_VANS=points([[10870,-2220],[10715,-1580],[9195,-2260],[9700,-1455]]);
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
// The repurposed workshop has sealed utility wings outside the playable repair bay.
// Their projected feet meet the side walls below the west service hatch.
const annexes=[
 points([[9460,-3020],[9308,-2970],[9308,-2870],[9460,-2828]]),
 points([[10480,-3260],[10775,-3200],[10805,-3040],[10725,-2885],[10545,-2768],[10480,-2777]]),
];
const fixed:Collider[]=[
 plank(DEPOT_YARD_FIXTURES.entranceSign,82,12,'depot-works-sign'),
 plank(DEPOT_YARD_FIXTURES.cableReel,35,19,'depot-cable-reel'),
 plank(DEPOT_YARD_FIXTURES.wheelTrolley,46,20,'depot-wheel-trolley'),
 ...annexes.flatMap((line,i)=>edges(line,10,'depot-annex-wall-'+i+'-')),
 ...DEPOT_FENCE.flatMap((line,i)=>edges(line,9,'depot-fence-'+i+'-')),
 ...DEPOT_CAGE_RAIL.flatMap((line,i)=>edges(line,6,'depot-cage-'+i+'-')),
 ...walls.flatMap((line,i)=>edges(line,12,'depot-wall-'+i+'-')),
 ...DEPOT_CHARGERS.map((p,i)=>plank(p,28,19,'charger-'+i)),
 ...DEPOT_CHARGERS.map((p,i)=>plank({x:p.x-depotLength(22),y:p.y+depotLength(108)},51,24,'charging-unit-'+i)),
 ...DEPOT_VANS.map((p,i)=>plank(p,104,40,'depot-van-'+i)),
 plank(DEPOT_POINTS.cabinet,39,19,'depot-cabinet'),
 plank(depotPoint(8600,-2615),114,48,'depot-press'),
 plank(depotPoint(8475,-2365),85,36,'depot-stripped-hauler'),
 plank(depotPoint(8810,-2440),80,28,'depot-wreck-crate'),
 plank(DEPOT_POINTS.searchTower,55,36,'depot-searchlight'),
 plank(DEPOT_FENCE[2][0],40,19,'depot-gate-west-jamb'),
 plank(DEPOT_FENCE[1][DEPOT_FENCE[1].length-1],40,19,'depot-gate-east-jamb'),
 ...edges(points([[8840,-1255],[8980,-1340]]),6,'depot-gate-west-leaf'),
 ...edges(points([[9320,-1188],[9232,-1305]]),6,'depot-gate-east-leaf'),
 plank(depotPoint(10870,-2540),175,55,'depot-dock'),
 plank(depotPoint(9528,-2990),48,92,'depot-receivers'),
 plank(depotPoint(8650,-2565),15,14,'depot-gantry-west'),
 plank(depotPoint(9010,-2565),15,14,'depot-gantry-east'),
 plank(depotPoint(11975,-2500),49,142,'depot-rail-wagon'),
 plank(depotPoint(10940,-3135),114,40,'depot-substation'),
 plank(depotPoint(8555,-1880),101,32,'depot-annex-store'),
 plank(depotPoint(10405,-2470),96,30,'depot-field-workbench'),
 plank(depotPoint(10830,-1310),72,28,'depot-pressure-tank'),
 segment(depotPoint(11384,-3003),depotPoint(11186,-2767),depotLength(46),'depot-dock-wagon'),
 segment(depotPoint(11934,-2218),depotPoint(11887,-1909),depotLength(44),'depot-east-wagon'),
 plank(depotPoint(10645,-2787),112,24,'depot-workshop-utilities'),
 plank(depotPoint(9930,-1287),81,22,'depot-watch-hut'),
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
