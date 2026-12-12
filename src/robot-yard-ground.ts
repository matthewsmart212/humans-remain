import {yardPoint} from './depot-space';
import type {DepotGroundMesh} from './depot-ground';
import type {FoliageViewport} from './foliage-renderer';
import {yardRailGauge,yardRailPerspective,yardRailSurvey} from './robot-yard-track';
import {yardDetailVisible,yardOverlaps, type YardBox} from './yard-shell-art';

type Images = Record<string,HTMLImageElement>;
type SurfaceContext = CanvasRenderingContext2D & {
  drawDepotMaterial?:(image:HTMLImageElement, mesh:DepotGroundMesh)=>void;
};
const trackKey='robotYardRails';
export const robotYardGroundSources={
  robotYardRailsSurvey:'/survival/reclamation-robot-yard/terrace-rail-preview.webp',
  [trackKey]:'/survival/reclamation-robot-yard/terrace-rail.webp',
};

export function robotYardGroundVisible(view:FoliageViewport):Record<string,string>{
  return yardTrackVisible(view,160)?{robotYardRailsSurvey:robotYardGroundSources.robotYardRailsSurvey}:{};
}
export function visibleYardTrackDetails(view:FoliageViewport):Record<string,string>{
  return yardTrackVisible(view,160)?{[trackKey]:robotYardGroundSources[trackKey]}:{};
}

// Five sleepers per repeat. Head centres in the trimmed atlas are 332 px apart.
const perspective=yardRailPerspective,trackWidth=yardRailGauge*765/332,sleeperCycle=82;
const stride=2;

// One continuous ribbon. Project each sleeper perpendicular to the tangent
// in ground space, so the gauge stays constant all the way out of the yard.
const sections:{bounds:YardBox;mesh:DepotGroundMesh}[]=[];
const line=yardRailSurvey[0];
const eastEdge=line[line.length-1][0];
let distance=0;
const rows=line.map(([u,v],i)=>{
  const a=line[Math.max(i-1,0)],b=line[Math.min(i+1,line.length-1)];
  distance+=Math.hypot(u-a[0],(v-a[1])/perspective);
  const dx=b[0]-a[0],dy=(b[1]-a[1])/perspective,length=Math.hypot(dx,dy);
  return {u,v,distance,nx:dy/length,ny:-dx*perspective/length};
});

for(let first=0;first<rows.length-1;first+=18){
  const mesh:DepotGroundMesh={positions:[],indices:[],alpha:[],uv:[]};
  for(const r of rows.slice(first,first+19)){
    // Match the outer terrain feather, well beyond the breach in the wall.
    const fade=Math.max(0,Math.min(1,(eastEdge-r.u)/34));
    for(let j=0;j<stride;j++){
      const k=mesh.positions.length,across=(j-.5)*trackWidth;
      mesh.positions.push(yardPoint(r.u+across*r.nx,r.v+across*r.ny));
      mesh.uv.push({x:j,y:r.distance/sleeperCycle});
      mesh.alpha.push(fade);
      if(k>=stride&&j>0)mesh.indices.push(k-stride-1,k-stride,k-1,k-stride,k,k-1);
    }
  }
  const xs=mesh.positions.map(p=>p.x),ys=mesh.positions.map(p=>p.y);
  const x=Math.min(...xs),y=Math.min(...ys);
  sections.push({bounds:{x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y},mesh});
}
const start=sections[0].bounds,end=sections[sections.length-1].bounds;
const trackBounds={x:start.x,y:start.y,width:end.x+end.width-start.x,height:end.y+end.height-start.y};
export function yardTrackVisible(view:FoliageViewport,padding=0) {
  return yardOverlaps(view,trackBounds,padding)&&sections.some(section=>yardOverlaps(view,section.bounds,padding));
}

function drawFlatRail(ctx:SurfaceContext,image:HTMLImageElement,mesh:DepotGroundMesh,stride:number,width:number,height:number){
  // Plain canvas previews use the same shoulder profile as Skia.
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
  const full=yardDetailVisible(view)?images[trackKey]:undefined;
  const track=full??images.robotYardRailsSurvey;
  if(!track)return;
  for(const {bounds,mesh} of sections)if(yardOverlaps(view,bounds)){
    if(ctx.drawDepotMaterial)ctx.drawDepotMaterial(track,mesh);
    else drawFlatRail(ctx,track,mesh,stride,full?382:96,full?650:162);
  }
}
