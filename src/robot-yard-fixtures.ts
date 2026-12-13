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

// Static terrace layout. Only the bases touch the ground: the pulley, roofs
// and crane boom can pass in front of actors. Walk-in recesses share the
// same normalized coordinates as the exterior portals in robot-yard-rooms.
const box=(x:number,y:number,r:number,b:number):Outline=>[[x,y],[r,y],[r,b],[x,b]];
export const robotYardFixtures:RobotYardFixture[]=[
  fixture('dispatch-office','terrace-signal',248,75,208,163,[
    box(.025,.86,.18,.97),box(.39,.57,.97,.96),box(.24,.55,.39,.82),
  ],.835),
  fixture('restoration-hall','terrace-hall',478,6,561,222,[
    box(.02,.57,.98,.735),box(.02,.725,.37,.946),box(.63,.725,.98,.946),
    box(.27,.90,.35,.99),box(.65,.90,.73,.99),
  ],.77),
  fixture('calibration-annex','terrace-calibration',1017,96,207,139,[
    box(.04,.6,.95,.77),box(.05,.75,.205,.98),box(.75,.75,.96,.98),
    box(.235,.72,.40,.90),
  ],.775),
  fixture('mechanical-bay','terrace-salvage',91,282,424,208,[
    box(.02,.55,.97,.73),box(.03,.72,.245,.97),box(.246,.72,.52,.932),
    box(.59,.72,.75,.86),box(.555,.85,.715,.965),box(.88,.72,.99,.97),
  ],.75),
  // One aligned casting cell: furnace and hot moulds, ore intake, then the
  // sunken shaft. Keep the furnace doorway and the apron in front passable.
  fixture('ore-foundry','terrace-foundry',867,263,582,241,[
    box(.02,.50,.49,.72),box(.02,.71,.092,.88),box(.167,.7,.38,.985),
    [[.38,.79],[.502,.79],[.476,.989],[.375,.989]],
    box(.38,.68,.595,.815),box(.534,.798,.61,.9),
    [[.631,.57],[.91,.57],[.995,.99],[.659,.995]],
  ],.775),
  fixture('ingot-incline','terrace-belt',906,493,201,248,[
    [[.80,0],[.994,0],[.98,.105],[.81,.14]],
    [[.472,.464],[.70,.464],[.70,.617],[.53,.65],[.53,.812],[.35,.812],[.35,.968],[.045,.968]],
  ],.996),
  fixture('flywheel-press','terrace-press',825,625,184,164,[
    box(.025,.66,.641,.986),box(.64,.795,.969,.955),
  ],.939),
  fixture('loading-jib','terrace-crane',974,609,299,183,[
    [[.59,.819],[.921,.80],[.961,.932],[.735,.994],[.56,.948]],
  ],.963),
  fixture('rail-buffer','terrace-buffer',970,778,50,49,[
    [[.06,.82],[.68,.53],[.86,.65],[.83,.96],[.05,.92]],
  ],.90),
  fixture('rail-wagon','terrace-wagon',1028,766,157,56,[
    box(.021,.275,.977,.87),
  ],.869),
  fixture('east-freight','ref-crate-bank',1103,857,86,38,[box(.04,.61,.966,.96)],.934),
];

export const robotYardImageSources=Object.fromEntries(robotYardFixtures.map(f=>[f.key,f.url]));
// The wagon sprite remains registered in the atlas, but its body travels
// with the wheels. Only fixed contacts belong in the cached navigation grid.
const receiver={...yardPoint(1600,1134),width:127*yardUnit,height:50*yardUnit};
const bodies=robotYardFixtures.filter(f=>f.id!=='rail-wagon').flatMap(f=>f.footprints);
bodies.push(...footprints('receiving-bins',receiver,[box(0,0,1,1)]));
// The west courtyard and the apron between salvage and the upper stairs.
// Only the concrete pads and ladder touch the ground.
export const watchPosts=[
 {u:324,v:796,key:'yardScan',phase:0,direction:1},
 {u:615,v:448,key:'middleScan',phase:Math.PI/12,direction:-1},
] as const;
for(const post of watchPosts){
 const trestle={...yardPoint(post.u-33,post.v-21),width:66*yardUnit,height:20*yardUnit};
 bodies.push(...footprints('yard-lookout-'+post.key,trestle,[
   [[.03,.04],[.76,0],[.99,.17],[1,.62],[.89,.67],[.88,1],[.12,1],[.11,.54],[0,.51]],
 ]));
}
const topLeft = yardPoint(0,0), bottomRight = yardPoint(1727,1201);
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
