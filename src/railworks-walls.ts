import {depotOverlaps} from './depot-ground';
import {yardPoint,yardUnit} from './depot-space';
import {EAST_WALL,TERRACES,WEST_WALL,STORE_FENCES,FREIGHT_GATE} from './railworks-survey';
import type {FoliageViewport} from './foliage-renderer';
import type {World} from './survival-engine';

type Point={x:number;y:number};
type Images=Record<string,HTMLImageElement>;
type Draw={y:number;draw:()=>void};
type WallRun={a:Point;b:Point;post:Point;height:number;index:number;banner:boolean};
const surveyTop=yardPoint(0,0).y;
const bannerPins=[[510,887],[836,883],[996,853],[344,300],[638,305],[823,305]].map(([u,v])=>yardPoint(u,v));
const runs:WallRun[]=[];
for(const [lineIndex,line] of [WEST_WALL,EAST_WALL,...TERRACES].entries()){
 for(let i=1;i<line.length;i++){
  const start=line[i-1],end=line[i],dx=end.x-start.x,dy=end.y-start.y;
  const count=Math.ceil(Math.hypot(dx,dy)/(87*yardUnit));
  for(let j=0;j<count;j++){
   const at=(fraction:number)=>({x:start.x+dx*fraction,y:start.y+dy*fraction});
   const a=at(j/count),b=at((j+1)/count);
   // The outer enclosure rises along the front bank. At the rear the low
   // parapet leaves the treetops visible above the control-house terrace.
   const v=((a.y+b.y)/2-surveyTop)/yardUnit;
   const height=lineIndex<2?37+.046*v:lineIndex<5?79:49;
   const left=a.x<=b.x?a:b,right=a.x<=b.x?b:a;
   const banner=bannerPins.some(p=>p.x>=left.x&&p.x<right.x&&Math.abs(p.y-(a.y+b.y)/2)<15*yardUnit);
   runs.push({a:left,b:right,post:a,height:height*yardUnit,index:runs.length,banner});
  }
 }
}
// Foot and head coordinates follow the painted stairways. Only the main
// stair crosses two flights; use the single upper flight for the other two.
const stairs=[
 {foot:419,head:459,bottom:364,w:123,h:149,sx:0,sw:868,sh:1024},
 {foot:761,head:780,bottom:209,w:103,h:64,sx:85,sw:710,sh:516},
 {foot:999,head:1020,bottom:341,w:48,h:49,sx:85,sw:710,sh:516},
];
export function drawRailworksStairs(ctx:CanvasRenderingContext2D,images:Images,view:FoliageViewport){
 const art=images.depotTerraceStairs;
 if(!art)return;
 for(const {foot,head,bottom,w,h,sx,sw,sh} of stairs){
  const corner=yardPoint(head-w/2,bottom-h);
  const box={...yardPoint(foot-w/2,bottom-h),width:(head-foot+w)*yardUnit,height:h*yardUnit};
  if(!depotOverlaps(view,box))continue;
  ctx.save();ctx.transform(w*yardUnit,0,(foot-head)*yardUnit,h*yardUnit,corner.x,corner.y);
  ctx.drawImage(art,sx,0,sw,sh,0,0,1,1);ctx.restore();
 }
}

// Draw true thickness along the normal, including where a wall turns toward the camera.
// Texture coordinates refer to the 1344 × 451 wall module. Pillars are separate at joints.
export function addRailworksWalls(ctx:CanvasRenderingContext2D,images:Images,world:World,view:FoliageViewport,draws:Draw[],hideFoliage:boolean){
 const pier=images.depotSurveyPier;
 if(pier){
  const gatePosts=[yardPoint(590,902),yardPoint(721,902),...FREIGHT_GATE];
  for(const foot of gatePosts){
   const width=27*yardUnit,height=98*yardUnit;
   const box={x:foot.x-width/2,y:foot.y-height,width,height};
   if(depotOverlaps(view,box))draws.push({y:foot.y+1,draw:()=>ctx.drawImage(pier,box.x,box.y,width,height)});
  }
 }
 const fence=images.depotStoresFence;
 if(fence)for(const line of STORE_FENCES)for(let i=1;i<line.length;i++){
  const a=line[i-1],b=line[i],dx=b.x-a.x,dy=b.y-a.y,h=31*yardUnit;
  const box={x:Math.min(a.x,b.x)-yardUnit,y:Math.min(a.y,b.y)-h,width:Math.abs(dx)+2*yardUnit,height:Math.abs(dy)+h};
  if(!depotOverlaps(view,box))continue;
  const panels=Math.ceil(Math.hypot(dx,dy)/(45*yardUnit));
  for(let j=0;j<panels;j++){
   const x=a.x+dx*j/panels,y=a.y+dy*j/panels;
   draws.push({y:y+dy/(2*panels),draw:()=>{
    ctx.save();ctx.transform(dx/panels,dy/panels,0,h,x,y-h);
    // The fine mesh needs a dark backing to read at the survey zoom.
    ctx.fillStyle='rgba(45,42,37,.72)';ctx.fillRect(0,.10,1,.88);
    ctx.drawImage(fence,0,0,1,1);ctx.restore();
   }});
  }
 }
 // The striped store gate is parked against its fence, clear of the two
 // entry posts. Leave the opening between the collision segments walkable.
 const entryPost=STORE_FENCES[0][0],farPost=STORE_FENCES[1][STORE_FENCES[1].length-1];
 const leaf=images.depotGatePainting;
 const leafBox={x:entryPost.x-33*yardUnit,y:entryPost.y-29*yardUnit,width:33*yardUnit,height:29*yardUnit};
 if(leaf&&depotOverlaps(view,leafBox))draws.push({y:entryPost.y+.2,draw:()=>{
  ctx.drawImage(leaf,0,0,252,412,leafBox.x,leafBox.y,leafBox.width,leafBox.height);
 }});
 if(pier)for(const foot of [entryPost,farPost]){
  const width=8*yardUnit,height=34*yardUnit;
  const box={x:foot.x-width/2,y:foot.y-height,width,height};
  if(depotOverlaps(view,box))draws.push({y:foot.y+.3,draw:()=>ctx.drawImage(pier,box.x,box.y,width,height)});
 }
 const art=images.depotMasonryPainting;
 if(!art)return;
 for(const {a,b,post,height,index,banner} of runs){
  const dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
  const nx=-dy/length*4*yardUnit,ny=dx/length*4*yardUnit;
  const box={x:a.x-12*yardUnit,y:Math.min(a.y,b.y)-height-3*yardUnit,width:dx+24*yardUnit,height:height+Math.abs(dy)+12*yardUnit};
  if(!depotOverlaps(view,box))continue;
  const depth=(a.y+b.y)/2;
  // Fade only the section directly between the camera and the survivor.
  const t=Math.max(0,Math.min(1,((world.player.x-a.x)*dx+(world.player.y-a.y)*dy)/(length*length)));
  const behind=a.y+t*dy-world.player.y;
  const fades=behind>0&&behind<height+5*yardUnit&&Math.abs(a.x+t*dx-world.player.x)<12*yardUnit;
  draws.push({y:depth,draw:()=>{
   ctx.save();if(fades)ctx.globalAlpha*=.32;
   // Stone face and ironwork share the same sheared elevation.
   ctx.save();ctx.transform(dx,dy,0,height,a.x+nx,a.y+ny-height);
   if(dx>1){
    if(banner)ctx.drawImage(art,165,0,1008,451,0,0,1,1);
    else {
     ctx.drawImage(art,177,0,413,451,0,0,.5,1);
     ctx.drawImage(art,749,0,406,451,.5,0,.5,1);
    }
   }
   ctx.restore();
   const top=height*.758;
   // The cap stays visible even for vertical runs where a front elevation is edge-on.
   ctx.save();ctx.transform(dx,dy,2*nx,2*ny,a.x-nx,a.y-ny-top);
   const slabs=Math.ceil(length/(19*yardUnit));
   for(let i=0;i<slabs;i++){
    ctx.drawImage(art,184+(i%3)*68,113,111,24,i/slabs,0,1/slabs,1);
   }
   ctx.restore();
   // A front elevation collapses edge-on along the west and east walls.
   // Project the rail along the cap so it still has a silhouette there.
   if(dx<length*.45){
    ctx.strokeStyle='#4a3d30';ctx.lineWidth=1.35*yardUnit;ctx.beginPath();
    for(const rise of [.84,.94]){
     ctx.moveTo(a.x,a.y-height*rise);ctx.lineTo(b.x,b.y-height*rise);
    }
    const posts=Math.ceil(length/(11*yardUnit));
    for(let i=0;i<posts;i++){
     const t=(i+.5)/posts,x=a.x+t*dx,y=a.y+t*dy;
     ctx.moveTo(x,y-top);ctx.lineTo(x,y-height*.97);
    }
    ctx.stroke();
   }
   if(!hideFoliage&&dx>24*yardUnit){
    const style=index%3,ivy=images['depotWallIvy'+style];
    // Patches collect along the retaining faces. Leave occasional bare
    // stretches of dry masonry and hang vines to one side of each banner.
    if(ivy&&index%7!==0){
     const width=Math.min(dx*(banner?.48:.77),[51,25,54][style]*yardUnit);
     const along=banner?(index%2?.23:.77):[.36,.55,.28,.63][index%4];
     const h=width*[297/336,390/188,163/336][style];
     ctx.drawImage(ivy,a.x+dx*along+nx-width/2,a.y+dy*along+ny-top,width,h);
    }
   }
   ctx.restore();
  }});
  // Each joint belongs to one run in survey order, including bends where
  // successive front faces point in opposite directions on screen.
  const pillarWidth=height*.23;
  draws.push({y:post.y+.1,draw:()=>{
   ctx.save();if(fades)ctx.globalAlpha*=.32;
   ctx.drawImage(art,7,3,154,443,post.x-pillarWidth/2,post.y-height,pillarWidth,height);
   ctx.restore();
  }});
 }
}
