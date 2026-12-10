import {WORLD_GROUND_MATERIAL_SOURCES} from './world-ground';
import {drawYardWorldStyleGround} from './robot-yard-world-style';
import {drawYardApronGravel,yardApronGravelBounds,yardApronGravelKey,yardApronGravelUrl} from './robot-yard-apron-art';
import {yardPoint, yardUnit} from './depot-space';
import type {DepotGroundMesh} from './depot-ground';
import type {FoliageViewport} from './foliage-renderer';
import {yardRailGauge,yardRailNormal,yardRailPerspective,yardRailSurvey} from './robot-yard-track';
import {yardDetailVisible,yardOverlaps, type YardBox} from './yard-shell-art';
import {drawYardFloor,visibleYardFloorOverviews,yardFloorSources} from './robot-yard-floors';

type Point = {x:number; y:number};
type Images = Record<string,HTMLImageElement>;
type MeshQuad={positions:Point[];uv:Point[];indices:number[];readonly immutable?:boolean};
type SurfaceContext = CanvasRenderingContext2D & {
  drawDepotMaterial?:(image:HTMLImageElement, mesh:DepotGroundMesh)=>void;
  drawTexturedMesh?:(image:HTMLImageElement, mesh:MeshQuad)=>void;
};
const trackKey = 'robotYardRails';
export const robotYardGroundSources:Record<string,string> = {
  ...yardFloorSources,
  // The terrain loader owns this existing image. Register the key here too
  // so the cached yard picture is invalidated if the shared material loads late.
  worldGroundClear:WORLD_GROUND_MATERIAL_SOURCES.worldGroundClear,
  [yardApronGravelKey]:yardApronGravelUrl,
  robotYardRailsSurvey:'/survival/reclamation-robot-yard/rail-survey.webp',
  yardCrossingSurvey:'/survival/reclamation-robot-yard/crossing-survey.webp',
  spurBuffer:'/survival/reclamation-robot-yard/spur-buffer.webp',
  yardCrossing:'/survival/reclamation-robot-yard/crossing-deck.webp',
  [trackKey]:'/survival/reclamation-robot-yard/rail-and-ballast.webp',
};
const box = (u:number,v:number,w:number,h:number):YardBox =>
  ({...yardPoint(u,v), width:w*yardUnit, height:h*yardUnit});

const bufferBounds=box(657,565,72,42);
const crossingBounds=box(633,787.5,82,31);
const unit = (v:number)=>Math.max(0,Math.min(1,v));
const smooth = (v:number)=>{const t=unit(v);return t*t*(3-2*t)};

export function robotYardGroundVisible(view:FoliageViewport): Record<string,string> {
  const images=visibleYardFloorOverviews(view,160);
  if(yardOverlaps(view,yardApronGravelBounds,160))images[yardApronGravelKey]=yardApronGravelUrl;
  if (yardOverlaps(view,bufferBounds,160)) images.spurBuffer = robotYardGroundSources.spurBuffer;
  if (yardOverlaps(view,crossingBounds,160)) images.yardCrossingSurvey = robotYardGroundSources.yardCrossingSurvey;
  if (yardTrackVisible(view,160)) images.robotYardRailsSurvey = robotYardGroundSources.robotYardRailsSurvey;
  return images;
}

export function visibleYardTrackDetails(view:FoliageViewport):Record<string,string> {
  const sources:Record<string,string>={};
  if(yardTrackVisible(view,160))sources[trackKey]=robotYardGroundSources[trackKey];
  if(yardOverlaps(view,crossingBounds,160))sources.yardCrossing=robotYardGroundSources.yardCrossing;
  return sources;
}

function distanceToLine(x:number,y:number,a:Point,b:Point) {
  const dx=b.x-a.x, dy=b.y-a.y;
  const t=unit(((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy || 1));
  return Math.hypot(x-a.x-t*dx,y-a.y-t*dy);
}

// The six-sleeper repeat is scanned front-to-back in the track plane. The
// running heads are 398 source pixels apart, corresponding to 22 survey units.
const perspective=yardRailPerspective, textureWidth=890, textureHeight=1504;
const trackWidth=yardRailGauge*textureWidth/398, sleeperCycle=63;
// The atlas carries loose aggregate on both sides of the original tie bed.
const shoulderPadding=352/textureWidth;
const railU=(across:number)=>(across+shoulderPadding)/(1+shoulderPadding*2);
// Each pair gives the cross-track position and maximum exposure of yard soil.
type BedColumn = readonly [fraction:number, soil:number];
const bedColumns:BedColumn[]=[
  [-shoulderPadding,0],[.10,.50],[.27,0],[.50,.22],[.73,0],[.90,.50],[1+shoulderPadding,0],
];
type Row={u:number;v:number;nx:number;ny:number;station:number;ties:number;endFade:number};
function makeRows(line:typeof yardRailSurvey[number],isSiding:boolean):Row[] {
  const end=line[line.length-1];
  let station=0;
  return line.map(([u,v],i)=>{
    const a=line[Math.max(i-1,0)], b=line[Math.min(i+1,line.length-1)];
    const dx=b[0]-a[0],dy=b[1]-a[1];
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
    const {nx,ny}=yardRailNormal(dx,dy,station,isSiding?1:0);
    // The last row reaches the edge of the painted exterior's 100-source-pixel fade.
    const endFade=isSiding?smooth(Math.hypot(u-end[0],v-end[1])/10):smooth((end[0]-u)/15.67);
    return {u,v,nx,ny,station,ties,endFade};
  });
}

function atRail(r:Row,fraction:number){
  let across=(fraction-.5)*trackWidth;
  if(fraction<0||fraction>1){
    // Mud and compacted gravel spread unevenly beyond each sleeper end. The
    // unballasted margins narrow between the two piers at the east entrance.
    const side=Math.sign(across);
    const variation=4.0*Math.sin(r.station*.030+side*1.7)+2.4*Math.sin(r.station*.081-side*1.1);
    const opening=smooth(Math.max((Math.abs(r.u-1365)-26)/50,(Math.abs(r.v-844)-60)/45));
    across=side*(33+(Math.abs(across)+variation-33)*opening);
  }
  return yardPoint(r.u+across*r.nx,r.v+across*r.ny);
}
type TrackSection={bounds:YardBox;parts:{mesh:DepotGroundMesh;stride:number}[]};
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
  ctx.drawImage(image,railU(325/textureWidth)*width,timber.sourceY*height/textureHeight,(railU(517/textureWidth)-railU(325/textureWidth))*width,108*height/textureHeight,0,0,1,1);
  ctx.restore();
}
const timberMeshCache=new Map<string,MeshQuad>();
let switchTimbersBounds:YardBox|undefined;
function drawSwitchTimbers(ctx:SurfaceContext,image:HTMLImageElement,width:number,height:number,view:FoliageViewport){
  if(!switchTimbers.length)return;
  if(!ctx.drawTexturedMesh){
    for(const timber of switchTimbers)if(yardOverlaps(view,timber.bounds))drawSwitchTimber(ctx,image,timber,width,height);
    return;
  }
  if(!switchTimbersBounds){
    let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
    for(const m of switchTimbers){
      if(m.bounds.x<l)l=m.bounds.x;if(m.bounds.y<t)t=m.bounds.y;
      if(m.bounds.x+m.bounds.width>r)r=m.bounds.x+m.bounds.width;
      if(m.bounds.y+m.bounds.height>b)b=m.bounds.y+m.bounds.height;
    }
    switchTimbersBounds={x:l,y:t,width:r-l,height:b-t};
  }
  if(!yardOverlaps(view,switchTimbersBounds))return;
  ctx.fillStyle='rgba(34,28,24,.4)';
  ctx.beginPath();
  for(const timber of switchTimbers){
    const [p,q,r]=timber.corners;
    const ux=q.x-p.x,uy=q.y-p.y,vx=r.x-p.x,vy=r.y-p.y;
    ctx.moveTo(p.x+vx*.12,p.y+vy*.12);
    ctx.lineTo(p.x+ux*1.015+vx*.12,p.y+uy*1.015+vy*.12);
    ctx.lineTo(p.x+ux*1.015+vx*1.16,p.y+uy*1.015+vy*1.16);
    ctx.lineTo(p.x+vx*1.16,p.y+vy*1.16);
    ctx.closePath();
  }
  ctx.fill();
  const key=width+'x'+height;
  let mesh=timberMeshCache.get(key);
  if(!mesh){
    const positions:Point[]=[],uv:Point[]=[],indices:number[]=[];
    const u0=railU(325/textureWidth)*width,u1=railU(517/textureWidth)*width;
    for(const timber of switchTimbers){
      const [p,q,r,s]=timber.corners;
      const v0=timber.sourceY*height/textureHeight,v1=(timber.sourceY+108)*height/textureHeight;
      const j=positions.length;
      positions.push(p,q,s,r);
      uv.push({x:u0,y:v0},{x:u1,y:v0},{x:u1,y:v1},{x:u0,y:v1});
      indices.push(j,j+1,j+2,j,j+2,j+3);
    }
    mesh={positions,uv,indices,immutable:true};
    timberMeshCache.set(key,mesh);
  }
  ctx.drawTexturedMesh(image,mesh);
}

const trackSections:TrackSection[]=[];
const rails=yardRailSurvey.map((line,index)=>makeRows(line,index===1));
// Fit the crossing frog to the actual converging running heads, rather
// than dropping decoration on a hard-coded spot in the ballast. The north
// head of the main crosses the south head of the siding before both lines
// merge at the toe; opposed check rails keep the flange passage readable.
const head=(row:Row,sign:number)=>({x:row.u+row.nx*yardRailGauge*.5*sign,
 y:row.v+row.ny*yardRailGauge*.5*sign});
const cross=(a:Point,b:Point)=>a.x*b.y-a.y*b.x;
const delta=(a:Point,b:Point)=>({x:a.x-b.x,y:a.y-b.y});
function locateFrog(){
 for(let i=1;i<rails[0].length;i++){
  const main=rails[0];
  if(main[i].u<980||main[i].u>1140)continue;
  const a=head(main[i-1],1),b=head(main[i],1),r=delta(b,a);
  for(let j=1;j<rails[1].length;j++){
   const side=rails[1];
   if(Math.abs(main[i].u-side[j].u)>14)continue;
   const c=head(side[j-1],-1),d=head(side[j],-1),q=delta(d,c);
   const det=cross(r,q);if(Math.abs(det)<1e-7)continue;
   const ca=delta(c,a),u=cross(ca,q)/det,v=cross(ca,r)/det;
   if(u<0||u>1||v<0||v>1)continue;
   return {x:a.x+r.x*u,y:a.y+r.y*u,main:{x:1,y:r.y/r.x},side:{x:1,y:q.y/q.x}};
  }
 }
}
export const yardRailTurnoutFrog=locateFrog();
const frogMeshCache=new Map<string,{guard:MeshQuad;wing:MeshQuad}>();
function drawTurnoutFrog(ctx:SurfaceContext,image:HTMLImageElement,width:number,height:number,view:FoliageViewport){
 const f=yardRailTurnoutFrog;
 if(!f||!yardOverlaps(view,box(f.x-24,f.y-17,48,34)))return;
 if(ctx.drawTexturedMesh){
  const key=width+'x'+height;
  let cached=frogMeshCache.get(key);
  if(!cached){
   const p=(x:number,y:number)=>yardPoint(f.x+x,f.y+y);
   const sx=railU(220/textureWidth)*width,sw=(railU(284/textureWidth)-railU(220/textureWidth))*width;
   const addStroke=(target:MeshQuad,a:Point,b:Point,offset:number,length:number,guard=false)=>{
    const d=delta(b,a),normal={x:-d.y/length,y:d.x/length};
    const point=(t:number,side:number)=>({x:a.x+d.x*t+normal.x*side*yardUnit,y:a.y+d.y*t+offset+normal.y*side*yardUnit});
    const checks=[0,.11,.23,.77,.89,1],sizes=guard?[.22,.48,.72,.72,.48,.22]:[.19,.38,.53,.53,.38,.19];
    for(let i=1;i<checks.length;i++){
     const start=checks[i-1],stop=checks[i],half=(sizes[i-1]+sizes[i])*.5;
     const a1=point(start,half),a2=point(start,-half),b1=point(stop,half),b2=point(stop,-half);
     const j=target.positions.length;
     target.positions.push(a1,a2,b2,b1);
     const v0=height*.31*start,v1=height*.31*stop;
     target.uv.push({x:sx,y:v0},{x:sx+sw,y:v0},{x:sx+sw,y:v1},{x:sx,y:v1});
     target.indices.push(j,j+1,j+2,j,j+2,j+3);
    }
   };
   const guard:MeshQuad={positions:[],uv:[],indices:[],immutable:true};
   const wing:MeshQuad={positions:[],uv:[],indices:[],immutable:true};
   for(const [direction,offset] of [[f.main,.60*yardRailGauge-2.35],[f.side,-.60*yardRailGauge+2.35]] as const){
    const len=16,a=p(-len,-len*direction.y),b=p(len,len*direction.y);
    addStroke(guard,a,b,offset*yardUnit,Math.hypot(b.x-a.x,b.y-a.y),true);
   }
   for(const [direction,offset] of [[f.main,2.05],[f.side,-2.05]] as const){
    const a=p(-6,-6*direction.y),b=p(9,9*direction.y);
    addStroke(wing,a,b,offset*yardUnit,Math.hypot(b.x-a.x,b.y-a.y));
   }
   cached={guard,wing};
   frogMeshCache.set(key,cached);
  }
  ctx.save();ctx.globalAlpha*=.78;ctx.drawTexturedMesh(image,cached.guard);ctx.restore();
  ctx.save();ctx.globalAlpha*=.88;ctx.drawTexturedMesh(image,cached.wing);ctx.restore();
  return;
 }
 const p=(x:number,y:number)=>yardPoint(f.x+x,f.y+y);
 const trackStroke=(a:Point,b:Point,offset:number,length:number,guard=false)=>{
  // Sample the shoulder's darkest weathered metal and its polished
  // running face; a narrow shadow sits beneath the cast fittings.
  const d=delta(b,a),normal={x:-d.y/length,y:d.x/length};
  const point=(t:number,side:number)=>({x:a.x+d.x*t+normal.x*side*yardUnit,
   y:a.y+d.y*t+offset+normal.y*side*yardUnit});
  const sx=railU(220/textureWidth)*width,sw=(railU(284/textureWidth)-railU(220/textureWidth))*width;
  const checks=[0,.11,.23,.77,.89,1],sizes=guard?[.22,.48,.72,.72,.48,.22]:[.19,.38,.53,.53,.38,.19];
  for(let i=1;i<checks.length;i++){
   // Worn tapered ends read as fitting/blade rails, not unattached straight track.
   const start=checks[i-1],stop=checks[i],half=(sizes[i-1]+sizes[i])*.5;
   const a1=point(start,half),a2=point(start,-half),b1=point(stop,half);
   ctx.save();ctx.globalAlpha*=guard?.78:.88;
   ctx.transform(a2.x-a1.x,a2.y-a1.y,b1.x-a1.x,b1.y-a1.y,a1.x,a1.y);
   ctx.drawImage(image,sx,height*.31*start,sw,height*.31*(stop-start),0,0,1,1);
   ctx.restore();
  }
 };
 for(const [direction,offset] of [[f.main,.60*yardRailGauge-2.35],[f.side,-.60*yardRailGauge+2.35]] as const){
  const len=16,a=p(-len,-len*direction.y),b=p(len,len*direction.y);
  trackStroke(a,b,offset*yardUnit,Math.hypot(b.x-a.x,b.y-a.y),true);
 }
 // Two short textured wing inserts touch the heart without covering the
 // whole track. This leaves the slit right beside the original steel head.
 const wing=(direction:Point,offset:number)=>{
  const a=p(-6,-6*direction.y),b=p(9,9*direction.y);
  trackStroke(a,b,offset*yardUnit,Math.hypot(b.x-a.x,b.y-a.y));
 };
 wing(f.main,2.05);wing(f.side,-2.05);
}
addSwitchTimbers(rails[0],rails[1]);
for(const all of rails){
  for(let first=0;first<all.length-1;first+=18){
    const rows=all.slice(first,first+19), parts:TrackSection['parts']=[];
    const add=(columns:BedColumn[],blades=false)=>{
      const mesh:DepotGroundMesh={positions:[],indices:[],alpha:[],uv:[]};
      const stride=columns.length;
      for(const r of rows){
        const opacity=r.endFade*(blades?1-r.ties:r.ties);
        for(const [j,[f,soil]] of columns.entries()){
          const k=mesh.positions.length;
          mesh.positions.push(atRail(r,f));
          mesh.uv.push({x:railU(f),y:r.station/sleeperCycle});
          // Ground peeks through silt-filled gaps and buried tie ends, with
          // both running heads fully exposed even over the wettest patches.
          const deposit=smooth(.33+.40*Math.sin(r.station*.019+f*3.4)
            +.24*Math.cos(r.station*.049-f*5.2));
          mesh.alpha.push(opacity*(1-soil*deposit));
          if(k>=stride&&j>0)mesh.indices.push(k-stride-1,k-stride,k-1,k-stride,k,k-1);
        }
      }
      parts.push({mesh,stride});
    };
    add(bedColumns);
    if(rows.some(r=>r.ties<1)){
      add([[217/textureWidth,0],[281/textureWidth,0]],true);
      add([[615/textureWidth,0],[678/textureWidth,0]],true);
    }
    // Cull against the rendered shoulder vertices, including the wider throat.
    const xs=parts[0].mesh.positions.map(p=>p.x), ys=parts[0].mesh.positions.map(p=>p.y);
    const x=Math.min(...xs),y=Math.min(...ys);
    trackSections.push({bounds:{x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y},parts});
  }
}

const sectionBoxes=[...trackSections.map(section=>section.bounds),bufferBounds,crossingBounds];
const left=Math.min(...sectionBoxes.map(b=>b.x)), top=Math.min(...sectionBoxes.map(b=>b.y));
const trackBounds={x:left,y:top,width:Math.max(...sectionBoxes.map(b=>b.x+b.width))-left,
  height:Math.max(...sectionBoxes.map(b=>b.y+b.height))-top};
export function yardTrackVisible(view:FoliageViewport,padding=0) {
  return yardOverlaps(view,trackBounds,padding)&&sectionBoxes.some(b=>yardOverlaps(view,b,padding));
}

function drawFlatRail(ctx:SurfaceContext,image:HTMLImageElement,mesh:DepotGroundMesh,stride:number,width:number,height:number){
  // Plain canvas previews use the same shoulder profile and switch geometry as Skia.
  for(let k=0;k<mesh.positions.length-stride;k++){
    if((k+1)%stride===0)continue;
    const alpha=(mesh.alpha[k]+mesh.alpha[k+1]+mesh.alpha[k+stride]+mesh.alpha[k+stride+1])/4;
    if(alpha<.01)continue;
    const p=mesh.positions[k],q=mesh.positions[k+1],r=mesh.positions[k+stride];
    ctx.save();ctx.globalAlpha*=alpha;
    ctx.transform(q.x-p.x,q.y-p.y,r.x-p.x,r.y-p.y,p.x,p.y);
    const u=mesh.uv[k].x,v=mesh.uv[k].y;
    const span=mesh.uv[k+stride].y-v,first=Math.min(span,1-v%1);
    const left=u*width,wide=(mesh.uv[k+1].x-u)*width;
    ctx.drawImage(image,left,(v%1)*height,wide,first*height,0,0,1,first/span);
    if(first<span)ctx.drawImage(image,left,0,wide,(span-first)*height,0,first/span,1,(span-first)/span);
    ctx.restore();
  }
}

export function drawRobotYardGround(ctx:SurfaceContext, images:Images, view:FoliageViewport) {
  drawYardFloor(ctx,images,view,'earth');
  drawYardApronGravel(ctx,images,view);
  drawYardWorldStyleGround(ctx,images,view);
  if(!yardOverlaps(view,trackBounds))return;
  const detailed=yardDetailVisible(view);
  const full=detailed?images[trackKey]:undefined;
  const track=full??images.robotYardRailsSurvey;
  if(!track)return;
  const width=full?1024:104, height=full?1280:84;
  drawSwitchTimbers(ctx,track,width,height,view);
  for(const section of trackSections)if(yardOverlaps(view,section.bounds)){
    for(const part of section.parts){
      if(ctx.drawDepotMaterial)ctx.drawDepotMaterial(track,part.mesh);
      else drawFlatRail(ctx,track,part.mesh,part.stride,width,height);
    }
  }
  drawTurnoutFrog(ctx,track,width,height,view);
  const buffer=images.spurBuffer;
  if(buffer&&yardOverlaps(view,bufferBounds))ctx.drawImage(buffer,bufferBounds.x,bufferBounds.y,bufferBounds.width,bufferBounds.height);
  const crossing=(detailed?images.yardCrossing:undefined)??images.yardCrossingSurvey;
  if(crossing&&yardOverlaps(view,crossingBounds))ctx.drawImage(crossing,crossingBounds.x,crossingBounds.y,crossingBounds.width,crossingBounds.height);
}
