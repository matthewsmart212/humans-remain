import atlas from '../public/survival/scrap-runner/bow-v1/atlas.json';
import {bowFrame,BOW_SHOT} from './bow-combat';
import {fieldAnimationAvailable,fieldPose} from './field-pose';
import {hasGear} from './player-gear';
import {facing,STEP,timeOf,type World} from './survival-engine';
import {weaponGrip,type WeaponView} from './weapon-grip';
import {runnerFacing} from './runner-cycles';
import {drawBowLayers} from './bow-composition';

export const BOW_IMAGES:Record<string,string>={
 ...Object.fromEntries(Object.entries(atlas.views).map(([direction,url])=>['runnerBow-'+direction,url])),
 bowCarry:'/survival/scrap-runner/bow-v1/bow-carry.webp',bowArrow:'/survival/scrap-runner/bow-v1/arrow.webp'
};
export function drawRunnerBow(ctx:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,world:World){
 const p=world.player,shot=world.bowShot;
 if(p.equipped!=='bow'||p.downedUntil||p.hp<=0||world.phase==='over'||!hasGear(world,'bow')||(!shot&&p.moving))return false;
 const facing=runnerFacing(shot?.direction??p.direction),view=facing.view as WeaponView,image=images['runnerBow-'+view];if(!image)return false;
 ctx.save();if(facing.mirror)ctx.scale(-1,1);
 const age=shot?timeOf(world)-shot.started:0;
 const drawn=drawBowLayers(ctx,images,view,shot?bowFrame(age):0,image,!!shot&&!shot.released,age);
 ctx.restore();return drawn;
}

const CARRY:Record<WeaponView,number>={down:-.9,'down-right':-.45,right:.25,'up-right':.3,up:.2};
export function bowCarryPose(world:World){
 if(world.player.equipped!=='bow'||world.player.downedUntil||!hasGear(world,'bow'))return;
 const grip=weaponGrip(world);return {...grip,angle:CARRY[grip.view]};
}
export function drawBowCarry(ctx:CanvasRenderingContext2D,image:HTMLImageElement,pose:NonNullable<ReturnType<typeof bowCarryPose>>){
 ctx.save();ctx.translate(...pose.hand);ctx.rotate(pose.angle);
 // The leather grip, not the sprite edge, stays in the existing walking palm.
 ctx.drawImage(image,-12,-48,24,92);ctx.restore();
}
export function bowArrowDrawables(ctx:CanvasRenderingContext2D,images:Record<string,HTMLImageElement>,world:World){
 const image=images.bowArrow;if(!image||world.phase==='over')return [];
 const field=fieldAnimationAvailable(world,images);
 return (world.bowArrows??[]).map(arrow=>({y:arrow.y,draw:()=>{
  let x=arrow.x,y=arrow.y-48,mirror=true;
  if(field){
   const dx=Math.cos(arrow.angle),dy=Math.sin(arrow.angle),shot=world.bowShot;
   const departing=shot?.released&&arrow.born>=shot.started;
   mirror=runnerFacing(departing?shot.direction:facing(dx,dy)).mirror;
   // The first flight frame already includes one tick of travel. Start it
   // from the painted centre (half the 68px sprite minus the 32px draw)
   // and ease only the visual offset back to the world path.
   const u=Math.max(0,arrow.travelled/BOW_SHOT.speed-STEP)/.15;
   if(departing&&u<1){
    const {hand}=fieldPose(world),weight=1-u*u*(3-2*u);
    x+=((mirror?-hand[0]:hand[0])+dx*2)*weight;
    y+=(hand[1]+48+dy*2)*weight;
   }
  }
  ctx.save();ctx.translate(x,y);ctx.rotate(arrow.angle+Math.PI);
  if(!mirror)ctx.scale(1,-1);
  if(field)ctx.drawImage(image,-34,-4,68,8);
  else ctx.drawImage(image,-39,-4.5,78,9);
  ctx.restore();
 }}));
}
