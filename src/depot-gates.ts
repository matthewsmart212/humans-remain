import {stepTerrace,terraceCycle} from './terrace-cycle';
import {hitCollider,type Collider} from './camp-collision';
import type {CoopPeer} from './coop-protocol';
import {yardPoint,yardUnit} from './depot-space';
import type {Vec,World} from './survival-engine';
import {segmentIntersection} from './world-plan-geometry';

type Gate=Extract<Collider,{shape:'segment'}>;
type GateState=Pick<World,'gateMotions'>;
function sill(id:string,u:number,v:number,endU:number,endV:number):Gate {
 const a=yardPoint(u,v),b=yardPoint(endU,endV);
 return {id,shape:'segment',...a,ex:b.x,ey:b.y,r:7*yardUnit};
}
// Both sills run west to east, terminating inside the solid masonry cheeks.
// Use the painted feet of the doors, including the slanted rail threshold.
const main=sill('depot-main',624,1007,808,1007);
const rail=sill('depot-rail',1300,960,1383,928);
export function depotAccessReady(w:GateState|undefined,id:string){
 const motion=w?.gateMotions?.[id];
 return motion?.target===1&&motion.amount>=.98;
}
export const depotMainGateOpen=(w:GateState)=>depotAccessReady(w,main.id);

function blocked(w:GateState|undefined,g:Gate,x:number,y:number,r:number){
 const pad=r+g.r;
 return x>=g.x-pad&&x<=g.ex+pad&&y>=g.ey-pad&&y<=g.y+pad&&!depotAccessReady(w,g.id)&&hitCollider(g,x,y,r);
}
export function depotGateBlocked(w:GateState|undefined,x:number,y:number,r:number){
 return blocked(w,main,x,y,r)||blocked(w,rail,x,y,r);
}

// Grid navigation can straddle a closed door even if neither cell centre
// hits it. Test both ends of each segment as well as an actual intersection.
function crossed(w:GateState|undefined,g:Gate,ax:number,ay:number,bx:number,by:number,r:number){
 const pad=r+g.r;
 if(Math.max(ax,bx)<g.x-pad||Math.min(ax,bx)>g.ex+pad||
  Math.max(ay,by)<g.ey-pad||Math.min(ay,by)>g.y+pad||depotAccessReady(w,g.id))return false;
 if(hitCollider(g,ax,ay,r)||hitCollider(g,bx,by,r))return true;
 if(segmentIntersection([ax,ay],[bx,by],[g.x,g.y],[g.ex,g.ey]))return true;
 const sweep:Gate={shape:'segment',id:'sweep',x:ax,y:ay,ex:bx,ey:by,r};
 return hitCollider(sweep,g.x,g.y,g.r)||hitCollider(sweep,g.ex,g.ey,g.r);
}
export function depotGatesCrossed(w:GateState|undefined,ax:number,ay:number,bx:number,by:number,r:number){
 return crossed(w,main,ax,ay,bx,by,r)||crossed(w,rail,ax,ay,bx,by,r);
}

function approaches(g:Gate,p:Vec){
 if(p.x<g.x||p.x>g.ex)return false;
 const depth=g.y+(g.ey-g.y)*(p.x-g.x)/(g.ex-g.x)-p.y;
 return depth>=g.r&&depth<=126*yardUnit;
}
function occupied(g:Gate,w:World,peers:readonly CoopPeer[]){
 const near=(p:Vec)=>hitCollider(g,p.x,p.y,36);
 return near(w.player)||peers.some(p=>p.sceneId==='camp'&&near(p))||
  (w.patchQuest?.servoInstalled&&near(w.patchQuest.position))||
  w.enemies.some(e=>e.hp>0&&near(e))||w.animals.some(a=>a.hp>0&&near(a))||w.yardResidents?.some(r=>!r.responding&&r.disabledRound!==w.round&&near(r));
}
function stepGate(g:Gate,w:World,dt:number,peers:readonly CoopPeer[]){
 // The siding also accepts the shunter’s approach. Occupancy may
 // hold an already open gate, never open a closed one from the outside.
 const release=(g===rail&&terraceCycle(w).requestGate)||approaches(g,w.player)||peers.some(p=>p.sceneId==='camp'&&approaches(g,p));
 let motion=w.gateMotions?.[g.id];
 if(!motion){
  if(!release)return;
  motion=(w.gateMotions??={})[g.id]={amount:0,target:1};
 }
 if(release||depotAccessReady(w,g.id)&&occupied(g,w,peers)){
  motion.target=1;
  motion.clearFor=0;
 }else if(motion.target===1){
  motion.clearFor=(motion.clearFor??0)+dt;
  if(motion.clearFor>=.25)motion.target=0;
 }
 const delta=dt/.65;
 motion.amount=motion.target===1?Math.min(1,motion.amount+delta):Math.max(0,motion.amount-delta);
 if(!motion.amount&&!motion.target)delete w.gateMotions![g.id];
}
export function stepDepotGates(w:World,dt:number,peers:readonly CoopPeer[]){
 stepGate(main,w,dt,peers);
 stepGate(rail,w,dt,peers);
 stepTerrace(w,dt,peers,depotAccessReady(w,rail.id));
}
