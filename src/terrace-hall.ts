import {yardkeeperDefeated} from './depot-raid-state';
import {PATCH_SCENERY_FRAMES} from './patch-art';
import type {FoliageViewport} from './foliage-renderer';
import {drawHallWater} from './hall-water';
import {yardOverlaps} from './yard-shell-art';
import {hallScale,RESTORATION_HALL_ID} from './robot-yard-rooms';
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

function line(ctx:Context,x:number,y:number,x2:number,y2:number,width:number,colour:string){
 ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);
 ctx.lineWidth=width;ctx.strokeStyle=colour;ctx.stroke();
}

function cable(ctx:Context,x:number,y:number,tx:number,ty:number){
 line(ctx,x,y,tx,ty,4,'#130f11');
 line(ctx,x-.5,y,tx-.5,ty,1.9,'#a76022');
 line(ctx,x-1,y,tx-1,ty,.6,'#ffcb75');
}

function shackle(ctx:Context,x:number,y:number){
 ctx.fillStyle='#442013';
 ctx.beginPath();ctx.ellipse(x,y,4.5,4.5,0,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle='#eda32e';ctx.lineWidth=1.5;
 ctx.beginPath();ctx.ellipse(x,y,3,3,0,0,Math.PI*2);ctx.stroke();
}

function weld(ctx:Context,t:number,intensity:number){
 const energy=intensity*(.9+.1*Math.cos(t*43));
 light(ctx,0,0,41,36,'#ff9524',.78*energy);
 light(ctx,0,0,12,12,'#fff9ab',energy);
 ctx.save();
 for(let i=0;i<8;i++){
  const age=(t*2.55+i/8)%1,end=age+.09;
  const dx=Math.cos(i*14.6)*29-14,dy=-24+i%4*9;
  ctx.globalAlpha=energy*(1-age);
  line(ctx,dx*age,dy*age+42*age*age,dx*end,dy*end+42*end*end,1.35,i%3?'#ffb924':'#ffffd2');
 }
 ctx.restore();
}

// Bearing centres on the four rigid cut-outs. A joint carries all the
// downstream pieces, including the contact light and the weld particles.
function arm(ctx:Context,rig:HTMLImageElement,t:number,side:number){
 const phase=(t+(side===1?0:1.35))%6.8;
 const reach=smooth((phase-.2)/1.27)-smooth((phase-3.1)/1.29);
 const contact=smooth((phase-1.44)/.18)-smooth((phase-2.95)/.15);
 const shoulder=-.06+.26*reach,elbow=-.18+.68*reach;
 const wrist=-.17+.1*reach+.06*Math.sin(phase*3.8)*contact;
 const tool=-.09-.39*reach;
 ctx.save();ctx.translate(793-side*137,300);ctx.scale(side,1);
 // A fixed bronze bearing seats the rotating shoulder on its pedestal.
 const foot=ctx.createLinearGradient(-13,0,13,0);
 foot.addColorStop(0,'#30180c');foot.addColorStop(.27,'#e49729');
 foot.addColorStop(.65,'#824212');foot.addColorStop(1,'#27140a');
 ctx.fillStyle=foot;ctx.fillRect(-12,2,24,16);
 line(ctx,-13,16,13,16,2,'#e89b36');
 ctx.rotate(shoulder);ctx.drawImage(rig,2,2,64,58,-45,-39,64,58);
 ctx.translate(-30,-26);ctx.rotate(elbow-shoulder);
 ctx.drawImage(rig,70,2,52,77,-15,-61,52,77);
 ctx.translate(15,-34);ctx.rotate(wrist-elbow);
 ctx.drawImage(rig,126,2,80,40,-12,-14,80,40);
 ctx.translate(56,16);ctx.rotate(tool-wrist);
 ctx.drawImage(rig,210,2,50,53,-10,-10,50,53);
 if(contact>0){
  ctx.translate(36,37);ctx.rotate(-tool);
  weld(ctx,t,contact);
 }
 ctx.restore();
}

function cradle(ctx:Context,rig:HTMLImageElement,t:number){
 const wave=Math.sin(t*Math.PI/3.4),y=302+wave*3;
 const scan=264-35*Math.cos(t*Math.PI/1.7);
 for(const side of [-1,1]){
  cable(ctx,793+side*26,194,793+side*11,y-53);
  shackle(ctx,793+side*26,194);
  light(ctx,793+side*107,160,20,16,'#55d8ff',.43+.16*wave);
 }
 light(ctx,793,266,87,83,'#0eafff',.24);
 ctx.drawImage(rig,0,88,256,256,793-51,y-91,102,102);
 arm(ctx,rig,t,1);arm(ctx,rig,t,-1);
 // Sweep between the two inner brass rails. Follow the ellipse so each
 // light stays on its rail as the scan reverses at the head and feet.
 const span=82*Math.sqrt(1-((scan-265)/72)**2);
 light(ctx,793,scan,span*1.4,10,'#11c5ff',.69);
 line(ctx,793-span,scan,793+span,scan,3,'#0fcffc98');
 line(ctx,793-span,scan,793+span,scan,1.2,'#c2fffe');
 for(const side of [-1,1])light(ctx,793+side*span,scan,10,10,'#52fdff',.95);
 light(ctx,793,96,27,25,'#ff361c',.31+.18*wave);
}

function intake(ctx:Context,rig:HTMLImageElement,t:number){
 const phase=t%8.4;
 const drop=smooth((phase-.35)/2.7)-smooth((phase-4.4)/2.65);
 const sway=.065*Math.sin(2*Math.PI*t/2.8);
 const extension=drop*38;
 light(ctx,214,446,52,12,shade,.4+.28*drop);
 ctx.save();ctx.translate(214,332);ctx.rotate(sway);
 cable(ctx,0,-1,0,extension+7);
 ctx.translate(0,extension);
 ctx.drawImage(rig,265,2,68,128,-35,0,68,128);
 ctx.restore();
 light(ctx,214,325,10,9,'#ffbc2d',.46+.25*Math.sin(phase*4.49));
 for(const x of [372,466]){
  light(ctx,x,445,17,10,'#ffbd4a',.41+.37*Math.sin(t*2.7+x));
 }
}

const nearPosts=[
 contour([1252,523],[1255,520],[1262,520],[1265,523],[1264,530],[1267,533],[1265,536],[1265,561],[1252,565],[1251,536],[1249,534],[1252,530]),
 contour([1400,495],[1404,491],[1410,491],[1414,494],[1414,501],[1416,504],[1413,508],[1413,529],[1400,533],[1400,509],[1398,505],[1400,501]),
];

// The cable follows the load from the overhead winch. Ease on and off
// the planks, advancing the 24 gait cells by distance to keep feet planted.
function training(ctx:Context,rig:HTMLImageElement,gait:HTMLImageElement,room:HTMLImageElement,t:number){
 const clock=(t+1.55)%8,phase=clock%4,side=clock<4?1:-1;
 const progress=smooth(phase/3.1);
 const u=side===1?progress:1-progress;
 const x=1244+156*u,y=548-34*u;
 const knotX=x+(1299-x)*.28,knotY=y-114;
 cable(ctx,1299,358,knotX,knotY);
 for(const offset of [-19,19]){
  line(ctx,knotX,knotY,x+offset,y-62,5,'#3b1912');
  line(ctx,knotX,knotY,x+offset,y-62,3,'#eb781e');
 }
 shackle(ctx,knotX,knotY);
 light(ctx,x,y,36,9,shade,.96);
 ctx.save();ctx.translate(x,y);ctx.scale(side*.47,.47);
 if(phase>3.1){
  const turn=phase>3.32;
  ctx.drawImage(rig,turn?0:256,turn?88:136,256,256,-128,-228,256,256);
 }else{
  const frame=Math.floor(progress*72)%24;
  ctx.drawImage(gait,frame%12*156,Math.floor(frame/12)*168,156,168,-104,-216,208,224);
 }
 ctx.restore();
 // The two near posts pass in front of the robot's boots.
 if(x<1295||x>1365){
  ctx.save();clip(ctx,nearPosts[x<1295?0:1]);
  ctx.drawImage(room,1246,487,176,82,1246,487,176,82);ctx.restore();
 }
 const signal=.3+.7*smooth((phase-2.76)/.36)*(1-smooth((phase-3.69)/.31));
 light(ctx,1299,349,11,11,'#ffac21',signal*.8);
 light(ctx,side===1?1164:1095,363,14,15,'#aaff21',signal);
 light(ctx,1241,643,21,22,'#65ff22',signal);
 if(side===1)light(ctx,1457,604,38,30,'#ff6d22',signal*.46);
}

// This is the same three-pin W-6 pictured in Patch's field scanner. A red
// interlock outranks scan progress. The bench goes dark on collection.
function servo(ctx:Context,sheet:HTMLImageElement,w:World,t:number){
 const locked=!yardkeeperDefeated(w);
 const tint=locked?'#ff4426':w.patchQuest?.depotCabinetScanned?'#56ebff':'#ffb43d';
 const pulse=.84+.16*Math.cos(t*3.4);
 ctx.save();ctx.translate(793,369);ctx.scale(.7,.7);
 light(ctx,3,-1,58,15,shade,.89);
 light(ctx,0,0,36,8,shade,.98);
 light(ctx,0,-25,88,85,tint,.31*pulse);
 ctx.drawImage(sheet,...PATCH_SCENERY_FRAMES.gear,-36,-64,72,71);
 ctx.restore();
 // Small status lamp built into the cast-brass clamp on the drawer below.
 ctx.save();ctx.translate(793,399);ctx.scale(.65,.65);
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

function bench(ctx:Context,rig:HTMLImageElement|undefined,sheet:HTMLImageElement|undefined,w:World,t:number){
 if(rig)cradle(ctx,rig,t);
 if(!w.patchQuest?.servoClaimed&&sheet)servo(ctx,sheet,w,t);
}

// Cull each zone independently. The gallery actors walk behind the gantry,
// while feet on the arena floor sort in front of the machinery.
export function addHallBench(ctx:Context,images:Images,w:World,draws:Draw[],view:FoliageViewport){
 if(w.scene?.id!==RESTORATION_HALL_ID)return;
 const room=images[w.scene.terrain.key];
 if(!room)return;
 const rig=images.hallMachinery,gait=images.hallTraining;
 const still=!!w.weather?.reducedMotion,t=still?0:w.tick*STEP;
 const zone=(x:number,y:number,width:number,height:number,depth:number,paint:()=>void)=>{
  if(!yardOverlaps(view,{x:x*hallScale,y:y*hallScale,width:width*hallScale,height:height*hallScale}))return;
  draws.push({y:depth*hallScale,draw:()=>{
   ctx.save();ctx.scale(hallScale,hallScale);paint();ctx.restore();
  }});
 };
 zone(560,60,475,380,430,()=>bench(ctx,rig,images.patchScenery,w,t));
 if(rig)zone(150,303,340,190,454,()=>intake(ctx,rig,t));
 zone(1060,310,470,365,660,()=>{
  if(!still)drawHallWater(ctx,t);
  if(rig&&gait)training(ctx,rig,gait,room,t);
 });
 if(!still)zone(1160,170,156,52,215,()=>{
  for(const x of [1175,1199,1226,1248]){
   const sweep=(t*.68+x*.01)%1;
   light(ctx,x+sweep*14,197,5,10,'#49f5ff',.64*Math.sin(sweep*Math.PI));
  }
 });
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
 const zoom=.48,horizon=220;
 ctx.save();ctx.translate(300+shift,horizon);ctx.scale(zoom,zoom);ctx.translate(-793,-433);
 ctx.drawImage(room,240,40,1106,395,240,40,1106,395);
 bench(ctx,images.terraceHallRig,images.terraceHallServo,w,w.weather?.reducedMotion?0:t);
 ctx.restore();
 ctx.save();ctx.translate(300+shift,horizon);
 ctx.transform(1,0,-shift/124,1,0,0);
 ctx.drawImage(room,288,433,1010,401,-505*zoom,0,1010*zoom,125);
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
 ctx.drawImage(room,690,919,208,28,80,336,444,25);
 for(const x of [88,516])light(ctx,x,348,85,36,shade,.61);
 ctx.restore();
}
