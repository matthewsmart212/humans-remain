import assert from 'node:assert/strict';
import {reachCampLevel,supply} from '../fixtures/camp-progression.mjs';

// Six uncut seconds per panel. All four begin at the starter cache. The
// original oak run also walks to its site. The other three use test marks
// on real placements before the first recorded frame, never mid-shot.
export const siteTicks=360;
export const siteSamples=[0,48,74,114,184,228,282,292,318,336,358];
export const sites={
 oak:{role:'hunter',label:'Cutting timber',center:[-588,1757]},
 mine:{role:'survivor',label:'Mining stone',center:[272,-68]},
 farm:{role:'medic',label:'Gathering crops',center:[6740,7780]},
 workshop:{role:'engineer',label:'Repairing the workshop',center:[746,1250]},
};

export function playSite(id,{m,w,controller,begin,mark,steer,step,wait,action,press,tap,equip}){
 const placement=name=>{
  const item=w.layout.items.find(p=>p.id===name);assert(item,name);return item;
 };
 function stage(x,y){
  assert(!m.worldBlocked(w,x,y,15),'Blocked start at '+id);
  Object.assign(w.player,{x,y});
  mark('Staged',id);
 }
 // Steer the final few steps along the row. A gridded route can turn the
 // character away from a crop for a single frame at the end of the walk.
 function approach(x,y){
  const end=w.tick+120;
  for(const point of [{x:x-20,y},{x,y}]){
   while(m.distance(w.player,point)>4){
    assert(w.tick<end,'Blocked at '+id);
    steer(point);
   }
  }
  step();
 }
 if(id==='mine'){
  const rock=placement('camp-outskirts-v1-northwest-grove-rock-3');
  const edge=m.placementContact(rock,{x:rock.x-250,y:rock.y-10});
  stage(edge.x-172,edge.y);begin(1);
  approach(edge.x-60,edge.y);
  equip('woodenPickaxe');wait(26);
  assert.equal(m.nearbyMineableRock(w)?.placement.id,rock.id);
  mark('Strike rock',rock.id);press('mine:');
  let hp;
  for(let i=0;i<260&&hp!==0;i++){
   step();
   const next=w.rockMining?.[rock.id]?.hp;
   if(hp!==next){hp=next;mark('Contact',hp)}
  }
  controller.release();assert.equal(hp,0);
  const drop=w.loot.find(l=>l.sourceRockId===rock.id&&l.kind==='stone');assert(drop);
  const amount=drop.amount;assert(amount>0);
  wait(40);tap('pickup:'+drop.id);
  assert.equal(m.itemCount(w,'stone'),amount);
  mark('Collected',m.itemCount(w,'stone'));
 }else if(id==='farm'){
  const first=placement('smallholding-potato-3');
  stage(first.x-172,first.y);begin(1);
  for(const crop of ['potato-3','potato-4','carrot-4','carrot-9']){
   const plant=placement('smallholding-'+crop);
   approach(plant.x-48,plant.y);wait(16);
   mark('Gather',plant.id);tap('forage:'+plant.id+':');
   assert.equal(w.forage[plant.id].remaining,0);
   wait(29);
  }
  assert.equal(m.itemCount(w,'potato'),2);assert.equal(m.itemCount(w,'carrot'),2);
  equip('carrot');assert.equal(w.player.equipped,'carrot');
  mark('Harvested',m.itemCount(w,'potato'),m.itemCount(w,'carrot'));
 }else{
  assert.equal(id,'workshop');
  reachCampLevel(m,w,m.CAMP_REPAIRS[id].level);supply(m,w,m.CAMP_REPAIRS[id].cost);
  const {x,y}=m.campRepairSite(w,id);w.stationPanel=undefined;
  stage(x,y);equip('repairHammer');wait(20);
  assert.equal(action().label,'REPAIR');
  mark('Begin repair',id);press('broken:');assert(controller.holdingRepair);
  // Start after the very first stroke to include the full paid finish.
  begin(49);wait(360);controller.release();
  assert(m.buildingRestored(w,id)&&!w.buildingRepair&&w.repairHammerUntil>m.timeOf(w));
  mark('Restored',id);
 }
}
