// Yard surface treatments derive from the shipped camp/outposts, not a full-scene tint.
import {yardPoint,yardUnit as unit} from './depot-space';
import type {DepotGroundMesh} from './depot-ground';
import type {FoliageViewport} from './foliage-renderer';
import {yardOverlaps,type YardBox} from './yard-shell-art';

export const yardStructureGrade={saturation:.72,brightness:.96};
export const yardSteelGrade={saturation:.56,brightness:.93};
export const yardStructureFilter='saturate(0.72) brightness(0.96)';
export const yardSteelFilter='saturate(0.56) brightness(0.93)';
const steel=new Set(['overhead-gantry','electrical-bay','freight-elevator','lower-plates-press','lower-actuator-cell','plates-press','actuator-cell']);
const structures=new Set(['ore-foundry','mine-headframe','mechanical-bay','restoration-hall','dispatch-office','semaphore-lookout','fabrication-shed']);
export function yardFixtureMaterialFilter(id:string){
 return steel.has(id)?yardSteelFilter:structures.has(id)?yardStructureFilter:undefined;
}

// Clear-earth is already streamed by the home terrain and packed for iOS.
// These are soft areas of soil, not foliage. All individually placed plants,
// working tracks, depth, reach and collisions stay separate and unchanged.
type Patch=readonly [number,number,number,number,number,number];
export const yardWorldStylePatches:readonly Patch[]=[
 [1301,623,83,31,.88,-11], // sheltered shoulder inside the east retaining wall
 [1330,688,74,26,.79,19],
 [1333,750,54,25,.63,-8],  // thin soil on the approach, below ballast
 [1432,884,55,31,.76,-8],  // carry the outer verge up to the gate
 [1421,935,54,24,.65,-21],
 [1130,646,91,32,.73,6],  // quieter margin alongside the bare cart lane
 [1140,685,89,33,.94,-16], // lightly worked shoulder of the freight apron
 [1176,717,68,27,.87,12],
 [1034,760,67,22,.72,-9],  // separate from the clearer wheel routes
 [1123,844,125,26,.84,-7],
 [884,856,93,24,.77,18],
 [669,851,97,31,.76,-9],
 [548,680,80,25,.77,9],   // west stair approach
 [425,748,52,21,.61,-13],
 [875,503,77,18,.61,-4],  // dark soil and moisture at the terrace foot
 [996,512,66,16,.66,8],
];

function prepare([u,v,rx,ry,strength,angle]:Patch){
 const step=9,a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 // Irregular edge noise can extend the ellipse by at most 19.5%.
 const spreadU=1.2*Math.hypot(rx*c,ry*s),spreadV=1.2*Math.hypot(rx*s,ry*c);
 const minU=Math.floor((u-spreadU-6)/step)*step,minV=Math.floor((v-spreadV-6)/step)*step;
 const maxU=Math.ceil((u+spreadU+6)/step)*step,maxV=Math.ceil((v+spreadV+6)/step)*step;
 const mesh:DepotGroundMesh={positions:[],indices:[],uv:[],alpha:[]};
 const stride=(maxU-minU)/step+1;
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
 for(let y=minV;y<=maxV;y+=step)for(let x=minU;x<=maxU;x+=step){
  const X=x-u,Y=y-v,dx=(X*c+Y*s)/rx,dy=(-X*s+Y*c)/ry;
  const fade=Math.max(0,1-Math.hypot(dx,dy)
   +.12*Math.sin(x*.103+y*.069)+.075*Math.cos(y*.219-x*.082));
  const f=Math.min(1,fade*1.65),weight=strength*f*f*(3-2*f);
  const p=yardPoint(x,y),i=mesh.positions.length;
  mesh.positions.push(p);mesh.uv.push({x:(x-417)/218,y:(y-313)/218});mesh.alpha.push(weight);
  if(weight>.006){left=Math.min(left,p.x-step*unit);right=Math.max(right,p.x+step*unit);
   top=Math.min(top,p.y-step*unit);bottom=Math.max(bottom,p.y+step*unit);}
  if(x>minU&&y>minV&&weight+mesh.alpha[i-1]+mesh.alpha[i-stride]+mesh.alpha[i-stride-1]>.003)
   mesh.indices.push(i-stride-1,i-stride,i-1,i-stride,i,i-1);
 }
 return {mesh,bounds:{x:left,y:top,width:right-left,height:bottom-top}};
}
const styleGround=yardWorldStylePatches.map(prepare);

type SurfaceContext=CanvasRenderingContext2D&{drawDepotMaterial?:(image:HTMLImageElement,mesh:DepotGroundMesh)=>void};
export function drawYardWorldStyleGround(ctx:SurfaceContext,images:Record<string,HTMLImageElement>,view:FoliageViewport){
 const soil=images.worldGroundClear;
 if(!soil||!ctx.drawDepotMaterial)return;
 for(const {mesh,bounds} of styleGround)if(yardOverlaps(view,bounds))ctx.drawDepotMaterial(soil,mesh);
}

// Warm the machined edges and keep the recesses blue-black. This grade
// is restricted to moving hardware, leaving the floor and actors alone.
export const worksMetalFilter='sepia(0.48) saturate(1.85) contrast(1.12)';
export const worksMetalMatrix=[
 1.37,.21,-.19,0,-.06,
 -.03,1.15,-.04,0,-.025,
 -.19,-.09,1.06,0,.048,
 0,0,0,1,0,
];
