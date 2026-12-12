import {yardkeeperDefeated} from './depot-raid-state';
import {PATCH_SCENERY_FRAMES} from './patch-art';
import {RESTORATION_HALL_ID} from './robot-yard-rooms';
import {STEP,type World} from './survival-engine';

type Context=CanvasRenderingContext2D;
type Images=Record<string,HTMLImageElement>;
type Draw={y:number;draw:()=>void};

const smooth=(x:number)=>{
 const a=Math.max(0,Math.min(1,x));
 return a*a*(3-2*a);
};

const shade='#080711';
function light(ctx:Context,x:number,y:number,rx:number,ry:number,tint:string,power:number){
 if(power<.002)return;
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
 ctx.globalAlpha*=power;ctx.globalCompositeOperation=tint===shade?'source-over':'screen';
 const glow=ctx.createRadialGradient(0,0,0,0,0,1);
 glow.addColorStop(0,tint);glow.addColorStop(.32,tint+'9a');glow.addColorStop(1,tint+'00');
 ctx.fillStyle=glow;ctx.fillRect(-1,-1,2,2);ctx.restore();
}

const contour=(...points:[number,number][])=>[points.map(([x,y])=>({x,y}))];
function clip(ctx:Context,path:ReturnType<typeof contour>){
 const native=ctx as Context&{clipStaticCompoundPath?:(p:typeof path)=>void};
 if(native.clipStaticCompoundPath){native.clipStaticCompoundPath(path);return}
 ctx.beginPath();
 path[0].forEach(({x,y},i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
 ctx.closePath();ctx.clip();
}

// The steel sleeve and contact probe are cut from the room painting. The
// sleeve rotates at the fixed elbow, the feed travels independently inside it.
const probe=contour([902,349],[915,349],[916,354],[921,358],[920,369],[914,375],
 [913,382],[910,394],[907,394],[904,381],[903,374],[897,370],[897,359],[902,355]);
const probeWell=contour([901,341],[915,341],[917,353],[922,357],[922,370],[916,376],
 [914,383],[911,396],[905,396],[902,383],[901,375],[895,370],[895,357],[900,353]);
function calibrate(ctx:Context,room:HTMLImageElement,t:number){
 const phase=t%6,engaged=smooth((phase-.25)/1.12)-smooth((phase-2.45)/1.15);
 if(engaged<=0)return;
 // Blend both sides of the recess so the blue light continues behind the probe.
 ctx.save();clip(ctx,probeWell);ctx.drawImage(room,886,341,10,57,895,340,28,57);
 ctx.globalAlpha*=.37;ctx.drawImage(room,922,341,8,57,895,340,28,57);ctx.restore();
 ctx.save();ctx.translate(908,334);ctx.rotate(.36*engaged);
 const travel=14*engaged;
 ctx.drawImage(room,903,339,10,13,-5,5,10,13+travel);
 ctx.translate(-908,travel-334);clip(ctx,probe);
 ctx.drawImage(room,895,349,27,46,895,349,27,46);
 ctx.restore();
 const test=phase-1.44;
 if(test<=0||test>=.94)return;
 const pulse=Math.sin(test*Math.PI/.94)*(.74+.26*Math.sin(test*47));
 light(ctx,882,403,62,53,'#4bc4ff',.56*pulse);
 light(ctx,882,403,17,14,'#d7ffff',pulse);
 ctx.save();ctx.translate(882,403);ctx.lineWidth=1.7;ctx.strokeStyle='#f5ffff';
 for(let i=0;i<7;i++){
  const age=(test*2.8+i/7)%1;
  const dx=Math.cos(i*13.4)*22,dy=-9-i%4*6;
  ctx.globalAlpha=pulse*(1-age);
  ctx.beginPath();ctx.moveTo(dx*age,dy*age+18*age*age);
  ctx.lineTo(dx*(age+.16),dy*(age+.16)+18*(age+.16)**2);ctx.stroke();
 }
 ctx.restore();
}

// This is the same three-pin W-6 pictured in Patch's field scanner. A red
// interlock outranks scan progress. The bench goes dark on collection.
function servo(ctx:Context,sheet:HTMLImageElement,w:World,t:number){
 const locked=!yardkeeperDefeated(w);
 const tint=locked?'#ff4426':w.patchQuest?.depotCabinetScanned?'#56ebff':'#ffb43d';
 const pulse=.84+.16*Math.cos(t*3.4);
 ctx.save();ctx.translate(769,430);
 light(ctx,3,-1,58,15,shade,.89);
 light(ctx,0,0,36,8,shade,.98);
 light(ctx,0,-25,88,85,tint,.31*pulse);
 ctx.drawImage(sheet,...PATCH_SCENERY_FRAMES.gear,-36,-64,72,71);
 ctx.restore();
 // Small status lamp built into the cast-brass clamp on the drawer below.
 ctx.save();ctx.translate(771,454);
 light(ctx,1,3,23,24,shade,.98);
 const rim=ctx.createLinearGradient(-7,-13,7,13);
 rim.addColorStop(0,'#ffdc91');rim.addColorStop(.33,'#684128');rim.addColorStop(.68,'#dea863');rim.addColorStop(1,'#482d1e');
 ctx.fillStyle=rim;ctx.beginPath();ctx.ellipse(0,0,15,15,0,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#26180f';ctx.lineWidth=1.3;ctx.stroke();
 const glass=ctx.createRadialGradient(0,-1,0,0,-1,12.5);
 glass.addColorStop(0,'#fff5c9');glass.addColorStop(.31,tint);glass.addColorStop(.66,tint);
 glass.addColorStop(.91,'#281718');glass.addColorStop(1,'#160e0b');
 ctx.fillStyle=glass;ctx.beginPath();ctx.ellipse(0,0,12,12,0,0,Math.PI*2);ctx.fill();
 if(locked){
  ctx.strokeStyle='#42100b';ctx.lineWidth=2;
  ctx.beginPath();ctx.ellipse(0,-2,3.4,4.5,0,0,Math.PI*2);ctx.stroke();
  ctx.fillStyle='#42100b';ctx.fillRect(-5,-2,10,7);
 }
 ctx.fillStyle='#ffffdfc0';ctx.beginPath();ctx.ellipse(-4,-8,2.6,1.3,0,0,Math.PI*2);ctx.fill();
 light(ctx,0,0,41,38,tint,.41*pulse);
 ctx.restore();
}

function bench(ctx:Context,room:HTMLImageElement,sheet:HTMLImageElement|undefined,w:World,t:number){
 calibrate(ctx,room,t);
 for(const x of [676,870]){
  light(ctx,x,305,46,23,'#8feaff',.61);
  light(ctx,x,380,85,102,'#47caff',.18+.04*Math.sin(t*2+x));
 }
 if(!w.patchQuest?.servoClaimed&&sheet)servo(ctx,sheet,w,t);
}

// The playable room uses a 1536 × 1024 painting, scaled by its scene width.
// Feet on the walkable floor sort in front of the moving inspection bench.
export function addHallBench(ctx:Context,images:Images,w:World,draws:Draw[]){
 if(w.scene?.id!==RESTORATION_HALL_ID)return;
 const room=images[w.scene.terrain.key];
 if(!room)return;
 const scale=w.scene.width/1536,t=w.weather?.reducedMotion?0:w.tick*STEP;
 draws.push({y:scale*503,draw:()=>{
  ctx.save();ctx.scale(scale,scale);bench(ctx,room,images.patchScenery,w,t);ctx.restore();
 }});
}

// Trace the opening behind the first pair of pillars in terrace-hall.webp.
// Window coordinates start at (656,380) on the 1913 × 776 exterior painting.
const opening=contour([160,127],[162,108],[170,93],[183,80],[204,68],[229,59],
 [262,53],[300,51],[338,53],[370,59],[395,68],[416,80],[430,94],[438,108],
 [440,127],[440,217],[435,220],[435,230],[439,233],[439,273],[449,279],
 [468,279],[468,293],[476,300],[485,300],[485,303],[499,314],[524,314],
 [524,344],[80,344],[80,314],[104,314],[117,303],[117,300],[125,300],
 [134,293],[134,279],[154,279],[160,273],[160,233],[165,230],[165,220],[160,217]);

export function drawHallView(ctx:Context,images:Images,w:World,cameraX:number,t:number,night:number){
 const room=images.terraceHallView;
 if(!room)return;
 ctx.save();ctx.translate(478,6);ctx.scale(561/1913,222/776);ctx.translate(656,380);
 ctx.save();clip(ctx,opening);
 // The room moves a few pixels behind the stonework as the player walks by.
 // Shear just the floor to keep the near sill fixed and the far edge flush.
 const shift=w.weather?.reducedMotion?0:Math.max(-16,Math.min(16,(cameraX-758.5)*.12));
 const zoom=.396,horizon=220;
 ctx.save();ctx.translate(300+shift,horizon);ctx.scale(zoom,zoom);ctx.translate(-768,-510);
 ctx.drawImage(room,220,68,1096,444,220,68,1096,444);
 bench(ctx,room,images.terraceHallServo,w,t);
 ctx.restore();
 ctx.save();ctx.translate(300+shift,horizon);
 ctx.transform(1,0,-shift/124,1,0,0);
 ctx.drawImage(room,128,510,1280,440,-640*zoom,0,1280*zoom,125);
 ctx.restore();
 // Shade the reveals and catch the two warm lanterns across the front step.
 const depth=ctx.createLinearGradient(0,52,0,345);
 depth.addColorStop(0,'#070a10f8');depth.addColorStop(.24,'#0b11194f');
 depth.addColorStop(.52,'#0b182322');depth.addColorStop(.86,'#0e0e1b46');
 depth.addColorStop(1,'#0a0c17bd');ctx.fillStyle=depth;ctx.fillRect(70,49,460,305);
 const side=ctx.createLinearGradient(147,0,452,0);
 side.addColorStop(0,'#09090e9c');side.addColorStop(.24,'#070f190f');side.addColorStop(.76,'#070f190f');side.addColorStop(1,'#09090e9c');
 ctx.fillStyle=side;ctx.fillRect(70,49,460,305);
 for(const sign of [-1,1]){
  light(ctx,300+sign*139,278,46,22,shade,.88);
  light(ctx,300+sign*174,306,48,23,shade,.76);
  light(ctx,300+sign*204,338,46,18,shade,.83);
  light(ctx,300+sign*123,306,45,29,'#ffad39',.28+.17*night);
  light(ctx,300+sign*128,308,23,7,'#ffcb65',.37+.13*night);
 }
 for(const x of [264,340])light(ctx,x+shift*.69,242,21,52,'#35c7ff',.28+.14*night);
 ctx.restore();
 ctx.drawImage(room,407,952,722,42,80,336,444,25);
 for(const x of [88,516])light(ctx,x,348,85,36,shade,.61);
 ctx.restore();
}
