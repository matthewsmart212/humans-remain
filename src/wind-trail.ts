import type {World} from './survival-engine';
import {windFixture,type WindSite,type WindPassProgress} from './wind-pass-quest';
import {windTurn} from './wind-moment';

export type WindCaption={line?:string;task:string;place:string};
type Area='cart'|'pass'|'fold'|'trail'|'fork';
const places:Record<Area,string>={
 cart:'Stillwater School',pass:'Wind Pass',fold:'Lantern Fold',trail:'The Eighteenth Cup',fork:'Wind Pass',
};
function area(w:World,site?:WindSite):Area|undefined{
 const {x,y}=w.player,layout=w.layout!;
 if(site)return site==='cart'?'cart':site==='pump'||site==='tank'?'pass':'fold';
 if(y> -3650||x>100||x< -4050)return;
 const close=(site:WindSite,r:number)=>{
  const p=windFixture(layout,site);
  return !!p&&Math.abs(p.x-x)<r&&Math.abs(p.y-y)<r&&(p.x-x)**2+(p.y-y)**2<r*r;
 };
 if(close('cart',480))return 'cart';
 if(close('pump',590)||close('tank',500))return 'pass';
 if(close('tent',430)||close('spring',430)||close('bench',390))return 'fold';
 if(y< -6420&&y> -7440&&x> -2900&&x< -1680)return 'fork';
 if(y< -6400||y< -4220&&x< -1600&&x> -3050)return 'trail';
}
function arrival(spot:Area,q:WindPassProgress){
 if(spot==='cart'&&!q.cart)return q.tent?'Kit’s school cart. They left in a hurry.':'A school satchel? What happened to the children?';
 if(spot==='fold'&&!q.tent)return q.cart?'A red cup. Kit must have come this way.':'Little cups by the spring. Children slept here.';
 if(spot==='pass'&&!q.pump)return 'This pump fed the shelter. Someone might still need that water.';
 if(spot==='fork'&&!q.tent&&!q.pump)return 'A tent to the east. Those pipes run up to the wind pump.';
 if(spot==='trail'&&!q.cart&&!q.tent&&!q.pump)return 'Boot prints in the ruts. One pair’s tiny.';
}

function objective(q:WindPassProgress,spot:Area,site?:WindSite){
 if(site==='cart'&&!q.cart)return 'Read the roll call on the cart.';
 if(site==='tent'&&!q.tent)return 'Read the teacher’s register in the tent.';
 if(site==='bench'){
  if(q.harness)return 'Harness fitted  ·  Sprinting costs 20% less stamina.';
  if(q.tank)return 'Fit the harness to cut sprint stamina use by 20%.';
  return q.pump?'Open the tank valve northwest to free the buckle.':'Buckle jammed. Start the pump northwest of here.';
 }
 if(site==='spring'&&!q.tank)return q.pump?'Open the red valve northwest to restore the spring.':'Spring dry. Release the pump brake to the northwest.';
 if(site==='tank'&&!q.pump)return 'Release the brake at the wind pump to the west.';
 if(spot==='cart'&&!q.cart)return 'Check the overturned school cart.';
 if(spot==='pass'&&!q.pump)return 'Release the brake beneath the red blades.';
 if(spot==='fold'&&!q.tent&&site!=='spring')return 'Read the register inside the tent.';
 if(spot==='trail'&&!q.cart&&!q.tent&&!q.pump)return 'Look for the school cart along the wheel ruts.';
 if(!q.tent&&q.cart&&!q.pump)return spot==='fork'?'Take the east path to the tent at Lantern Fold.':'Follow the ruts north to the fork, then head east.';
 if(!q.pump)return spot==='fold'?'Restart the wind pump northwest of the tent.':'Find the red blades northwest of the fork.';
 if(!q.tank)return spot==='pass'?'Open the red valve on the tank to the east.':'Open the red tank valve east of the wind pump.';
 if(!q.harness)return spot==='fold'?'Fit the rescue harness on the bench south of the spring.':'Follow the pipes southeast to the harness at Lantern Fold.';
 if(!q.tent)return 'Read the teacher’s register at Lantern Fold.';
 if(!q.cart)return 'Follow the ruts south to the school cart.';
 if(site==='spring')return 'Clean water  ·  Come back whenever you need a drink.';
 if(site)return 'Trail complete  ·  See the story on your map.';
}

// The words come from the same flags as the interactions. A new player can
// start at any fixture. One-shot thoughts fall away, navigation does not.
export class WindTrail{
 private seen=new Set<Area>();
 private last?:Area;
 private until=0;
 private voice?:string;
 private previous?:WindCaption;
 sample(w:World,key:string):WindCaption|undefined{
  if(w.scene||!w.progression||!w.layout?.windPassVersion||w.phase==='over')return;
  const q=w.progression.windPass??{};
  const site=key.startsWith('wind-')?key.slice(5,key.indexOf(':')) as WindSite:undefined;
  const spot=area(w,site);
  if(!spot){this.last=undefined;return}
  if(spot!==this.last){
   this.last=spot;
   this.voice=this.seen.has(spot)?undefined:arrival(spot,q);
   this.seen.add(spot);
   this.until=w.tick+450;
  }
  const turn=windTurn(w);
  let line=w.tick<this.until?this.voice:undefined;
  let task=objective(q,spot,site),place=places[spot];
  if(spot==='trail'&&!q.cart&&!q.tent&&!q.pump&&w.player.y< -5500)task='Follow the ruts north to Wind Pass.';
  if(spot==='cart'&&q.cart||spot==='fold'&&q.tent||spot==='pass'&&q.pump)line=undefined;
  if(turn&&w.tick>=turn.at&&w.tick<turn.at+460&&spot==='pass'&&(!site||site===turn.site)){
   const brake=turn.site==='pump';
   place=brake?'Pump running':'Clean water restored';
   line=brake?'Hear that? The tank’s filling.':'That harness is mine. I can rinse the buckle at the spring.';
   task=brake?'Open the red valve on the tank to the east.':'Follow the pipes southeast to Lantern Fold.';
  }
  if(!task)return;
  if(this.previous?.task===task&&this.previous.line===line&&this.previous.place===place)return this.previous;
  return this.previous={line,task,place};
 }
}
