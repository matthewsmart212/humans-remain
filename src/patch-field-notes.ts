import {PATCH_PORTRAIT} from './patch-art';
import {patchMapLead} from './patch-map';
import {placeWaypoint,WAYPOINT_ARRIVAL_RADIUS} from './waypoint';
import {patchRepairOffered} from './patch-quest';
import {withinActionReach,type World} from './survival-engine';
import {patchJournalStage,type PatchJournal} from './patch-journal';

export const FIELD_NOTE_ART={
 note:'/survival/patch-v4/station-sketch.webp',shelter:'/survival/patch-v5/shelter.webp',
 drive:'/survival/patch-v5/drive-rubbing.webp',dispatch:'/survival/patch-v5/dispatch-slip.webp',
 hauler:'/survival/patch-v5/hauler.webp',portrait:PATCH_PORTRAIT,
} as const;
export function fieldNoteArt(id:string){
 switch(id){
  case 'note':return FIELD_NOTE_ART.note;
  case 'dispatch':return FIELD_NOTE_ART.dispatch;
  case 'drive':return FIELD_NOTE_ART.drive;
  case 'plate':return FIELD_NOTE_ART.hauler;
  case 'bay':case 'recovered':return FIELD_NOTE_ART.drive;
  case 'yardkeeper':return '/survival/iron-brute-v1/thumbnail.webp';
  case 'receivers':case 'repair':case 'invitation':case 'home':return FIELD_NOTE_ART.portrait;
  default:return FIELD_NOTE_ART.shelter;
 }
}

const trackerCopy={
 letter:{action:'Find the flashing lamp',location:'Stillwater · west bank'},
 diagnose:{action:'Take the scanner',location:'Talk to P-04'},
 scanner:{action:'Take the scanner',location:'Talk to P-04'},
 depot:{action:'Scan the W-6 cabinet',location:'Northeast depot workshop'},
 bay:{action:'Power the repair bay',location:'Workshop switch'},
 yardkeeper:{action:'Disable the Yardkeeper',location:'Repair bay'},
 cabinet:{action:'Take the W-6',location:'Workshop cabinet'},
 repair:{action:'Bring back the W-6',location:'P-04’s shelter'},
 invite:{action:'Invite P-04 home',location:'Rescue shelter'},
 escort:{action:'Bring P-04 home',location:'Camp chest'},
} as const;

export function fieldNoteTrackerCopy(w:World){
 const stage=patchJournalStage(w);
 if(stage==='home'&&w.patchQuest?.nameIntroduced===false)return {action:'Speak with P-04',location:'Camp chest'};
 if(stage==='home')return {action:'Quest complete',location:'Camp'};
 if(!stage)return;
 if(stage==='repair'&&w.patchQuest&&withinActionReach(w,w.patchQuest.position,80)){
  return patchRepairOffered(w)||w.patchRepair?{action:'Hold REPAIR',location:'Fit the W-6'}:{action:'Talk to P-04',location:'Give him the W-6'};
 }
 return trackerCopy[stage];
}

/** The stable summary also tells the HUD when its two-line tracker needs updating. */
export function fieldNoteTracker(w:World):string|undefined{
 const copy=fieldNoteTrackerCopy(w);
 return copy&&`${copy.action} · ${copy.location}`;
}

/** The compass is useful on the journey. It clears itself upon reaching the site. */
export function fieldNoteDestination(w:World){
 const lead=patchMapLead(w);
 if(!lead||Math.hypot(lead.x-w.player.x,lead.y-w.player.y)<=WAYPOINT_ARRIVAL_RADIUS)return;
 return lead;
}
export function markFieldNote(w:World){
 const lead=fieldNoteDestination(w);
 return !!lead&&placeWaypoint(w,lead);
}
export function fieldNotePage(journal:PatchJournal,selected:string|undefined){
 const entries=journal.entries;
 const found=selected===undefined?-1:entries.findIndex(entry=>entry.id===selected);
 const index=found<0?entries.length-1:found;
 return {entry:entries[index],index,older:entries[index-1]?.id,newer:entries[index+1]?.id};
}
