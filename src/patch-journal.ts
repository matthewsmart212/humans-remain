import {relayLead,RELAY_CLUE,RELAY_LOG} from './east-relay';
import {windJournalEntries} from './wind-pass-quest';
import {yardkeeperDefeated} from './depot-raid-state';
import {patchDriveLead,patchDriveSite,patchReturnLead,usesHallDrive} from './patch-drive-site';
import type {World} from './survival-engine';

export const PATCH_QUEST_TITLE='A Light Left On';
export const RELAY_TITLE='The Last Carriage';
export function patchLeadTitle(w:World){
 return relayLead(w)?RELAY_TITLE:PATCH_QUEST_TITLE;
}
export type PatchStage='letter'|'diagnose'|'scanner'|'search'|'recover'|'repair'|'invite'|'escort'|'home';
type Entry={id:string;title:string;text:string};
export type PatchJournal={title:string;stage:PatchStage;objective:string;entries:readonly Entry[];complete:boolean;relay?:'inspect'|'claim'};

function patchStage(world:World):PatchStage{
 const q=world.patchQuest!;
 if(q.suppliesDelivered)return 'home';
 if(q.recruited)return 'escort';
 if(q.servoInstalled)return 'invite';
 if(q.servoClaimed)return 'repair';
 if(q.scannerLoaned)return q.depotCabinetScanned||q.driveLocated&&!usesHallDrive(world)?'recover':'search';
 if(q.diagnosed)return 'scanner';
 if(q.discovered)return 'diagnose';
 return 'letter';
}

export function patchJournalStage(world:World):PatchStage|undefined{
 const q=world.patchQuest;
 return q&&(q.noteRead||q.discovered||q.servoClaimed)?patchStage(world):undefined;
}

export function patchObjective(world:World):string{
 const q=world.patchQuest!;
 const relay=relayLead(world);
 if(relay==='inspect')return 'Stay outside Reclamation Yard. Follow the eastbound track and inspect the log by the relay door.';
 if(relay==='claim')return 'Open the chest by the campfire and take the railway torch. The code is 946.';
 if(q.relayRewardClaimed)return 'Railway torch recovered. Equip it from quick items.';
 const exit=patchReturnLead(world);
 if(exit)return exit.objective;
 if(q.scannerLoaned&&!q.servoClaimed){
  const lead=patchDriveLead(world);
  if(lead?.kind==='hatch')return 'Head northeast to Reclamation Yard. Scan the ground by its southwest wall for tracks leading to a hidden hatch.';
  if(lead?.kind==='ladder')return 'Follow the maintenance tunnel to the yard ladder. Climb both flights of stairs to Restoration Hall.';
  if(lead?.kind==='door')return 'Climb the stairs to Restoration Hall. A Brute guards the W-6 on the back workbench.';
  if(lead?.kind==='bench'){
   if(!yardkeeperDefeated(world))return world.player.equipped==='scanner'
    ? 'Switch from the scanner to a weapon. Dodge the Yardkeeper’s press, then strike while it recovers.'
    : 'Defeat the Yardkeeper. Dodge its press, then strike while it recovers.';
   if(q.depotCabinetScanned)return 'Take the W-6 from the back workbench.';
   return 'Equip the field scanner, turn it on and face the back workbench under the blue lights.';
  }
 }
 switch(patchStage(world)){
  case 'letter':return 'Cross Stillwater’s southern bridge. Follow the west bank south to the shelter with the flashing lamp.';
  case 'diagnose':return 'Talk to P-04 at the shelter and take his field scanner.';
  case 'scanner':return 'Borrow the field scanner from P-04 at his shelter.';
  case 'search':return 'Use the field scanner at the '+(patchDriveSite(world)?.label.toLowerCase()??'marked location')+' to find the W-6.';
  case 'recover':return 'Take the W-6 from the '+(patchDriveSite(world)?.label.toLowerCase()??'marked location')+'.';
  case 'repair':return q.discovered?'Bring the W-6 back to P-04 at the shelter. Talk to him, then hold REPAIR to fit it.':'Find P-04 at the lakeside rescue shelter. You have a drive that might fit.';
  case 'invite':return 'Speak to P-04 and invite him back to camp.';
  case 'escort':return 'Walk P-04 back to the chest where he left your tools.';
  case 'home':return q.nameIntroduced===false?'Talk to P-04 beside the camp chest.':'Patch is part of the camp.';
 }
}

/** Entries are evidence that this survivor actually uncovered. An older run
 * that already has the servo never acquires a transfer slip it did not read. */
export function patchJournal(world:World):PatchJournal|undefined{
 const q=world.patchQuest;
 if(!q||(!q.noteRead&&!q.discovered&&!q.servoClaimed))return;
 const entries:Entry[]=[];
 if(q.noteRead)entries.push({id:'note',title:'The folded letter',text:'I found tools and a letter in the camp chest. P-04 says his knee is failing. He’s gone to the old hoist on Stillwater’s west bank. Three amber flashes will tell me I’ve found him.'});
 if(q.discovered)entries.push({id:'shelter',title:'The light in the shelter',text:'I spoke to P-04 under the old hoist. His left knee has given out, and he needs help getting back on his feet.'});
 if(q.diagnosed)entries.push({id:'drive',title:'The W-6 drive',text:'The three-pin drive in P-04’s left knee slips under load. The old evacuation workshop stocked this model.'});
 if(q.scannerLoaned)entries.push({id:'scanner',title:'His field scanner',text:usesHallDrive(world)
  ? 'P-04 marked the old maintenance hatch. It leads under the yard wall. The Yardkeeper guards the spare drives in Restoration Hall. His scanner can pick out the W-6.'
  : 'P-04 lent me his scanner to identify the W-6 by its three-pin connector.'});
 // These earlier discoveries remain part of an existing survivor’s notebook.
 if(q.footprintsFound)entries.push({id:'prints',title:'Tracks on the west bank',text:'I found a deep right tread beside a scrape where P-04’s left knee dragged.'});
 if(q.dispatchRead)entries.push({id:'dispatch',title:'Last dispatch',text:'A transfer slip records a W-6 that once powered a rescue-sled winch at the cable works.'});
 if(q.haulerInspected)entries.push({id:'plate',title:'The hauler’s load plate',text:'The old load plate bears the same three-pin W-6 stamp as P-04’s knee.'});
 if(q.receiverBankInspected)entries.push({id:'receivers',title:'Three spliced receivers',text:'The old cuts are still visible under the clamps. Someone spliced all three rescue units back into the depot receiver line.'+(q.discovered?' P-04 cut his own lead. This is what was waiting for him.':'')});
 if(q.depotCabinetScanned)entries.push({id:'bay',title:'A match in the repair bay',text:'The scanner matched the three pins on a W-6 drive at the back workbench in Restoration Hall.'});
 if(world.depotRaid?.bayActive||yardkeeperDefeated(world))entries.push({id:'yardkeeper',title:'Yardkeeper interlock',text:yardkeeperDefeated(world)?'The Yardkeeper is down. The parts lock on the back workbench is open.':'The lock is wired to the Yardkeeper. I need to bring it down before I can take the drive.'});
 if(q.servoClaimed)entries.push({id:'recovered',title:'A drive to carry back',text:'I have the spare W-6. I’ll take it back to P-04 under the hoist and help him fit it.'});
 if(q.servoInstalled)entries.push({id:'repair',title:'Back on his feet',text:'The replacement held. He tested the bad leg once, then stood up on his own.'});
 if(q.recruited)entries.push({id:'invitation',title:'The way home',text:'P-04 knows where the tools came from. This is his first walk back with someone beside him.'});
 if(q.suppliesDelivered)entries.push({id:'home',title:'Shelter occupied',text:`${q.nameIntroduced===false?'He':'Patch'} set his parcel inside the same chest. He listened to my footsteps for a moment before he put the lid down. This time, someone brought the rescuer home.`});
 const relay=relayLead(world);
 if(relay||q.relayLogRead)entries.push({id:'relay',title:'A postscript from Patch',text:RELAY_CLUE});
 if(q.relayLogRead)entries.push({id:'log',title:RELAY_LOG.title,text:RELAY_LOG.text+' '+RELAY_LOG.annotation});
 if(q.relayRewardClaimed)entries.push({id:'torch',title:'The railway torch',text:'The combination worked. A brass tag on the handle reads “Stillwater School, last carriage.”'});
 // Keep the newest Patch instruction on the opening page during the rescue.
 // The register follows the railway log once the torch has been collected.
 const pass=world.progression?.windPass;
 if(pass)entries.splice(q.relayRewardClaimed?entries.length:-1,0,...windJournalEntries(pass));
 return {relay,title:relay||q.relayLogRead?RELAY_TITLE:PATCH_QUEST_TITLE,stage:patchStage(world),objective:patchObjective(world),entries,complete:q.suppliesDelivered&&q.nameIntroduced!==false};
}
