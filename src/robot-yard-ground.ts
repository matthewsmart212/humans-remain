import {depotLength, yardPoint, yardUnit} from './depot-space';
import type {DepotGroundMesh} from './depot-ground';
import type {FoliageViewport} from './foliage-renderer';
import {yardRailSurvey} from './robot-yard-track';
import {yardOverlaps, type YardBox} from './yard-shell-art';
import {drawYardPaths,visibleYardPathSources,yardPathSources} from './robot-yard-paths';
import {drawYardStones,visibleYardStoneSources,yardStoneSources} from './robot-yard-stones';

type Point = {x:number; y:number};
type Images = Record<string,HTMLImageElement>;
type SurfaceContext = CanvasRenderingContext2D & {
  drawDepotMaterial?:(image:HTMLImageElement, mesh:DepotGroundMesh)=>void;
};
const trackKey = 'robotYardRails';
export const robotYardGroundSources:Record<string,string> = {
  ...yardPathSources,
  ...yardStoneSources,
  [trackKey]:'/survival/reclamation-robot-yard/rail-and-ballast.webp',
};
const box = (u:number,v:number,w:number,h:number):YardBox =>
  ({...yardPoint(u,v), width:w*yardUnit, height:h*yardUnit});
const trackBounds = box(402,665,986,226);
const unit = (v:number)=>Math.max(0,Math.min(1,v));
const smooth = (v:number)=>{const t=unit(v);return t*t*(3-2*t)};

export function robotYardGroundVisible(view:FoliageViewport): Record<string,string> {
  const images={...visibleYardPathSources(view,160),...visibleYardStoneSources(view,160)};
  if (yardOverlaps(view,trackBounds,160)) images[trackKey] = robotYardGroundSources[trackKey];
  return images;
}

function distanceToLine(x:number,y:number,a:Point,b:Point) {
  const dx=b.x-a.x, dy=b.y-a.y;
  const t=unit(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy || 1));
  return Math.hypot(x-a.x-t*dx,y-a.y-t*dy);
}

// The rail art has the depot's 224-pixel track bed plus 48 pixels of ballast
// at each edge. Match its 122-unit bed and 182-unit four-sleeper repeat in
// depot space before projecting the result onto the survey.
const perspective=.60, textureWidth=320;
const trackPixel=depotLength(122)/(224*yardUnit);
const trackWidth=textureWidth*trackPixel, sleeperCycle=depotLength(182)/yardUnit;
type Row={u:number;v:number;nx:number;ny:number;station:number;ties:number;endFade:number};
function makeRows(line:typeof yardRailSurvey[number],isSiding:boolean):Row[] {
  let station=0;
  return line.map(([u,v],i)=>{
    const a=line[Math.max(i-1,0)], b=line[Math.min(i+1,line.length-1)];
    const dx=b[0]-a[0],dy=(b[1]-a[1])/perspective,length=Math.hypot(dx,dy);
    station+=Math.hypot(u-a[0],(v-a[1])/perspective);
    let ties=1;
    if(isSiding && u<806){
      let separation=Infinity;
      const main=yardRailSurvey[0];
      for(let j=1;j<main.length;j++) {
        const [x1,y1]=main[j-1], [x2,y2]=main[j];
        if(Math.max(x1,x2)<u-46||Math.min(x1,x2)>u+46)continue;
        separation=Math.min(separation,distanceToLine(u,v/perspective,{x:x1,y:y1/perspective},{x:x2,y:y2/perspective}));
      }
      ties=smooth((separation/trackWidth-.37)/.23);
    }
    // Beyond the entrance, the last few sleepers disappear under the old approach.
    const endFade=isSiding?1:smooth(Math.hypot(u-1362,v-870)/19);
    return {u,v,nx:dy/length,ny:-dx*perspective/length,station,ties,endFade};
  });
}

const atRail=(r:Row,fraction:number)=>yardPoint(
  r.u+(fraction-.5)*trackWidth*r.nx,r.v+(fraction-.5)*trackWidth*r.ny);
type TrackSection={bounds:YardBox;rows:Row[];parts:{mesh:DepotGroundMesh;left:number;right:number;blades:boolean}[]};
type SwitchTimber={corners:Point[];sourceY:number;bounds:YardBox};
const switchTimbers:SwitchTimber[]=[];
function addSwitchTimbers(main:Row[],siding:Row[]){
  // The two routes share elongated sleepers from the switch toe through the
  // crossing. Their timber grain and pitch line up with the main-line atlas.
  for(let i=1;i<main.length;i++){
    const a=main[i-1],b=main[i];
    if(a.u<610||a.u>800)continue;
    const cycle=Math.floor(a.station/sleeperCycle);
    for(const n of [cycle,cycle+1])for(const phase of [84,177,271,365]){
      const station=(n+phase/398)*sleeperCycle;
      if(station<a.station||station>=b.station)continue;
      const t=(station-a.station)/(b.station-a.station);
      const u=a.u+(b.u-a.u)*t,v=a.v+(b.v-a.v)*t;
      const j=siding.findIndex(r=>r.u>=u);
      if(j<1)continue;
      const c=siding[j-1],d=siding[j];
      const sv=c.v+(d.v-c.v)*(u-c.u)/(d.u-c.u);
      const offset=(sv-v)/a.ny;
      if(offset<trackWidth*.045||offset>trackWidth*.73)continue;
      const alongX=-a.ny/perspective,alongY=a.nx*perspective;
      const corner=(across:number,along:number)=>yardPoint(u+a.nx*across+alongX*along,v+a.ny*across+alongY*along);
      const start=trackWidth*.16, end=offset+trackWidth*.29;
      const half=21/398*sleeperCycle;
      const corners=[corner(start,-half),corner(end,-half),corner(start,half),corner(end,half)];
      switchTimbers.push({corners,sourceY:phase-21,bounds:box(u-12,sv-18,24,v-sv+30)});
    }
  }
}
function drawSwitchTimber(ctx:SurfaceContext,image:HTMLImageElement,timber:SwitchTimber){
  const [p,q,r]=timber.corners;
  ctx.save();
  ctx.transform(q.x-p.x,q.y-p.y,r.x-p.x,r.y-p.y,p.x,p.y);
  ctx.fillStyle='rgba(34,28,24,.4)';ctx.fillRect(0,.12,1.015,1.04);
  ctx.drawImage(image,129,timber.sourceY,67,42,0,0,1,1);
  ctx.restore();
}

const trackSections:TrackSection[]=[];
const rails=yardRailSurvey.map((line,index)=>makeRows(line,index===1));
addSwitchTimbers(rails[0],rails[1]);
for(const all of rails){
  for(let first=0;first<all.length-1;first+=18){
    const rows=all.slice(first,first+19), parts:TrackSection['parts']=[];
    const xs=rows.map(r=>r.u),ys=rows.map(r=>r.v);
    const margin=trackWidth/2, l=Math.min(...xs)-margin,t=Math.min(...ys)-margin;
    const bounds=box(l,t,Math.max(...xs)+margin-l,Math.max(...ys)+margin-t);
    const add=(left:number,right:number,blades=false)=>{
      const mesh:DepotGroundMesh={positions:[],indices:[],alpha:[],uv:[]};
      for(const r of rows){
        const k=mesh.positions.length;
        mesh.positions.push(atRail(r,left),atRail(r,right));
        mesh.uv.push({x:left,y:r.station/sleeperCycle},{x:right,y:r.station/sleeperCycle});
        const opacity=r.endFade*(blades?1-r.ties:r.ties);
        mesh.alpha.push(opacity,opacity);
        if(k)mesh.indices.push(k-2,k-1,k,k-1,k+1,k);
      }
      parts.push({mesh,left,right,blades});
    };
    add(0,1);
    if(rows.some(r=>r.ties<1)){add(94/textureWidth,110/textureWidth,true);add(208/textureWidth,225/textureWidth,true)}
    trackSections.push({bounds,rows,parts});
  }
}

function drawFlatRail(ctx:SurfaceContext,image:HTMLImageElement,rows:Row[],left:number,right:number,blades:boolean){
  // Affine sections on a plain canvas sample the same artwork and coordinates
  // as the GPU ribbon, including cropped switch rails at the shared sleepers.
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i],opacity=(a.ties+b.ties)/2;
    const alpha=(a.endFade+b.endFade)/2*(blades?1-opacity:opacity);
    if(alpha<.01)continue;
    const p=atRail(a,left),q=atRail(a,right),r=atRail(b,left);
    ctx.save();ctx.globalAlpha*=alpha;
    ctx.transform(q.x-p.x,q.y-p.y,r.x-p.x,r.y-p.y,p.x,p.y);
    const span=(b.station-a.station)/sleeperCycle;
    const phase=(a.station/sleeperCycle)%1, first=Math.min(span,1-phase);
    ctx.drawImage(image,left*textureWidth,phase*398,(right-left)*textureWidth,first*398,0,0,1,first/span);
    if(first<span)ctx.drawImage(image,left*textureWidth,0,(right-left)*textureWidth,(span-first)*398,0,first/span,1,(span-first)/span);
    ctx.restore();
  }
}

export function drawRobotYardGround(ctx:SurfaceContext, images:Images, view:FoliageViewport) {
  drawYardPaths(ctx,images,view);
  drawYardStones(ctx,images,view);
  if(!images[trackKey]||!yardOverlaps(view,trackBounds))return;
  for(const timber of switchTimbers)if(yardOverlaps(view,timber.bounds))drawSwitchTimber(ctx,images[trackKey],timber);
  for(const section of trackSections)if(yardOverlaps(view,section.bounds)){
    for(const part of section.parts){
      if(ctx.drawDepotMaterial)ctx.drawDepotMaterial(images[trackKey],part.mesh);
      else drawFlatRail(ctx,images[trackKey],section.rows,part.left,part.right,part.blades);
    }
  }
}
