import {patchChat} from './patch-chat';
import {DIRECTION_ANGLES,facing,lineClear,timeOf,worldBlocked,type Direction,type World} from './survival-engine';
import type {PatchQuestState} from './patch-quest';
import {patchRescueSite} from './patch-placement';
import {spawnCombatEnemyAt} from './studio-combat';

const bearings:Record<Direction,string>={
 up:'north','up-right':'northeast',right:'east','down-right':'southeast',
 down:'south','down-left':'southwest',left:'west','up-left':'northwest',
};
type Observation={line:string;until:number;warnedAt:number;enemyId?:number;need?:string;nextScan:number};
// The renderer interpolates the world and player. Both views share the same companion.
const observations=new WeakMap<PatchQuestState,Observation>();

export function patchSupportSpeech(w:World){
 const q=w.patchQuest,observation=q&&observations.get(q);
 if(q?.command==='follow'&&!w.stationPanel&&!w.scene&&observation&&!patchChat(w)&&timeOf(w)<observation.until)return observation.line;
}

/** A lone scout crosses the first return walk. Delay the encounter until
 * Patch has left his cot, can see the machine and has room to warn the player. */
function escortScout(w:World,q:PatchQuestState){
 if(q.suppliesDelivered||q.escortWarningGiven||!(q.driveLocated||q.depotCabinetScanned)||!w.combatTest)return;
 const shelter=patchRescueSite(w.layout);
 if(!shelter||Math.hypot(q.position.x-shelter.robot.x,q.position.y-shelter.robot.y)<440)return;
 const bearing=DIRECTION_ANGLES[w.player.direction];
 for(const turn of [-.6,.6,-1.25,1.25]){
  const angle=bearing+turn;
  const point={x:w.player.x+320*Math.cos(angle),y:w.player.y+320*Math.sin(angle)};
  if(worldBlocked(w,point.x,point.y,26)||!lineClear(q.position,point,w,-1,15)||
     w.enemies.some(e=>Math.hypot(e.x-point.x,e.y-point.y)<80))continue;
  return spawnCombatEnemyAt(w,'scrap-walker',point)??undefined;
 }
}
/** A nearby, following rescue unit keeps watch. It never marks unseen enemies. */
export function stepPatchAwareness(w:World){
 const q=w.patchQuest;
 if(!q?.recruited||q.command!=='follow'||w.scene||w.stationPanel||patchChat(w)||w.phase==='over'||w.player.downedUntil||w.player.hp<=0)return;
 const t=timeOf(w);
 let state=observations.get(q);
 if(!state){state={line:'',until:0,warnedAt:-Infinity,nextScan:t};observations.set(q,state)}
 if(t<state.nextScan)return;
 state.nextScan=t+.5;
 if(Math.hypot(w.player.x-q.position.x,w.player.y-q.position.y)>210||!lineClear(q.position,w.player,w))return;
 if(t-state.warnedAt<9)return;
 let nearest,range=380;
 for(const enemy of w.enemies){
  const distance=Math.hypot(enemy.x-q.position.x,enemy.y-q.position.y);
  if(enemy.hp>0&&distance<range&&lineClear(q.position,enemy,w)){nearest=enemy;range=distance}
 }
 nearest??=escortScout(w,q);
 let line;
 if(nearest){
  if(nearest.id===state.enemyId)return;
  state.enemyId=nearest.id;
  const direction=bearings[facing(nearest.x-w.player.x,nearest.y-w.player.y)];
  line='Machine to the '+direction+'.';
  if(!q.suppliesDelivered&&!q.escortWarningGiven){
   q.escortWarningGiven=true;w.repairCheckpoint=true;
   line='Hold up. Machine to the '+direction+'. We can give it room.';
   w.notice='P-04 · '+line;w.noticeUntil=t+4;
  }
 }else{
  state.enemyId=undefined;
  if(!q.suppliesDelivered)return;
  const need=w.player.hp<30?'You’re hurt. Stay close.':w.thirst<20?'Water first. I can wait.':w.hunger<20?'Time to eat. I’ll watch.':undefined;
  if(need===state.need)return;
  state.need=need;line=need;
 }
 if(line){state.line=line;state.until=t+3.8;state.warnedAt=t}
}
