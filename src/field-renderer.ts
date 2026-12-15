import {drawWaterDrops} from './field-work';
import {drawEdgeLight,drawRush} from './field-accents';
import {BOW_SHOT} from './bow-combat';
import {engineerPreview,type EngineerStyle} from './engineer-style';
import {drawAxe} from './axe-renderer';
import {drawCharacterSprite} from './character-sprite';
import {fieldPose,toolTrail,type FieldPose} from './field-pose';
import parts from './field-upper.json';
import {fishingRenderState} from './fishing';
import {drawFishingAimMarker,drawFishingAimPath,drawFishingAftermathAir,drawFishingAirborneTackle,drawFishingLine,drawFishingRod,fishingReelHand,fishingRodRig} from './fishing-renderer';
import {foodImageKey,heldMeal} from './food-items';
import {isProvision,heldProvision} from './food-provisions';
import {drawRootVegetable,provisionImageKey} from './food-provisions-art';
import {drawKnife} from './knives';
import {drawPickaxe} from './mining-renderer';
import {drawFieldScanner} from './patch-scanner-renderer';
import {isPickaxe} from './pickaxes';
import {isAxe,isKnife,isSpear,isSword} from './player-gear';
import {drawRepairHammer} from './repair-hammer';
import {drawSpear} from './spears';
import {DIRECTION_ANGLES,timeOf,type World} from './survival-engine';
import {drawSword} from './swords';
import {drawTorch,torchPose} from './torch';
import type {WeaponPoint as Point} from './weapon-grip';

type Context=CanvasRenderingContext2D;
type Images=Record<string,HTMLImageElement>;
const cuts:Record<string,number[]>=parts;

function paint(ctx:Context,image:HTMLImageElement,key:string){
 const f=cuts[key];
 if(f)ctx.drawImage(image,f[0],f[1],f[2],f[3],f[4],f[5],f[6],f[7]);
}

// One solid sleeve and a separately registered cuff. Stretch fabric above
// the cuff, never the hand or the item. Keep both joints under painted seams.
function sleeve(ctx:Context,art:HTMLImageElement,prefix:string,socket:Point,hand:Point){
 const x=hand[0]-socket[0],y=hand[1]-socket[1],length=Math.hypot(x,y);
 ctx.save();ctx.translate(...socket);ctx.rotate(Math.atan2(-x,y));
 // Keep the rounded shoulder cap at the socket when the support hand
 // reaches across the chest. Stretch only towards the cuff.
 const stretch=Math.max(.5,(length-4)/13);
 ctx.save();ctx.translate(0,Math.max(0,stretch-1)*5.6);
 ctx.scale(1,Math.min(1.95,stretch));ctx.rotate(.34);
 paint(ctx,art,prefix+'sleeve');ctx.restore();
 ctx.translate(0,Math.max(1,length-7.8));ctx.rotate(.34);
 paint(ctx,art,prefix+'cuff');ctx.restore();
}
function palm(ctx:Context,art:HTMLImageElement,prefix:string,socket:Point,hand:Point,grip:boolean,size=1){
 const flip=hand[0]<socket[0]?-1:1;
 ctx.save();ctx.translate(...hand);ctx.scale(flip*size,size);
 if(!grip)ctx.rotate(Math.atan2(-Math.abs(hand[0]-socket[0]),hand[1]-socket[1])+.34);
 paint(ctx,art,prefix+(grip?'grip':'hand'));
 ctx.restore();
}

const bowCuts=[[0,127,32],[32,105,446],[478,127,34]] as const;
function bow(ctx:Context,images:Images,pose:FieldPose,w:World){
 const {hand,pitch,bowDraw,aim,shooting}=pose;
 // Register the nock and two limb tips in bow space. The forward end of the
 // projectile leaves the drawn hand on the same tick the simulation releases it.
 ctx.save();ctx.translate(...hand);ctx.rotate(pitch);
 // Let the string settle after the glove returns. Leave the held nock
 // and the first released frame exactly where the simulation put them.
 const age=shooting?.released?timeOf(w)-shooting.started-BOW_SHOT.release-.062:-1;
 const settle=age>0&&age<.18&&!w.weather?.reducedMotion?
  3.8*Math.sin(95*age)*Math.exp(-15*age)*(1-age/.18):0;
 const depth=-9-bowDraw*23+settle;
 ctx.strokeStyle='#37281c';ctx.lineWidth=1.7;
 const string=()=>{
  ctx.beginPath();ctx.moveTo(-9,-37);ctx.lineTo(depth,0);ctx.lineTo(-9,37);ctx.stroke();
 };
 string();ctx.lineWidth=.72;ctx.strokeStyle='#ffebba';string();
 if(shooting&&!shooting.released&&images.bowArrow&&aim>.01){
  ctx.save();ctx.globalAlpha*=Math.min(1,aim*2);ctx.scale(-1,1);
  ctx.drawImage(images.bowArrow,-depth-68,-4,68,8);ctx.restore();
 }
 // Exclude the carry texture's baked string between its carved tips.
 ctx.scale(-1,1);
 for(const [top,width,height] of bowCuts){
  ctx.drawImage(images.bowCarry,0,top,width,height,-10.4,(top-256)*.16,width*.174,height*.16);
 }
 ctx.restore();
}

// A tapered glint in the same warm palette as the Runner's original swing.
function paintTrail(ctx:Context,w:World,pose:FieldPose){
 const trail=toolTrail(w,pose);
 if(!trail)return;
 const {points,opacity}=trail;
 ctx.save();
 for(const [width,color] of [[4.6,'#d28f4e72'],[2,'#fff0ce']] as const){
  ctx.fillStyle=color;
  ctx.beginPath();
  for(const sign of [1,-1]){
   for(let i=0;i<points.length;i++){
    const j=sign>0?i:points.length-1-i;
    const a=points[Math.max(0,j-1)],b=points[Math.min(points.length-1,j+1)],p=points[j];
    const dx=b[0]-a[0],dy=b[1]-a[1];
    const k=sign*width*Math.sin(Math.PI*j/(points.length-1))/(Math.hypot(dx,dy)||1);
    if(sign===1&&!i)ctx.moveTo(...p);
    else ctx.lineTo(p[0]-dy*k,p[1]+dx*k);
   }
  }
  ctx.save();ctx.globalAlpha*=opacity;ctx.closePath();ctx.fill();ctx.restore();
 }
 ctx.restore();
}

function drawHeld(ctx:Context,imgs:Images,w:World,pose:FieldPose){
 const {item,hand,pitch:angle,flip,behind,view}=pose;
 if(!item&&!pose.bite)return;
 const image=item&&imgs[item==='axe'?'campAxe':item];
 if(item==='bow'){if(imgs.bowCarry)bow(ctx,imgs,pose,w);return}
 if(item==='scanner'){if(imgs.patchScenery)drawFieldScanner(ctx,imgs.patchScenery,w,pose);return}
 if(item==='torch'){
  const light=torchPose(w,imgs,pose);
  if(light&&image)drawTorch(ctx,image,light,w.torchOn);
  return;
 }
 if(image)drawRush(ctx,w,pose);
 if(isAxe(item)||item==='repairHammer'||isPickaxe(item)){
  const draw=item==='repairHammer'?drawRepairHammer:isPickaxe(item)?drawPickaxe:drawAxe;
  if(image){paintTrail(ctx,w,pose);draw(ctx,image,{hand,angle,flip,behind,elapsed:-1})}
  return;
 }
 if(isKnife(item)){
  if(image)drawKnife(ctx,image,{hand,angle,flip:1,view,behind,striking:pose.jab,item});
  return;
 }
 if(isSpear(item)){
  if(image)drawSpear(ctx,image,{hand,angle,view,behind,striking:!!w.spearThrust,item},behind?'whole':'tip',pose.brace);
  return;
 }
 if(isSword(item)){if(image)drawSword(ctx,image,{hand,angle,item});return}
 const {bite}=pose,portion=bite?.food??heldProvision(w)??heldMeal(w);
 if(!portion)return;
 const food=imgs[isProvision(portion)?provisionImageKey(portion):foodImageKey(portion,true)];
 if(!food)return;
 // Register the painted base against the fingers, including the final
 // portion after the corresponding slot has cleared in the simulation.
 ctx.save();ctx.translate(...hand);
 const lift=bite?.lift??0;
 const size=(bite?.scale??1)*(1-lift*.15);
 if(size>0){
  ctx.save();ctx.scale(size,size);
  ctx.translate(flip*4*(1-lift),-12+(view==='down'?2:0)*lift);
  if(portion==='potato'||portion==='carrot')drawRootVegetable(ctx,food,portion,0,0);
  else if(portion==='fish'||portion==='carp'||portion==='pike')ctx.drawImage(food,-16,-14,32,32);
  else ctx.drawImage(food,-12,-10,24,22);
  ctx.restore();
 }
 if(bite&&bite.age>.23&&bite.age<.46){
  const q=(bite.age-.23)/.23;
  ctx.globalAlpha*=Math.sin(q*Math.PI);
  ctx.fillStyle='#ffe59b';
  for(const side of [-1,1]){
   ctx.beginPath();ctx.ellipse(side*(6+q*7),-11+q*q*10+side*2,1.35,.95,side*q*3,0,Math.PI*2);ctx.fill();
  }
 }
 ctx.restore();
}

export function drawFieldActor(ctx:Context,imgs:Images,w:World & {engineerStyle?:EngineerStyle},held?:{x:number;y:number;tilt?:number}){
 const pose=fieldPose(w,!!held);
 const {hand,near,far,item,x,y,lean,behind,view,stride,mirror,slump}=pose;
 const p=w.player,t=timeOf(w),art=imgs.fieldUpper,role=w.survivorRole??'survivor';
 const style=role==='engineer'?w.engineerStyle??engineerPreview:undefined;
 const prefix=role+'/',coat=style?.palette==='rust'?'engineer-rust/':prefix;
 const key=coat+view+'/',face=(style?.head==='bun'?'engineer-alt/':prefix)+view+'/';
 const fishing=held?null:fishingRenderState(w);
 const rig=item==='fishingRod'&&fishing?fishingRodRig(w,fishing,hand,view,mirror):undefined;
 const reel=rig&&fishing&&w.fishingSession?fishingReelHand(w,fishing,rig):undefined;
 const off:Point=reel?[
  pose.off[0]+(reel[0]-pose.off[0])*pose.fishingBlend,
  pose.off[1]+(reel[1]-pose.off[1])*pose.fishingBlend
 ]:pose.off;
 const work=pose.work;
 const twoHands=!!work&&(!!item||work.action==='install')||pose.fishingBlend>.02||pose.aim>.02||pose.brace>.02;
 ctx.save();ctx.translate(held?.x??p.x,held?.y??p.y-(w.bruteGrab?.lift??0));
 if(held?.tilt)ctx.rotate(held.tilt);
 if(!held&&w.phase!=='over'&&p.hurtUntil>t&&!w.weather?.reducedMotion&&Math.floor(t*18)%2===0)ctx.globalAlpha*=.5;
 if(fishing?.aftermath)drawFishingAftermathAir(ctx,w,fishing);
 if(mirror)ctx.scale(-1,1);
 const piece=(part:string,tilt=0,offset=0,detail?:string)=>{
  ctx.save();ctx.translate(x,y-48);ctx.rotate(lean+tilt);
  // Foreshorten folded cloth only. The painted face, wrists and boots
  // keep their own proportions as the shoulders approach the knees.
  if(slump&&(part==='body'||part==='cape'))ctx.scale(1,1-slump*(part==='cape'?.52:.34));
  ctx.translate(0,48+offset);
  // Blinks are complete painted heads with the same outline and neck pivot.
  paint(ctx,art,part==='head'?face+(detail??'head'):key+part);
  ctx.restore();
 };
 const prop=()=>{
  if(fishing&&rig){
   drawFishingAimPath(ctx,w,fishing,mirror);drawFishingLine(ctx,w,fishing,rig);
   drawFishingRod(ctx,w,fishing,rig);drawFishingAirborneTackle(ctx,w,fishing,mirror);
  }else{
   drawHeld(ctx,imgs,w,pose);
   if(item&&imgs[item==='axe'?'campAxe':item])drawEdgeLight(ctx,w,pose);
  }
 };
 // The upper edge remains tucked beneath the shoulder wrap. From the
 // front or rear the hem swings across the stride and clears the heels.
 const cape=()=>{
  if(!cuts[key+'cape'])return;
  const forward=Math.cos(DIRECTION_ANGLES[view]),across=Math.sin(DIRECTION_ANGLES[view]);
  const gust=w.weather?.reducedMotion?0:1;
  const drift=gust*(pose.swing*(.052+.03*pose.run)+pose.breath*.018);
  const lift=gust*(Math.abs(across)*pose.run*2.4+Math.abs(pose.swing)*.9+pose.drive*1.2);
  // Shorter cloth stays tucked under the pack and the shoulder seam.
  const angle=forward*pose.run*.48+drift*(forward-across*.84);
  piece('cape',role==='hunter'?angle:.72*angle,role==='hunter'?-lift:-.55*lift);
 };
 if(isSpear(item)&&!behind&&imgs[item]){
  drawSpear(ctx,imgs[item],{hand,angle:pose.pitch,view,behind,striking:!!w.spearThrust,item},'tail',pose.brace);
 }
 const forward=rig?!rig.behind:!behind;
 if(!forward)prop();
 const overCoat=behind||role==='survivor'&&view==='right';
 if(!overCoat)cape();
 if(!twoHands&&view!=='down'){
  sleeve(ctx,art,coat,far,off);palm(ctx,art,prefix,far,off,false);
 }else if(twoHands&&behind){
  // A reach across the chest is foreshortened behind the back.
  sleeve(ctx,art,coat,[x,y-47],off);palm(ctx,art,prefix,far,off,true);
 }
 drawCharacterSprite(ctx,imgs.fieldStride,stride.sprite);
 if(behind&&view==='up'){
  sleeve(ctx,art,coat,near,hand);palm(ctx,art,prefix,near,hand,!!item||pose.jab||!!pose.bite&&pose.bite.age<.42);
 }
 piece('body');
 if(overCoat)cape();
 if(view!=='up')sleeve(ctx,art,coat,near,hand);
 if((twoHands&&!behind)||view==='down')sleeve(ctx,art,coat,far,off);
 piece('collar');
 const underChin=item==='bow'&&view==='right'||item==='fishingRod'&&!w.fishingSession;
 if(forward&&underChin)prop();
 const look=Math.round(pose.glance*5);
 const expression=pose.blink&&cuts[face+'blink']?'blink':look&&cuts[face+'look'+look]?'look'+look:undefined;
 const nod=pose.bite?.nod??(work?work.amount*(work.action==='install'?work.press:1):0);
 const tilt=nod*.045-lean*.45+pose.swing*.016+pose.breath*.01-pose.glance*.017+
  slump*(view==='down'||view==='up'?-.13:.105)-.09*pose.recoil+.055*pose.escape;
 const dip=nod*2.2+pose.drive*1.5-pose.load-.5*pose.breath-pose.glance*.9+3.2*slump+pose.dash;
 piece('head',tilt,dip,expression);
 if(forward&&!underChin)prop();
 if((twoHands&&!behind)||view==='down')palm(ctx,art,prefix,far,off,twoHands);
 if(view!=='up')palm(ctx,art,prefix,near,hand,!!item||pose.jab||!!pose.bite&&pose.bite.age<.42,1+pose.drive*(pose.jab?.21:.05));
 if(work?.action==='drink'&&!work.lowering&&!behind){
  ctx.save();ctx.translate(...(item?off:hand));drawWaterDrops(ctx,work.phase);ctx.restore();
 }
 if(fishing&&rig)drawFishingAimMarker(ctx,w,fishing,mirror);
 ctx.restore();
}
