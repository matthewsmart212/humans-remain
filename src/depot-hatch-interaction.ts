import {DEPOT_SHAFT_ENTRANCE,DEPOT_SHAFT_HATCH} from './depot-shaft';
import {depotEnabled} from './depot-layout';
import {depotAccessReady,openDepotAccess} from './depot-access';
import {withinActionReach,type World} from './survival-engine';
import type {PlayInteraction} from './play-interaction';

export function depotHatchInteractions(w:World):PlayInteraction[]{
 if(w.scene&&w.scene.id!=='depot-escape-shaft'||!w.scene&&!depotEnabled(w.layout))return[];
 const targets=w.scene?w.scene.portals.map(portal=>({
  id:portal.accessMotionId!,
  ...portal.area.reduce((p,[x,y])=>({x:p.x+x/portal.area.length,y:p.y+y/portal.area.length}),{x:0,y:0}),
 })):[{...DEPOT_SHAFT_ENTRANCE,id:'depot-hatch-outside'},{...DEPOT_SHAFT_HATCH,id:'depot-hatch-inside'}];
 return targets.filter(p=>p.id&&withinActionReach(w,p,95)&&!depotAccessReady(w,p.id)).map(p=>{
  const moving=w.gateMotions?.[p.id]?.target===1;
  return {key:p.id,label:moving?'Opening escape hatch':'Open escape hatch',shortLabel:moving?'OPENING':'OPEN',icon:'gate',disabled:moving,
   target:{...p,label:w.scene?'Ladder hatch':'Concealed escape hatch',detail:moving?'Wait for the lid to lift':w.scene?'Open, then climb up':'Open, then climb down',blocked:moving},
   perform:()=>withinActionReach(w,p,95)&&openDepotAccess(w,p.id)};
 });
}
