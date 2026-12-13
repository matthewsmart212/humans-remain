import type {World} from './survival-engine';
import {scenePortals} from './world-scenes';
import {RESTORATION_HALL_ID} from './robot-yard-rooms';

/** A close-range enamel sign above the same threshold that handles walk-in travel. */
export function drawDoorwaySign(ctx:CanvasRenderingContext2D,world:World,scale:number){
 const player=world.player;
 for(const portal of scenePortals(world)){
  if(!portal.approachLabel)continue;
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const [x,y] of portal.area){
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  if(!world.scene&&player.y<top-19)continue;
  const distance=Math.hypot(Math.max(left-player.x,0,player.x-right),Math.max(top-player.y,0,player.y-bottom));
  if(distance>=230)continue;
  ctx.save();
  ctx.globalAlpha*=Math.min(1,(230-distance)/65);
  // Sit on the high arch of the hall, clear of the visible workbench.
  ctx.translate((left+right)/2,world.scene?.id===RESTORATION_HALL_ID?bottom:top-(portal.id==='door:'+RESTORATION_HALL_ID?112:60));
  ctx.scale(1/scale,1/scale);
  ctx.font="600 14px 'Barlow Condensed'";
  const width=Math.ceil(ctx.measureText(portal.approachLabel).width)+22;
  ctx.fillStyle='#183431ed';ctx.fillRect(-width/2,-24,width,23);
  ctx.strokeStyle='#bd9b62';ctx.lineWidth=1;ctx.strokeRect(-width/2+.5,-23.5,width-1,22);
  ctx.fillStyle='#f6e5bf';ctx.textAlign='center';ctx.textBaseline='alphabetic';
  ctx.fillText(portal.approachLabel,0,-7);
  ctx.restore();
 }
}
