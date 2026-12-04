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

function footprints(id:string, u:number, v:number, w:number, h:number, polygons:Outline[]):Footprint[] {
  return polygons.map((outline,i) => {
    const points = outline.map(([x,y]):Pixel => {
      const p = yardPoint(u+x*w,v+y*h);
      return [p.x,p.y];
    });
    const xs=points.map(p=>p[0]), ys=points.map(p=>p[1]);
    const l=Math.min(...xs), r=Math.max(...xs), t=Math.min(...ys), b=Math.max(...ys);
    return {shape:'polygon', id:id+'-'+i, points, x:(l+r)/2, y:(t+b)/2, hw:(r-l)/2, hh:(b-t)/2};
  });
}

/** Frames are tight image bounds in the same 1536 × 1024 survey as the walls.
 * Depth is the ground contact. Dock machinery shares the raised deck's depth. */
function prop(id:string, art:string, u:number, v:number, w:number, h:number,
  depth:number, body:Outline[], contactShadow=true):RobotYardFixture {
  return {id, key:'robot-yard:'+art, url:root+art+'.webp',
    bounds:{...yardPoint(u,v), width:w*yardUnit, height:h*yardUnit}, depth:yardPoint(0,depth).y,
    footprints:footprints(id,u,v,w,h,body), contactShadow};
}
const lamp = (id:string,u:number,v:number,h:number) =>
  prop(id,'yard-lamp',u-h*.063,v-h,h*.126,h,v,[lampBase]);
const cases = (id:string,art:string,u:number,v:number,w:number,h:number) =>
  prop(id,art,u,v,w,h,v+h*.92,[cargo]);
const grate = (id:string,u:number,v:number,w:number) =>
  prop(id,'drain-grate',u,v,w,w*.31,v,[],false);

export const robotYardFixtures:RobotYardFixture[] = [
  // Upper terrace. The two buildings frame the top of the main stair.
  prop('dispatch-office','signal-box',345,67,209,159,210,[
    [[.10,.73],[.32,.59],[.67,.61],[.82,.72],[.77,.88],[.31,.96],[.10,.91]],
    [[.78,.77],[.86,.74],[.98,.90],[.88,.98],[.78,.88]],
  ]),
  cases('dispatch-cases','case-stack',331,180,45,34),
  prop('parts-store','parts-canopy',544,92,198,78,161,[shed]),
  lamp('dispatch-lamp',606,237,66),
  lamp('hall-approach-lamp',749,165,53),
  prop('restoration-hall','restoration-hall',757,42,470,194,214,[
    [[.015,.70],[.55,.43],[.85,.54],[.97,.73],[.94,.87],[.70,.91],[.62,.99],[.28,.97],[.03,.88]],
  ]),
  prop('hall-shunter','shunter',1017,201,77,52,247,[cargo]),
  cases('dispatch-stores','spares-pallet',746,181,43,26),

  // Middle workshops stay either side of both stair approaches.
  prop('mechanical-bay','mechanical-bay',293,280,320,101,369,[shed]),
  prop('electrical-bay','electrical-bay',877,281,327,105,372,[shed]),
  lamp('workshop-lamp',1224,369,64),

  // Lower drive shed and tower. Only the masonry and rolling stock have bodies.
  prop('water-tower','water-tower',650,493,75,150,602,[
    [[.10,.93],[.54,.87],[.92,.91],[.86,.99],[.40,.98],[.10,.97]],
  ]),
  prop('engine-house','engine-house',191,536,574,242,752,[
    [[.015,.70],[.63,.43],[.975,.54],[.975,.74],[.77,.985],[.71,.975],
     [.70,.88],[.58,.87],[.57,.96],[.32,.94],[.28,.89],[.16,.94],[.025,.88]],
  ]),
  prop('station-cases','packing-cases',175,709,71,39,753,[cargo]),
  prop('station-spares','spares-pallet',672,712,64,39,753,[cargo]),
  prop('station-oil','oil-reservoir',739,667,52,34,752.5,[cargo]),
  grate('station-drain',290,755,40),
  grate('apron-drain',593,780,40),

  // The crane feet block independently, so players can walk under the beam.
  prop('overhead-gantry','gantry',815,501,276,230,713,[
    [[.008,.76],[.105,.73],[.202,.75],[.19,.83],[.093,.86],[.008,.84]],
    [[.75,.92],[.87,.86],[.985,.89],[.975,.97],[.856,.995],[.76,.977]],
  ]),
  prop('transfer-flatbed','flatbed',882,662,166,58,705,[
    [[.06,.66],[.76,.15],[.97,.19],[.95,.43],[.23,.96],[.06,.83]],
  ]),
  prop('suspended-robot','hoist-robot',911,575,76,108,706,[],false),

  // Three independently drawable repair subjects stand in the raised bays.
  prop('assembly-platform','assembly-deck',1079,461,341,181,623,[
    [[.035,.75],[.72,.48],[.91,.52],[.986,.80],[.89,.86],[.14,.986],[.045,.93]],
  ]),
  prop('repair-bay-west','brute',1121,543,51,65,623.1,[],false),
  prop('repair-bay-centre','brute',1207,534,51,65,623.2,[],false),
  prop('repair-bay-east','brute',1286,525,51,65,623.3,[],false),
  cases('dock-parts','case-stack',1088,602,53,45),
  cases('dock-drums','store-drums',1109,634,62,48),
  cases('dock-spares','spares-pallet',1163,640,64,39),
  cases('wheel-bogie','engine-bogie',1243,625,66,51),
  cases('cable-drum','cable-reel',1308,618,46,42),

  prop('inspection-pit','inspection-pit',1057,726,157,57,738,[
    [[.015,.49],[.88,.03],[.985,.45],[.09,.965]],
  ],false),
  prop('pit-west-sentry','sentry',972,729,39,66,790,[feet]),
  prop('pit-east-sentry','sentry',1168,676,42,66,738,[feet]),
  prop('parts-trolley','repair-trolley',1011,755,49,38,787,[cargo]),
  grate('inspection-drain',1122,781,36),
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
