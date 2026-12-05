import {hitCollider,type Collider} from './camp-collision';
import type {CollisionPoint} from './asset-collision';
import type {SceneDefinition} from './scene-model';

export const polygonCollider=(points:CollisionPoint[],id='scene'):Collider=>({id,shape:'polygon',points,x:0,y:0,hw:0,hh:0});
export function inSceneArea(points:CollisionPoint[],x:number,y:number){return hitCollider(polygonCollider(points),x,y,0)}
type Obstacle={shape:Collider;left:number;right:number;top:number;bottom:number};
const compiled=new WeakMap<SceneDefinition,{floor:Collider;obstacles:Obstacle[]}>();
function geometry(scene:SceneDefinition){
 const cached=compiled.get(scene);if(cached)return cached;
 const obstacles:Obstacle[]=scene.walkable.map(([x,y],i)=>{
  const [ex,ey]=scene.walkable[(i+1)%scene.walkable.length];
  return {shape:{id:'edge'+i,shape:'segment',x,y,ex,ey,r:0},left:Math.min(x,ex),right:Math.max(x,ex),top:Math.min(y,ey),bottom:Math.max(y,ey)};
 });
 for(const [i,points] of scene.blockers.entries()){
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const [x,y] of points){
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  obstacles.push({shape:polygonCollider(points,'fixture'+i),left,right,top,bottom});
 }
 const value={floor:polygonCollider(scene.walkable),obstacles};
 compiled.set(scene,value);return value;
}
/** The whole player footprint stays on the floor, including concave stairs. */
export function sceneBlocked(scene:SceneDefinition,x:number,y:number,r=19){
 if(x<r||y<r||x>scene.width-r||y>scene.height-r)return true;
 const g=geometry(scene);
 if(!hitCollider(g.floor,x,y,0))return true;
 for(const o of g.obstacles){
  if(x+r>=o.left&&x-r<=o.right&&y+r>=o.top&&y-r<=o.bottom&&hitCollider(o.shape,x,y,r))return true;
 }
 return false;
}
