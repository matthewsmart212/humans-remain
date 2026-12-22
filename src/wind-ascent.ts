import {alpineVergeGrade} from './yard-approach';
import {WIND_SLAB} from './wind-art';
import {windPassTrail,foldTrail,returnTrail} from './wind-pass-ground';
import type {TerrainView} from './outdoor-terrain';

type Path=readonly (readonly [number,number])[];
type Point={x:number;y:number};
type StoneBed={positions:Point[];uv:Point[];indices:number[];colors:Float32Array[];immutable:true};
type Brush=CanvasRenderingContext2D&{drawTexturedMesh?:(im:HTMLImageElement,m:StoneBed)=>void};
const ease=(x:number)=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t)};
const slab='placed:'+WIND_SLAB;

// Break the flagstone painting into weathered patches, laid along the
// surveyed trail. Keep the stones level across the slope, including at
// hairpins. Loose chips collect to one side of the worn line.
function stoneBeds(){
 const beds=new Map<number,StoneBed>();
 let seed=41;
 const roll=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 function patch(x:number,y:number,width:number,depth:number,tilt:number,strength:number){
  const row=Math.floor(y/640);
  let bed=beds.get(row);
  if(!bed){bed={positions:[],uv:[],indices:[],colors:[],immutable:true};beds.set(row,bed)}
  const {positions,uv,indices,colors}=bed;
  const frost=ease((-y-6250)/4100),sun=roll()*.16;
  const left=80+roll()*205,span=152+roll()*134,top=7+roll()*22;
  const flip=roll()<.5;
  for(let j=0;j<=4;j++)for(let i=0;i<=6;i++){
   const a=i/6,b=j/4;
   const dx=(a-.5)*width,dy=(b-.5)*depth;
   positions.push({x:x+dx-tilt*dy,y:y+dy+tilt*dx+(roll()-.5)*depth*.13});
   uv.push({x:left+span*(flip?1-a:a),y:top+115*b});
   const edge=Math.min(1,Math.min(i,6-i)*.74,j,4-j);
   const opacity=edge*strength*(.41+.59*roll())*(1-.19*frost);
   colors.push(new Float32Array([Math.min(1,.93-.07*frost+sun),.98,1,opacity]));
   if(i&&j){
    const k=positions.length-1;
    indices.push(k-8,k-7,k,k-8,k,k-1);
   }
  }
 }
 function path(trail:Path,main:boolean){
  let gap=26;
  for(let i=1;i<trail.length;i++){
   const [x,y]=trail[i-1],dx=trail[i][0]-x,dy=trail[i][1]-y,span=Math.hypot(dx,dy);
   for(;gap<span;gap+=(main?42:71)+roll()*(main?35:68)){
    const u=x+dx*gap/span,v=y+dy*gap/span;
    if(v> -3840||v< -12920)continue;
    const foothill=ease((-v-4620)/1080);
    const scar=.5+.23*Math.sin(v*.012+u*.016)+.27*Math.sin(v*.027-u*.008);
    const tilt=Math.max(-.33,Math.min(.33,dx/span*.41))+.26*(roll()-.5);
    const scale=main?1:.67;
    const strength=(.29+scar*.53)*(.48+.52*foothill)*scale;
    const r=roll()<.5?1:-1;
    patch(u+(roll()-.5)*59+(1-foothill)*r*42,v,(91+roll()*142)*scale,54+roll()*42,tilt,strength);
    if(roll()<.64)patch(u+r*(64+roll()*51)*scale,v+21,54+roll()*64,28+roll()*38,-tilt*.74,strength*.84);
   }
   gap-=span;
  }
 }
 path(windPassTrail,true);
 path(returnTrail,false);
 path(foldTrail,false);
 return beds;
}
let worn:ReturnType<typeof stoneBeds>|undefined;
export function drawWindAscent(ctx:Brush,imgs:Record<string,HTMLImageElement>,v:TerrainView){
 if(v.y> -3680||v.y+v.height< -13020||v.x> -550||v.x+v.width< -3310||!ctx.drawTexturedMesh)return;
 const im=imgs[slab];
 if(!im)return;
 worn??=stoneBeds();
 for(let i=Math.floor((v.y-100)/640);i<=Math.floor((v.y+v.height+100)/640);i++){
  const bed=worn.get(i);
  if(!bed)continue;
  const grade=alpineVergeGrade(-2420,(i+.5)*640,true);
  ctx.save();
  if(grade)ctx.filter=grade.filter;
  ctx.drawTexturedMesh(im,bed);
  ctx.restore();
 }
}

// Keep the next bend in view on the climb. Use a smooth position-based
// look ahead so stopping, reversing and loading a save have no camera snap.
function trailX(y:number){
 for(let i=1;i<windPassTrail.length;i++){
  const [x0,y0]=windPassTrail[i-1],[x1,y1]=windPassTrail[i];
  if(y>=y1)return x0+(x1-x0)*(y-y0)/(y1-y0);
 }
 return -2770;
}
// Average over a stride on each side of the bend. The pump and tank
// switchbacks turn sharply in a very short vertical distance.
function centre(y:number){
 return (trailX(y-80)+2*trailX(y-40)+3*trailX(y)+2*trailX(y+40)+trailX(y+80))/9;
}
export function windLookAhead(x:number,y:number){
 const altitude=ease((-y-4520)/1580)*ease((y+12770)/740);
 if(!altitude)return 0;
 const at=centre(y);
 return (centre(y-276)-at)*.17*altitude*ease((490-Math.abs(x-at))/360);
}
