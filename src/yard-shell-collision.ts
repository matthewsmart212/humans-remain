import {hitCollider,type Collider} from './camp-collision';
import {yardPoint,yardUnit} from './depot-space';
import {segmentIntersection} from './world-plan-geometry';

type Point = {x:number;y:number};
type Pixel = [number,number];
type Polygon = Extract<Collider,{shape:'polygon'}>;
// Each station joins the two visible edges of the masonry in the 1536 × 1024
// drawing. The space between stations is solid, including the face of a ledge.
type Station = [number,number,number,number];

// Follow the perimeter clockwise. The two open runs share their outline for
// planting, but no collision or depth replay crosses either entrance.
const gateToRail:Station[] = [
 [624,1012,624,935],[508,1010,508,935],[429,1008,429,929],[342,996,342,917],
 [270,979,270,897],[205,953,205,872],[151,919,151,842],[108,883,108,808],
 [68,839,72,768],[33,788,52,732],[15,737,37,689],[6,680,30,651],
 [3,621,28,607],[3,564,30,564],[7,512,33,515],[14,466,41,477],
 [24,417,54,429],[40,370,68,384],[64,322,90,343],[92,277,119,302],
 [120,234,146,261],[147,196,174,222],[177,157,205,185],[206,124,231,156],
 [242,92,263,127],[287,67,306,106],[344,48,354,88],[406,36,412,77],
 [475,29,478,69],[548,26,548,65],[699,26,699,65],[839,26,839,65],
 [917,27,917,66],[993,28,990,68],[1067,33,1061,74],[1138,44,1129,86],
 [1197,61,1184,103],[1246,81,1228,125],[1286,106,1264,148],[1320,137,1296,180],
 [1354,175,1327,214],[1381,214,1354,243],[1410,255,1382,281],[1443,303,1415,325],
 [1472,348,1440,367],[1495,398,1465,415],[1513,442,1483,455],[1525,487,1495,493],
 [1532,537,1502,537],[1534,588,1509,587],[1533,648,1509,632],[1529,704,1499,678],
 [1516,767,1482,715],[1491,818,1450,759],[1453,874,1419,810],[1413,919,1402,833],
 [1383,930,1382,831],
];
const railToGate:Station[] = [
 [1300,963,1302,873],[1286,975,1284,872],[1208,991,1206,906],[1143,1001,1140,917],
 [1078,1009,1077,924],[1004,1012,1003,931],[929,1014,929,934],[808,1013,808,935],
];

const upperWest:Station[] = [
 [144,253,144,292],[183,264,183,302],[222,270,222,308],[283,276,283,313],
 [691,276,691,313],
];
const upperEast:Station[] = [
 [832,276,832,313],[1230,276,1230,313],[1282,270,1282,307],
 [1333,262,1333,298],[1378,252,1378,285],
];
const middleWest:Station[] = [
 [28,497,28,555],[65,519,65,576],[107,533,107,591],
 [160,541,160,598],[212,544,212,602],[320,544,320,602],
];
const middleCentre:Station[] = [
 [485,544,485,602],[666,544,666,602],
];
const middleEast:Station[] = [
 [828,544,828,602],[1370,544,1370,602],[1409,541,1409,597],
 [1443,534,1443,589],[1476,521,1476,579],[1504,502,1504,559],
];

// The sliding gate retracts into the perimeter piers before the player reaches it.
// Solid cheeks flank the three clear flights. Treads and landings are ground.
const stairSides:Station[][] = [
 [[688,261,711,261],[682,327,705,327],[682,365,705,365]],
 [[811,261,834,261],[817,327,840,327],[818,365,840,365]],
 [[315,525,339,525],[308,606,333,606],[308,663,333,663]],
 [[465,525,490,525],[471,606,496,606],[472,661,496,661]],
 [[662,528,686,528],[655,614,679,614],[655,668,678,668]],
 [[809,528,833,528],[815,614,840,614],[816,668,840,668]],
];
const wallRuns = [gateToRail,railToGate,upperWest,upperEast,middleWest,middleCentre,middleEast];

export const yardFaceStations = [...wallRuns,...stairSides];
export type YardFaceStation = Station;

export const YARD_SHELL_OUTLINE = [...gateToRail,...railToGate].map(([u,v])=>yardPoint(u,v));
export const YARD_SHELL_WALL_RUNS = wallRuns.map(line=>line.map(([x1,y1,x2,y2])=>yardPoint((x1+x2)/2,(y1+y2)/2)));

function polygon(points:Point[],id:string):Polygon {
 const xs=points.map(p=>p.x),ys=points.map(p=>p.y);
 const left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...ys),bottom=Math.max(...ys);
 return {shape:'polygon',id,points:points.map(p=>[p.x,p.y]),x:(left+right)/2,y:(top+bottom)/2,hw:(right-left)/2,hh:(bottom-top)/2};
}
const site = polygon(YARD_SHELL_OUTLINE,'yard-site');
function near(c:Polygon,x:number,y:number,r:number) {
 return Math.abs(x-c.x)<=c.hw+r&&Math.abs(y-c.y)<=c.hh+r;
}
export function yardShellContains(x:number,y:number,padding=0) {
 return near(site,x,y,padding)&&hitCollider(site,x,y,padding);
}

/** Intersection includes wide canopies that reach over a wall from outside. */
export function yardShellOverlapsRect(left:number,top:number,right:number,bottom:number) {
 if(right<site.x-site.hw||left>site.x+site.hw||bottom<site.y-site.hh||top>site.y+site.hh)return false;
 const corners:Pixel[]=[[left,top],[right,top],[right,bottom],[left,bottom]];
 if(corners.some(([x,y])=>yardShellContains(x,y)))return true;
 for(let i=0,j=site.points.length-1;i<site.points.length;j=i++){
  const [x,y]=site.points[i];
  if(x>=left&&x<=right&&y>=top&&y<=bottom)return true;
  if(corners.some((corner,k)=>segmentIntersection(site.points[j],site.points[i],corner,corners[(k+1)%4])))return true;
 }
 return false;
}

const bucketSize=yardUnit*64;
const buckets=new Map<number,Map<number,Polygon[]>>();
function addFootprint(points:Pixel[],id:string) {
 const shape=polygon(points.map(([u,v])=>yardPoint(u,v)),id);
 const {x,y,hw,hh}=shape;
 for(let bx=Math.floor((x-hw)/bucketSize);bx<=Math.floor((x+hw)/bucketSize);bx++){
  let column=buckets.get(bx);
  if(!column){column=new Map();buckets.set(bx,column);}
  for(let by=Math.floor((y-hh)/bucketSize);by<=Math.floor((y+hh)/bucketSize);by++){
   const cell=column.get(by);
   if(cell)cell.push(shape);
   else column.set(by,[shape]);
  }
 }
}
for(const [k,strip] of yardFaceStations.entries()){
 for(let i=1;i<strip.length;i++){
  const [ax,ay,bx,by]=strip[i-1],[cx,cy,dx,dy]=strip[i];
  addFootprint([[ax,ay],[cx,cy],[dx,dy],[bx,by]],'yard-wall-'+k+'-'+i);
 }
}
export function yardShellBlocked(x:number,y:number,r:number) {
 if(!near(site,x,y,r+yardUnit*4))return false;
 for(let bx=Math.floor((x-r)/bucketSize);bx<=Math.floor((x+r)/bucketSize);bx++){
  const column=buckets.get(bx);
  if(!column)continue;
  for(let by=Math.floor((y-r)/bucketSize);by<=Math.floor((y+r)/bucketSize);by++){
   if(column.get(by)?.some(c=>near(c,x,y,r)&&hitCollider(c,x,y,r)))return true;
  }
 }
 return false;
}

/** A navigation edge sweeps the whole body between adjacent grid centres. */
export function yardShellCrossed(ax:number,ay:number,bx:number,by:number,r:number){
 const left=Math.min(ax,bx)-r,right=Math.max(ax,bx)+r,top=Math.min(ay,by)-r,bottom=Math.max(ay,by)+r;
 if(right<site.x-site.hw||left>site.x+site.hw||bottom<site.y-site.hh||top>site.y+site.hh)return false;
 const dx=bx-ax,dy=by-ay,length2=dx*dx+dy*dy;
 if(!yardShellBlocked((ax+bx)/2,(ay+by)/2,r+Math.sqrt(length2)/2))return false;
 const start:Pixel=[ax,ay],end:Pixel=[bx,by];
 for(let col=Math.floor(left/bucketSize);col<=Math.floor(right/bucketSize);col++){
  const column=buckets.get(col);
  if(!column)continue;
  for(let row=Math.floor(top/bucketSize);row<=Math.floor(bottom/bucketSize);row++){
   const cell=column.get(row);
   if(!cell)continue;
   for(const shape of cell){
    if(shape.x+shape.hw<left||shape.x-shape.hw>right||shape.y+shape.hh<top||shape.y-shape.hh>bottom)continue;
    if(hitCollider(shape,ax,ay,r)||hitCollider(shape,bx,by,r))return true;
    for(let i=0,j=shape.points.length-1;i<shape.points.length;j=i++){
     const [x,y]=shape.points[i];
     if(segmentIntersection(start,end,shape.points[j],shape.points[i]))return true;
     const t=Math.min(1,Math.max(0,((x-ax)*dx+(y-ay)*dy)/(length2||1)));
     if((ax+t*dx-x)**2+(ay+t*dy-y)**2<=r*r)return true;
    }
   }
  }
 }
 return false;
}
