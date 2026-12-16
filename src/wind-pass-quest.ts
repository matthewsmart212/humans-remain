import {startFieldWork} from './field-work';
import type {PlayInteraction} from './play-interaction';
import {drinkWater,timeOf,withinActionReach,type Vec,type World} from './survival-engine';
import {placementPoint,type WorldLayout} from './world-layout';

// Personal expedition progress. No moving barriers or changes to shared geometry.
export type WindPassProgress={cart?:true;tent?:true;pump?:true;tank?:true;harness?:true};
export function validWindPass(value:unknown){
 if(value===undefined)return true;
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const q=value as WindPassProgress;
 return Object.entries(q).every(([key,v])=>['cart','tent','pump','tank','harness'].includes(key)&&v===true)
  &&(!q.tank||!!q.pump)&&(!q.harness||!!q.tank);
}

const sites=['cart','pump','tank','tent','spring','bench'] as const;
type Site=typeof sites[number];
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
 const i=slots(layout).get(site);
 if(i===undefined)return;
 const p=layout.items[i];
 if(p?.id!=='wind-'+site||p.assetId!==p.id)return;
 if(!p.flipY&&(Math.abs(w.player.x-p.x)>90+45*p.scale||Math.abs(w.player.y-p.y)>90+45*p.scale))return;
 const [x,y]=placementPoint(p,p.x,p.y+45*p.scale);
 if(withinActionReach(w,{x,y},90))return {x,y};
}

const notes={
 cart:{
  wind:'cart',title:'One short',provenance:'Stillwater School · Roll call',art:'/survival/wind-pass-v1/cart.webp',
  text:'East Relay says our train arrived. We crossed the lake in fishing boats. Seventeen children at the cart. There should be eighteen.',
  annotationLabel:'On the back',annotation:'North to the red blades, then southeast to the tent at Lantern Fold.',
 },
 tent:{
  wind:'tent',title:'Eighteen cups',provenance:'Lantern Fold · Night register',art:'/survival/wind-pass-v1/tent.webp',
  text:'Kit ran ahead with the cups. We filled them in a row on the bench. I counted twice before I let anyone drink.',
  annotationLabel:'For the next crossing',annotation:'Release the pump brake northwest of here. Open the tank valve. Rinse the spare harness at the bench. It’s yours.',
 },
} as const;
export function windPassNote(w:World){
 if(w.stationPanel!=='patch-evidence')return;
 const q=w.progression?.windPass;
 if(q?.cart&&near(w,'cart'))return notes.cart;
 if(q?.tent&&near(w,'tent'))return notes.tent;
}

// The journal keeps the original register entries, even if an editor moves
// or removes the cart later. Machine progress never reveals an unread page.
export const windJournalArt:Readonly<Record<string,string>>={
 'wind-cart':notes.cart.art,'wind-tent':notes.tent.art,
 'wind-tank':'/survival/wind-pass-v1/tank.webp','wind-bench':'/survival/wind-pass-v1/bench.webp',
};
export function windJournalEntries(q:WindPassProgress){
 const pages=[];
 for(const note of [notes.cart,notes.tent]){
  if(q[note.wind])pages.push({id:'wind-'+note.wind,title:note.title,text:note.text+' '+note.annotation});
 }
 if(q.pump)pages.push({id:'wind-tank',title:'Wind Pass',text:q.tank?
  'The tank is feeding Lantern Fold again. I can drink at the stone spring southeast of the pump. The harness bench is just south of the water.':
  'The blades are turning. I still need to open the red valve on the tank east of the pump.'});
 if(q.harness)pages.push({id:'wind-bench',title:'Rescue harness',
  text:'A rinse at the spring freed the buckle. The straps take the weight off my shoulders. Sprinting now costs 20% less stamina.'});
 return pages;
}

function prompt(w:World,site:Site){
 const q=w.progression?.windPass;
 const lead=q?.pump?'Open the red valve on the tank east of the pump.':'Release the brake under the red blades.';
 const folded=q?.harness?'The spring at Lantern Fold runs clear.':'Find the harness on the bench southeast at Lantern Fold.';
 switch(site){
  case 'cart':case 'tent':
   return {title:notes[site].provenance,verb:'READ',hint:notes[site].title};
  case 'pump':
   return {title:'Wind pump',verb:q?.pump?'CHECK':'RELEASE',hint:q?.pump?(q.tank?folded:lead):'Release the brake'};
  case 'tank':
   return {title:'Header tank',verb:q?.pump&&!q.tank?'OPEN':'CHECK',hint:q?.tank?folded:q?.pump?'Turn the red valve':lead};
  case 'spring':
   if(!q?.tank)return {title:'Stagnant spring',verb:'CHECK',hint:q?.pump?'Open the red tank valve northwest of here.':'Find the red blades northwest. Release the pump brake.'};
   return {title:'Lantern spring',verb:'DRINK',hint:w.thirst>99?'Fully hydrated':timeOf(w)<w.drinkReady?'Drink again shortly':'Restore water'};
  case 'bench':
   return {title:'Rescue harness',verb:q?.tank&&!q.harness?'FIT':'CHECK',hint:q?.harness?'Fitted · 20% less stamina to sprint':q?.tank?'Rinse and fit the harness':'Buckle jammed. Restore clean water northwest. '+lead};
 }
}

function use(w:World,site:Site,verb:string){
 const run=w.progression;
 if(!run||w.phase==='over'||w.player.hp<=0||w.player.downedUntil||w.bruteGrab||w.stationPanel||!near(w,site))return false;
 const current=prompt(w,site);
 if(current.verb!==verb)return false;
 const notice=(message:string)=>{w.notice=message;w.noticeUntil=timeOf(w)+6;return true};
 if(verb==='CHECK')return notice(current.hint);
 if(site==='spring')return !!run.windPass?.tank&&w.thirst<=99&&drinkWater(w);
 const q=run.windPass??={};
 if(site==='cart'||site==='tent'){
  if(!q[site]){q[site]=true;w.repairCheckpoint=true}
  w.stationPanel='patch-evidence';
  return true;
 }
 w.repairCheckpoint=true;
 startFieldWork(w,'gather');
 if(site==='pump'){
  q.pump=true;
  return notice('Pump running · Open the red valve on the tank to the east.');
 }
 if(site==='tank'){
  q.tank=true;
  return notice('Clean water · Head southeast to Lantern Fold. Check the bench by the spring.');
 }
 q.harness=true;
 return notice('Rescue harness fitted · Sprinting now costs 20% less stamina.');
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
