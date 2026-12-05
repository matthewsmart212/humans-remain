import {referenceFoundry,referenceMine,lowerPickupLight,lowerPressLights} from './robot-yard-reference';
import {yardPoint,yardUnit} from './depot-space';
import {yardBounds,yardOverlaps} from './yard-shell-art';
import type {CampLight,LightViewport} from './lighting-model';

// The base pools follow the actual painted lamps and stay stable as the
// camera walks through the works. Animated heat and scanner glints are drawn
// over these fixed pools, so the night mask is never rebuilt per workpiece.
const stations:readonly [number,number,number,number][]=[
 [438,199,82,.76], // Factory Control windows and lever room
 [992,208,92,.82], // Restoration Hall's open bay
 [1172,216,66,.84], // Calibration Annex worktable
 [493,365,118,.80], // cast/machine bay lamps
 [referenceFoundry.fireX,referenceFoundry.fireY+10,108,.96], // furnace hearth roar and casting floor
 [referenceMine.slotX,referenceMine.slotTop+36,96,.84], // shaft lanterns and skip landing
 [774,414,68,.56], // uphill ore hopper & conveyor mid-span spill
 [892,456,64,.52], // downhill ingot conveyor spill
 [1191,367,74,.70], // side-entry electrical apron
 [lowerPickupLight.floor[0],lowerPickupLight.floor[1],62,.84], // receiving table bracket lamp
 ...lowerPressLights.map(({floor}):[number,number,number,number]=>[floor[0],floor[1],64,.74]),
 [994,553,82,.74], // sorting & inspection apron
 [1082,616,64,.56], // dispatch cart staging lane
 [355,674,84,.80], // open service shop
 [935,699,112,.86], // gantry floodlamp and weld apron
 [1246,790,64,.52], // rail turnout approach lamp
 [1360,842,68,.58], // east rail gate lamp
 [1482,1145,78,.66], // export dock unloading receiver lamp
];
const lights:CampLight[]=stations.map(([u,v,radius,strength])=>({...yardPoint(u,v),radius:radius*yardUnit,strength}));
export function visibleYardWorksLightField(view:LightViewport){
 return yardOverlaps(view,yardBounds,200)?lights:undefined;
}
