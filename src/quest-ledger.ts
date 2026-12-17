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
 if(!q.harness&&!q.cup)return ['spring','Fill Kit’s cup at the hot spring.'];
 if(!q.harness&&!q.answered)return ['bell','Thaw the school bell and ring once.'];
 if(!q.harness)return ['bench','Fit the harness at the bench below the bell.'];
 if(!q.cart)return ['cart','Check the school cart on the lower trail.'];
}

function school(w:World,q:WindPassProgress):Quest{
 const entries:JournalPage[]=[];
 const {cart,tent}=windRecords;
 if(q.cart)entries.push({id:'cart',plate:'cart',title:'The roll call',text:w.patchQuest?.relayLogRead?
  'The empty wagon fooled the Yard. Eighteen children escaped East Relay. Then Kit heard her father’s bell and ran back into the storm.':cart.text+' '+cart.annotation});
 if(q.pump)entries.push({id:'pump',plate:'pump',title:'The keeper’s log',
  text:q.tank?'“Hot water all the way to Lantern Fold. Told my Kit to listen for the wire singing. As long as we can hear each other, I can get her across.”':
  '“Braked the pump before the gale tore the sails off. The pipes froze before we got everyone across. My little girl’s still on that side.”'});
 if(q.tent)entries.push({id:'tent',plate:'tent',title:tent.title,text:tent.text+' '+tent.annotation});
 if(q.cup&&!q.answered)entries.push({id:'cup',title:'Chipped enamel',text:'K scratched into the red paint. The cup still holds water. A little of that heat should free the clapper.'});
 if(q.answered)entries.push({id:'answer',plate:'answer',title:'Across the white',text:'I rang once. Two clear notes came back. A light on the far ridge, a little yellow coat beside it. Then the wire began to sing.'});
 if(q.harness)entries.push({id:'bench',plate:'bench',title:'Rescue harness',text:'Inside the buckle, two sets of holes. One for a grown man. One punched by hand, just big enough for a child.\n\nCarry 32 kg. Sprinting costs 20% less stamina.'});
 const stop=nextStop(q),p=stop&&!w.scene&&w.layout&&windFixture(w.layout,stop[0]);
 let destination:Vec|undefined;
 if(p){
  const [x,y]=placementPoint(p,p.x,p.y+45*p.scale);
  if(Math.hypot(w.player.x-x,w.player.y-y)>WAYPOINT_ARRIVAL_RADIUS)destination={x,y};
 }
 return {id:'wind',title:storyTitle,complete:!stop,goal:stop?.[1]??'32 kg pack · Sprint cost −20%',entries,destination};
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
