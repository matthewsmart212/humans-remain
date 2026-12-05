import {yardPoint,yardUnit} from './depot-space';
import {yardBounds,yardOverlaps} from './yard-shell-art';
import type {CampLight,LightViewport} from './lighting-model';

// The base pools follow the actual painted lamps and stay stable as the
// camera walks through the works. Animated heat and scanner glints are drawn
// over these fixed pools, so the night mask is never rebuilt per workpiece.
const stations:readonly [number,number,number,number][]=[
 [438,199,72,.70], // Factory Control windows and lever room
 [992,208,81,.77], // Restoration Hall's open bay
 [1172,216,56,.80], // Calibration Annex worktable
 [493,365,112,.77], // cast/machine bay lamps
 [823,390,59,.84], // furnace door and casting floor
 [928,448,63,.74], // shaft lanterns and landing
 [1125,371,55,.66], // side-entry electrical apron
 [1192,551,77,.67], // chute exit and packing yard
 [355,674,73,.75], // open service shop
 [935,699,91,.76], // gantry and weld apron
 [1328,796,50,.45], // rail approach lamp
];
const lights:CampLight[]=stations.map(([u,v,radius,strength])=>({...yardPoint(u,v),radius:radius*yardUnit,strength}));
export function visibleYardWorksLightField(view:LightViewport){
 return yardOverlaps(view,yardBounds,200)?lights:undefined;
}
