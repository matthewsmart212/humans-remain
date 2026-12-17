import type {WindCaption} from './wind-trail';
import {closingRoll,windRecords as notes} from './wind-story-data';
import {answerAge,LINE_SECONDS,ringWindBell} from './wind-bell';
import {turnWindMechanism} from './wind-moment';
import {startFieldWork} from './field-work';
import type {PlayInteraction} from './play-interaction';
import {drinkWater,timeOf,withinActionReach,type Vec,type World} from './survival-engine';
import {placementPoint,type WorldLayout} from './world-layout';

// Personal expedition progress. No moving barriers or changes to shared geometry.
export type WindPassProgress={cart?:true;tent?:true;pump?:true;tank?:true;cup?:true;answered?:true;harness?:true};
export function validWindPass(value:unknown){
 if(value===undefined)return true;
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const q=value as WindPassProgress;
 return Object.entries(q).every(([key,v])=>['cart','tent','pump','tank','cup','answered','harness'].includes(key)&&v===true)
  &&(!q.tank||!!q.pump)&&(!q.harness||!!q.tank)
  &&(!q.cup||!!q.tank)&&(!q.answered||!!q.cup||!!q.harness);
}

const sites=['cart','pump','tank','tent','spring','bench','bell'] as const;
export type WindSite=typeof sites[number];
type Site=WindSite;
const index=new WeakMap<WorldLayout,Map<Site,number>>();
function slots(layout:WorldLayout){
 let saved=index.get(layout);
 if(!saved){
  saved=new Map();
  for(const [i,p] of layout.items.entries()){
   if(p.id.startsWith('wind-')&&p.assetId===p.id){
    const site=sites.find(k=>p.id==='wind-'+k);
    if(site)saved.set(site,i);
   }
  }
  index.set(layout,saved);
 }
 return saved;
}

// Calculate the use face from the actual placement, including moved editor props.
function near(w:World,site:Site):Vec|undefined{
 const layout=w.layout;
 if(!w.progression||w.scene||!layout?.windPassVersion)return;
 const p=windFixture(layout,site);
 if(!p)return;
 if(!p.flipY&&(Math.abs(w.player.x-p.x)>90+45*p.scale||Math.abs(w.player.y-p.y)>90+45*p.scale))return;
 const [x,y]=placementPoint(p,p.x,p.y+45*p.scale);
 if(withinActionReach(w,{x,y},90))return {x,y};
}

export function windFixture(layout:WorldLayout,site:Site){
 const i=slots(layout).get(site);
 if(i===undefined)return;
 const p=layout.items[i];
 if(p?.id==='wind-'+site&&p.assetId===p.id)return p;
}
// Distances and compass directions follow the same placements as collision
// and interaction, including player-edited sites and upgraded saves.
export function nearbyWindSite(w:World,radius:number){
 if(w.scene||!w.layout?.windPassVersion)return;
 let nearest:Site|undefined,best=radius*radius;
 for(const site of sites){
  const p=windFixture(w.layout,site);
  if(!p)continue;
  const d=(w.player.x-p.x)**2+(w.player.y-p.y)**2;
  if(d<=best){nearest=site;best=d}
 }
 return nearest;
}

const bearings=['east','southeast','south','southwest','west','northwest','north','northeast'];
function toward(w:World,site:Site,name:string){
 const p=windFixture(w.layout!,site);
 if(!p)return name+' missing';
 const angle=Math.atan2(p.y-w.player.y,p.x-w.player.x);
 return name+' to the '+bearings[(Math.round(4*angle/Math.PI)+8)%8];
}

// The last result is per live expedition, never part of a save. Multiple
// observers can read it without consuming or replaying each other's events.
const feedback=new WeakMap<World,{at:number;caption:WindCaption}>();
export const windFeedback=(w:World)=>feedback.get(w);
function report(w:World,text:string,kind:WindCaption['kind']='result'){
 feedback.set(w,{at:w.tick,caption:{kind,text}});
 return true;
}

// Only the first opened register can introduce the quest. Starting at the
// pump already unlocked the journal, and reopening a page is a reread.
const firstReads=new WeakSet<World>();
export function isWindQuestStart(w:World):boolean{
 return firstReads.has(w)&&!!windPassNote(w);
}

export function windPassNote(w:World){
 if(w.stationPanel!=='patch-evidence')return;
 const q=w.progression?.windPass;
 if(q?.cart&&near(w,'cart'))return q.tent&&q.answered&&q.harness?closingRoll:notes.cart;
 if(q?.tent&&near(w,'tent'))return notes.tent;
}

const water='Clean water at Lantern Fold';
const fitted='+8 kg carry  ·  −20% sprint cost';

function prompt(w:World,site:Site){
 const q=w.progression?.windPass;
 switch(site){
  case 'bell':
   if(!q?.cup&&!q?.harness)return {title:'Frozen bell',verb:'CHECK',hint:'Needs hot water · '+toward(w,'spring','Spring')};
   return {title:'School bell',verb:'RING',hint:q.answered?'Ring again':'Thaw the bell · Ring once'};
  case 'cart':case 'tent':
   return {title:notes[site].provenance,verb:'READ',hint:notes[site].title};
  case 'pump':
   return {title:'Wind pump',verb:q?.pump?'CHECK':'RELEASE',hint:!q?.pump?'Release the brake':q.tank?water:'Pump running · '+toward(w,'tank','Valve')};
  case 'tank':
   return {title:'Header tank',verb:q?.pump&&!q.tank?'OPEN':'CHECK',hint:q?.tank?water:q?.pump?'Turn the red valve':'Tank empty · '+toward(w,'pump','Pump')};
  case 'spring':
   if(!q?.tank)return {title:'Dry spring',verb:'CHECK',hint:'Spring dry · '+(q?.pump?toward(w,'tank','Valve'):toward(w,'pump','Pump'))};
   if(!q.cup&&!q.harness)return {title:'Kit’s red cup',verb:'FILL',hint:'Hot water for the bell'};
   return {title:'Lantern spring',verb:'DRINK',hint:w.thirst>99?'Fully hydrated':timeOf(w)<w.drinkReady?'Drink again shortly':'Restore water'};
  case 'bench':
   if(q?.harness)return {title:'Rescue harness',verb:'CHECK',hint:fitted};
   if(q?.answered&&answerAge(w)>=LINE_SECONDS)return {title:'Rescue harness',verb:'FIT',hint:'Buckle in · +8 kg carry'};
   return {title:'Rescue line',verb:'CHECK',hint:q?.answered?'The harness is coming down':q?.cup?
    toward(w,'bell','Ring the bell'):!q?.tank?(q?.pump?toward(w,'tank','Valve'):toward(w,'pump','Pump')):toward(w,'spring','Fill a cup')};
 }
}

function use(w:World,site:Site,verb:string){
 const run=w.progression;
 if(!run||w.phase==='over'||w.player.hp<=0||w.player.downedUntil||w.bruteGrab||w.stationPanel||!near(w,site))return false;
 const current=prompt(w,site);
 if(current.verb!==verb)return false;
 if(verb==='CHECK')return report(w,current.hint);
 if(verb==='DRINK')return !!run.windPass?.tank&&w.thirst<=99&&drinkWater(w);
 const q=run.windPass??={};
 if(site==='bell'){
  if(!ringWindBell(w,!q.answered))return false;
  if(!q.answered){q.answered=true;w.repairCheckpoint=true}
  turnWindMechanism(w,site,windFixture(w.layout!,site)!);
  return true;
 }
 if(site==='cart'||site==='tent'){
  if(!q.cart&&!q.tent&&!q.pump)firstReads.add(w);
  else firstReads.delete(w);
  if(!q[site]){q[site]=true;w.repairCheckpoint=true}
  w.stationPanel='patch-evidence';
  return true;
 }
 w.repairCheckpoint=true;
 startFieldWork(w,'gather');
 if(site==='pump'||site==='tank')turnWindMechanism(w,site,windFixture(w.layout!,site)!);
 if(site==='pump'){
  q.pump=true;
  return report(w,prompt(w,site).hint);
 }
 if(site==='tank'){
  q.tank=true;
  return report(w,water,'reward');
 }
 if(site==='spring'){
  q.cup=true;
  return report(w,'Cup filled · '+toward(w,'bell','Bell'));
 }
 q.harness=true;
 w.player.stamina=100;
 if(w.survival)w.survival.exhausted=false;
 turnWindMechanism(w,'bench',windFixture(w.layout!,site)!);
 return report(w,fitted,'gear');
}

export function windPassInteraction(w:World):PlayInteraction|undefined{
 if(!w.layout?.windPassVersion||!w.progression||w.scene)return;
 for(const site of sites){
  const point=near(w,site);
  if(!point)continue;
  const {title,verb,hint}=prompt(w,site);
  const disabled=verb==='DRINK'&&(w.thirst>99||timeOf(w)<w.drinkReady);
  const id='wind-'+site;
  return {key:id+':'+verb,label:title+' · '+hint,shortLabel:verb,disabled,
   icon:site==='spring'?'water':site==='pump'||site==='tank'?'gate':'collect',
   target:{...point,id,label:title,detail:hint,blocked:disabled},
   perform:()=>!disabled&&use(w,site,verb)};
 }
}
