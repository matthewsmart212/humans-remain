import {BRUTE} from './brute-model';
import {SHAFT_ID} from './depot-hatches';
import {yardkeeperDefeated} from './depot-raid-state';
import {hallGuardPost,RESTORATION_HALL_ID} from './robot-yard-rooms';
import {spawnCombatEnemyAt} from './studio-combat';
import {distance,timeOf,worldBlocked,type World} from './survival-engine';

/** The room owns the Brute. Only quest progress and its lock travel back to
 * the outdoor run. Reattach references split apart by save serialisation. */
export function linkPatchYard(camp:World,room:World){
 if(room.scene?.id!==RESTORATION_HALL_ID&&room.scene?.id!==SHAFT_ID)return;
 room.patchQuest=camp.patchQuest;
 if(room.scene.id!==RESTORATION_HALL_ID)return;
 if(camp.patchQuest?.scannerLoaned&&!camp.patchQuest.servoClaimed){
  camp.depotRaid??=room.depotRaid??{bayActive:false,defeated:[]};
 }
 room.depotRaid=camp.depotRaid;
 if(camp.patchQuest?.servoClaimed&&room.yardResidents?.length===0)delete room.yardResidents;
}

/** Called at the end of the fade and on restore. No wandering guards in the
 * yard, no new encounter on the way home, no surprise blow at the threshold. */
export function prepareHallGuardian(w:World){
 if(w.scene?.id!==RESTORATION_HALL_ID||!w.combatTest||!w.progression||!w.patchQuest?.scannerLoaned||
    w.patchQuest.servoClaimed||w.phase==='over')return;
 // The machinist clears the bench for the encounter and the pickup.
 w.yardResidents=[];
 if(yardkeeperDefeated(w))return;
 const raid=w.depotRaid??={bayActive:false,defeated:[]};
 const existing=w.enemies.find(e=>e.depot==='yardkeeper');
 const guard=existing??spawnCombatEnemyAt(w,'iron-brute',hallGuardPost,0,'yardkeeper');
 if(!guard)return;
 if(!existing){
  guard.maxHp=260;
  guard.hp=Math.min(guard.maxHp,raid.health?.yardkeeper??guard.maxHp);
  guard.motion!.healthFrom=guard.hp;
 }
 // A retreat can leave it sitting over the return spawn. Keep its damage,
 // but let the player step onto the floor and reach the exit again.
 if(distance(guard,w.player)<165||worldBlocked(w,guard.x,guard.y,BRUTE.body)){
  const x=hallGuardPost.x+(w.player.x<hallGuardPost.x?238:-238);
  const landing=distance(w.player,hallGuardPost)<165?{x,y:hallGuardPost.y}:hallGuardPost;
  Object.assign(guard,landing);
 }
 guard.attackAt=timeOf(w)+1.35;
 guard.depotAlert=true;
 guard.moving=false;
}
