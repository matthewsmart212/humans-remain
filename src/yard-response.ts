import {spawnCombatEnemyAt} from './studio-combat';
import {resumeYardShift} from './yard-residents';
import {worldBlocked,type World} from './survival-engine';

// A shift owns one body. Transfer it to the usual combat simulation for
// the alarm, then return survivors to their unfinished routes in place.
export function stepYardResponse(w:World,alert:boolean){
  if(w.scene||!w.combatTest)return;
  for(const r of w.yardResidents??[]){
    if(r.kind==='iron-brute'||(!alert&&!r.responding))continue;
    const enemy=w.enemies.find(e=>e.yardPatrol===r.id);
    if(r.responding&&(!enemy||enemy.hp<=0)){
      // Combat cleanup has already awarded the kill. No replacements until dawn.
      delete r.responding;delete r.health;r.disabledRound=w.round;
      continue;
    }
    if(r.disabledRound===w.round)continue;
    if(alert){
      if(enemy){r.responding=true;continue}
      const e=spawnCombatEnemyAt(w,r.kind,{x:r.x,y:r.y},0,undefined,r.id);
      if(!e)continue;
      e.walkDistance=r.walkDistance;
      delete e.spawnedAt; // Already visible on shift, skip the spawn fade.
      if(r.health!==undefined)e.hp=r.health;
      r.responding=true;
    }else if(enemy){
      w.enemies.splice(w.enemies.indexOf(enemy),1);
      const navigation=w.outdoorReady?{...w,outdoorReady:undefined}:w;
      if(!worldBlocked(navigation,enemy.x,enemy.y,r.kind==='skitter'?15:22)){
        r.x=enemy.x;r.y=enemy.y;
      }
      r.walkDistance=enemy.walkDistance??0;r.health=enemy.hp;
      r.direction=enemy.motion?.direction??r.direction;
      resumeYardShift(r);
    }
  }
}
