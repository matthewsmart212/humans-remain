// Source-space cutouts of the terrace artwork. Geometry stays in each original
// sprite's pixels until the renderer scales the fixture to its surveyed bounds.
type Context=CanvasRenderingContext2D;
type Sprite=HTMLImageElement;
type Ring=readonly {x:number;y:number}[];
const polygon=(...pairs:[number,number][]):Ring=>pairs.map(([x,y])=>({x,y}));
const smooth=(t:number,start:number,end:number)=>{
 const u=Math.max(0,Math.min(1,(t-start)/(end-start)));
 return u*u*(3-2*u);
};
function clip(ctx:Context,rings:readonly Ring[]){
 const native=ctx as Context&{clipStaticCompoundPath?:(shape:readonly Ring[])=>void};
 if(native.clipStaticCompoundPath){native.clipStaticCompoundPath(rings);return}
 ctx.beginPath();
 for(const ring of rings){
  ctx.moveTo(ring[0].x,ring[0].y);
  for(let i=1;i<ring.length;i++)ctx.lineTo(ring[i].x,ring[i].y);
  ctx.closePath();
 }
 ctx.clip();
}

const pressFrame=[
 polygon([0,0],[752,0],[752,686],[0,686]),
 // Opposite winding leaves the punch, billet and output rollers free.
 polygon([210,336],[210,416],[199,433],[198,462],[307,462],[318,441],[312,416],[312,336]),
 polygon([529,484],[529,555],[688,555],[688,484]),
];
const dieWindow=[polygon([197,409],[317,409],[317,465],[197,465])];
const billet=[polygon([201,460],[203,436],[223,419],[307,419],[315,440],[301,461])];

function flywheel(ctx:Context,image:Sprite,t:number){
 // Rotate in the wheel's plane, with the bearing and polished rim fixed.
 ctx.save();
 ctx.translate(537,316);ctx.scale(79,142);
 ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.clip();
 ctx.rotate(Math.PI*t);ctx.scale(1/79,1/142);
 ctx.drawImage(image,452,168,170,296,-85,-148,170,296);
 ctx.restore();
 ctx.save();
 ctx.beginPath();ctx.ellipse(540,317,27,41,0,0,Math.PI*2);ctx.clip();
 ctx.drawImage(image,508,273,66,89,508,273,66,89);
 ctx.restore();
}
function impact(ctx:Context,t:number){
 const age=t-1.02;
 if(age<0||age>.4)return;
 ctx.save();
 ctx.globalAlpha*=1-age/.4;
 ctx.strokeStyle='#ffb649';ctx.lineWidth=3;
 ctx.beginPath();
 for(let i=0;i<10;i++){
  const side=i%2?1:-1;
  const vx=side*(62+i*17),vy=-125-(i*111%220);
  const x=259+side*41+vx*age,y=424+vy*age+580*age*age;
  ctx.moveTo(x,y);ctx.lineTo(x-vx*.035,y-(vy+1160*age)*.035);
 }
 ctx.stroke();ctx.restore();
}

/** At the back of the press the return rollers feed the die. The right
 * column hides the billet as it transfers onto the adjacent pickup bed. */
export function drawTerracePress(ctx:Context,image:Sprite,t:number){
 const stroke=smooth(t,.6,1.06)-smooth(t,1.2,1.62);
 const delivery=smooth(t,1.7,2.27);
 const entry=smooth(t,0,.47);
 ctx.save();
 // The press bed and hydraulic shaft are revealed during travel.
 ctx.drawImage(image,227,220,77,50,217,331,90,43);
 ctx.drawImage(image,208,469,83,26,195,431,126,33);
 ctx.fillStyle='#1718198c';ctx.fillRect(195,431,126,27);
 ctx.fillStyle='#b7b69d';ctx.fillRect(195,458,126,2);
 ctx.save();clip(ctx,pressFrame);
 ctx.drawImage(image,0,0,752,686);
 ctx.restore();
 // Continue the exposed right-hand roller across the section under the load.
 ctx.drawImage(image,691,513,21,8,529,513,159,8);
 for(let i=0;i<5;i++)ctx.drawImage(image,685,521,32,35,529+i*31.7,521,33,35);
 ctx.save();
 if(entry>0&&delivery<1){
  clip(ctx,dieWindow);
  ctx.translate(259+129*delivery,462-54*(1-entry));
  ctx.scale(.86+.14*smooth(t,.95,1.1),1.14-.14*smooth(t,.95,1.1));
  ctx.translate(-259,-462);
  clip(ctx,billet);
  ctx.drawImage(image,198,416,120,48,198,416,120,48);
 }
 ctx.restore();
 ctx.drawImage(image,211,336,101,62,211,336+39*stroke,101,62);
 flywheel(ctx,image,Math.max(t,0));
 impact(ctx,t);
 ctx.restore();
}

const craneIngot=[polygon([29,498],[39,452],[46,435],[151,435],[157,442],[167,498],[164,502],[31,502])];
const leftJaw=[polygon([0,370],[98,370],[98,412],[44,433],[30,458],[28,485],[31,510],[0,510])];
const rightJaw=[polygon([98,370],[198,370],[198,510],[165,510],[167,485],[164,458],[151,433],[98,412])];
const gripPin=[polygon([68,331],[124,331],[124,370],[115,409],[78,409],[68,370])];
const craneBase=[polygon([708,0],[1023,0],[1023,719],[545,719],[545,319],[656,319],[656,72],[708,72])];
const cable=[polygon([120,154],[730,38],[730,53],[120,170])];
const boom=[polygon([96,174],[189,163],[656,147],[656,268],[96,234])];
const tip=[polygon([53,140],[124,140],[124,236],[118,246],[118,258],[73,258],[73,236],[53,236])];

/** Ingot origin is the middle of its bottom edge, also used by the wagon. */
export function drawTerraceIngot(ctx:Context,image:Sprite,x:number,y:number,width=38,height=17){
 ctx.save();
 ctx.translate(x,y);ctx.scale(width/138,height/68);ctx.translate(-98,-502);
 clip(ctx,craneIngot);
 ctx.drawImage(image,29,434,138,68,29,434,138,68);
 ctx.restore();
}

const xScale=1023/299,yScale=719/183;
const pickX=(825+606*184/752-974)*xScale;
const pickY=(625+551*164/686-609)*yScale;
const barWidth=38*xScale,barHeight=17*yScale;
const jawWidth=barWidth/138;
const intake=[polygon([-89,451],[130,451],[130,590],[-124,590],[-124,548],[-89,525])];

function jaw(ctx:Context,image:Sprite,x:number,bottom:number,opening:number){
 ctx.save();ctx.translate(x,bottom);ctx.scale(jawWidth,1);
 ctx.translate(-97,-502);
 for(const side of [-1,1]){
  ctx.save();ctx.translate(97,391);ctx.rotate(-side*opening*.18);ctx.translate(-97,-391);
  clip(ctx,side<0?leftJaw:rightJaw);
  ctx.drawImage(image,0,370,198,140,0,370,198,140);
  ctx.restore();
 }
 ctx.save();clip(ctx,gripPin);
 ctx.drawImage(image,68,331,56,80,68,331,56,80);
 ctx.restore();
 ctx.restore();
}

function drawBoom(ctx:Context,image:Sprite,x:number,y:number){
 // Independent tackle keeps the stay taut and the pulley circular, even
 // when we see the end of the truss almost head-on.
 ctx.save();
 ctx.transform((678-x)/560,(206-y)/560,0,1,x,y-206);
 ctx.translate(-96,0);
 clip(ctx,boom);
 ctx.drawImage(image,96,147,560,121,96,147,560,121);
 ctx.restore();
 ctx.save();clip(ctx,craneBase);
 ctx.drawImage(image,0,0,1023,719);
 ctx.restore();
 ctx.save();ctx.translate(726,45);
 ctx.rotate(-Math.atan2(y-90,726-x));
 ctx.scale(Math.hypot(726-x,y-90)/Math.hypot(610,116),1);
 ctx.rotate(Math.atan2(116,610));ctx.translate(-730,-45);
 clip(ctx,cable);
 ctx.drawImage(image,120,38,610,132,120,38,610,132);
 ctx.restore();
 ctx.save();ctx.translate(x-96,y-206);
 clip(ctx,tip);ctx.drawImage(image,53,140,71,118,53,140,71,118);
 ctx.restore();
}

/** Draw the tower behind the wagon and the grab in front of the wagon.
 * Turning towards the camera shortens the arm in projection. The sling
 * unwinds independently, with a small lag on acceleration and braking. */
export function drawTerraceCrane(ctx:Context,image:Sprite,t:number,slot:number,pass?:'tower'|'hoist'){
 const out=smooth(t,3.6,5.35),back=smooth(t,6.7,8);
 const parked=1-smooth(t,1.46,2.75)+back;
 const destination=(1064+42*slot-974)*xScale;
 const angle=Math.acos((760-destination)/(760-pickX))*(out-back)+.57*parked;
 const tipX=760-(760-pickX)*Math.cos(angle);
 const tipY=206+94*Math.sin(angle);
 if(pass!=='hoist')drawBoom(ctx,image,tipX,tipY);
 if(pass==='tower')return;
 const sway=-8*Math.sin(2*Math.PI*out)+5*Math.sin(2*Math.PI*back);
 const x=tipX+sway;
 const approach=smooth(t,2.37,2.92)-smooth(t,3.16,3.8);
 const lower=smooth(t,5.29,6)-smooth(t,6.19,6.83);
 const y=461+(pickY-461)*approach+((781-609)*yScale-461)*lower+
   (tipY-206)*.67*(1-lower);
 const grip=smooth(t,2.9,3.13)-smooth(t,6,6.19);
 // Add actual chain links as the hoist unwinds. Only the last link is cropped.
 const span=y-166-(tipY+47);
 ctx.save();
 ctx.transform(1,0,sway/span,1,tipX,tipY+47);
 for(let offset=0;offset<span;offset+=53){
  const h=Math.min(54,span-offset+1);
  ctx.drawImage(image,78,262,38,h,-19,offset,38,h);
 }
 ctx.restore();

 if(t>2.03&&t<3.16){
  ctx.save();clip(ctx,intake);
  const feed=pickX-192*(1-smooth(t,2.03,2.75));
  ctx.fillStyle='#000000a0';ctx.fillRect(feed-barWidth/2-3,pickY-16,barWidth+6,20);
  drawTerraceIngot(ctx,image,feed,pickY,barWidth,barHeight);
  ctx.restore();
 }else if(t>=3.16&&t<6){
  drawTerraceIngot(ctx,image,x,y,barWidth,barHeight);
 }
 jaw(ctx,image,x,y,1-grip);
}
