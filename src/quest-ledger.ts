import type {Vec,World} from './survival-engine';
import {patchJournal,PATCH_QUEST_TITLE,RELAY_TITLE} from './patch-journal';
import {fieldNoteDestination,fieldNoteTrackerCopy} from './patch-field-notes';
import {windFixture,type WindPassProgress,type WindSite} from './wind-pass-quest';
import {storyTitle,windRecords,type WindPage} from './wind-story-data';
import {currentWaypoint,placeWaypoint,WAYPOINT_ARRIVAL_RADIUS} from './waypoint';
import {placementPoint} from './world-layout';

export type JournalPage={id:string;title:string;text:string;plate?:WindPage};
export type Quest={
 id:'patch'|'relay'|'wind';
 title:string;
 complete:boolean;
 goal:string;
 entries:readonly JournalPage[];
 destination?:Vec;
};

function nextStop(q:WindPassProgress):[WindSite,string]|undefined{
 if(!q.pump)return ['pump','Release the wind pump’s brake.'];
 if(!q.tank)return ['tank','Open the red valve on the hilltop tank.'];
 if(!q.tent)return ['tent','Read the register at Lantern Fold.'];
 if(!q.harness)return ['bench','Find the harness beyond the spring.'];
 if(!q.cart)return ['cart','Check the school cart on the lower trail.'];
}

function school(w:World,q:WindPassProgress):Quest{
 const entries:JournalPage[]=[];
 const {cart,tent}=windRecords;
 if(q.cart)entries.push({id:'cart',plate:'cart',title:'The roll call',text:w.patchQuest?.relayLogRead?
  'The empty wagon fooled the Yard. The teacher counted eighteen children in the boats, but only seventeen here. Kit went for water.':cart.text+' '+cart.annotation});
 if(q.pump)entries.push({id:'pump',plate:'pump',title:'The keeper’s log',
  text:q.tank?'“Water for the next boat. Whoever gets the spring running can take my harness. I left it by the school bell.”':
  '“I set the brake for the storm. We laid this pipe by lantern light the night the school boats came in.”'});
 if(q.tent)entries.push({id:'tent',plate:'tent',title:tent.title,text:'Kit ran ahead to fill the cups. '+tent.text+' '+tent.annotation});
 if(q.harness)entries.push({id:'bench',plate:'bench',title:'Rescue harness',text:'Sprinting costs 20% less stamina, even with a full pack. The spring at Lantern Fold stays clean.'});
 const stop=nextStop(q),p=stop&&!w.scene&&w.layout&&windFixture(w.layout,stop[0]);
 let destination:Vec|undefined;
 if(p){
  const [x,y]=placementPoint(p,p.x,p.y+45*p.scale);
  if(Math.hypot(w.player.x-x,w.player.y-y)>WAYPOINT_ARRIVAL_RADIUS)destination={x,y};
 }
 return {id:'wind',title:storyTitle,complete:!stop,goal:stop?.[1]??'Clean water · Sprint cost −20%',entries,destination};
}

// Rebuild from the existing expedition flags on open. A rescued companion,
// the relay postscript and the school register never share an objective.
export function questLedger(w:World):Quest[]{
 const list:Quest[]=[];
 const journal=patchJournal(w);
 if(journal){
  const relayIds=new Set(['relay','log','torch']);
  const entries=journal.entries.filter(e=>!relayIds.has(e.id));
  const railway=journal.entries.filter(e=>relayIds.has(e.id));
  const lead=fieldNoteTrackerCopy(w);
  const step=lead?lead.action+' · '+lead.location:journal.objective;
  if(entries.length)list.push({id:'patch',title:PATCH_QUEST_TITLE,complete:journal.complete,entries,
   goal:journal.complete?'Patch is home.':step,
   destination:!journal.complete&&!journal.relay?fieldNoteDestination(w):undefined});
  if(railway.length)list.push({id:'relay',title:RELAY_TITLE,entries:railway,
   complete:!!w.patchQuest?.relayRewardClaimed,goal:journal.relay==='claim'?'Camp chest · Code 946':journal.relay?step:'Railway torch recovered.',
   destination:journal.relay?fieldNoteDestination(w):undefined});
 }
 const q=w.progression?.windPass;
 if(q&&(q.cart||q.tent||q.pump))list.push(school(w,q));
 return list.sort((a,b)=>Number(a.complete)-Number(b.complete));
}

export function questMarked(w:World,quest:Quest){
 const pin=currentWaypoint(w),target=quest.destination;
 return !!(pin&&target&&pin.x===target.x&&pin.y===target.y);
}
export function markQuest(w:World,quest:Quest){
 const point=quest.destination;
 return !!point&&placeWaypoint(w,point);
}
