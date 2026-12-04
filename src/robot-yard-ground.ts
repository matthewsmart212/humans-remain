import {depotLength, yardPoint, yardUnit} from './depot-space';
import type {DepotGroundMesh} from './depot-ground';
import type {FoliageViewport} from './foliage-renderer';
import {yardRailSurvey} from './robot-yard-track';
import {yardBounds, yardOverlaps, type YardBox} from './yard-shell-art';
import {yardFaceStations} from './yard-shell-collision';

type Point = {x:number; y:number};
type Images = Record<string,HTMLImageElement>;
type SurfaceContext = CanvasRenderingContext2D & {
  drawDepotMaterial?:(image:HTMLImageElement, mesh:DepotGroundMesh)=>void;
};
const surfaceKey = 'robotYardSurface', pavingKey = 'robotYardPaving', settsKey = 'robotYardSetts', trackKey = 'robotYardRails';
export const robotYardGroundSources:Record<string,string> = {
  [surfaceKey]:'/survival/reclamation-robot-yard/lower-yard-surface.webp',
  [pavingKey]:'/survival/reclamation-robot-yard/yard-paving.webp',
  [settsKey]:'/survival/reclamation-robot-yard/service-setts.webp',
  [trackKey]:'/survival/reclamation-robot-yard/rail-and-ballast.webp',
};
const box = (u:number,v:number,w:number,h:number):YardBox =>
  ({...yardPoint(u,v), width:w*yardUnit, height:h*yardUnit});
const apronBounds = box(0,330,1536,680), trackBounds = box(402,665,986,226);
const perimeter = yardFaceStations[0].map(([a,b,c,d])=>({x:(a+c)/2,y:(b+d)/2}));
const worldOutline = perimeter.map(p=>yardPoint(p.x,p.y));
const unit = (v:number)=>Math.max(0,Math.min(1,v));
const smooth = (v:number)=>{const t=unit(v);return t*t*(3-2*t)};

export function robotYardGroundVisible(view:FoliageViewport): Record<string,string> {
  const images:Record<string,string> = {};
  if (yardOverlaps(view,apronBounds,160)) {
    images[surfaceKey] = robotYardGroundSources[surfaceKey];
    images[pavingKey] = robotYardGroundSources[pavingKey];
    images[settsKey] = robotYardGroundSources[settsKey];
  }
  if (yardOverlaps(view,trackBounds,160)) images[trackKey] = robotYardGroundSources[trackKey];
  return images;
}

function distanceToLine(x:number,y:number,a:Point,b:Point) {
  const dx=b.x-a.x, dy=b.y-a.y;
  const t=unit(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy || 1));
  return Math.hypot(x-a.x-t*dx,y-a.y-t*dy);
}

function apronOpacity(x:number,y:number) {
  let edge=Infinity;
  for(let i=0,j=perimeter.length-1;i<perimeter.length;j=i++){
    edge=Math.min(edge,distanceToLine(x,y,perimeter[j],perimeter[i]));
  }
  // Dirt pockets show the actual ground beneath the paving. The wear follows
  // broad areas of the yard, independently of the repeating cobble artwork.
  const wear=.5+.24*Math.sin(.021*x+.008*y)+.16*Math.sin(.031*y-.011*x)+.10*Math.cos(.068*x+.03*y);
  const rim=smooth((edge-2)/(24+22*wear));
  const inlet=smooth((y-319)/93);
  return inlet*rim*(.94-.38*smooth((wear-.39)/.58));
}

// Broad sett lanes curve around the engine works and open onto the loading
// apron. Their irregular shoulders expose the older surface at the edges.
const serviceRoad = [
  [227,490],[339,519],[327,571],[235,637],[176,701],[214,766],[363,786],
  [530,775],[680,784],[803,749],[932,728],[1123,698],[1280,674],[1354,626],
].map(([x,y])=>({x,y}));
const frontRoad = [[342,785],[472,854],[690,884],[930,882],[1125,835],[1302,815],[1371,855]].map(([x,y])=>({x,y}));
function settOpacity(x:number,y:number){
  let distance=Infinity;
  for(const line of [serviceRoad,frontRoad]){
    for(let i=1;i<line.length;i++)distance=Math.min(distance,distanceToLine(x,y,line[i-1],line[i]));
  }
  const noise=.50*Math.sin(.046*x+.018*y)+.28*Math.sin(.054*y-.031*x)+.22*Math.cos(.092*x-.057*y);
  const apron=smooth((109-distance+26*noise)/89);
  return apron*(.72+.21*noise)*smooth((y-425)/85);
}

// About seven setts span the source image. A 149-world-unit repeat makes
// each block about 21 units across next to the 112-unit survivor.
const pitchX=depotLength(334)/yardUnit, pitchY=depotLength(224)/yardUnit;
const settPitchX=depotLength(158)/yardUnit, settPitchY=depotLength(96)/yardUnit;
const meshStep=21, patchColumns=12, patchRows=8;
type Patch={u:number;v:number;bounds:YardBox;mesh?:DepotGroundMesh;setts?:DepotGroundMesh};
const patches:Patch[]=[];
for(let y=330;y<1010;y+=meshStep*patchRows){
  for(let x=0;x<1536;x+=meshStep*patchColumns) {
    patches.push({u:x,v:y,bounds:box(x,y,meshStep*patchColumns,meshStep*patchRows)});
  }
}

function makePavingPatch(patch:Patch,setts=false):DepotGroundMesh {
  const mesh:DepotGroundMesh={positions:[],uv:[],alpha:[],indices:[]};
  for(let j=0;j<=patchRows;j++) for(let i=0;i<=patchColumns;i++) {
    const u=patch.u+i*meshStep, v=patch.v+j*meshStep;
    mesh.positions.push(yardPoint(u,v));
    if(setts){
      // Offset the rows gently; a repaired seam should travel with the yard.
      mesh.uv.push({x:(u+.14*v)/settPitchX+.041*Math.cos(.031*v),y:(v-.055*u)/settPitchY+.055*Math.sin(.022*u)});
      mesh.alpha.push(apronOpacity(u,v)*settOpacity(u,v));
    }else{
      mesh.uv.push({x:u/pitchX+.038*Math.sin(v*.031+u*.017),y:v/pitchY+.039*Math.sin(u*.029-v*.021)});
      mesh.alpha.push(apronOpacity(u,v));
    }
    if(j&&i){
      const a=j*(patchColumns+1)+i, b=a-patchColumns-1;
      mesh.indices.push(b-1,b,a-1,b,a,a-1);
    }
  }
  return mesh;
}

function drawApron(ctx:SurfaceContext,images:Images,view:FoliageViewport) {
  ctx.save();ctx.beginPath();
  ctx.moveTo(worldOutline[0].x,worldOutline[0].y);
  for(let i=1;i<worldOutline.length;i++)ctx.lineTo(worldOutline[i].x,worldOutline[i].y);
  ctx.closePath();ctx.clip();
  if(ctx.drawDepotMaterial){
    for(const patch of patches) if(yardOverlaps(view,patch.bounds)) {
      if(images[pavingKey])ctx.drawDepotMaterial(images[pavingKey],patch.mesh??(patch.mesh=makePavingPatch(patch)));
      if(images[settsKey])ctx.drawDepotMaterial(images[settsKey],patch.setts??(patch.setts=makePavingPatch(patch,true)));
    }
  }else{
    // The 2D preview repeats each texture in one pattern. Sampling opacity
    // independently of its repeat keeps full-yard previews affordable.
    for(const setts of [false,true]){
      const image=images[setts?settsKey:pavingKey];
      if(!image)continue;
      const pattern=ctx.createPattern(image,'repeat');
      if(!pattern)continue;
      const px=setts?settPitchX:pitchX, py=setts?settPitchY:pitchY;
      const cell=meshStep*3, w=cell*yardUnit;
      const sx=px*yardUnit/image.width, sy=py*yardUnit/image.height;
      const left=Math.max(0,Math.floor((view.x-yardBounds.x)/w));
      const top=Math.max(Math.floor(330/cell),Math.floor((view.y-yardBounds.y)/w));
      const right=Math.min(Math.ceil(1536/cell),Math.ceil((view.x+view.width-yardBounds.x)/w));
      const bottom=Math.min(Math.ceil(1010/cell),Math.ceil((view.y+view.height-yardBounds.y)/w));
      ctx.save();ctx.translate(yardBounds.x,yardBounds.y);ctx.scale(sx,sy);ctx.fillStyle=pattern;
      for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){
        const u=(i+.5)*cell,v=(j+.5)*cell;
        ctx.globalAlpha=apronOpacity(u,v)*(setts?settOpacity(u,v):1);
        ctx.fillRect(i*w/sx,j*w/sy,w/sx,w/sy);
      }
      ctx.restore();
    }
  }
  // The survey painting carries a feathered alpha mask around the perimeter,
  // raised terraces and stair treads. The underlying materials show through
  // worn edges and cover the apron while the painting is loading.
  const surface=images[surfaceKey];
  if(surface)ctx.drawImage(surface,apronBounds.x,apronBounds.y,apronBounds.width,apronBounds.height);
  ctx.restore();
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
  if(yardOverlaps(view,apronBounds)&&(images[surfaceKey]||images[pavingKey]||images[settsKey]))drawApron(ctx,images,view);
  if(!images[trackKey]||!yardOverlaps(view,trackBounds))return;
  for(const timber of switchTimbers)if(yardOverlaps(view,timber.bounds))drawSwitchTimber(ctx,images[trackKey],timber);
  for(const section of trackSections)if(yardOverlaps(view,section.bounds)){
    for(const part of section.parts){
      if(ctx.drawDepotMaterial)ctx.drawDepotMaterial(images[trackKey],part.mesh);
      else drawFlatRail(ctx,images[trackKey],section.rows,part.left,part.right,part.blades);
    }
  }
}
