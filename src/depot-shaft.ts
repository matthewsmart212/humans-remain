import {depotHatches,HATCH_REACH,SHAFT_ID} from './depot-hatches';
import {yardOverlaps} from './yard-shell-art';
import type {FoliageViewport} from './foliage-renderer';
import {drawDepotHatch} from './depot-hatch-art';
import {depotAccessAmount} from './depot-access';
import {depotLength,depotEnabled} from './depot-layout';
import type {SceneDefinition,ScenePortal,SceneTerrainTile} from './scene-model';
import type {World} from './survival-engine';

export const DEPOT_SHAFT_ENTRANCE=depotHatches[0].surface;
export const DEPOT_SHAFT_HATCH=depotHatches[1].surface;
const landing=(p:{x:number;y:number})=>({...p,y:p.y+depotLength(72),direction:'down' as const});
const area=({x,y}:{x:number;y:number},r=HATCH_REACH):[number,number][]=>[[x-r,y-r],[x+r,y-r],[x+r,y+r],[x-r,y+r]];
// Repeat only the middle timber bays. End stairs and the ladder remain unique,
// while the painted bricks, walkway and water retain their original scale.
export const DEPOT_SHAFT_EXTENSION={x:2700,y:1350};
export const DEPOT_SHAFT_SECTIONS=[
 {sourceX:0,width:850,x:0,y:1350},
 ...Array.from({length:6},(_,i)=>({sourceX:400,width:450,x:850+i*450,y:1125-i*225})),
 {sourceX:850,width:686,x:3550,y:0},
];
const shaftTerrain={key:'scene:depot-shaft:v1',url:'/survival/reclamation-depot-v9/escape-shaft.webp'};
const shaftTiles:SceneTerrainTile[]=[];
// Keep unlit bedrock behind the long diagonal, including the gaps above and
// below the registered strips. Small edge blends hide cuts through mortar.
for(let y=0;y<2374;y+=350)for(let x=0;x<4236;x+=500){
 const width=Math.min(500,4236-x),height=Math.min(350,2374-y);
 shaftTiles.push({...shaftTerrain,x,y,width,height,crop:[0,0,width,height]});
}
for(const [i,p] of DEPOT_SHAFT_SECTIONS.entries()){
 const overlap=i?24:0,sourceX=p.sourceX-overlap,x=p.x-overlap;
 const width=p.width+overlap+(i<DEPOT_SHAFT_SECTIONS.length-1?24:0);
 const fade=i?48:0;
 for(let edge=0;edge<fade;edge+=6)shaftTiles.push({...shaftTerrain,x:x+edge,y:p.y,width:6,height:1024,crop:[sourceX+edge,0,6,1024],opacity:(edge+3)/fade});
 shaftTiles.push({...shaftTerrain,x:x+fade,y:p.y,width:width-fade,height:1024,crop:[sourceX+fade,0,width-fade,1024]});
}
const spawns={
 outside:{x:260,y:2188,direction:'up-right'},inside:{x:4010,y:310,direction:'down-left'},
} as const;
export const DEPOT_SHAFT_SCENE:SceneDefinition={
 id:SHAFT_ID,name:'Forgotten escape shaft',width:4236,height:2374,
 lighting:'baked',weather:'sheltered',background:'#0c1010',
 images:{depotShaftHatch:'/survival/reclamation-depot-v3/shaft-hatch.webp'},
 terrain:{...shaftTerrain,tiles:shaftTiles},
 walkable:[[80,2212],[850,1829],[3550,479],[4110,200],[4195,275],[3550,611],[850,1961],[170,2315]],blockers:[],foreground:[],
 spawns,
 portals:depotHatches.map(hatch=>({
  id:hatch.exit,accessMotionId:hatch.id,area:area(hatch.below),
  destination:{return:true,spawn:landing(hatch.surface)},returnSpawn:spawns[hatch.spawn],
 })),
};
export function depotShaftPortals(w:World):ScenePortal[]{
 if(w.scene||!depotEnabled(w.layout))return[];
 return depotHatches.map(hatch=>({
  id:hatch.portal,accessMotionId:hatch.id,area:area(hatch.surface),
  destination:{sceneId:SHAFT_ID,spawnId:hatch.spawn},returnSpawn:landing(hatch.surface),
 }));
}
/** Recessed collars stay closed until the nearby opening action lifts the lid. */
export function drawDepotHatches(ctx:CanvasRenderingContext2D,w:World,images:Record<string,HTMLImageElement>,view:FoliageViewport){
 const image=images.depotSurfaceHatch??images.depotShaftHatch;
 if(!image)return;
 const width=depotLength(306);
 for(const {surface,id,spawn} of depotHatches){
  if(!yardOverlaps(view,{x:surface.x-width/2,y:surface.y-width/2,width,height:width}))continue;
  drawDepotHatch(ctx,image,surface,width,depotAccessAmount(w,id),spawn==='outside');
 }
}
