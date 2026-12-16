import type {World} from './survival-engine';
import {windFeedback,nearbyWindSite,type WindSite} from './wind-pass-quest';

export type WindCaption={kind:'thought'|'result'|'reward';text:string};

function firstThought(site:Exclude<WindSite,'bell'>){
 if(site==='cart')return 'A schoolbag. Where are the children?';
 if(site==='pump'||site==='tank')return 'Who stopped the wind pump?';
 return 'Little cups. Children slept here.';
}

// One first impression, then only deliberate interactions. Sampling another
// target never replaces the line. A warning or a reader clears it immediately.
export class WindTrail{
 private introduced=false;
 private last?:ReturnType<typeof windFeedback>;
 private showing?:WindCaption;
 private until=0;
 sample(w:World,occupied=false):WindCaption|undefined{
  if(w.scene||!w.progression||!w.layout?.windPassVersion||w.phase==='over')return;
  const result=windFeedback(w),changed=result!==this.last;
  this.last=result;
  if(occupied||w.tick>=this.until)this.showing=undefined;
  const pass=w.progression.windPass;
  if(result||pass?.cart||pass?.tent||pass?.pump)this.introduced=true;
  if(!this.introduced){
   const site=nearbyWindSite(w,460);
   if(site){
    this.introduced=true;
    if(!occupied&&site!=='bell'){
     this.showing={kind:'thought',text:firstThought(site)};
     this.until=w.tick+240;
    }
   }
  }
  if(changed&&result&&!occupied&&this.showing?.text!==result.caption.text){
   const until=result.at+(result.caption.kind==='reward'?330:240);
   if(w.tick<until){
    this.showing=result.caption;
    this.until=until;
   }
  }
  return this.showing;
 }
}
