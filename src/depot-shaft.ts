import {drawDepotHatch,depotAccessAmount} from './depot-access';
import {depotPoint,depotLength,depotEnabled,DEPOT_GATE_CONTROL,depotMainGateOpen} from './depot-layout';
import type {SceneDefinition,ScenePortal,SceneTerrainTile} from './scene-model';
import type {World} from './survival-engine';

export const DEPOT_SHAFT_ENTRANCE=depotPoint(8510,-3510);
export const DEPOT_SHAFT_HATCH=depotPoint(8820,-3230);
const landing=(p:{x:number;y:number})=>({...p,y:p.y+depotLength(72),direction:'down' as const});
const area=(x:number,y:number,r=38):[number,number][]=>[[x-r,y-r],[x+r,y-r],[x+r,y+r],[x-r,y+r]];
// Repeat only the middle timber bays. End stairs and the ladder remain unique,
// while the painted bricks, walkway and water retain their original scale.
export const DEPOT_SHAFT_EXTENSION={x:2700,y:1350};
export const DEPOT_SHAFT_SECTIONS=[
 {sourceX:0,width:850,x:0,y:1350},
 ...Array.from({length:6},(_,i)=>({sourceX:400,width:450,x:850+i*450,y:1125-i*225})),
 {sourceX:850,width:686,x:3550,y:0},
];
const shaftTerrain={key:'scene:depot-shaft:v1',url:'/survival/reclamation-depot-v3/escape-shaft.webp'};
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
export const DEPOT_SHAFT_SCENE:SceneDefinition={
 id:'depot-escape-shaft',name:'Forgotten escape shaft',width:4236,height:2374,
 lighting:'baked',weather:'sheltered',background:'#0c1010',
 images:{depotShaftHatch:'/survival/reclamation-depot-v3/shaft-hatch.webp'},
 terrain:{...shaftTerrain,tiles:shaftTiles},
 walkable:[[80,2212],[850,1829],[3550,479],[4110,200],[4195,275],[3550,611],[850,1961],[170,2315]],blockers:[],foreground:[],
 spawns:{outside:{x:260,y:2188,direction:'up-right'},inside:{x:4010,y:310,direction:'down-left'}},
 portals:[
  {id:'shaft-west-stairs',accessMotionId:'depot-hatch-outside',area:area(155,2235,27),destination:{return:true,spawn:landing(DEPOT_SHAFT_ENTRANCE)},returnSpawn:{x:260,y:2188,direction:'up-right'}},
  {id:'shaft-yard-ladder',accessMotionId:'depot-hatch-inside',area:area(4110,257,27),destination:{return:true,spawn:landing(DEPOT_SHAFT_HATCH)},returnSpawn:{x:4010,y:310,direction:'down-left'}},
 ],
};
export function depotShaftPortals(w:World):ScenePortal[]{
 if(w.scene||!depotEnabled(w.layout))return[];
 return [DEPOT_SHAFT_ENTRANCE,DEPOT_SHAFT_HATCH].map((p,i)=>({
  id:i?'depot-yard-hatch':'depot-hidden-shaft',accessMotionId:i?'depot-hatch-inside':'depot-hatch-outside',area:area(p.x,p.y,depotLength(30)),
  destination:{sceneId:DEPOT_SHAFT_SCENE.id,spawnId:i?'inside':'outside'},returnSpawn:landing(p),
 }));
}
/** Recessed collars stay closed until the nearby opening action lifts the lid. */
export function drawDepotHatches(ctx:CanvasRenderingContext2D,w:World,images:Record<string,HTMLImageElement>){
 const hatch=images.depotShaftHatch;
 if(hatch)[DEPOT_SHAFT_ENTRANCE,DEPOT_SHAFT_HATCH].forEach((p,i)=>{
  drawDepotHatch(ctx,hatch,p,depotLength(i?132:160),depotAccessAmount(w,i?'depot-hatch-inside':'depot-hatch-outside'));
 });
 const p=DEPOT_GATE_CONTROL;
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(depotLength(1),depotLength(1));
 ctx.fillStyle='#302c22';ctx.fillRect(-17,-12,34,19);ctx.strokeStyle='#ad8652';ctx.lineWidth=3;ctx.strokeRect(-17,-12,34,19);
 ctx.fillStyle='#49655e';ctx.fillRect(-13,-55,26,44);ctx.strokeStyle='#bca57b';ctx.strokeRect(-13,-55,26,44);
 ctx.fillStyle=depotMainGateOpen(w)?'#9dda95':'#f5b74e';ctx.beginPath();ctx.arc(0,-44,4,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#dfba78';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(0,-22);ctx.lineTo(depotMainGateOpen(w)?11:-11,-35);ctx.stroke();ctx.restore();
}
