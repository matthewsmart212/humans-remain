import {watchBeam,watchBounds} from './terrace-watch';
import {watchPosts} from './robot-yard-fixtures';
import {ingotFront} from './terrace-belt';
import {yardPoint,yardUnit} from './depot-space';
import {yardOverlaps} from './yard-shell-art';
import {terraceCycle} from './terrace-cycle';
import type {World} from './survival-engine';
import type {CampLight,LightViewport} from './lighting-model';

// Elliptical footprints in survey space. The broad, faint pools retain cool
// moonlight. Narrow pools follow actual bulbs, thresholds and stair nosings.
export const stairLamps=[[699,266],[822,266],[321,605],[484,605],[667,614],[828,614]] as const;
export const worksLamps=[
 [356,134],[449,134],[683,161],[835,161],[1119,164],
 [278,354],[345,351],[439,360],[876,419],[939,421],[974,395],[1150,380],
 [1244,385],[1403,385],[1267,460],[1438,460],
] as const;

type Pool=readonly [number,number,number,number,number];
const spots:Pool[]=[
 [760,482,869,639,.29],[734,823,631,364,.20],[770,188,554,211,.22],
 [387,139,116,93,.58],[266,110,44,48,.85],[383,229,92,39,.32],
 [757,172,154,103,.92],[757,225,107,61,.60],
 [540,157,69,101,.68],[932,157,86,102,.61],[758,71,115,54,.42],
 [1117,190,114,83,.64],[1117,233,95,31,.28],
 [293,410,239,119,.42],[219,402,87,76,.46],[397,413,93,86,.69],[121,421,37,65,.72],
 [758,413,101,240,.18],[757,328,93,67,.47],[404,596,124,105,.42],[747,603,124,105,.42],
 [1047,401,150,96,.92],[1097,464,100,89,.87],[945,453,81,64,.56],
 [1328,395,163,110,.37],[1201,419,76,52,.42],[1294,321,191,66,.3],
 [1042,565,51,85,.49],[971,665,68,82,.43],
 [901,725,116,110,.69],[1080,737,160,112,.56],[1192,729,99,109,.51],
 [1126,802,206,62,.42],[139,660,81,65,.55],[207,978,80,70,.6],
 ...watchPosts.flatMap(({u,v}):Pool[]=>[[u,v-131,68,73,.93],[u,v-31,54,62,.44]]),
 [610,959,119,124,.86],[821,959,119,124,.86],[717,1012,156,74,.4],
 [1342,912,116,118,.75],[1439,1048,176,98,.15],[1674,1115,206,116,.47],
 [1621,1133,57,47,.48],[1708,1133,58,47,.48],
 ...worksLamps.map(([x,y]):Pool=>[x,y,44,54,.79]),
 ...stairLamps.map(([x,y]):Pool=>[x,y-7,75,88,.83]),
];
const field=spots.map(([x,y,rx,ry,strength])=>({...yardPoint(x,y),radius:rx*yardUnit,ry:ry*yardUnit,strength}));
const bounds={...yardPoint(-110,-165),width:2100*yardUnit,height:1480*yardUnit};
export function visibleYardWorksLightField(view:LightViewport){
 return yardOverlaps(view,bounds)?field:undefined;
}

export type YardLights={pools:typeof field;engine?:CampLight;steel?:CampLight;watch?:CampLight;middleWatch?:CampLight};
export function yardLights(w:World,view:LightViewport):YardLights|undefined{
 const pools=visibleYardWorksLightField(view);
 if(!pools)return;
 const {engine,t}=terraceCycle(w);
 const result:YardLights={pools};
 function local(x:number,y:number,r:number,strength:number){
  const p=yardPoint(x,y),radius=r*yardUnit;
  if(yardOverlaps(view,{...p,width:0,height:0},radius))return {...p,radius,strength};
 }
 result.engine=local(engine.x+32*engine.tx,engine.y+19*engine.ty-24,143,.89);
 watchBounds.forEach((bounds,i)=>{
  if(!yardOverlaps(view,bounds,240))return;
  const target=watchBeam(w,i);
  result[i===0?'watch':'middleWatch']=local(target.x,target.y,target.radius,target.strength);
 });
 if(!w.weather?.reducedMotion){
  // The inclined belt moves 72 source pixels/s. The die discharges three
  // times per delivery. Fade the reflected heat as the billet turns grey.
  const age=t>=32?t%8:t;
  if(age<5){
   const y=Math.max(0,ingotFront(age,0));
   result.steel=local(1090-y*.136,490+y*.20,55,.86*Math.min(1,(5-age)/2));
  }
 }
 return result;
}
