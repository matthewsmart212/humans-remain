import {yardPoint, yardUnit} from './depot-space';
import type {DepotGroundMesh} from './depot-ground';
import type {FoliageViewport} from './foliage-renderer';
import {WORLD_ROAD_MATERIAL_SOURCES} from './world-road-materials';
import {yardOverlaps, type YardBox} from './yard-shell-art';

type Pin = [number, number];
type RoadKey = 'roadWorksGravel' | 'roadDarkEarth';
type PathSection = {key:RoadKey; bounds:YardBox; mesh:DepotGroundMesh};
type PathContext = CanvasRenderingContext2D & {
  drawDepotMaterial?:(image:HTMLImageElement,mesh:DepotGroundMesh)=>void;
};
const lateral = [0,.18,.36,.5,.64,.82,1];
const perspective = .64;
const smooth = (v:number) => {const t=Math.max(0,Math.min(1,v));return t*t*(3-2*t)};

export const yardPathSources:Record<string,string> = {
  roadWorksGravel:WORLD_ROAD_MATERIAL_SOURCES.roadWorksGravel,
  roadDarkEarth:WORLD_ROAD_MATERIAL_SOURCES.roadDarkEarth,
};

// Smooth the surveyed turning points, then sample the trace in its ground plane.
function trace(pins:Pin[]) {
  const points = [pins[0]];
  for(let i=0;i<pins.length-1;i++){
    const a=pins[Math.max(0,i-1)],b=pins[i],c=pins[i+1],d=pins[Math.min(i+2,pins.length-1)];
    const steps=Math.ceil(Math.hypot(c[0]-b[0],(c[1]-b[1])/perspective)/6);
    for(let j=1;j<=steps;j++){
      const t=j/steps, s=1-t;
      const coordinate=(axis:0|1)=>s*s*(1+2*t)*b[axis]+t*t*(3-2*t)*c[axis]
        +s*s*t*(c[axis]-a[axis])/2-s*t*t*(d[axis]-b[axis])/2;
      points.push([coordinate(0),coordinate(1)]);
    }
  }
  return points;
}

function path(key:RoadKey,pins:Pin[],width:number,seed:number,startFade=36):PathSection[] {
  const points=trace(pins), travel=[0];
  for(let i=1;i<points.length;i++){
    const [x,y]=points[i], [ax,ay]=points[i-1];
    travel.push(travel[i-1]+Math.hypot(x-ax,(y-ay)/perspective));
  }
  const length=travel[travel.length-1], sections:PathSection[]=[];
  for(let first=0;first<points.length-1;first+=16){
    const mesh:DepotGroundMesh={positions:[],uv:[],alpha:[],indices:[]};
    for(let i=first;i<=Math.min(first+16,points.length-1);i++){
      const [u,v]=points[i],s=travel[i],a=points[Math.max(0,i-1)],b=points[Math.min(i+1,points.length-1)];
      const dx=b[0]-a[0],dy=(b[1]-a[1])/perspective,norm=Math.hypot(dx,dy);
      const left=width*(.50+.08*Math.sin(s*.061+seed)+.06*Math.cos(s*.019));
      const right=width*(.50+.10*Math.cos(s*.043-seed)+.09*Math.sin(s*.027));
      const fade=smooth(s/startFade)*smooth((length-s)/38);
      // Mirror the painted section along travel, keeping its edges continuous
      // where it turns and letting patches of the original earth interrupt it.
      const phase=s/(width*1.76)+.08*Math.sin(s*.023)+seed;
      const texY=.002+.996*(1-Math.abs(phase%2-1));
      for(const [j,f] of lateral.entries()){
        const offset=(f-.5)*2*(f<.5?left:right);
        const wear=.45+.21*Math.sin(s*.032+f*2+seed)+.10*Math.sin(s*.10-f*5);
        mesh.positions.push(yardPoint(u-offset*dy/norm,v+offset*dx/norm*perspective));
        mesh.uv.push({x:f,y:texY});
        mesh.alpha.push(fade*wear*smooth(Math.min(f,1-f)/.34));
        if(i>first&&j>0){
          const q=mesh.positions.length-1,back=q-lateral.length;
          mesh.indices.push(back-1,back,q-1,back,q,q-1);
        }
      }
    }
    const xs=mesh.positions.map(p=>p.x),ys=mesh.positions.map(p=>p.y);
    const x=Math.min(...xs),y=Math.min(...ys);
    sections.push({key,mesh,bounds:{x,y,width:Math.max(...xs)-x,height:Math.max(...ys)-y}});
  }
  return sections;
}

// The service road skirts the south side of the pit and the west sentry.
// Narrower foot trails run to the staircase and between the dock stores.
const sections=[
  // A short fade starts at the first clear footing below the personnel sill.
  ...path('roadWorksGravel',[[445,737],[442,745],[435,759],[463,774],[540,781],[627,764],[720,750],
    [812,766],[894,751],[958,750],[1035,765],[1084,787],[1152,797],[1231,791],[1294,811],[1349,849]],46,.2,6),
  ...path('roadDarkEarth',[[662,758],[642,734],[631,701],[615,678],[603,650],[560,630],[502,603],[510,551]],25,.76),
  ...path('roadDarkEarth',[[1275,803],[1266,776],[1242,753],[1233,718],[1239,685],[1243,666],[1236,646]],22,1.28),
];

export function visibleYardPathSources(view:FoliageViewport,padding=0){
  const result:Record<string,string>={};
  for(const section of sections)if(yardOverlaps(view,section.bounds,padding))result[section.key]=yardPathSources[section.key];
  return result;
}

// Canvas previews use small affine strips from the same vertices and texture
// coordinates as the game mesh. Flipping the V axis preserves mirrored seams.
function drawPathPreview(ctx:CanvasRenderingContext2D,image:HTMLImageElement,mesh:DepotGroundMesh){
  const stride=lateral.length;
  for(let q=0;q<mesh.positions.length-stride;q++){
    if((q+1)%stride===0)continue;
    const a=mesh.positions[q],b=mesh.positions[q+1],c=mesh.positions[q+stride];
    const {x:u,y:v}=mesh.uv[q],du=mesh.uv[q+1].x-u,dv=mesh.uv[q+stride].y-v;
    if(Math.abs(dv)<.00001)continue;
    ctx.save();
    ctx.globalAlpha*=(mesh.alpha[q]+mesh.alpha[q+1]+mesh.alpha[q+stride]+mesh.alpha[q+stride+1])/4;
    ctx.transform(b.x-a.x,b.y-a.y,c.x-a.x,c.y-a.y,a.x,a.y);
    if(dv<0){ctx.translate(0,1);ctx.scale(1,-1)}
    ctx.drawImage(image,u*image.width,Math.min(v,v+dv)*image.height,du*image.width,Math.abs(dv)*image.height,0,0,1,1);
    ctx.restore();
  }
}

export function drawYardPaths(ctx:PathContext,images:Record<string,HTMLImageElement>,view:FoliageViewport){
  for(const {key,bounds,mesh} of sections){
    if(!yardOverlaps(view,bounds))continue;
    const image=images[key];if(!image)continue;
    if(ctx.drawDepotMaterial)ctx.drawDepotMaterial(image,mesh);
    else drawPathPreview(ctx,image,mesh);
  }
}
