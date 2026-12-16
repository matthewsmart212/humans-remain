import {yardAsh,trailDistance} from './yard-approach';
import {WORLD_GROUND_BOUNDS,ORIGINAL_GROUND_BOUNDS,YARD_GROUND_BOUNDS,WIND_PASS_GROUND_BOUNDS,WIND_RIDGE_GROUND_BOUNDS} from './world-ground';
import {windPassWear} from './wind-pass-ground';
import {EAST_TERRAIN_SCALE} from './east-approach';
import {HOME_TERRAIN} from './terrain-art';

/** The colour masks vary over hundreds of world units, independently of the
 * painted ground detail. Sample them once, then interpolate a small data
 * texture instead of evaluating noise and trigonometry for every screen pixel.
 * RGB stores clear-soil mix, regional brown mix, and distance darkening. */
export const TERRAIN_COLOUR_FIELD_SIZE=1024;
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const smooth=(a:number,b:number,n:number)=>{const t=clamp((n-a)/(b-a));return t*t*(3-2*t)};
const fract=(n:number)=>n-Math.floor(n);
const region=(x:number,y:number,cx:number,cy:number,rx:number,ry:number)=>1-smooth(.32,1,Math.hypot((x-cx)/rx,(y-cy)/ry));
function hash(x:number,y:number){
 let a=fract(x*.1031),b=fract(y*.1031),c=a;
 const d=a*(b+33.33)+b*(c+33.33)+c*(a+33.33);a+=d;b+=d;c+=d;
 return fract((a+b)*c);
}
function noise(x:number,y:number){
 const ix=Math.floor(x),iy=Math.floor(y),fx=fract(x),fy=fract(y),u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
 return (hash(ix,iy)*(1-u)+hash(ix+1,iy)*u)*(1-v)+(hash(ix,iy+1)*(1-u)+hash(ix+1,iy+1)*u)*v;
}
export function terrainColourAt(x:number,y:number){
 const qx=x+560*Math.sin(y*.00072)+220*Math.sin((x+y)*.0011),qy=y+480*Math.sin(x*.00061)+180*Math.sin((y-x)*.0013);
 const meadow=region(qx,qy,1600,11400,8300,6500),lowland=region(qx,qy,-4400,5300,4700,7600),village=region(qx,qy,3900,-2400,5000,5100);
 const woodland=region(qx,qy,-4600,-2600,7500,6000),industry=region(qx,qy,10100,-1700,6100,7200),scrapyard=region(qx,qy,9300,8600,5700,6000);
 const away=smooth(2450,5000,Math.hypot((x-2400)/1.05,y-2400));
 const brown=Math.max(meadow*.36,lowland*.52,village*.28,woodland*.95,industry*.94,scrapyard*.88)*away;
 const cx=x+260*Math.sin(y*.0017)+180*Math.sin(x*.0011),cy=y+230*Math.sin(x*.0014)-170*Math.sin(y*.0019);
 const field=.72*noise(cx/1900+12.3,cy/1900+5.7)+.28*noise(cx/780+31.4,cy/780+19.2);
 const ash=yardAsh(x,y);
 const trail=ash>0&&y>=-6310&&x>9100&&x<13200
  ?(1-smooth(55,170,trailDistance(x,y)+25*Math.sin(y*.032+x*.017)))*smooth(0,.44,ash):0;
 const dark=clamp((Math.hypot(x-2400,y-2400)-3240)/8760)*.8;
 const wear=windPassWear((x-HOME_TERRAIN.border)*EAST_TERRAIN_SCALE,(y-HOME_TERRAIN.border)*EAST_TERRAIN_SCALE);
 if(wear>0)return [Math.max(smooth(.44,.61,field),wear),brown*(1-wear),dark*(1-wear),wear*.36] as const;
 return [Math.max(smooth(.44,.61,field),trail),brown,dark*(1-trail*.95),ash] as const;
}
let field:Uint8Array|undefined;
export function terrainColourPixels(){
 if(field)return field;
 const size=TERRAIN_COLOUR_FIELD_SIZE,b=WORLD_GROUND_BOUNDS,pixels=new Uint8Array(size*size*4);
 // The taller map leaves wide empty corners. Skip their noise calculations
 // at startup, retaining a two-texel gutter around each painted rectangle
 // for linear filtering. Overlaps use the same world-space sample.
 for(const ground of [ORIGINAL_GROUND_BOUNDS,YARD_GROUND_BOUNDS,WIND_PASS_GROUND_BOUNDS,WIND_RIDGE_GROUND_BOUNDS]){
  const x=(ground.x-b.x)*size/b.width,y=(ground.y-b.y)*size/b.height;
  const left=Math.max(0,Math.floor(x)-2),top=Math.max(0,Math.floor(y)-2);
  const right=Math.min(size,Math.ceil(x+ground.width*size/b.width)+2),bottom=Math.min(size,Math.ceil(y+ground.height*size/b.height)+2);
  for(let row=top;row<bottom;row++)for(let col=left;col<right;col++){
   const values=terrainColourAt(b.x+(col+.5)*b.width/size,b.y+(row+.5)*b.height/size),at=(row*size+col)*4;
   // Store ash in the unused alpha channel, reserving at least half the
   // range for the premultiplied ground masks. No extra texture sampler.
   const alpha=Math.round(255-127*values[3]);
   pixels[at]=Math.round(values[0]*alpha);pixels[at+1]=Math.round(values[1]*alpha);
   pixels[at+2]=Math.round(values[2]*alpha);pixels[at+3]=alpha;
  }
 }
 return field=pixels;
}
