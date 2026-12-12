import {depotHatches,HATCH_REACH,SHAFT_ID} from './depot-hatches';
import {depotEnabled} from './depot-layout';
import {openDepotAccess} from './depot-access';
import {withinActionReach,type World} from './survival-engine';
import type {PlayInteraction} from './play-interaction';

export function depotHatchInteractions(w:World):PlayInteraction[]{
 if(w.scene?w.scene.id!==SHAFT_ID:!depotEnabled(w.layout))return[];
 const actions:PlayInteraction[]=[];
 for(const hatch of depotHatches){
  const p=w.scene?hatch.below:hatch.surface;
  if(!withinActionReach(w,p,HATCH_REACH))continue;
  const opening=w.gateMotions?.[hatch.id]?.target===1;
  const climb=w.scene?'Climb up':'Climb down';
  actions.push({key:hatch.id,label:opening?'Opening maintenance hatch':climb+' through maintenance hatch',
   shortLabel:opening?'OPENING':'CLIMB',icon:'gate',disabled:opening,
   target:{...p,id:hatch.id,label:w.scene?(hatch.spawn==='inside'?'Yard ladder':'West stairs'):'Maintenance hatch',
    detail:opening?'Lifting the lid…':climb,blocked:opening},
   perform:()=>!opening&&withinActionReach(w,p,HATCH_REACH)&&openDepotAccess(w,hatch.id)});
 }
 return actions;
}
