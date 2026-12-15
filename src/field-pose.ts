import {fieldWork} from './field-work';
import {fieldCondition} from './field-condition';
import {fieldBite} from './field-meal';
import {fishingSettle,fishingWindup} from './fishing-renderer';
import {axeProfile,AXE_CHAIN,AXE_SWING} from './axe-combat';
import {BOW_SHOT} from './bow-combat';
import {equipmentLift,secondsSinceEquip} from './equipment-change';
import {fieldStride} from './field-stride';
import {FISHING_CAST_SECONDS} from './fishing';
import {isPickaxe} from './pickaxes';
import {isAxe,isKnife,isSpear,isSword,KNIFE_COOLDOWN} from './player-gear';
import {runnerFacing} from './runner-cycles';
import {SPEAR_THRUST} from './spear-combat';
import {DIRECTION_ANGLES,timeOf,type World} from './survival-engine';
import {SWORD_THRUST} from './sword-combat';
import type {WeaponPoint as Point,WeaponView} from './weapon-grip';
import {workerAnimation,MELEE_ANIMATION_SECONDS} from './worker-animation';

export const fieldAnimationAvailable=(_w:World,images?:Readonly<Record<string,unknown>>)=>
 !images||!!(images.fieldStride&&images.fieldUpper);

const pi=Math.PI;
const smooth=(n:number)=>{const t=Math.max(0,Math.min(1,n));return t*t*(3-2*t)};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const between=(a:Point,b:Point,t:number):Point=>[mix(a[0],b[0],t),mix(a[1],b[1],t)];
const add=([x,y]:Point,dx:number,dy:number):Point=>[x+dx,y+dy];
const arc=(angle:number,other:number,t:number)=>angle+Math.atan2(Math.sin(other-angle),Math.cos(other-angle))*t;

// Painted shoulder sockets, then palm and shaft pitch at carry, wind-up and impact.
// Poses are in world units relative to planted boots. Mirror the whole rig once.
type Key=readonly [number,number,number];
type Sockets={near:Point;far:Point;rest:Point;loose:Point;carry:Key;wind:Key;hit:Key;reach:Point;cast:Point};
const poses:Record<WeaponView,Sockets>={
 down:{near:[-17,-48],far:[17,-48],rest:[-23,-31],loose:[23,-31],
  carry:[-27,-34,-1.28],wind:[-34,-52,-.56],hit:[-13,-22,-3.14],reach:[-10,-20],cast:[-7,-40]},
 'down-right':{near:[-11,-48],far:[14,-48],rest:[-17,-31],loose:[21,-32],
  carry:[-17,-34,-1.42],wind:[-26,-50,-.76],hit:[10,-29,-3.98],reach:[13,-31],cast:[11,-42]},
 right:{near:[0,-48],far:[3,-49],rest:[2,-31],loose:[5,-32],
  carry:[17,-37,1.21],wind:[23,-56,.42],hit:[29,-46,1.59],reach:[30,-48],cast:[20,-47]},
 'up-right':{near:[14,-48],far:[-10,-49],rest:[20,-31],loose:[-12,-33],
  carry:[29,-38,.92],wind:[29,-61,.28],hit:[35,-59,.86],reach:[35,-58],cast:[33,-55]},
 up:{near:[17,-49],far:[-17,-49],rest:[23,-32],loose:[-23,-32],
  carry:[30,-38,.56],wind:[36,-43,1.63],hit:[35,-64,.08],reach:[28,-67],cast:[32,-56]}
};
const returnStroke:Record<WeaponView,Key>={
 down:[-4,-28,-4.18],'down-right':[10,-39,-5.12],right:[14,-28,2.66],
 'up-right':[30,-33,2.02],up:[37,-47,1.21]
};
const provisions:Record<WeaponView,Point>={
 down:[-30,-37],'down-right':[-28,-36],right:[24,-37],'up-right':[34,-38],up:[33,-39]
};
// Keep the serving below the eyes. At the back the food passes behind
// the cheek, and the raised elbow still reads against the silhouette.
const chin:Record<WeaponView,Point>={
 down:[-1,-51],'down-right':[9,-52],right:[26,-54],'up-right':[24,-53],up:[12,-52]
};
const fitting:Record<WeaponView,Point>={
 down:[-10,-34],'down-right':[7,-35],right:[24,-43],'up-right':[28,-51],up:[24,-50]
};
const downswing=.118;

/** Sample the arc travelled by the painted tool head. The tip follows the
 * same wrist positions and angles as the rig, including the opposite cut.
 * Omit the accent outside the brief acceleration and on reduced motion. */
export function toolTrail(w:World,pose:FieldPose){
 const attack=w.axeSwing;
 if(!attack||!pose.item||w.weather?.reducedMotion)return;
 const time=timeOf(w)-attack.started-axeProfile(attack).contact;
 if(time<-.105||time>.058)return;
 const {view,x,y}=pose,k=poses[view],back=attack.cut===2?returnStroke[view]:k.wind;
 const radius=isPickaxe(pose.item)?39:34;
 const points:Point[]=[];
 for(let n=0;n<=10;n++){
  const fraction=smooth(1+(time-.068*(1-n/10))/downswing);
  const pitch=mix(back[2],k.hit[2],fraction);
  points.push([x+mix(back[0],k.hit[0],fraction)+Math.sin(pitch)*radius,
               y+mix(back[1],k.hit[1],fraction)-Math.cos(pitch)*radius]);
 }
 return {points,opacity:.56*Math.sin(pi*(time+.105)/.163)};
}

const drawBow:Record<WeaponView,Point>={
 down:[-5,-21],'down-right':[17,-28],right:[34,-46],'up-right':[37,-60],up:[36,-68]
};
const bowPitch:Record<WeaponView,number>={down:1.52,'down-right':1.43,right:.84,'up-right':-.72,up:-1.16};
const lights:Record<WeaponView,Point>={
 down:[-29,-39],'down-right':[15,-36],right:[23,-43],'up-right':[32,-43],up:[36,-47]
};
function carryPoint(item:NonNullable<World['player']['equipped']>,view:WeaponView):Point{
 const [x,y]=poses[view].carry;
 if(item==='torch'||item==='scanner')return lights[view];
 if(item==='bow')return view==='up-right'?[31,-43]:view==='right'?[24,-39]:[x,y+1];
 if(item==='fishingRod')return [view==='right'?x+3:x,y];
 if(isKnife(item)||isSpear(item)||isSword(item)){
  if(view==='down-right')return isKnife(item)?[-23,-34]:[-6,-32];
  if(view==='up'||view==='up-right')return view==='up'?[32,-44]:[31,-43];
 }else if(!isAxe(item)&&!isPickaxe(item)&&item!=='repairHammer')return provisions[view];
 return [x,y];
}

/** The light, scanner aperture, tackle and visible hand all sample this same pose.
 * Tick and distance are the only clocks. No render-time state or frame counters. */
export function fieldPose(w:World,carried=false){
 const p=w.player,t=timeOf(w),reduced=!!w.weather?.reducedMotion;
 const active=!carried&&!p.downedUntil&&p.hp>0&&w.phase!=='over';
 const item=active?p.equipped:null;
 const session=item==='fishingRod'?w.fishingSession:undefined;
 // A blade stowed during cooldown cannot turn the next item into a jab.
 const changed=secondsSinceEquip(w),knife=isKnife(item);
 const jabAge=t-(w.attackReady-(knife?KNIFE_COOLDOWN:.52));
 const jab=active&&(!item||knife)&&w.attackUntil>0&&jabAge>=-1e-8&&jabAge<=changed+1e-8&&jabAge<(knife?.25:MELEE_ANIMATION_SECONDS);
 const direction=active&&(jab||item&&!knife)?session?.direction??workerAnimation(w).direction:p.direction;
 const facing=runnerFacing(direction),view=facing.view as WeaponView,mirror=facing.mirror;
 const k=poses[view],theta=DIRECTION_ANGLES[view],dx=Math.cos(theta),dy=Math.sin(theta);
 const {slump,crawl,dash,escape,recoil}=fieldCondition(w,t,carried);
 const moving=active&&p.moving,run=active?Math.max(0,Math.min(1,p.runBlend??(p.sprinting?1:0))):0;
 const stride=fieldStride(direction,p.walkDistance,moving?(run>.45?'run':'walk'):'idle');
 // Keep the arm's last phase during the short stop blend. Feet are planted
 // immediately, so pushing into a wall cannot advance a single footstep.
 const phase=(moving?stride.phase:p.walkDistance/112)*2*pi;
 const walk=active?(moving?(p.walkBlend??1):Math.sqrt(p.walkBlend??0)):0;
 const breath=active&&!moving&&!reduced?Math.sin(t*2.7):0;
 const swing=-Math.cos(phase)*walk;
 const bounce=stride.lift-.65*breath;
 const carry=!!item,hammer=item==='repairHammer',pole=isSpear(item),blade=isSword(item);
 const tool=isAxe(item)||isPickaxe(item)||hammer;
 const shooting=item==='bow'?w.bowShot:undefined;
 const idleArm=(base:Point,sign:number):Point=>add(base,sign*swing*dx*(12+run*5)+run*4*dx,
  sign*swing*dy*(6+run*3)-run*6-Math.abs(swing)*(2+run*3));
 const drift=walk*(reduced?0:1);
 const grip=(id:typeof item)=>id?add(carryPoint(id,view),swing*dx*2,-run*3-Math.abs(swing)*1.7):idleArm(k.rest,1);
 let hand=grip(item);
 let fishingBlend=0;
 let off=idleArm(k.loose,-1),pitch=k.carry[2],load=0,drive=0,follow=0,bowDraw=0,aim=0;
 const flip=view==='down'||view==='down-right'?-1:1;
 const behind=view==='up'||view==='up-right';
 if(item==='bow')pitch=bowPitch[view];
 else if(blade||pole||knife){
  pitch=view==='down'?-1.85:view==='down-right'?(knife?-1.72:1.8):view==='right'?1.22:view==='up-right'?.87:.52;
  if(behind&&pole)pitch=1.1;
 }
 if(carry)pitch+=Math.sin(phase)*drift*.075;
 // Start at the last visible grip, including during a sprint or rapid swap.
 // The new selection is live immediately and any action can take over below.
 const bite=active&&!jab?fieldBite(w):undefined;
 const serving=()=>add(provisions[view],swing*dx*2,-run*3-Math.abs(swing)*1.7);
 if(bite&&!item)hand=between(serving(),hand,bite.lower);
 const lift=active&&equipmentLift(w,changed);
 if(lift){
  let x=0,y=0;
  for(const [id,weight] of lift.from){
   const start=id==='chin'?chin[view]:id==='serving'?serving():grip(id);
   x+=start[0]*weight;y+=start[1]*weight;
  }
  hand=between([x,y],hand,lift.progress);
  // Long carried silhouettes turn out across the belt, clear of both feet.
  const start=item==='bow'?(behind?-1.42:1.33):tool&&view==='right'?1.58:
   pole||blade?(view==='down'?-1.42:1.45):pitch-.42*flip;
  pitch=mix(start,pitch,lift.progress);
 }
 if(bite)hand=between(hand,chin[view],bite.lift);
 const attack=tool?w.axeSwing:undefined;
 const repair=hammer&&(w.buildingRepair?.held||t<(w.repairHammerUntil??0));
 const thrust=pole?w.spearThrust:blade?w.swordThrust:undefined;
 if(attack||repair){
  const spec=attack?axeProfile(attack):{duration:.65,contact:.315};
  const age=attack?t-attack.started:w.buildingRepair?(t-w.buildingRepair.started)%.65:.55-((w.repairHammerUntil??t)-t);
  const release=spec.contact-downswing;
  const wind=smooth(age/release),sweep=smooth((age-release)/downswing);
  const settle=1-smooth((age-spec.contact-.06)/Math.max(.08,spec.duration-spec.contact-.06));
  drive=sweep*settle;
  load=wind*(1-sweep);
  follow=smooth((age-spec.contact)/.077)*settle;
  const returning=attack?.cut===2;
  const back=returning?returnStroke[view]:k.wind;
  const reach=between([back[0],back[1]],[k.hit[0],k.hit[1]],sweep);
  const turn=view==='up'?-1:flip;
  // Cut two starts in cut one's follow-through. At a late buffer the gap
  // is already closing naturally as the first swing settles.
  if(returning&&age<release){
   const {contact,duration}=AXE_SWING;
   const join=1-smooth(((attack.linkedAt??AXE_CHAIN.start)-contact-.06)/(duration-contact-.06));
   hand=between(hand,[k.hit[0]-dy*2,k.hit[1]+dx*4],join);
   pitch=mix(pitch,k.hit[2]+turn*.39,join);
   drive=join*(1-wind);follow=0;
  }
  hand=between(hand,reach,wind*settle);
  const direction=returning?-1:1;
  hand=add(hand,-dy*follow*2*direction,dx*follow*4*direction);
  pitch=mix(pitch,mix(back[2],k.hit[2],sweep),wind*settle)+turn*follow*.39*direction;
  if(hammer&&!attack&&!w.buildingRepair){
   // The short completion beat ends at rest, including on the last visible frame.
   const end=smooth((age-.395)/.155);
   hand=between(hand,[k.carry[0],k.carry[1]],end);pitch=mix(pitch,k.carry[2],end);
  }
 }else if(thrust||jab){
  const spec=thrust?(pole?SPEAR_THRUST:SWORD_THRUST):{extend:.056,retract:knife?.107:.135,duration:knife?.25:MELEE_ANIMATION_SECONDS};
  const age=thrust?t-thrust.started:jabAge;
  drive=smooth(age/spec.extend)*(1-smooth((age-spec.retract)/(spec.duration-spec.retract)));
  const reach:Point=view==='up'&&item?[36,-63]:k.reach;
  hand=between(hand,reach,drive);pitch=arc(pitch,theta+pi/2,drive);
 }else if(shooting){
  const age=t-shooting.started;
  aim=smooth(age/.22)*(1-smooth((age-BOW_SHOT.release-.13)/(BOW_SHOT.duration-BOW_SHOT.release-.13)));
  bowDraw=smooth((age-.08)/.285)*(1-smooth((age-BOW_SHOT.release)/.062));
  const angle=Math.atan2(Math.sin(shooting.angle),Math.cos(shooting.angle)*(mirror?-1:1));
  pitch=arc(pitch,angle,aim);
  hand=between(hand,drawBow[view],aim);
  drive=aim*.6;
 }else if(session){
  const progress=Math.min(1,(t-session.started)/FISHING_CAST_SECONDS);
  load=fishingWindup(session.phase,session.charge,progress);
  drive=session.phase==='casting'?Math.sin(progress*pi):0;
  fishingBlend=fishingSettle(session.phase,session.charge,t-session.started);
  hand=between(hand,add(k.cast,drive*3,-load*9-(session.phase==='landing'?5:0)),fishingBlend);
 }
 const work=active&&!bite&&!attack&&!repair&&!shooting&&!session&&!thrust&&!jab?fieldWork(w):undefined;
 const drinking=work?.action==='drink'?work.amount:0;
 const reach=work&&work.action!=='drink'?work.amount:0;
 const effort=drive-load*.5;
 if(!shooting&&!session)off=between(off,add(k.loose,-dx*8,-8-dy*6),Math.max(drive,load));
 if(work){
  // A loaded hand keeps its attachment while the free palm does the work.
  const installing=work.action==='install';
  const from=work.offhand?off:hand;
  // Leave the space directly in front of a long carried tool clear.
  const press=work.press,spare=carry&&(view==='down'||view==='up');
  const [fx,fy]=fitting[view];
  const target:Point=drinking?chin[view]:installing?
   [(spare?-fx:fx)+dx*6*press,fy+dy*5*press-(carry?7:0)]:
   between([k.reach[0],-20-dx*4],[dx*19+flip*6,-36],work.press);
  if(work.offhand)off=between(from,target,work.amount);
  else{
   hand=between(from,target,work.amount);
   if(installing){
    const back:Point=view==='up'?[-20,-46]:add(target,-14*flip,-6+work.press*4);
    off=between(off,back,work.amount);
   }
  }
 }
 // Rotate the upper half around the belt. Boots retain their painted contact.
 const lean=dx*(run*.13+effort*.145+follow*.045+.135*dash+.29*slump-.17*recoil+.15*reach)-.08*escape;
 const x=stride.sway+Math.sin(lean)*23;
 const y=bounce+run*1.9+Math.abs(dy)*drive*dy*3+follow*1.3+
  reach*4.5+slump*(21+Math.abs(crawl)*1.6)+dash*4.4+recoil*2.5-escape*2;
 if(dash){
  // Bring the free arm around the ribs. The prop stays in its registered grip.
  off=between(off,add(k.loose,-dx*9,-7),dash);
  if(!carry)hand=between(hand,add(k.rest,dx*7,-6),dash);
 }
 if(carried){
  const wave=reduced?0:Math.sin(t*5);
  hand=add(k.rest,flip*(7+escape*3),-6-wave*2-escape*12);
  off=add(k.loose,-flip*(6+escape*5),-6+wave*2-escape*8);
 }
 hand=add(hand,x,y);off=add(off,x,y);
 if(slump){
  // The leading palm reaches, plants and takes the load as the other lifts.
  // Keep both hands within the same ground line as the painted soles.
  const support=(rest:Point,sign:number):Point=>[
   x+rest[0]+dx*(9+sign*crawl*10)+flip*sign*4,
   -7.3-5*Math.max(0,-sign*crawl)-4*Math.max(0,-dy)
  ];
  hand=between(hand,support(k.rest,1),slump);
  off=between(off,support(k.loose,-1),slump);
 }
 if(shooting){
  const distance=9+bowDraw*23;
  off=between(off,add(hand,-Math.cos(pitch)*distance,-Math.sin(pitch)*distance),aim);
 }
 // Brace the shaft as the front hand extends. Keep the support hand
 // behind the handle on the return, clear of the cutting edge.
 const brace=!behind&&(pole||attack&&!hammer)?smooth(drive):0;
 if(brace){
  const gap=pole?17:15;
  off=between(off,add(hand,-Math.sin(pitch)*gap,Math.cos(pitch)*gap),brace);
 }
 // Sample the original 56-frame upward glance on relaxed beats.
 const lookTime=t%7.54;
 const glance=!reduced&&active&&!moving&&!carry&&!jab&&!bite&&!work&&view==="down"
  ?smooth(Math.min(lookTime-1.2,3.54-lookTime))*smooth(1-walk)*smooth(changed/.3):0;
 const shoulder=(s:Point):Point=>add(s,x,y+lean*s[0]);
 return {direction,view,mirror,behind,item,hand,off,pitch,flip,near:shoulder(k.near),far:shoulder(k.far),
  stride,x,y,lean,run,drive,load,follow,breath,swing,bowDraw,aim,shooting,jab,fishingBlend,brace,bite,
  slump,dash,escape,recoil,work,glance,blink:drinking>.92||slump>.5||recoil>.65||escape>.7||!reduced&&active&&!drive&&!load&&!aim&&(bite?bite.nod>.84:t%3.77>3.638)};
}
export type FieldPose=ReturnType<typeof fieldPose>;

/** Planted tool head at the contact key, relative to the feet. Sampling
 * this key keeps the sparks still through follow-through and the next turn. */
export function fieldToolContact(direction:World['player']['direction'],radius=34){
 const {view,mirror}=runnerFacing(direction);
 const [x,y,pitch]=poses[view as WeaponView].hit;
 const theta=DIRECTION_ANGLES[view],dy=Math.sin(theta);
 const lean=Math.cos(theta)*.145;
 return {
  x:(mirror?-1:1)*(x+Math.sin(lean)*23+Math.sin(pitch)*radius),
  y:y+Math.abs(dy)*dy*3-Math.cos(pitch)*radius,
 };
}

/** Catch point for produce, in world space after the rig's single mirror. */
export function foragePalm(w:World){
 const pose=fieldPose(w);
 if(pose.work?.action!=='gather')return;
 const [x,y]=pose.work.offhand?pose.off:pose.hand;
 return {x:w.player.x+(pose.mirror?-x:x),y:w.player.y+y-4};
}
