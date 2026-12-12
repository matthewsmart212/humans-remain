import {yardSteelFilter} from './robot-yard-world-style';
import {vergeGrades} from './yard-approach';

type Context=CanvasRenderingContext2D;
type Shape=readonly (readonly [number,number])[];
const slate=vergeGrades[15].filter;
const rim=vergeGrades[11].filter;
const ease=(v:number)=>{
 const t=Math.min(1,Math.max(0,v));
 return t*t*(3-2*t);
};
function oval(ctx:Context,x:number,y:number,rx:number,ry:number){
 ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);
}
function clip(ctx:Context,points:Shape){
 ctx.beginPath();ctx.moveTo(...points[0]);
 for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
 ctx.closePath();ctx.clip();
}
function feather(ctx:Context,x:number,y:number,rx:number,ry:number,light:boolean,alpha:number){
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);ctx.globalAlpha*=alpha;
 const g=ctx.createRadialGradient(0,0,0,0,0,1);
 if(light){
  ctx.globalCompositeOperation='screen';
  g.addColorStop(0,'#ffda6d');g.addColorStop(.34,'#ff931aa9');g.addColorStop(1,'#ff631300');
 }else{
  g.addColorStop(0,'#070c15');g.addColorStop(.6,'#070c15ef');g.addColorStop(1,'#070c1500');
 }
 ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
}

// The existing painting is 1536 × 1024. Isolate the masonry and the
// two iron shoes from the standing lid, including the moss at its back.
const collar:Shape=[[0,430],[549,430],[585,486],[605,514],[937,514],[969,480],
 [995,446],[1536,446],[1536,1024],[0,1024]];
const hinges:Shape[]=[[[604,463],[670,463],[669,561],[618,565],[616,526],[603,516]],
 [[855,463],[925,463],[927,516],[911,527],[909,566],[858,563],[857,512]]];
const tuft:Shape=[[157,500],[392,500],[373,599],[344,662],[327,720],[245,739],[167,663]];
const leaf:Shape=[[291,787],[322,775],[311,755],[338,767],[353,754],[358,775],
 [379,779],[373,803],[355,801],[350,824],[337,813],[295,819],[309,798]];
function weathering(ctx:Context,image:HTMLImageElement,outside:boolean){
 // Draw the original autumn leaves and tufts at the edges where the
 // paving meets the dirt. Leave the latch and climbing surface clear.
 ctx.save();
 if(outside){
  ctx.save();ctx.translate(1475,151);ctx.scale(-.81,.77);
  clip(ctx,tuft);ctx.filter=rim;ctx.drawImage(image,145,490,265,259,145,490,265,259);ctx.restore();
 }
 ctx.filter=yardSteelFilter;
 for(const [x,y,s] of outside?[[1181,800,.88],[1218,846,.62],[414,942,.68]]:[[511,917,.79],[1104,848,.92]]){
  ctx.save();ctx.translate(x,y);ctx.rotate(s*6.5);ctx.scale(s*1.08,s);
  feather(ctx,0,10,69,44,false,.65);
  ctx.translate(-337,-791);clip(ctx,leaf);ctx.drawImage(image,287,749,97,79,287,749,97,79);
  ctx.restore();
 }
 ctx.restore();
}

// Working on the lid's circular plane lets the handwheel turn independently
// of the cross braces. The rear face stays in shade as it swings upright.
function lid(ctx:Context,image:HTMLImageElement,turn:number,angle:number){
 // Both faces share a pin along the back of the opening. The top of the
 // cover travels towards the camera when flat and straight up when raised.
 const ry=193*Math.cos(angle)-267*Math.sin(angle);
 const radius=Math.max(.7,Math.abs(ry)),back=ry<0;
 ctx.save();ctx.translate(768,537+ry);
 // The cast lip remains visible even while the cover passes edge on.
 oval(ctx,0,4,333,radius+10);ctx.fillStyle='#080f15';ctx.fill();
 oval(ctx,0,0,329,radius+6);ctx.fillStyle='#6c6150';ctx.fill();
 if(radius>1){
  ctx.scale(1,(back?1:-1)*radius/328);
  oval(ctx,0,0,325,325);ctx.clip();
  ctx.filter=slate;
  ctx.drawImage(image,466,20,585,493,-328,-328,656,656);
  const sheen=ctx.createLinearGradient(-186,-280,144,266);
  sheen.addColorStop(0,'#111e36a8');sheen.addColorStop(.6,'#4f676e5c');sheen.addColorStop(1,'#18272d92');
  ctx.fillStyle=sheen;ctx.fillRect(-330,-330,660,660);
  if(!back){
   // Brass trim, rubbed bright where the latch catches.
   oval(ctx,0,0,313,313);ctx.strokeStyle='#bfa67f';ctx.lineWidth=8;ctx.stroke();
   oval(ctx,0,0,260,260);ctx.strokeStyle='#0e151a';ctx.lineWidth=10;ctx.stroke();
   // Rivets on the collar are fixed. These turn with the cover.
   for(let i=0;i<12;i++){
    const a=(i+.5)*Math.PI/6,x=286*Math.cos(a),y=286*Math.sin(a);
    oval(ctx,x,y-3,13,14);ctx.fillStyle='#111820';ctx.fill();
    oval(ctx,x-3,y+3,8,8);ctx.fillStyle='#a99878';ctx.fill();
   }
   for(const x of [-249,249]){
    ctx.fillStyle='#b39a6a';ctx.fillRect(x-20,32,40,24);
    ctx.fillStyle='#332b23';ctx.fillRect(x-12,40,25,13);
   }
  }
  // Hub centre is below the disc centre in the painted perspective.
  ctx.translate(7,52);ctx.rotate(turn*Math.PI*.56);
  oval(ctx,0,0,124,132);ctx.fillStyle='#15171a';ctx.fill();ctx.clip();
  ctx.filter=yardSteelFilter;
  ctx.drawImage(image,660,200,212,212,-124,-132,248,264);
 }
 ctx.restore();
}

export function drawDepotHatch(ctx:Context,image:HTMLImageElement,p:{x:number;y:number},width:number,amount:number,outside:boolean){
 const turn=ease(amount/.29),lift=ease((amount-.18)/.82);
 const angle=lift*Math.PI/2;
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(width/1536,width/1536);ctx.translate(-768,-730);
 // Seat the stone ring in the soil. West is overgrown, while the works
 // entrance shows an intact line of old paving further into the yard.
 feather(ctx,747,773,745,370,false,.91);
 feather(ctx,760,787,630,287,false,.95);
 ctx.save();clip(ctx,collar);
 ctx.filter=outside?slate:rim;
 ctx.drawImage(image,0,430,1536,594,0,430,1536,594);
 ctx.restore();
 weathering(ctx,image,outside);
 // Keep the interior in the warmer lamplight of the shaft. Painted bars
 // and the far wall recede into black under the near edge of the stone.
 if(lift>0){
  ctx.save();oval(ctx,766,734,314,186);ctx.clip();
  ctx.drawImage(image,447,540,640,394,447,540,640,394);
  const depth=ctx.createLinearGradient(0,545,0,918);
  depth.addColorStop(0,'#090b10dc');depth.addColorStop(.33,'#15131113');depth.addColorStop(1,'#040914c4');
  ctx.fillStyle=depth;ctx.fillRect(440,540,661,394);
  feather(ctx,553,715,172,153,true,.45*lift);ctx.restore();
  feather(ctx,483,720,180,86,true,.27*lift);
 }
 lid(ctx,image,turn,angle);
 // Fixed hinge shoes overlap the pivot for the entire throw.
 ctx.filter=yardSteelFilter;
 for(const shoe of hinges){
  ctx.save();clip(ctx,shoe);ctx.drawImage(image,595,455,340,115,595,455,340,115);ctx.restore();
 }
 // Tiny inspection window in the near latch, bright as the bolt withdraws.
 oval(ctx,769,958,29,19);ctx.fillStyle='#18171a';ctx.fill();
 oval(ctx,769,954,20,12);ctx.fillStyle='#ffbd49';ctx.fill();
 feather(ctx,769,952,99,67,true,.48+.50*turn);
 ctx.restore();
}
