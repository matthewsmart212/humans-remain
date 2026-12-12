import {hotBillet} from './terrace-belt';

// Local coordinates in terrace-foundry.webp (1868 × 776). Reuse the painted
// chain, ore, hoist wheel and cast as moving sprites without a second atlas.
type Context=CanvasRenderingContext2D;
type Art=HTMLImageElement;
const clamp=(p:number)=>Math.max(0,Math.min(1,p));
function ramp(t:number,a:number,b:number){
 const p=clamp((t-a)/(b-a));
 return p*p*(3-2*p);
}
function path(ctx:Context,points:readonly number[]){
 ctx.beginPath();ctx.moveTo(points[0],points[1]);
 for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1]);
 ctx.closePath();
}
function oval(ctx:Context,x:number,y:number,rx:number,ry:number){
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,2*Math.PI);
}
function glow(ctx:Context,x:number,y:number,r:number,alpha:number){
 if(alpha<=0)return;
 ctx.save();ctx.translate(x,y);ctx.scale(r,r);ctx.globalAlpha*=alpha;
 const light=ctx.createRadialGradient(0,0,0,0,0,1);
 light.addColorStop(0,'#fff795');light.addColorStop(.35,'#ff8c28a8');light.addColorStop(1,'#fc410000');
 ctx.fillStyle=light;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
function ore(ctx:Context,image:Art,x:number,y:number,scale:number,angle:number){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(scale,scale);
 oval(ctx,0,0,14,16);ctx.clip();ctx.drawImage(image,1038,401,37,35,-18.5,-17.5,37,35);
 ctx.restore();
}
function drawHoist(ctx:Context,image:Art,t:number){
 // The hook pauses above the shaft before traversing to the hopper. The
 // sheave follows cable payout in both directions, including during braking.
 const overHopper=ramp(t,1.6,3.02)-ramp(t,4.85,6.25);
 const paidOut=1-ramp(t,0,1.6)+ramp(t,6.25,7.94);
 const tip=ramp(t,3,3.4)-ramp(t,4.26,4.74);
 const load=1-ramp(t,3.36,4.16)+ramp(t,7.9,8);
 const anchor=1393-350*overHopper;
 // Deflect the cable as the trolley accelerates. A short damped swing
 // as it brakes settles before the first piece of ore rolls over the lip.
 const phase=t<4?overHopper:1-overHopper;
 const shift=Math.sin(phase*Math.PI*2)*(t<4?11:-9);
 const x=anchor+shift,y=207+567*paidOut;
 ctx.save();ctx.translate(1650,97);ctx.scale(.86,1);oval(ctx,0,0,66,66);ctx.clip();
 ctx.rotate(paidOut*8.55-overHopper*5.4);ctx.scale(1/.86,1);
 ctx.drawImage(image,1591,28,118,138,-59,-69,118,138);ctx.restore();
 // The foreground rail and the ball atop its middle post cover the dipper
 // as the cable follows it into the dark.
 ctx.save();
 path(ctx,[972,60,1560,60,1560,674,1424,674,1424,662,1419,655,
  1408,655,1402,662,1402,674,1250,674,972,500]);ctx.clip();
 ctx.beginPath();ctx.moveTo(anchor,122);ctx.lineTo(x,y-14);
 ctx.lineWidth=9;ctx.strokeStyle='#090d13';ctx.stroke();
 ctx.lineWidth=4;ctx.strokeStyle='#5c6266';ctx.stroke();
 ctx.save();ctx.translate(anchor,113);oval(ctx,0,0,31,31);ctx.clip();
 ctx.drawImage(image,1013,77,65,65,-32,-32,65,65);ctx.restore();
 // Leave the line taut while the bucket is down below the parapet.
 if(y-65>=674){ctx.restore();return}
 ctx.globalAlpha*=1-.59*ramp(y,412,640);
 ctx.drawImage(image,1021,140,36,65,x-19,y-65,36,65);
 ctx.save();ctx.translate(x,y);
 // Lift the open end while travelling. The dipper tips about its trunnion
 // while the handle stays vertical, then rights itself before slewing back.
 ctx.translate(25,85);ctx.rotate(1.52*(1-tip));ctx.translate(-1065,-292);
 path(ctx,[987,266,1078,212,1146,212,1146,377,1059,377,1039,367,987,318]);
 ctx.clip();
 ctx.drawImage(image,986,214,162,162,986,214,162,162);
 ctx.save();ctx.translate(1032,316);ctx.rotate(-.56);
 oval(ctx,1,0,30,56);
 const inside=ctx.createLinearGradient(-26,0,30,0);
 inside.addColorStop(0,'#212632');inside.addColorStop(.45,'#0f141c');inside.addColorStop(1,'#050810');
 ctx.fillStyle=inside;ctx.fill();ctx.strokeStyle='#3c4756';ctx.lineWidth=3;ctx.stroke();ctx.clip();
 if(load>0){
  ctx.drawImage(image,985,467,148,37,-47,58-load*66,96,65);
  ore(ctx,image,9,57-load*68,.86,.5);
  ore(ctx,image,-17,60-load*58,.81,-.5);
 }
 ctx.restore();
 ctx.restore();
 // Replay just the original shackle and arched handle over the tilting tub.
 ctx.save();ctx.translate(x-1040,y-207);
 path(ctx,[1011,253,1016,216,1027,211,1027,199,1052,199,1052,211,1071,220,
  1088,239,1112,275,1099,289,1075,246,1057,231,1046,227,1031,224,1021,248]);
 ctx.clip();ctx.drawImage(image,1010,198,104,93,1010,198,104,93);
 ctx.restore();
 ctx.restore();
 // Each stone leaves the rim once, accelerates and lands in the bin.
 for(let i=0;i<9;i++){
  const u=(t-3.34-i*.095)/.35;
  if(u<0||u>1.41)continue;
  const dx=(i*23%63)-6,bounce=Math.max(0,(u-1)/.41);
  const y=u<1?347+18*u+116*u*u:481-56*bounce*(1-bounce);
  ore(ctx,image,1037+dx*u,y,.67+(i%3)*.12,i+u*3);
 }
 // A brief cloud of ore dust comes away from the impact, never the lip.
 if(t>3.69&&t<5.16){
  ctx.save();
  const dust=ctx.createRadialGradient(0,0,0,0,0,1);
  dust.addColorStop(0,'#d8c1a77c');dust.addColorStop(1,'#96857400');ctx.fillStyle=dust;
  for(let i=0;i<5;i++){
   const a=(t-3.69-i*.19)/.7;
   if(a<0||a>1)continue;
   const r=22+a*33;
   ctx.save();ctx.translate(1060+(i%2?1:-1)*(19+52*a),471-61*a);
   ctx.globalAlpha*=.75*Math.sin(a*Math.PI);ctx.scale(r,r*.72);ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  ctx.restore();
 }
}

function drawFeed(ctx:Context,image:Art,t:number){
 // A belt with two pockets, clipped behind the hopper and furnace mouth.
 ctx.save();
 path(ctx,[802,518,977,518,997,553,811,553]);ctx.clip();
 const left=(ramp(t,3.62,5.95)*306)%153;
 for(let i=0;i<3;i++){
  const x=802-left+i*153;
  ctx.drawImage(image,817,518,153,35,x,518,154,35);
 }
 ctx.restore();
}

function drawCast(ctx:Context,image:Art,t:number,seconds:number){
 const heat=ramp(t,4.56,5.73)*(1-ramp(t,7.26,8));
 const fire=.24+.08*Math.sin(seconds*Math.PI*6.75)+.05*Math.sin(seconds*Math.PI*11.25)+heat*.35;
 glow(ctx,586,433,170,fire);
 // Brief cinders trail the draught back under the arch.
 ctx.save();
 const alpha=ctx.globalAlpha;
 for(let i=0;i<5;i++){
  const a=(seconds*(.875+i*.125)+i*.37)%1;
  const x=558+i*13+9*Math.sin(a*5+i),y=435-a*(45+i*7);
  ctx.fillStyle=a<.55?'#fff8bd':'#ff9b31';
  ctx.globalAlpha=alpha*fire*1.2*Math.sin(Math.PI*a);ctx.fillRect(x,y,4-2*a,6-3*a);
 }
 ctx.restore();
 // Rebuild the small parts of the stone and receiving deck hidden behind
 // the painted stream. All sampling stays inside the original texture.
 // Sample one course of bricks and mask its edges at mortar joints.
 ctx.drawImage(image,711,575,36,42,760,575,36,42);
 ctx.save();
 path(ctx,[746,615,846,615,782,731,681,731]);ctx.clip();
 ctx.drawImage(image,566,661,69,57,681,615,165,116);
 ctx.fillStyle='#080b10a1';ctx.fillRect(681,615,165,116);
 ctx.restore();

 // At the distal end, the same cast leaves the mould and enters the
 // incline. Its front intersects the seam at y=740 after 15/46 seconds.
 const fill=ramp(t,5.8,7.31);
 // Convert the belt's 72 px/s and 0.541 slope to the scale of this sprite.
 const offset=t<2.65?46.14*t:-113*(1-ramp(t,2.65,3.46));
 // The roller throat is offset slightly to the left of the pour. The
 // short transfer puts both ends at x≈715, matching belt centre x=732.
 const transfer=offset>0?16.8*ramp(offset,0,15):0;
 const hot=t<2.65?1-ramp(t,.25,2.45):fill;
 if(hot>0)glow(ctx,770-offset*.68-transfer,676+offset,118,.42*hot);
 ctx.save();
 path(ctx,[746,615,851,615,774,740,661,740]);ctx.clip();
 ctx.translate(-.681*offset-transfer,offset);
 // An empty mould advances under the lip as the previous one leaves.
 if(t>=2.65&&fill<1){
  ctx.save();ctx.translate(783,622);ctx.transform(.64,0,-.32,1.065,0,0);
  ctx.translate(-495,-622);
  path(ctx,[494,621,578,621,578,635,534,720,431,720,435,699]);ctx.clip();
  ctx.drawImage(image,428,620,152,102,428,620,152,102);ctx.restore();
 }
 if(t<2.65||fill>0){
  // The liquid spreads from the impact under the runner to both ends
  // of the mould. Retain the painted iron at the edge until completely full.
  const level=t<2.65?1:fill;
  ctx.save();ctx.translate(742,726);ctx.scale(1.055,.732);
  if(level<1){
   oval(ctx,36,-91,92*level,114*level);ctx.clip();
   ctx.globalAlpha*=Math.min(1,level*3);
  }
  hotBillet(ctx,1);ctx.restore();
 }
 ctx.restore();
 // Close the tap between batches while leaving the runner incandescent.
 const flow=ramp(t,5.49,5.83)*(1-ramp(t,7.32,7.61));
 ctx.save();ctx.globalAlpha*=.46*(1-flow);
 path(ctx,[600,454,659,455,671,474,798,536,797,563,787,575,770,575,758,548,611,482]);
 const slag=ctx.createLinearGradient(635,466,786,551);
 slag.addColorStop(0,'#c44810');slag.addColorStop(.25,'#552219');slag.addColorStop(.85,'#581611');slag.addColorStop(1,'#300f10');
 ctx.fillStyle=slag;ctx.fill();ctx.restore();
 glow(ctx,642,480,78,fire*.98);
 glow(ctx,779,553,52,fire*.73);
 if(flow<=0)return;
 // Highlights travel down the runner, then break into sparks where
 // the thin stream hits the mould.
 ctx.save();
 ctx.globalAlpha*=flow;
 ctx.lineWidth=3;ctx.strokeStyle='#fff59798';ctx.beginPath();
 for(let i=0;i<3;i++){
  const a=(t*1.65+i/3)%1;
  const x=643+106*a,y=477+54*a+(i-1)*3;
  ctx.moveTo(x,y);ctx.lineTo(x+13,y+6.7);
 }
 ctx.stroke();ctx.restore();
 const bottom=568+92*flow;
 ctx.save();ctx.translate(779,568);ctx.scale(.88+.12*Math.sin(t*32),flow);
 path(ctx,[-12,-5,11,-5,7,37,4,94,-4,94,-7,35]);ctx.clip();
 ctx.drawImage(image,764,567,30,96,-15,-1,30,96);ctx.restore();
 glow(ctx,779,bottom,58,.78*flow);
 if(flow>.95){
  ctx.save();ctx.globalAlpha*=ramp(flow,.95,1);
  for(let i=0;i<9;i++){
   const p=(t*(2.25+i*.076)+i*.36)%1,dx=(i%2?1:-1)*(16+i*6);
   const x=779+p*dx,y=bottom-(98+19*(i%4))*p*(1-p);
   ctx.fillStyle=p<.56?'#fff9b7':'#ff841d';
   ctx.fillRect(x,y,4-2*p,(6-4*p)*(p>.5?1:-1));
  }
  ctx.restore();
 }
}

function chimney(ctx:Context,seconds:number){
 ctx.save();
 const plume=ctx.createRadialGradient(0,0,0,0,0,1);
 plume.addColorStop(0,'#c6ceda91');plume.addColorStop(.52,'#a9b0bb6a');plume.addColorStop(1,'#9faabc00');
 ctx.fillStyle=plume;
 const alpha=ctx.globalAlpha;
 for(let i=0;i<5;i++){
  const age=(seconds*.375+i*.2)%1,r=12+age*34;
  ctx.save();ctx.globalAlpha=alpha*.4*Math.sin(age*Math.PI);
  ctx.translate(862+age*151,26-65*age+Math.sin(age*8+i)*9);
  ctx.scale(r*1.25,r*.83);ctx.fillRect(-1,-1,2,2);ctx.restore();
 }
 ctx.restore();
}

export function drawTerraceFoundry(ctx:Context,image:Art,cast:number,seconds:number){
 // The shaft and hopper keep charging the furnace between rail deliveries.
 const t=seconds%8;
 // Keep the original transparency through the gantry. Wind a hole around
 // the parked bucket and loose ore so no second load can remain suspended.
 ctx.save();
 ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(1868,0);ctx.lineTo(1868,776);ctx.lineTo(0,776);ctx.closePath();
 ctx.moveTo(985,139);ctx.lineTo(985,436);ctx.lineTo(1145,436);ctx.lineTo(1145,139);ctx.closePath();
 ctx.clip();ctx.drawImage(image,0,0,1868,776);ctx.restore();
 drawHoist(ctx,image,t);
 drawFeed(ctx,image,t);
 drawCast(ctx,image,cast,seconds);
 chimney(ctx,seconds);
}
