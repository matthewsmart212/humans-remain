import {yardPoint,yardUnit} from './depot-space';
import {yardBounds,yardOverlaps} from './yard-shell-art';
import type {CampLight,LightViewport} from './lighting-model';

// Pools follow the lit openings, signal and work lights in the terrace sprites.
const stations:readonly [number,number,number,number][]=[
 [279,157,55,.62],[386,183,75,.84],[758,190,145,.97],[1097,194,82,.87],
 [211,403,98,.87],[387,425,91,.77],[931,446,70,.78],[1020,441,132,.99],
 [1245,420,76,.85],[1416,425,76,.85],[340,728,111,.92],[879,734,74,.69],
 [1040,686,68,.52],[1194,728,73,.54],[717,949,89,.48],
];
const lights:CampLight[]=stations.map(([u,v,radius,strength])=>({...yardPoint(u,v),radius:radius*yardUnit,strength}));
export function visibleYardWorksLightField(view:LightViewport){
 return yardOverlaps(view,yardBounds,200)?lights:undefined;
}
