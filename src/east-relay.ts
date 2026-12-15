import {yardPoint} from './depot-space';
import {MAX_LAYOUT_ITEMS} from './layout-limits';
import {usesPaintedHomeTerrain} from './terrain-art';
import {campContains} from './world-bounds';
import type {CampLight,LightViewport} from './lighting-model';
import {layoutBlocked,placementBounds,placementArtPoint,type Placement,type WorldLayout} from './world-layout';

export const EAST_RELAY_ID='east-line-relay';
const asset='railworks-signal-house';
export const EAST_RELAY_ART='/survival/reclamation-depot-v5/signal-house.webp';

// On the north shoulder of the outbound curve, clear of the wagon and receiver.
// The editor owns the placement after this one-time addition, including deletion.
export function placeEastRelay(layout:WorldLayout):WorldLayout{
 if(layout.eastRelayVersion!==undefined||layout.railworksVersion!==5||!layout.yardLocationVersion||
    !usesPaintedHomeTerrain(layout.terrainImage)||layout.items.length>=MAX_LAYOUT_ITEMS)return layout;
 if(layout.items.some(p=>p.id===EAST_RELAY_ID))return {...layout,eastRelayVersion:1};
 const verge:Placement[]=([
  [1530,1032,.81,'art_foliage_ochre_meadow_grass'],
  [1549,1042,.72,'art_foliage_fern'],
  [1559,1045,.55,'art_foliage_world_dusky_heather'],
  [1709,1031,.62,'art_foliage_fern'],
  [1720,1036,.77,'art_foliage_ochre_meadow_grass'],
 ] as const).map(([u,v,scale,assetId],i)=>({id:EAST_RELAY_ID+'-verge-'+i,assetId,
  ...yardPoint(u,v),scale,solid:false,role:'prop',roof:'auto'}));
 if(layout.items.length+verge.length+1>MAX_LAYOUT_ITEMS)return layout;
 const p:Placement={id:EAST_RELAY_ID,assetId:asset,...yardPoint(1620,1038),scale:.84,
  solid:true,role:'prop',roof:'auto',allowTransparency:true};
 // Leave a custom build or spawn alone. Check foundations and the front step.
 for(let dx=-250;dx<=250;dx+=50)for(const dy of [-60,-20,20,60]){
  const x=p.x+dx,y=p.y+dy;
  if(!campContains(layout,x,y,32)||layoutBlocked(layout,x,y,32)||
     Math.hypot(x-layout.spawn.x,y-layout.spawn.y)<52)return layout;
 }
 return {...layout,eastRelayVersion:1,items:[...layout.items,p,...verge]};
}

const slots=new WeakMap<WorldLayout,number>();
function relayPlacement(layout?:WorldLayout){
 if(!layout?.eastRelayVersion)return;
 let index=slots.get(layout);
 if(index===undefined||index>=0&&layout.items[index]?.id!==EAST_RELAY_ID){
  index=layout.items.findIndex(p=>p.id===EAST_RELAY_ID);
  slots.set(layout,index);
 }
 const p=layout.items[index];
 if(p?.assetId===asset)return p;
}
export function eastRelaySite(layout?:WorldLayout){
 const p=relayPlacement(layout);
 if(p)return placementArtPoint(p,.45,1.055);
}

// Register the lamps on the painting. Cull this distant group before building
// the night mask so the fire at camp retains its full texture resolution.
export function relayLights(layout:WorldLayout,view:LightViewport):CampLight[]{
 const p=relayPlacement(layout);
 if(!p)return [];
 const width=placementBounds(p).width,r=width*1.45;
 if(p.x+r<view.x||p.y+r<view.y||p.x-r>view.x+view.width||p.y-r>view.y+view.height)return [];
 return [[.28,.56,.34,.87],[.55,.56,.32,.86],[.43,.82,.41,.84],[.86,.55,.25,.72]]
  .map(([u,v,r,strength])=>({...placementArtPoint(p,u,v),radius:r*width,strength}));
}

export const RELAY_CLUE='The torch case in our camp chest has a railway lock. The code is in the log at East Relay. Follow the tracks outside the Yard’s east gate to the lit house on the north side.';
export const RELAY_LOG={
 title:'The empty wagon',provenance:'East Relay · Final entry',art:EAST_RELAY_ART,
 text:'I put the school train’s call sign on an empty wagon. The Yard counted it back in. By then the children were across the lake. I left the relay on repeat.',
 annotationLabel:'Inside the cover',annotation:'Torch case 946. Left it in the chest at camp.',
} as const;

/** The clue and reward both use the existing companion journal. The log
 * remains redeemable if a future world no longer contains the signal house. */
export function relayLead(w:import('./survival-engine').World){
 const q=w.patchQuest;
 if(!w.progression||w.scene||!q?.suppliesDelivered||q.nameIntroduced===false||q.relayRewardClaimed)return;
 if(q.relayLogRead)return 'claim';
 if(eastRelaySite(w.layout))return 'inspect';
}
