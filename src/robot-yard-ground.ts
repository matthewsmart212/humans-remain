import {yardPoint, yardUnit} from './depot-space';
import type {DepotGroundMesh} from './depot-ground';
import type {FoliageViewport} from './foliage-renderer';
import {yardRailSurvey} from './robot-yard-track';
import {yardDetailVisible,yardOverlaps, type YardBox} from './yard-shell-art';
import {drawYardFloor,visibleYardFloorOverviews,yardFloorSources} from './robot-yard-floors';

type Point = {x:number; y:number};
type Images = Record<string,HTMLImageElement>;
type SurfaceContext = CanvasRenderingContext2D & {
  drawDepotMaterial?:(image:HTMLImageElement, mesh:DepotGroundMesh)=>void;
};
const trackKey = 'robotYardRails';
export const robotYardGroundSources:Record<string,string> = {
  ...yardFloorSources,
  robotYardRailsSurvey:'/survival/reclamation-robot-yard/rail-survey.webp',
  yardCrossingSurvey:'/survival/reclamation-robot-yard/crossing-survey.webp',
  spurBuffer:'/survival/reclamation-robot-yard/spur-buffer.webp',
  yardCrossing:'/survival/reclamation-robot-yard/crossing-deck.webp',
  [trackKey]:'/survival/reclamation-robot-yard/rail-and-ballast.webp',
};
const box = (u:number,v:number,w:number,h:number):YardBox =>
  ({...yardPoint(u,v), width:w*yardUnit, height:h*yardUnit});
const trackBounds = box(314,545,1240,383);
const bufferBounds=box(657,565,72,42);
const crossingBounds=box(633,787.5,82,31);
const unit = (v:number)=>Math.max(0,Math.min(1,v));
const smooth = (v:number)=>{const t=unit(v);return t*t*(3-2*t)};

export function robotYardGroundVisible(view:FoliageViewport): Record<string,string> {
  const images=visibleYardFloorOverviews(view,160);
  if (yardOverlaps(view,bufferBounds,160)) images.spurBuffer = robotYardGroundSources.spurBuffer;
  if (yardOverlaps(view,crossingBounds,160)) images.yardCrossingSurvey = robotYardGroundSources.yardCrossingSurvey;
  if (yardOverlaps(view,trackBounds,160)) images.robotYardRailsSurvey = robotYardGroundSources.robotYardRailsSurvey;
  return images;
}

export function visibleYardTrackDetails(view:FoliageViewport):Record<string,string> {
  const sources:Record<string,string>={};
  if(yardOverlaps(view,trackBounds,160))sources[trackKey]=robotYardGroundSources[trackKey];
  if(yardOverlaps(view,crossingBounds,160))sources.yardCrossing=robotYardGroundSources.yardCrossing;
  return sources;
}

function distanceToLine(x:number,y:number,a:Point,b:Point) {
  const dx=b.x-a.x, dy=b.y-a.y;
  const t=unit(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy || 1));
  return Math.hypot(x-a.x-t*dx,y-a.y-t*dy);
}

// The six-sleeper repeat is scanned front-to-back in the track plane. The
// running heads are 398 atlas pixels apart, corresponding to 22 survey units.
const perspective=.60, textureWidth=890, textureHeight=1504;
const trackWidth=22*textureWidth/398, sleeperCycle=63;
type Row={u:number;v:number;nx:number;ny:number;station:number;ties:number;endFade:number};
function makeRows(line:typeof yardRailSurvey[number],isSiding:boolean):Row[] {
  let station=0;
  return line.map(([u,v],i)=>{
    const a=line[Math.max(i-1,0)], b=line[Math.min(i+1,line.length-1)];
    const dx=b[0]-a[0],dy=(b[1]-a[1])/perspective,length=Math.hypot(dx,dy);
    station+=Math.hypot(u-a[0],(v-a[1])/perspective);
    let ties=1;
    if(isSiding && u>974){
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
    const endFade=isSiding?smooth(Math.hypot(u-1179,v-785)/10):smooth(Math.hypot(u-1535,v-903)/26);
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
    if(a.u<975||a.u>1179)continue;
    const cycle=Math.floor(a.station/sleeperCycle);
    for(const n of [cycle,cycle+1])for(const phase of [125,379,635,889,1143,1398]){
      const station=(n+phase/textureHeight)*sleeperCycle;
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
      const half=54/textureHeight*sleeperCycle;
      const corners=[corner(start,-half),corner(end,-half),corner(start,half),corner(end,half)];
      switchTimbers.push({corners,sourceY:phase-54,bounds:box(u-12,sv-18,24,v-sv+30)});
    }
  }
}
function drawSwitchTimber(ctx:SurfaceContext,image:HTMLImageElement,timber:SwitchTimber,width:number,height:number){
  const [p,q,r]=timber.corners;
  ctx.save();
  ctx.transform(q.x-p.x,q.y-p.y,r.x-p.x,r.y-p.y,p.x,p.y);
  ctx.fillStyle='rgba(34,28,24,.4)';ctx.fillRect(0,.12,1.015,1.04);
  ctx.drawImage(image,325*width/textureWidth,timber.sourceY*height/textureHeight,192*width/textureWidth,108*height/textureHeight,0,0,1,1);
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
    if(rows.some(r=>r.ties<1)){add(217/textureWidth,281/textureWidth,true);add(615/textureWidth,678/textureWidth,true)}
    trackSections.push({bounds,rows,parts});
  }
}

function drawFlatRail(ctx:SurfaceContext,image:HTMLImageElement,rows:Row[],left:number,right:number,blades:boolean,width:number,height:number){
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
    ctx.drawImage(image,left*width,phase*height,(right-left)*width,first*height,0,0,1,first/span);
    if(first<span)ctx.drawImage(image,left*width,0,(right-left)*width,(span-first)*height,0,first/span,1,(span-first)/span);
    ctx.restore();
  }
}

export function drawRobotYardGround(ctx:SurfaceContext, images:Images, view:FoliageViewport) {
  drawYardFloor(ctx,images,view,'earth');
  if(!yardOverlaps(view,trackBounds))return;
  const detailed=yardDetailVisible(view);
  const full=detailed?images[trackKey]:undefined;
  const track=full??images.robotYardRailsSurvey;
  if(!track)return;
  const width=full?textureWidth:64, height=full?textureHeight:84;
  for(const timber of switchTimbers)if(yardOverlaps(view,timber.bounds))drawSwitchTimber(ctx,track,timber,width,height);
  for(const section of trackSections)if(yardOverlaps(view,section.bounds)){
    for(const part of section.parts){
      if(ctx.drawDepotMaterial)ctx.drawDepotMaterial(track,part.mesh);
      else drawFlatRail(ctx,track,section.rows,part.left,part.right,part.blades,width,height);
    }
  }
  const buffer=images.spurBuffer;
  if(buffer&&yardOverlaps(view,bufferBounds))ctx.drawImage(buffer,bufferBounds.x,bufferBounds.y,bufferBounds.width,bufferBounds.height);
  const crossing=(detailed?images.yardCrossing:undefined)??images.yardCrossingSurvey;
  if(crossing&&yardOverlaps(view,crossingBounds))ctx.drawImage(crossing,crossingBounds.x,crossingBounds.y,crossingBounds.width,crossingBounds.height);
}
