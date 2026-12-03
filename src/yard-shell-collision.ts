import {hitCollider,type Collider} from './camp-collision';
import {yardPoint,yardUnit} from './depot-space';
import {segmentIntersection} from './world-plan-geometry';

type Point = {x:number;y:number};
type Pixel = [number,number];
type Polygon = Extract<Collider,{shape:'polygon'}>;
// Each station joins the two visible edges of the masonry in the 1536 × 1024
// drawing. The space between stations is solid, including the face of a ledge.
type Station = [number,number,number,number];

const perimeter:Station[] = [
 [1318,917,1317,835],[1285,929,1282,855],[1235,950,1231,876],[1168,970,1165,897],
 [1104,984,1101,910],[1036,995,1035,920],[967,1002,966,925],[896,1004,895,928],
 [811,1006,811,926],[688,1006,688,926],[610,1006,610,931],[540,1003,540,929],
 [468,996,468,922],[390,984,390,910],[323,968,323,894],[263,947,263,875],
 [208,920,208,850],[158,885,163,817],[111,850,119,782],[75,814,83,738],
 [46,770,53,696],[30,738,46,683],[19,694,48,663],[18,643,49,629],
 [23,593,62,590],[39,539,83,536],[57,486,103,486],[77,440,126,440],
 [100,398,149,402],[125,355,171,369],[155,307,195,332],[183,263,223,283],
 [211,223,248,242],[234,191,270,200],[255,148,290,164],[284,107,314,126],
 [326,78,347,108],[380,50,396,89],[452,32,462,76],[532,26,535,68],
 [610,25,611,65],[767,24,767,64],[924,25,924,65],[1003,26,1003,69],
 [1080,33,1078,76],[1148,49,1140,91],[1202,72,1193,113],[1249,105,1238,145],
 [1280,150,1269,180],[1308,207,1290,245],[1336,255,1309,288],
 [1368,309,1335,325],[1398,355,1357,363],[1425,400,1382,405],
 [1449,445,1403,447],[1470,490,1433,490],[1493,539,1448,540],
 [1509,590,1468,590],[1518,641,1483,641],[1516,686,1479,680],
 [1504,739,1464,707],[1487,774,1437,746],[1457,813,1418,770],[1423,855,1394,782],
];

const upperWest:Station[] = [
 [334,91,343,95],[319,129,330,129],[303,165,315,165],[284,206,298,204],
 [267,226,282,226],[278,233,280,268],[316,242,317,281],[349,247,350,282],
 [425,248,425,282],[573,248,573,282],[693,248,685,283],
];
const upperEast:Station[] = [
 [808,258,806,285],[972,261,972,286],[1146,262,1151,286],[1190,258,1195,281],
 [1222,249,1235,271],[1248,235,1257,259],[1264,216,1274,242],
 [1271,196,1282,219],[1271,174,1280,193],[1268,161,1279,175],
];
const middleWest:Station[] = [
 [274,226,284,230],[251,269,262,278],[236,300,246,314],[228,323,239,333],
 [227,348,238,352],[229,376,248,373],[237,405,260,393],[253,432,278,411],
 [277,467,290,418],[353,473,354,418],[468,476,481,417],
];
const middleCentre:Station[] = [
 [581,482,587,418],[700,484,700,421],[850,484,850,424],[945,484,945,424],
 [982,484,983,423],[1004,482,1006,418],[1025,471,1031,407],[1040,455,1057,402],
];
const middleEast:Station[] = [
 [1084,456,1082,403],[1128,458,1127,406],[1161,455,1160,404],
 [1201,448,1190,400],[1235,436,1219,391],[1263,421,1244,379],
 [1283,403,1265,362],[1298,382,1283,345],[1310,360,1297,324],
 [1317,337,1305,301],[1318,307,1307,278],[1318,278,1301,252],
];

// Only the cheeks and handrails of the stairs are solid. The lower service
// stair ramps under its end post and emerges immediately east of the post.
const stairSides:Station[][] = [
 [[687,318,699,318],[684,289,700,288],[693,254,707,254],[692,236,710,236]],
 [[784,317,801,317],[787,287,805,287],[795,249,808,249],[793,236,809,236]],
 [[450,547,464,547],[449,520,466,519],[461,481,479,479],[471,445,486,442],[475,409,489,410]],
 [[552,548,568,547],[556,518,574,518],[565,480,582,478],[570,444,586,443],[573,410,587,410]],
 [[1001,505,1006,506],[1011,485,1016,487],[1025,467,1030,469],[1033,451,1037,452]],
 [[1028,514,1035,515],[1044,496,1049,497],[1061,477,1066,478],[1077,452,1083,454]],
];
const wallRuns = [perimeter,upperWest,upperEast,middleWest,middleCentre,middleEast];

export const yardFaceStations = [...wallRuns,...stairSides];
export type YardFaceStation = Station;

export const YARD_SHELL_OUTLINE = perimeter.map(([u,v])=>yardPoint(u,v));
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
