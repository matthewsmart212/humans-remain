import {EAST_TERRAIN_SCALE} from './east-approach';
import {HOME_TERRAIN} from './terrain-art';

/** The depot survey uses the camp master plan's source pixels. */
export const depotLength=(sourcePixels:number)=>sourcePixels*EAST_TERRAIN_SCALE;
export const depotPoint=(x:number,y:number)=>({
 x:depotLength(x-HOME_TERRAIN.border),y:depotLength(y-HOME_TERRAIN.border),
});

// Positions in the approved 1536 × 1024 yard survey. This expands the land,
// independently of the world-space dimensions of doors, vehicles and survivors.
// The original fenced polygon encloses 6,750,052.5 source-pixel².
const surveyScale=6.38154;
export const yardUnit=depotLength(surveyScale);
export const yardSource=(u:number,v:number):[number,number]=>[12507.5+(u-1490)*surveyScale,-6190+surveyScale*v];
export const previousYardPoint=(u:number,v:number)=>depotPoint(3940+5.75*u,-6190+5.75*v);
export function previousYardLocation(p:{x:number;y:number}){
 const origin=previousYardPoint(0,0),unit=depotLength(5.75);
 return {u:(p.x-origin.x)/unit,v:(p.y-origin.y)/unit};
}
export const yardPoint=(u:number,v:number)=>depotPoint(...yardSource(u,v));
export const yardLine=(pins:readonly (readonly [number,number])[])=>pins.map(([u,v])=>yardPoint(u,v));
// Keep all the existing roof, floor and quest fixture registrations together.
export const shopSurveyPoint=(x:number,y:number)=>{
 const sill=yardPoint(690,542);
 return {x:sill.x+depotLength(x-9820),y:sill.y+depotLength(y+2780)};
};
