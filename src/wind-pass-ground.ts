// Surveyed in world coordinates. Only the cart ruts are engraved on the atlas.
// A fainter walking path follows the outer ledge back to the abandoned garden.
export const windPassTrail=[
 [-2060,-3610],[-2065,-3770],[-2140,-3990],[-2110,-4260],[-2130,-4470],
 [-2250,-4660],[-2490,-4840],[-2550,-5010],[-2510,-5190],[-2330,-5450],
 [-2165,-5670],[-2260,-5900],[-2490,-6150],[-2440,-6400],[-2310,-6610],
 [-2160,-6790],[-2210,-6970],[-2420,-7140],[-2640,-7270],[-2750,-7510],
 // Veer round the pump, then thread the gap between the two basalt shelves.
 [-2555,-7550],[-2450,-7755],[-2448,-7859],[-2470,-7953],[-2750,-8100],[-2880,-8300],
 [-2890,-8540],[-2760,-8700],[-2560,-8805],[-2350,-8960],[-2210,-9030],
 // The header tank stands on the outside of the bend. Follow the exposed
 // pipe northwest to a sheltered hollow full of birch and bedrolls.
 [-2390,-9110],[-2540,-9350],[-2800,-9520],[-2890,-9710],[-2825,-9910],
 [-2660,-10090],[-2670,-10240],[-2810,-10340],[-2960,-10415],
 [-2720,-10490],[-2600,-10630],[-2615,-10830],[-2520,-11010],[-2370,-11180],
 [-2270,-11380],[-2020,-11545],[-2050,-11635],[-2200,-11700],
 // Carry the clean water through the last stand of pines.
 [-2350,-11830],[-2455,-11949],[-2471,-12042],[-2570,-12140],[-2860,-12235],[-2980,-12430],
 [-2920,-12570],[-2780,-12615],
 // The workbench sits between the last two landings. Climb to its
 // right, then swing west across the terrace to the bell.
 [-2610,-12642],[-2508,-12702],[-2482,-12777],[-2506,-12870],[-2640,-12900],[-2770,-12905],
] as const;
export const foldTrail=[
 [-2160,-6790],[-1940,-6710],[-1740,-6715],[-1490,-6820],[-1220,-6850],
 [-1000,-6950],[-830,-6870],[-807,-6710],[-952,-6615],
] as const;
export const returnTrail=[
 [-1490,-6820],[-1610,-7050],[-1560,-7250],[-1580,-7430],[-1790,-7530],
 [-1965,-7600],[-2090,-7770],[-2110,-7950],[-1990,-8120],[-1810,-8240],
 [-1770,-8530],[-1845,-8760],[-1780,-9080],[-1820,-9340],[-1970,-9560],
 [-2000,-9800],[-1880,-9990],[-1900,-10360],[-1790,-10650],[-1805,-11020],
 [-1910,-11220],[-2020,-11545],[-1810,-11815],[-1920,-12100],[-2090,-12280],
 [-2400,-12420],[-2530,-12590],[-2780,-12615],
] as const;

// The colour field is generated on cold entry. At most 152 world units
// either side of a track can affect it, so clip segments by row in advance.
function trackDistance(trail:readonly (readonly [number,number])[]){
 const reach=152; // widest shoulder (56+24+21) + wheel offset (51)
 const rows=new Map<number,[number,number,number,number,number][]>();
 for(let i=1;i<trail.length;i++){
  const [a,b]=trail[i-1],dx=trail[i][0]-a,dy=trail[i][1]-b;
  const start=Math.floor((Math.min(b,b+dy)-reach)/256),end=Math.floor((Math.max(b,b+dy)+reach)/256);
  for(let j=start;j<=end;j++){
   const segments=rows.get(j)??[];
   segments.push([a,b,dx,dy,dx*dx+dy*dy]);
   rows.set(j,segments);
  }
 }
 return (x:number,y:number)=>{
  const segments=rows.get(Math.floor(y/256));
  if(!segments)return Infinity;
  let closest=Infinity;
  for(const [a,b,dx,dy,length2] of segments){
   const t=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/length2));
   closest=Math.min(closest,(a+t*dx-x)**2+(b+t*dy-y)**2);
  }
  return Math.sqrt(closest);
 };
}
const mainDistance=trackDistance(windPassTrail);
const foldDistance=trackDistance(foldTrail);
const returnDistance=trackDistance(returnTrail);
const squaredDistance=(dx:number,dy:number)=>dx*dx+dy*dy;

// Soil disturbance in the existing colour field. Double ruts narrow to
// foot traffic above the tank. Soft aprons collect around the work sites.
export function windPassWear(x:number,y:number){
 if(y>-3400||y< -13360||x< -3750||x> -160)return 0;
 const u=x+14*Math.sin(.019*y+.008*x)+9*Math.cos(.049*x-.031*y);
 const v=y+19*Math.sin(.013*x-.021*y)+8*Math.sin(.027*x+.045*y);
 const grit=.5+.25*Math.sin(x*.029-y*.023)+.25*Math.cos(x*.061+y*.034);
 const rut=mainDistance(u,v);
 // The cart ends in the birch stand. Its ruts converge as the path
 // squeezes through the first two rock cuts.
 const foot=Math.min(1,Math.max(0,(-y-5020)/660));
 const terrace=Math.max(0,Math.min(1,(-y-6670)/1080));
 const shoulderWidth=56+24*grit+18*foot+14*terrace*grit;
 const shoulder=Math.max(0,Math.min(1,(shoulderWidth-Math.abs(rut-51*(1-foot)))/(54+terrace*17)));
 const cart=Math.hypot((u+2650)/315,(v+5020)/193);
 let wear=Math.max(shoulder*(.77+.23*grit),Math.min(.82,(1-cart)*1.3));
 if(y< -6400){
  const path=Math.min(foldDistance(u,v),returnDistance(u,v));
  // The wind scours the edge of each clearing along the line of the slope.
  const bank=y< -8450 ? .17*Math.sin(.018*(y+.26*x))+.09*Math.sin(.039*y+.006*x):0;
  // Only take a square root for the closest clearing on cold entry.
  const apron=Math.sqrt(Math.min(
   squaredDistance((u+2700)/532,(v+7540)/365),
   squaredDistance((u+1210)/479,(v+6930)/271),
   squaredDistance((u+921)/315,(v+6940)/365),
   squaredDistance((u+2200)/393,(v+9075)/328),
   squaredDistance((u+2950)/497,(v+10520)/314),
   squaredDistance((u+2145)/364,(v+11770)/262),
   squaredDistance((u+2770)/392,(v+12738)/312),
  ));
  wear=Math.max(wear,Math.min(1,(101-path)/76)*(.59+.29*grit),Math.min(.81,(1-apron)*(2.04+bank*3.4))+.18*grit);
 }
 return wear;
}
