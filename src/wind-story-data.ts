import type {World} from './survival-engine';
import type {WindPassProgress} from './wind-pass-quest';

export const storyTitle='The Eighteenth Cup';
export const windRecords={
 cart:{
  wind:'cart',title:'One short',provenance:'Stillwater School · Roll call',art:'/survival/wind-pass-v1/cart.webp',
  text:'East Relay lied to the Yard so we could escape. We rowed in the dark. Eighteen children at the lake. Seventeen at the cart.',
  annotationLabel:'Pencilled below',annotation:'Kit is missing. So is the bag of cups.',
 },
 tent:{
  wind:'tent',title:'You first, Miss',provenance:'Lantern Fold · Night register',art:'/survival/wind-pass-v1/tent.webp',
  text:'We got the school across Stillwater and I lost Kit on the trail. Then a little hand held out a red cup. “You first, Miss.”',
  annotationLabel:'Stillwater School',annotation:'Kit ran ahead to fill the cups. All eighteen children safe.',
 },
 pump:{
  wind:'pump',title:'For the next boat',provenance:'Wind Pass · Keeper’s log',art:'/survival/wind-pass-v1/tank.webp',
  text:'The spring dried up the night the school boats came in. We laid pipe by lantern light. I stopped the pump for the storm.',
  annotationLabel:'Last shift',annotation:'Whoever gets water to the tent again, my rescue harness is yours. It’s on the bench.',
 },
 bench:{
  wind:'bench',title:'Rescue harness',provenance:'Lantern Fold · Equipped',art:'/survival/wind-pass-v1/bench.webp',
  text:'“A rinse in the spring and the buckle clicked shut. Feels like I left half my pack behind.”',
  annotationLabel:'Permanent upgrade',annotation:'Sprinting uses 20% less stamina, even with a full pack.',
 },
} as const;
export type WindPage=keyof typeof windRecords;
export type WindMode=WindPage|'journal';
export type WindFrame={art:WindPage;label:string;title:string;body:string;line?:string;goal?:string;reward?:boolean};

export function trailGoal(q:WindPassProgress){
 if(!q.pump)return 'Find the red blades northwest of Lantern Fold. Release the pump brake.';
 if(!q.tank)return 'Open the red valve on the tank east of the pump.';
 if(!q.harness)return 'Fit the rescue harness at the bench south of the spring.';
 if(!q.tent)return 'Read the register in the tent at Lantern Fold.';
 if(!q.cart)return 'Follow the ruts south to the school cart.';
 return 'Return to the spring at Lantern Fold for clean water anytime.';
}

function memory(art:WindPage):WindFrame{
 const r=windRecords[art];
 return {art,label:r.provenance,title:r.title,body:r.text,line:r.annotation,reward:art==='bench'};
}

// A first encounter can happen on either side of the pass. The last page
// always reflects what the player can do now, even after a long absence.
function direction(q:WindPassProgress,from:WindPage,relay:boolean):WindFrame{
 const finished=q.harness&&q.tent&&q.cart;
 const goal=from==='cart'&&!q.tent
  ?'Follow the ruts north. At the fork, take the east path to the tent at Lantern Fold.'
  :!q.pump&&from==='tent'?'Go northwest to Wind Pass. Release the brake under the red blades.'
  :trailGoal(q);
 let body:string;
 if(from==='cart'&&!q.tent){
  body=relay?'“That empty wagon fooled the Yard. The children got across. But where did Kit go?”':'“Little boot prints beside the wheel. They go north. Maybe someone at the shelter saw Kit.”';
 }else if(from==='tent'&&!q.tank){
  body='“Someone kept this place running for those kids. If another boat comes in tonight, they’ll need water too.”';
 }else if(from==='cart'&&q.tent){
  body='“Seventeen here. Eighteen at the spring. I wish I could’ve told her Kit was safe.”';
 }else if(!q.pump){
  body='“A whole school came through here. The next boat will find a dry spring unless I get this pump turning.”';
 }else if(!q.tank){
  body='“I can hear water hitting the tank. Just one valve between here and the shelter.”';
 }else if(!q.harness){
  body='“Water all the way to the shelter. The next boat can come in now.”';
 }else{
  body=q.tent?'“I left the red cup where the next person will see it. Right by the water.”':'“There’s a child’s cup by the water. Who left it here?”';
 }
 if(from==='pump'&&q.tank&&!q.harness){
  return {art:q.tent?'tent':'bench',label:'Lantern Fold',title:'Clean water restored',body,goal:'Follow the pipes southeast. Drink at the spring anytime. Fit the harness on the bench just south of it.'};
 }
 return {art:(from==='cart'&&!q.tent||from==='tent'&&!q.tank)?'pump':from,label:finished?'Story complete':'My field notes',title:storyTitle,body,goal};
}

export function windFrames(w:World,mode:WindMode):WindFrame[]{
 const q=w.progression?.windPass??{},relay=!!w.patchQuest?.relayLogRead;
 if(mode==='bench')return [memory('bench')];
 if(mode!=='journal')return [memory(mode),direction(q,mode,relay)];
 const last=q.harness?'bench':q.pump?'pump':q.tent?'tent':'cart';
 const summary=direction(q,last,relay);
 // An atlas recap can be opened away from the site. Never claim the
 // survivor is standing by the machine, or reveal unread records.
 if(!q.pump&&q.cart&&!q.tent)summary.body='The teacher was missing one pupil. Kit’s tracks lead toward the shelter on the other side of Wind Pass.';
 if(q.pump&&!q.tank)summary.body='The pump is running. The last step is to send water down the pipe to the shelter at Lantern Fold.';
 if(q.tank&&!q.harness){
  summary.body='The spring at Lantern Fold will always have clean water now. The keeper left me a rescue harness.';
  summary.goal=trailGoal(q);
 }
 if(q.harness)summary.body='Rescue harness equipped. Sprinting costs 20% less stamina for the rest of this run.';
 const pages=[summary];
 if(q.cart)pages.push(memory('cart'));
 if(q.pump)pages.push(memory('pump'));
 if(q.tent)pages.push(memory('tent'));
 if(q.harness)pages.push(memory('bench'));
 return pages;
}
