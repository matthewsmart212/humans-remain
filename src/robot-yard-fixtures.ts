import {hitCollider, type Collider} from './camp-collision';
import {yardPoint, yardUnit} from './depot-space';
import {segmentIntersection} from './world-plan-geometry';

type Pixel = [number, number];
type Footprint = Extract<Collider, {shape:'polygon'}>;
type Box = {x:number; y:number; width:number; height:number};
type Outline = Pixel[];
export type RobotYardFixture = {
  id:string; key:string; url:string; bounds:Box; depth:number;
  footprints:Footprint[]; contactShadow:boolean;
};

const root = '/survival/reclamation-robot-yard/';
const cargo:Outline = [[.04,.77],[.72,.64],[.97,.73],[.95,.91],[.31,.98],[.04,.88]];
const shed:Outline = [[.02,.75],[.24,.60],[.88,.60],[.97,.72],[.96,.94],[.12,.97],[.02,.89]];
const feet:Outline = [[.16,.90],[.65,.82],[.89,.90],[.80,.98],[.27,.99]];
const lampBase:Outline = [[.13,.975],[.46,.962],[.84,.973],[.91,.989],[.54,1],[.13,.991]];

function footprints(id:string, bounds:Box, polygons:Outline[]):Footprint[] {
  return polygons.map((outline,i) => {
    const points = outline.map(([x,y]):Pixel =>
      [bounds.x+x*bounds.width, bounds.y+y*bounds.height]);
    const xs=points.map(p=>p[0]), ys=points.map(p=>p[1]);
    const l=Math.min(...xs), r=Math.max(...xs), t=Math.min(...ys), b=Math.max(...ys);
    return {shape:'polygon', id:id+'-'+i, points, x:(l+r)/2, y:(t+b)/2, hw:(r-l)/2, hh:(b-t)/2};
  });
}

/** Place the bottom centre on the yard survey. Sprite sizes are world units:
 * the survivor stands about 112 units tall, independent of the survey scale.
 * Contacts and draw order use the same frame for both atlas and detail art. */
function prop(id:string, art:string, u:number, v:number, width:number, height:number,
  body:Outline[], depthFraction=.94, contactShadow=true):RobotYardFixture {
  const foot = yardPoint(u,v);
  const bounds = {x:foot.x-width/2, y:foot.y-height, width, height};
  return {id, key:'robot-yard:'+art, url:root+art+'.webp', bounds,
    depth:bounds.y+height*depthFraction, footprints:footprints(id,bounds,body), contactShadow};
}
const lamp = (id:string,u:number,v:number,height:number) =>
  prop(id,'yard-lamp',u,v,height*211/1675,height,[lampBase],.99);
const grate = (id:string,u:number,v:number) =>
  prop(id,'drain-grate',u,v,100,33,[],0,false);

const assemblyDeck = prop('assembly-platform','assembly-deck',1249,633,960,483,[
  [[.035,.75],[.72,.48],[.91,.52],[.986,.80],[.89,.86],[.14,.986],[.045,.93]],
],.90);
function dockRobot(id:string, x:number, y:number):RobotYardFixture {
  // Register the soles on the painted deck and sort immediately above it.
  const b = assemblyDeck.bounds;
  const bounds = {x:b.x+x*b.width-65, y:b.y+y*b.height-156, width:130, height:156};
  return {id, key:'robot-yard:brute', url:root+'brute.webp', bounds,
    depth:assemblyDeck.depth+.1, footprints:[], contactShadow:false};
}

export const robotYardFixtures:RobotYardFixture[] = [
  // Upper terrace. The signal-box door and hall side door fit a standing survivor.
  prop('dispatch-office','signal-box',450,224,1000,789,[
    [[.10,.73],[.32,.59],[.67,.61],[.82,.72],[.77,.88],[.31,.96],[.10,.91]],
    [[.78,.77],[.86,.74],[.98,.90],[.88,.98],[.78,.88]],
  ]),
  prop('dispatch-cases','case-stack',362,217,155,115,[cargo]),
  prop('parts-store','parts-canopy',642,169,500,231,[shed]),
  lamp('dispatch-lamp',606,237,350),
  lamp('hall-approach-lamp',749,165,320),
  prop('restoration-hall','restoration-hall',994,226,1560,765,[
    [[.015,.70],[.55,.43],[.85,.54],[.97,.73],[.94,.87],[.70,.91],[.62,.99],[.28,.97],[.03,.88]],
  ]),
  prop('hall-shunter','shunter',1055,251,230,240,[cargo]),
  prop('dispatch-stores','spares-pallet',768,207,134,84,[cargo]),

  // The tabletops in these open-front bays reach the survivor's waist.
  prop('mechanical-bay','mechanical-bay',453,378,724,226,[shed]),
  prop('electrical-bay','electrical-bay',1040,381,820,227,[shed]),
  lamp('workshop-lamp',1224,369,350),

  prop('water-tower','water-tower',688,641,324,700,[
    [[.10,.93],[.54,.87],[.92,.91],[.86,.99],[.40,.98],[.10,.97]],
  ],.95),
  // The rail centreline meets the left locomotive bay at survey (481,736).
  prop('engine-house','engine-house',485,742,1080,527,[
    [[.015,.70],[.63,.43],[.975,.54],[.975,.74],[.77,.985],[.71,.975],
     [.70,.88],[.58,.87],[.57,.96],[.32,.94],[.28,.89],[.16,.94],[.025,.88]],
  ]),
  prop('station-cases','packing-cases',386,743,175,125,[cargo]),
  prop('station-spares','spares-pallet',587,740,134,84,[cargo]),
  prop('station-oil','oil-reservoir',605,706,185,108,[cargo]),
  grate('station-drain',310,767),
  grate('apron-drain',613,792),

  // The rails run between the crane feet and beneath the flatbed.
  prop('overhead-gantry','gantry',966.5,720,780,772,[
    [[.008,.76],[.105,.73],[.202,.75],[.19,.83],[.093,.86],[.008,.84]],
    [[.75,.92],[.87,.86],[.985,.89],[.975,.97],[.856,.995],[.76,.977]],
  ],.92),
  prop('transfer-flatbed','flatbed',965,709,373,120,[
    [[.06,.66],[.76,.15],[.97,.19],[.95,.43],[.23,.96],[.06,.83]],
  ],.80),
  prop('suspended-robot','hoist-robot',964.5,667,138,195,[],1,false),

  assemblyDeck,
  dockRobot('repair-bay-west',.20,.81),
  dockRobot('repair-bay-centre',.45,.76),
  dockRobot('repair-bay-east',.69,.71),
  prop('dock-parts','case-stack',1160,635,155,115,[cargo]),
  prop('dock-drums','store-drums',1184,660,140,129,[cargo]),
  prop('dock-spares','spares-pallet',1219,663,134,84,[cargo]),
  prop('wheel-bogie','engine-bogie',1275,657,175,159,[cargo]),
  prop('cable-drum','cable-reel',1312,649,118,133,[cargo]),

  prop('inspection-pit','inspection-pit',1136,773,525,153,[
    [[.015,.49],[.88,.03],[.985,.45],[.09,.965]],
  ],0,false),
  prop('pit-west-sentry','sentry',992,795,72,126,[feet]),
  prop('pit-east-sentry','sentry',1189,741,72,126,[feet]),
  prop('parts-trolley','repair-trolley',1036,793,126,91,[cargo]),
  grate('inspection-drain',1140,792),
];

export const robotYardImageSources = Object.fromEntries(robotYardFixtures.map(f=>[f.key,f.url]));
const bodies = robotYardFixtures.flatMap(f=>f.footprints);
const topLeft = yardPoint(0,0), bottomRight = yardPoint(1536,1024);
function outside(l:number,t:number,r:number,b:number) {
  return r<topLeft.x || l>bottomRight.x || b<topLeft.y || t>bottomRight.y;
}
function overlaps(s:Footprint,l:number,t:number,r:number,b:number) {
  return s.x+s.hw>=l && s.x-s.hw<=r && s.y+s.hh>=t && s.y-s.hh<=b;
}
export function robotYardBlocked(x:number,y:number,r:number) {
  if(outside(x-r,y-r,x+r,y+r))return false;
  return bodies.some(s=>overlaps(s,x-r,y-r,x+r,y+r)&&hitCollider(s,x,y,r));
}
export function robotYardCrossed(ax:number,ay:number,bx:number,by:number,r:number) {
  const l=Math.min(ax,bx)-r, t=Math.min(ay,by)-r, right=Math.max(ax,bx)+r, b=Math.max(ay,by)+r;
  if(outside(l,t,right,b))return false;
  const start:Pixel=[ax,ay], end:Pixel=[bx,by], dx=bx-ax, dy=by-ay, length2=dx*dx+dy*dy;
  for(const s of bodies) {
    if(!overlaps(s,l,t,right,b))continue;
    if(hitCollider(s,ax,ay,r)||hitCollider(s,bx,by,r))return true;
    for(let i=0,j=s.points.length-1;i<s.points.length;j=i++){
      const p=s.points[i];
      if(segmentIntersection(start,end,s.points[j],p))return true;
      const u=Math.max(0,Math.min(1,((p[0]-ax)*dx+(p[1]-ay)*dy)/(length2||1)));
      if((ax+u*dx-p[0])**2+(ay+u*dy-p[1])**2<=r*r)return true;
    }
  }
  return false;
}
