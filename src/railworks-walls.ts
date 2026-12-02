import {depotOverlaps} from './depot-ground';
import {yardPoint,yardUnit} from './depot-space';
import {EAST_WALL,TERRACES,WEST_WALL,STORE_FENCES,FREIGHT_GATE} from './railworks-survey';
import type {FoliageViewport} from './foliage-renderer';
import type {World} from './survival-engine';

type Point={x:number;y:number};
type Images=Record<string,HTMLImageElement>;
type Draw={y:number;draw:()=>void};
type WallRun={a:Point;b:Point;height:number;index:number};
const runs:WallRun[]=[];
for(const [lineIndex,line] of [WEST_WALL,EAST_WALL,...TERRACES].entries()){
 for(let i=1;i<line.length;i++){
  const start=line[i-1],end=line[i],dx=end.x-start.x,dy=end.y-start.y;
  const count=Math.ceil(Math.hypot(dx,dy)/(116*yardUnit));
  for(let j=0;j<count;j++){
   const at=(fraction:number)=>({x:start.x+dx*fraction,y:start.y+dy*fraction});
   const a=at(j/count),b=at((j+1)/count);
   const height=lineIndex<2?67:lineIndex<5?65:43;
   runs.push({a:a.x<=b.x?a:b,b:a.x<=b.x?b:a,height:height*yardUnit,index:runs.length});
  }
 }
}
const stairs=[[446,352,117,128],[774,220,102,83],[1013,345,42,56]];
export function drawRailworksStairs(ctx:CanvasRenderingContext2D,images:Images,view:FoliageViewport){
 const art=images.depotTerraceStairs;
 if(!art)return;
 for(const [u,v,w,h] of stairs){
  const box={...yardPoint(u-w/2,v-h),width:w*yardUnit,height:h*yardUnit};
  if(depotOverlaps(view,box))ctx.drawImage(art,box.x,box.y,box.width,box.height);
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
  const a=line[i-1],b=line[i],dx=b.x-a.x,dy=b.y-a.y,h=27*yardUnit;
  const box={x:Math.min(a.x,b.x)-yardUnit,y:Math.min(a.y,b.y)-h,width:Math.abs(dx)+2*yardUnit,height:Math.abs(dy)+h};
  if(!depotOverlaps(view,box))continue;
  const panels=Math.ceil(Math.hypot(dx,dy)/(45*yardUnit));
  for(let j=0;j<panels;j++){
   const x=a.x+dx*j/panels,y=a.y+dy*j/panels;
   draws.push({y:y+dy/(2*panels),draw:()=>{
    ctx.save();ctx.transform(dx/panels,dy/panels,0,h,x,y-h);
    ctx.drawImage(fence,0,0,1,1);ctx.restore();
   }});
  }
 }
 const art=images.depotMasonryPainting;
 if(!art)return;
 for(const {a,b,height,index} of runs){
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
   const banner=index%4===1;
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
   ctx.drawImage(art,184,113,380,24,0,0,1,1);ctx.restore();
   const pillarWidth=12*yardUnit;
   ctx.drawImage(art,7,3,154,443,a.x-pillarWidth/2,a.y-height,pillarWidth,height);
   if(!hideFoliage&&dx>28*yardUnit&&index%3!==0){
    const style=index%3,ivy=images['depotWallIvy'+style];
    if(ivy){
     const width=Math.min(dx*.29,(style===1?15:30)*yardUnit),along=banner?.2:.68;
     const h=width*[.88,2.07,.49][style];
     ctx.drawImage(ivy,a.x+dx*along+nx-width/2,a.y+dy*along+ny-top,width,h);
    }
   }
   ctx.restore();
  }});
 }
}
