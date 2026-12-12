import {depotPoint} from './depot-space';
import {YARD_GROUND_BOUNDS as bounds} from './world-ground';
import {yardShellContains} from './yard-shell-collision';
import {trailDistance,yardAsh,yardTrail} from './yard-approach';
import type {Placement} from './world-layout';
import {MAX_LAYOUT_ITEMS} from './layout-limits';

// One deterministic, editable planting pass. Place clumps and leave glades
// between them, with a clear sightline at both bends of the worn track.
const living=['oak_leaning','pine_bent','rowan_forked','birch_branching','pine_branching'];
const dying=['deadwood_bent','pine','deadwood_forked','pine_branching','deadwood'];
const scrub=['golden_tussock','copper_bracken','hazel_scrub','russet_bilberry','blue_sword_fern'];
const heath=['silver_sage','dusky_heather','meadow_fescue','juniper_cushion','moss_cushions'];
const rocks=['slanted_schist_slab','dark_basalt_blocks','lichen_twin_stones','blue_grey_split_crag','weathered_standing_stone'];

export function plantYardApproach(items:Placement[]){
 const ids=new Set(items.map(p=>p.id));
 const fringe=depotPoint(bounds.x-500,bounds.y+bounds.height+500);
 const near=items.filter(p=>p.x>fringe.x&&p.y<fringe.y);
 function place(id:string,kind:'tree'|'rock'|'plant',x:number,y:number,n:number,scale:number){
  if(x<bounds.x+145||y<bounds.y+130||x>bounds.x+bounds.width-150||y>bounds.y+bounds.height-130)return;
  if(kind==='tree'&&y-bounds.y<530*scale)return;
  const solid=kind!=='plant',p=depotPoint(x,y);
  if(trailDistance(x,y)<(solid?265:123)||yardShellContains(p.x,p.y,solid?230:100))return;
  if(near.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<(solid&&q.solid?245:solid?137:73)))return;
  const ash=yardAsh(x,y);
  const species=kind==='tree'?(n<ash*.89?dying:living):kind==='rock'?rocks:(n<ash?heath:scrub);
  const art=species[Math.floor(n*47)%species.length];
  const assetId=(kind==='tree'?'art_tree_':kind==='rock'?'art_rock_':'art_foliage_world_')+art;
  id='yard-approach-'+id;
  if(ids.has(id)||items.length>=MAX_LAYOUT_ITEMS)return;
  const prop:Placement={id,assetId,...p,scale,solid,role:'prop',roof:'auto',flipX:n<.5};
  near.push(prop);items.push(prop);
 }
 let seed=43871;
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<140;i++){
  const x=bounds.x+rand()*bounds.width,y=bounds.y+rand()*bounds.height;
  place(i+'-a',rand()<.78?'tree':'rock',x,y,rand(),.84+rand()*.52);
  place(i+'-b',rand()<.53?'tree':'rock',x+rand()*620-310,y+rand()*520-260,rand(),.7+rand()*.39);
  for(let j=0;j<2;j++)place(i+'-tuft-'+j,'plant',x+rand()*520-260,y+rand()*390-195,rand(),.74+rand()*.57);
 }
 // Pairs of trees and low scrub mark the route from the old map to the gate.
 for(let i=1;i<yardTrail.length;i++){
  const [x,y]=yardTrail[i-1],dx=yardTrail[i][0]-x,dy=yardTrail[i][1]-y,length=Math.hypot(dx,dy);
  for(let k=0;k<length;k+=240){
   const side=rand()<.5?-1:1,at=(d:number)=>[x+(k*dx-side*d*dy)/length,y+(k*dy+side*d*dx)/length] as const;
   const id='bend-'+i+'-'+k;
   place(id,rand()<.76?'tree':'rock',...at(320+rand()*145),rand(),.81+rand()*.37);
   place(id+'-in','plant',...at(167+rand()*84),rand(),.8+rand()*.34);
   place(id+'-out','plant',...at(-185-rand()*140),rand(),.68+rand()*.39);
  }
 }
}
