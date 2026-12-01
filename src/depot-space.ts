import {EAST_TERRAIN_SCALE} from './east-approach';
import {HOME_TERRAIN} from './terrain-art';

/** The depot survey uses the camp master plan's source pixels. */
export const depotLength=(sourcePixels:number)=>sourcePixels*EAST_TERRAIN_SCALE;
export const depotPoint=(x:number,y:number)=>({
 x:depotLength(x-HOME_TERRAIN.border),y:depotLength(y-HOME_TERRAIN.border),
});

// Positions in the approved 1536 × 1024 yard survey. This expands the land,
// independently of the world-space dimensions of doors, vehicles and survivors.
export const yardUnit=depotLength(5.75);
export const yardSource=(u:number,v:number):[number,number]=>[3940+5.75*u,-6190+5.75*v];
export const yardPoint=(u:number,v:number)=>depotPoint(...yardSource(u,v));
export const yardLine=(pins:readonly (readonly [number,number])[])=>pins.map(([u,v])=>yardPoint(u,v));
// Keep all the existing roof, floor and quest fixture registrations together.
export const shopSurveyPoint=(x:number,y:number)=>{
 const sill=yardPoint(690,542);
 return {x:sill.x+depotLength(x-9820),y:sill.y+depotLength(y+2780)};
};
