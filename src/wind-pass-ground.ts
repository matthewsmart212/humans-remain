// Surveyed in world coordinates. The atlas engraves only the main pack trail.
// The lighter footpaths to the spring and back are for players to find.
export const windPassTrail=[
 [-2060,-3610],[-2065,-3770],[-2140,-3990],[-2110,-4260],[-2130,-4470],
 [-2250,-4660],[-2490,-4840],[-2550,-5010],[-2510,-5190],[-2330,-5450],
 [-2300,-5670],[-2400,-5900],[-2490,-6150],[-2440,-6400],[-2310,-6610],
 [-2160,-6790],[-2210,-6970],[-2420,-7140],[-2640,-7270],[-2750,-7510],
] as const;
export const foldTrail=[
 [-2160,-6790],[-1940,-6710],[-1740,-6715],[-1490,-6820],[-1220,-6850],
 [-1000,-6950],[-830,-6870],[-807,-6710],[-952,-6615],
] as const;
export const returnTrail=[
 [-2440,-7540],[-2190,-7490],[-1970,-7550],[-1790,-7530],[-1580,-7430],
 [-1560,-7250],[-1610,-7050],[-1490,-6820],
] as const;

function distance(x:number,y:number,trail:readonly (readonly [number,number])[]){
 let closest=Infinity;
 for(let i=1;i<trail.length;i++){
  const [a,b]=trail[i-1],dx=trail[i][0]-a,dy=trail[i][1]-b;
  const t=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)));
  closest=Math.min(closest,(a+t*dx-x)**2+(b+t*dy-y)**2);
 }
 return Math.sqrt(closest);
}

// Soil disturbance in the existing 1024² colour field. A crooked double rut
// dissolves into intermittent scuffs on the return loop. The large clearings
// are overlapping patches of wear under the rig, tank and shelter.
export function windPassWear(x:number,y:number){
 if(y>-3400||y< -8550||x< -3750||x> -160)return 0;
 const u=x+14*Math.sin(.019*y+.008*x)+9*Math.cos(.049*x-.031*y);
 const v=y+19*Math.sin(.013*x-.021*y)+8*Math.sin(.027*x+.045*y);
 const grit=.5+.25*Math.sin(x*.029-y*.023)+.25*Math.cos(x*.061+y*.034);
 const rut=distance(u,v,windPassTrail);
 const shoulder=Math.max(0,Math.min(1,(56+24*grit-Math.abs(rut-51))/47));
 const cart=Math.hypot((u+2650)/315,(v+5020)/193);
 let wear=Math.max(shoulder*(.72+.28*grit),Math.min(.82,(1-cart)*1.3));
 if(y< -6400){
  const path=Math.min(distance(u,v,foldTrail),distance(u,v,returnTrail));
  const apron=Math.min(
   Math.hypot((u+2700)/655,(v+7540)/436),
   Math.hypot((u+2260)/432,(v+7750)/371),
   Math.hypot((u+1210)/479,(v+6930)/271),
   Math.hypot((u+921)/315,(v+6940)/365),
  );
  wear=Math.max(wear,Math.min(1,(94-path)/62)*(.51+.48*grit),Math.min(.84,(1-apron)*2.4)+.14*grit);
 }
 return wear;
}
