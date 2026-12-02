import {yardLine,yardPoint} from './depot-space';

// Clockwise from the west post of the main entrance. Rails enter at the
// separate southeast opening; the sliding freight grille protects that route.
export const WEST_GATE=yardPoint(607,890),EAST_GATE=yardPoint(700,890);
export const WEST_WALL=yardLine([[607,890],[440,886],[279,859],[134,797],[64,713],[22,594],[23,436],[55,314],[117,220],[219,158],[372,106],[570,83],[783,74],[1005,77],[1171,95],[1316,142],[1400,209],[1451,295],[1463,405],[1450,548],[1407,630]]);
export const EAST_WALL=yardLine([[1360,685],[1287,737],[1140,805],[981,857],[816,886],[700,890]]);
export const FREIGHT_GATE=[WEST_WALL[WEST_WALL.length-1],EAST_WALL[0]];
export const YARD_OUTLINE=[...WEST_WALL,...EAST_WALL];
// At each stair mouth the collision wall is physically interrupted. The outer
// ends meet the compound boundary so the stairs cannot be bypassed at the ends.
export const TERRACES=[
 yardLine([[71,290],[205,299],[401,301]]),
 yardLine([[491,301],[720,306],[992,306]]),
 yardLine([[1032,302],[1172,278],[1398,245],[1421,243]]),
 yardLine([[168,188],[289,199],[528,208],[733,208]]),
 yardLine([[815,208],[1032,222],[1220,217],[1364,183]]),
];
export const STAIRS=[{x:446,y:301,width:90,depth:47},{x:774,y:208,width:82,depth:43},{x:1008,y:321,width:33,depth:47}];
export const CULVERT=yardPoint(294,872),YARD_HATCH=yardPoint(196,588);

export const STORE_FENCES=[
 yardLine([[1143,166],[1042,163],[1005,154],[1007,119],[1084,96]]),
 yardLine([[1207,101],[1281,111],[1321,127],[1320,160],[1248,176],[1188,176]]),
];
