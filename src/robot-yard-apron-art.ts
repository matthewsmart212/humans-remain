import {yardPoint,yardUnit as U} from './depot-space';
import type {DepotGroundMesh} from './depot-ground';
import {yardOverlaps,type YardBox} from './yard-shell-art';

export const yardApronGravelKey='yardWorksGravel';
export const yardApronGravelUrl='/survival/reclamation-robot-yard/works-ground-gravel.webp';
type Context=CanvasRenderingContext2D&{drawDepotMaterial?:(image:HTMLImageElement,mesh:DepotGroundMesh)=>void};

// Fade the new fine grain into the weathered authored earth. Keep the
// masonry terrace, loading thresholds, and exterior terrain unchanged.
type Point=readonly [number,number];
const apron:readonly Point[]=[[688,545],[731,522],[829,514],[953,519],[1074,528],[1196,552],[1281,589],
 [1324,654],[1337,711],[1304,764],[1204,794],[1060,801],[935,799],[804,791],[717,754],[670,680],[663,612]];
const clamp=(t:number)=>Math.max(0,Math.min(1,t));
function weight(x:number,y:number){
 let inside=false,d=Infinity;
 for(let j=apron.length-1,i=0;i<apron.length;j=i++){
  const [a,b]=apron[j],[c,e]=apron[i],dx=c-a,dy=e-b;
  if((b>y)!==(e>y)&&x<(c-a)*(y-b)/(e-b)+a)inside=!inside;
  const t=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy));
  d=Math.min(d,Math.hypot(x-a-t*dx,y-b-t*dy));
 }
 const f=inside?clamp(d/34):0;
 return .91*f*f*(3-2*f);
}
const minX=656,minY=512,maxX=1344,maxY=808;
const sections:{bounds:YardBox;mesh:DepotGroundMesh}[]=[];
const box=(x:number,y:number,w:number,h:number):YardBox=>({...yardPoint(x,y),width:w*U,height:h*U});
export const yardApronGravelBounds=box(minX,minY,maxX-minX,maxY-minY);
const step=8,cols=16;
for(let u=minX;u<maxX;u+=step*cols)for(let v=minY;v<maxY;v+=step*cols){
 const w=Math.min(maxX-u,step*cols),h=Math.min(maxY-v,step*cols),stride=w/step+1;
 const mesh:DepotGroundMesh={positions:[],indices:[],uv:[],alpha:[]};
 for(let y=v;y<=v+h;y+=step)for(let x=u;x<=u+w;x+=step){
  const i=mesh.positions.length;
  mesh.positions.push(yardPoint(x,y));
  // An orthographic world anchor keeps scale and repeats steady under pan/zoom.
  mesh.uv.push({x:(x-621)/208,y:(y-467)/208});
  mesh.alpha.push(weight(x,y));
  if(y>v&&x>u)mesh.indices.push(i-stride-1,i-stride,i-1,i-stride,i,i-1);
 }
 if(mesh.alpha.some(a=>a>.01))sections.push({bounds:box(u,v,w,h),mesh});
}

export function drawYardApronGravel(ctx:Context,images:Record<string,HTMLImageElement>,view:YardBox){
 const texture=images[yardApronGravelKey];
 if(!texture||!ctx.drawDepotMaterial||!yardOverlaps(view,yardApronGravelBounds))return;
 for(const {bounds,mesh} of sections)if(yardOverlaps(view,bounds))ctx.drawDepotMaterial(texture,mesh);
}
