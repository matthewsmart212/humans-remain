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
  [.055,.093],[.279,.316],[.509,.546],[.741,.777],[.959,.997],
];
const repairBayContacts:Outline[]=[
  [[.014,.60],[.985,.60],[.985,.797],[.014,.797]],
  ...repairBayPosts.map(([l,r]):Outline=>[[l,.80],[r,.80],[r,.996],[l,.996]]),
  // The workbench in stall two and the barrel stacks inside stall four.
  [[.350,.755],[.480,.755],[.480,.830],[.350,.830]],
  [[.784,.778],[.814,.778],[.814,.875],[.784,.875]],
  [[.897,.79],[.950,.79],[.950,.891],[.897,.891]],
];

export const robotYardFixtures:RobotYardFixture[] = [
  fixture('dispatch-office','signal-box',347,69,223,163,[
    [[.025,.75],[.46,.66],[.71,.71],[.75,.88],[.61,.925],[.605,.85],[.527,.859],[.527,.946],[.29,.985],[.04,.927]],
    [[.70,.75],[.78,.70],[.992,.899],[.989,.94],[.912,.955],[.72,.845]],
  ],.931),
  fixture('dispatch-bench','bench-and-poppies',308,197,72,40,[
    [[.12,.777],[.674,.671],[.918,.737],[.90,.865],[.318,.975],[.112,.903]],
  ],.878),
  fixture('dispatch-board','dispatch-noticeboard',590,146,78,65,[
    [[.083,.917],[.813,.899],[.866,.918],[.873,.973],[.083,.957]],
  ],.937),
  lamp('dispatch-lamp',712,171,85),
  fixture('restoration-hall','restoration-hall',826.55,71.1892,319.9,165.2,[
    [[.012,.696],[.36,.541],[.717,.504],[.953,.659],[.979,.809],
     [.917,.864],[.727,.904],[.667,.973],[.461,.98],[.461,.864],[.25,.864],[.25,.987],[.086,.919],[.016,.858]],
  ],.949),

  fixture('mechanical-bay','mechanical-bay',300,274,378,109,repairBayContacts,.797),
  // A deliberately side-loaded lean-to: its big south elevation is brick,
  // while the control bench opens east to the service aisle. Leave the small
  // diagonal apron between transformer and end post clear for access.
  fixture('electrical-bay','electrical-bay',982,307.016,168,72.8,[
    [[.032,.693],[.644,.697],[.676,.83],[.684,.958],[.623,.979],
     [.087,.978],[.027,.969],[.022,.845]],
    [[.670,.774],[.742,.739],[.810,.766],[.819,.825],
     [.774,.891],[.718,.908],[.671,.881]],
    [[.910,.733],[.963,.659],[.974,.652],[.978,.729],
     [.957,.768],[.926,.791],[.899,.786]],
  ],.836),
  lamp('workshop-lamp',1216,389,92),

  // Two bays are live production stalls. The other two remain open to walk in.
  // All coordinates are survey pixels and the footprint is only the pedestal.
  fixture('plates-press','works-press',352,347,31,32,[
    [[.08,.71],[.83,.68],[.96,.93],[.61,.99],[.10,.91]],
  ],.93),
  fixture('actuator-cell','works-lathe',613,345,32,33,[
    [[.10,.67],[.80,.67],[.98,.91],[.62,.97],[.06,.90]],
  ],.92),
  // A mine skip lifts through the old retaining face. Only the ground shoes
  // and upper landing structure collide; there is no new walkable wall gap.
  fixture('mine-headframe','works-headframe',895,348,75,156,[
    [[.03,.909],[.26,.907],[.28,.99],[.02,.99]],
    [[.73,.911],[.96,.909],[.99,.983],[.71,.982]],
    [[.13,.30],[.23,.30],[.24,.35],[.11,.35]],
    [[.83,.30],[.93,.30],[.93,.35],[.83,.35]],
  ],.983),
  fixture('ore-foundry','works-foundry',792,326,110,76,[
    [[.06,.74],[.25,.69],[.76,.70],[.95,.79],[.93,.913],[.59,.94],[.08,.89]],
  ],.908),
  // Upper parcel lift structure hugs the retaining wall and its existing
  // collision, keeping both faces of the public stair unobstructed.
  fixture('freight-elevator','works-parcel-lift',828,216,29,92,[
    [[.08,.86],[.28,.86],[.29,.99],[.07,.98]],
    [[.70,.86],[.94,.86],[.96,.99],[.70,.99]],
  ],.955),
  fixture('calibration-annex','works-annex',1127,111,121,97,[
    [[.07,.71],[.67,.61],[.94,.731],[.96,.897],[.67,.967],[.14,.975],[.07,.9]],
  ],.91),
  fixture('quality-control','works-inspection',1153,191,38,29,[
    [[.05,.70],[.92,.63],[.98,.86],[.62,.956],[.06,.90]],
  ],.91),
  fixture('drive-parts-storage','works-bins',1200,187,32,25,[
    [[.06,.70],[.88,.64],[.96,.90],[.06,.94]],
  ],.92),
  fixture('dispatch-staging','works-bins',960,626,38,26,[
    [[.06,.70],[.88,.64],[.96,.90],[.06,.94]],
  ],.92),
  fixture('mine-ore-reserve','works-bins',940,512,48,29,[
    [[.06,.70],[.88,.64],[.96,.90],[.06,.94]],
  ],.92),
  fixture('dispatch-chute','works-chute',1153,209,103,313,[
    [[.07,.92],[.42,.91],[.42,.982],[.08,.982]],
  ],.977),
  fixture('export-packhouse','works-packhouse',1130,559,134,97,[
    [[.022,.67],[.90,.65],[.98,.76],[.98,.92],[.91,.969],[.83,.935],[.856,.80],[.18,.83],[.15,.935],[.05,.94]],
  ],.927),
  fixture('foundry-ore-feeder','works-feeder',889,375,31,27,[
    [[.10,.76],[.80,.71],[.86,.92],[.54,.98],[.12,.91]],
  ],.88),
  fixture('foundry-casting-molds','works-molds',802,390,47,21,[
    [[.10,.70],[.89,.69],[.96,.92],[.79,.97],[.06,.92]],
  ],.87),
  fixture('foundry-extractor','works-extractor',790,357,25,24,[
    [[.10,.79],[.89,.81],[.95,.91],[.70,.96],[.10,.92]],
  ],.9),
  fixture('annex-extractor','works-extractor',1081,318,25,22,[],2.31),
  fixture('lower-sorter','works-conveyor',1163,501,63,24,[
    [[.05,.65],[.93,.61],[.99,.87],[.59,.94],[.04,.86]],
  ],.86),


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
