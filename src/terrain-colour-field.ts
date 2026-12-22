import {yardAsh,trailDistance} from './yard-approach';
import {WORLD_GROUND_BOUNDS,ORIGINAL_GROUND_BOUNDS,YARD_GROUND_BOUNDS,WIND_PASS_GROUND_BOUNDS,WIND_RIDGE_GROUND_BOUNDS} from './world-ground';
import {windPassWear} from './wind-pass-ground';
import {EAST_TERRAIN_SCALE} from './east-approach';
import {HOME_TERRAIN} from './terrain-art';

/** The colour masks vary over hundreds of world units, independently of the
 * painted ground detail. Sample them once, then interpolate a small data
 * texture instead of evaluating noise and trigonometry for every screen pixel.
 * RGB stores clear-soil mix, regional brown mix and distance darkening.
 * On the exposed pass, G and B instead hold drift depth and slope light. */
export const TERRAIN_COLOUR_FIELD_SIZE=1024;
const margin=2*WORLD_GROUND_BOUNDS.width/TERRAIN_COLOUR_FIELD_SIZE;
const passLeft=WIND_PASS_GROUND_BOUNDS.x-margin,passRight=WIND_PASS_GROUND_BOUNDS.x+WIND_PASS_GROUND_BOUNDS.width+margin;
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
// Each change of grade is a shelf in the mountain's exposed rock. Anchor
// the light on its top lip, then run the cast shadow down across the path.
// Each row gives the step foot in world x and y, half width and slope (dy/dx).
type Shelf=readonly [x:number,y:number,halfWidth:number,slope:number];
const woodlandSteps:readonly Shelf[]=[[-2162,-5624,851,-.123],[-2460,-6308,806,.135]];
const alpineSteps:readonly Shelf[]=[
 [-2448,-7859,715,-.23],[-2881,-8394,720,.04],
 [-2820,-9545,684,-.30],[-2874,-9750,570,.16],
 [-2605,-10663,687,0],[-2518,-10972,634,.45],
 [-2455,-11949,764,-.18],[-2890,-12231,617,-.35],[-2975,-12410,592,.07],
 [-2482,-12777,499,-.26],
];
const uncutShelves:readonly Shelf[]=[
 [-2240,-6990,660,-.17],[-2570,-8810,565,.27],[-2290,-11360,595,-.16],
 // Short ledges visible on the flanks of the eastern return.
 [-1290,-7580,570,.26],[-1700,-9070,457,-.23],[-1470,-9908,608,.25],
 [-1770,-10575,350,-.12],[-1550,-11835,484,.36],[-2110,-12344,412,.16],
];
function stepLight(x:number,y:number,warp:number,beds:readonly Shelf[]){
 let value=0;
 for(const shelf of beds){
  const dy=y-shelf[1];
  // Even at maximum tilt and warp, the lip fades within this row range.
  if(Math.abs(dy)>685)continue;
  const dx=x-shelf[0],u=Math.abs(dx)/shelf[2];
  if(u>=1)continue;
  // Uncut shelves cast a continuous shadow.
  if(beds===uncutShelves){
   const d=dy+48-dx*shelf[3]+warp+u*u*42;
   const lit=1-smooth(0,75,Math.abs(d+64));
   const shadow=1-smooth(0,132,Math.abs(d-27));
   value+=(1-smooth(.47,1,u))*(.43*lit-.44*shadow);
   continue;
  }
  // Keep the foot at the landing, with broken strata carrying on past
  // the painted stone. Leave an opening in the shadow for the approach.
  const side=smooth(52,188,Math.abs(dx));
  const d=dy-dx*shelf[3]+warp*(.22+.88*side)+u*u*84;
  const shoulder=1-smooth(.59,1,u);
  const lit=1-smooth(0,134,Math.abs(d+142));
  const shadow=1-smooth(0,118,Math.abs(d-11));
  // A narrow undercut rolls into a wider band of shaded ground. Let
  // the path out of the shadow sooner than the undisturbed banks.
  const toe=1-smooth(0,234,Math.abs(d-32));
  value+=shoulder*((.25+.35*side)*lit-(.11+.39*side)*shadow-.24*toe*side);
 }
 return value;
}

// Wind cuts across the face of the pass. Long soft banks follow the folds
// of the hillside, interrupted by small fans of exposed scree.
function windSlope(x:number,y:number,wear:number){
 const spur=noise(x/410+4,y/390+7)-.5;
 const fold=noise(x/271+spur,y/119)-.5;
 const u=x+138*spur+75*fold,v=y+.29*x+149*spur+35*fold;
 // Orient the beds obliquely across the climb. Their high and low
 // sides share a sample so the warm edge always meets a cool trough.
 const col=u/446,row=v/120,c=Math.floor(col),r=Math.floor(row);
 const z=smooth(0,1,col-c),t=row-r;
 const near=hash(c,r)*(1-z)+hash(c+1,r)*z;
 const far=hash(c,r+1)*(1-z)+hash(c+1,r+1)*z;
 const ribs=near+(far-near)*t*t*(3-2*t)-.5;
 const lift=4*t*(1-t)*(far-near);
 const chip=noise(u/170,v/41)-.5;
 const altitude=smooth(6890,13800,-y);
 const warp=42*spur+44*fold+26*chip;
 const ledge=stepLight(x,y,warp,alpineSteps)+stepLight(x,y,warp,uncutShelves);
 // The western ridge throws a long blue shadow. Snow gathers in the
 // opposing wall's lee but thins where wind scours the steeper faces.
 const west=1-smooth(-3510,-2760,u+95*spur-214*ribs);
 const east=smooth(-2100,-1480,u+52*fold+124*spur-226*ribs)*smooth(8100,8820,-y);
 const sky=.65-.48*west-.45*east;
 const crest=clamp(sky+.21*ribs+.23*spur+.31*lift+.18*chip+.04*fold+ledge);
 const powder=.077+.71*altitude+.20*spur+.22*fold+.25*ribs+.24*chip;
 let drift=powder-(.64+.26*spur)*wear+.29*ledge+.16*east-.03*west;
 // The wind fills both exposed saddles. Leave enough powder across each
 // turn for several boot strikes before the ruts emerge on the far side.
 if(y< -10400){
  const across=y+.26*x+64*fold+30*chip;
  const saddle=Math.min(Math.abs(across+11563)/262+Math.abs(x+2610)/550,
   Math.abs(across+12948)/270+Math.abs(x+2800)/650);
  const driftLine=1-smooth(.06,1,saddle);
  drift=Math.max(drift,(.73+.2*chip+.14*ribs)*driftLine);
 }
 return [Math.max(wear,clamp(.47+.85*fold+.79*spur-.63*ribs+.72*chip+.21*ledge)),clamp(drift),crest,wear*.36] as const;
}

/** Coarse world-space snow for footsteps, before fine painted flecks. */
export function windSnowCover(x:number,y:number){
 if(y> -8050||x>0||x< -3900||y< -13450)return 0;
 const drift=windSlope(x,y,windPassWear(x,y))[1];
 return smooth(.24,.60,drift)*smooth(8050,8880,-y);
}
export function terrainColourAt(x:number,y:number){
 const wx=(x-HOME_TERRAIN.border)*EAST_TERRAIN_SCALE,wy=(y-HOME_TERRAIN.border)*EAST_TERRAIN_SCALE;
 const wear=windPassWear(wx,wy);
 // Above the old map, reuse the existing G/B slots for snow and relief.
 // Keep the first overlap unmodified for the seam with the original woods.
 const alpine=wy< -6440&&x>passLeft&&x<passRight?smooth(6440,7620,-wy):0;
 if(alpine===1)return windSlope(wx,wy,wear);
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
 if(alpine>0){
  const [clear,drift,crest]=windSlope(wx,wy,wear);
  return [Math.max(smooth(.44,.61,field),wear)*(1-alpine)+clear*alpine,
   brown*(1-wear)*(1-alpine)+drift*alpine,dark*(1-wear)*(1-alpine)+crest*alpine,wear*.36] as const;
 }
 // The wooded steps straddle two ground tiles. Cut the same shelf into
 // both using the existing earth and worn-flint channels below the snow.
 const relief=wy< -5180&&wy> -6440&&wx> -3300&&wx< -1300
  ?stepLight(wx,wy,62*(noise(wx/107,wy/65)-.5),woodlandSteps)*(1-smooth(6360,6440,-wy)):0;
 if(wear>0||relief!==0){
  // Scuffed flint shows in the two cart ruts. Let the forest
  // grade return both south of the cart and under the alpine overlap.
  const ruts=smooth(3830,4620,-wy)*smooth(-6440,-6060,wy);
  return [clamp(Math.max(smooth(.44,.61,field),wear)+Math.abs(relief)*1.5),clamp(brown*(1-wear)-relief),
   clamp(dark*(1-wear)-relief*1.8),clamp(wear*(.36+.30*ruts*wear)+Math.max(0,relief)*.83)] as const;
 }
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
