import {depotPoint,depotLength,depotEnabled,DEPOT_GATE_CONTROL,depotMainGateOpen} from './depot-layout';
import type {SceneDefinition,ScenePortal} from './scene-model';
import type {World} from './survival-engine';

export const DEPOT_SHAFT_ENTRANCE=depotPoint(8510,-3510);
export const DEPOT_SHAFT_HATCH=depotPoint(9020,-2990);
const landing=(p:{x:number;y:number})=>({...p,y:p.y+depotLength(72),direction:'down' as const});
const area=(x:number,y:number,r=38):[number,number][]=>[[x-r,y-r],[x+r,y-r],[x+r,y+r],[x-r,y+r]];
export const DEPOT_SHAFT_SCENE:SceneDefinition={
 id:'depot-escape-shaft',name:'Forgotten escape shaft',width:1536,height:1024,
 lighting:'baked',weather:'sheltered',background:'#0c1010',
 terrain:{key:'scene:depot-shaft:v1',url:'/survival/reclamation-depot-v3/escape-shaft.webp'},
 walkable:[[80,862],[1410,200],[1495,275],[170,965]],blockers:[],foreground:[],
 spawns:{outside:{x:260,y:838,direction:'up-right'},inside:{x:1310,y:310,direction:'down-left'}},
 portals:[
  {id:'shaft-west-stairs',area:area(155,885,27),destination:{return:true,spawn:landing(DEPOT_SHAFT_ENTRANCE)},returnSpawn:{x:260,y:838,direction:'up-right'}},
  {id:'shaft-yard-ladder',area:area(1410,257,27),destination:{return:true,spawn:landing(DEPOT_SHAFT_HATCH)},returnSpawn:{x:1310,y:310,direction:'down-left'}},
 ],
};
export function depotShaftPortals(w:World):ScenePortal[]{
 if(w.scene||!depotEnabled(w.layout))return[];
 return [DEPOT_SHAFT_ENTRANCE,DEPOT_SHAFT_HATCH].map((p,i)=>({
  id:i?'depot-yard-hatch':'depot-hidden-shaft',area:area(p.x,p.y,depotLength(30)),
  destination:{sceneId:DEPOT_SHAFT_SCENE.id,spawnId:i?'inside':'outside'},returnSpawn:landing(p),
 }));
}
/** Low cutaway collars leave the landing legible and the ladder visible from outside. */
export function drawDepotHatches(ctx:CanvasRenderingContext2D,w:World,images:Record<string,HTMLImageElement>){
 const hatch=images.depotShaftHatch;
 if(hatch)for(const p of [DEPOT_SHAFT_ENTRANCE,DEPOT_SHAFT_HATCH]){
  const width=depotLength(160),height=width*2/3;
  ctx.drawImage(hatch,p.x-width*.5,p.y-height*.74,width,height);
 }
 const p=DEPOT_GATE_CONTROL;
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(depotLength(1),depotLength(1));
 ctx.fillStyle='#302c22';ctx.fillRect(-17,-12,34,19);ctx.strokeStyle='#ad8652';ctx.lineWidth=3;ctx.strokeRect(-17,-12,34,19);
 ctx.fillStyle='#49655e';ctx.fillRect(-13,-55,26,44);ctx.strokeStyle='#bca57b';ctx.strokeRect(-13,-55,26,44);
 ctx.fillStyle=depotMainGateOpen(w)?'#9dda95':'#f5b74e';ctx.beginPath();ctx.arc(0,-44,4,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#dfba78';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(0,-22);ctx.lineTo(depotMainGateOpen(w)?11:-11,-35);ctx.stroke();ctx.restore();
}
