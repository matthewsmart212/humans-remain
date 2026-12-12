// The bench robot and the test piece are cut from terrace-calibration.webp.
// Coordinates are local to that 973 by 653 image, including both pivot centres.
type Context=CanvasRenderingContext2D;
type Art=HTMLImageElement;
type Mask=readonly {x:number;y:number}[];
const mask=(...points:[number,number][]):Mask=>points.map(([x,y])=>({x,y}));
function clip(ctx:Context,points:Mask){
 const native=ctx as Context&{clipStaticPolygon?:(points:Mask)=>void};
 if(native.clipStaticPolygon){native.clipStaticPolygon(points);return}
 ctx.beginPath();ctx.moveTo(points[0].x,points[0].y);
 for(let i=1;i<points.length;i++)ctx.lineTo(points[i].x,points[i].y);
 ctx.closePath();ctx.clip();
}
const cavity=mask([256,325],[590,325],[590,477],[493,477],[488,465],[475,459],[460,467],[455,448],[443,440],[429,450],[429,466],[416,459],[408,467],[398,473],[384,490],[352,490],[348,513],[293,513],[290,485],[258,465]);
const light=mask([454,323],[505,323],[500,339],[489,347],[480,351],[471,348],[459,340]);
const hose=mask([294,376],[307,379],[303,393],[294,398],[286,412],[282,428],[289,443],[301,457],[303,470],[294,485],[283,477],[267,453],[261,431],[260,413],[267,396],[277,385]);
const foot=mask([281,496],[290,485],[296,486],[292,514],[305,515],[305,500],[311,487],[320,484],[331,489],[333,500],[333,514],[344,513],[346,486],[354,491],[360,507],[369,520],[281,520]);
const column=mask([293,512],[303,460],[311,427],[313,390],[358,392],[351,438],[344,513]);
const upper=mask([293,390],[303,370],[320,361],[340,365],[422,348],[435,350],[441,380],[350,415],[336,426],[317,428],[301,419],[293,405]);
const lower=mask([416,364],[422,351],[428,346],[438,345],[451,355],[506,371],[518,369],[530,373],[534,383],[530,395],[517,400],[507,397],[495,402],[443,385],[427,381],[418,375]);
const wrist=mask([510,377],[520,371],[529,375],[532,386],[531,409],[531,425],[518,427],[512,407],[510,395]);
const left=mask([516,410],[524,423],[518,428],[512,437],[515,448],[520,459],[507,452],[501,442],[498,428],[504,418]);
const right=mask([529,410],[540,415],[551,426],[549,442],[537,456],[538,435],[535,430],[529,426]);
const spool=mask([548,473],[551,467],[557,465],[562,463],[574,467],[575,473],[572,479],[575,485],[572,489],[551,489],[549,483],[552,481]);

function cut(ctx:Context,img:Art,m:Mask,x:number,y:number,w:number,h:number){
 ctx.save();clip(ctx,m);ctx.drawImage(img,x,y,w,h,x,y,w,h);ctx.restore();
}
function backdrop(ctx:Context,img:Art){
 ctx.drawImage(img,0,0,973,653);
 // Extend the vertical iron panels into the areas the arm uncovers.
 ctx.save();clip(ctx,cavity);
 ctx.drawImage(img,256,326,198,17,256,325,198,179);
 ctx.drawImage(img,402,326,51,17,454,325,51,155);
 ctx.drawImage(img,505,326,85,28,505,325,85,155);
 const shade=ctx.createLinearGradient(0,326,0,478);
 shade.addColorStop(0,'#06070d00');shade.addColorStop(.58,'#06070d4f');shade.addColorStop(1,'#06070d77');
 ctx.fillStyle=shade;ctx.fillRect(256,325,334,190);
 ctx.drawImage(img,293,316,105,8,256,401,334,5);
 cut(ctx,img,light,450,320,60,35);
 ctx.restore();
 // Clean surface underneath the spool, then the fixed socket on the left.
 ctx.drawImage(img,515,477,28,13,547,477,30,13);
 ctx.drawImage(img,549,481,27,8,504,481,28,8);
}

function ease(t:number,a:number,b:number){
 const p=Math.min(1,Math.max(0,(t-a)/(b-a)));
 return p*p*(3-2*p);
}
function testContact(ctx:Context,t:number){
 // Two short contact arcs at the terminal when the piece is seated.
 const pulse=Math.max(0,1-Math.abs(t-4.72)*7,1-Math.abs(t-5.02)*9);
 if(!pulse)return;
 ctx.save();ctx.globalAlpha*=pulse;
 const flare=ctx.createRadialGradient(503,477,0,503,477,40);
 flare.addColorStop(0,'#d7f9ff');flare.addColorStop(.16,'#72daffbc');flare.addColorStop(1,'#319aff00');
 ctx.fillStyle=flare;ctx.fillRect(463,437,80,80);
 ctx.strokeStyle='#f0ffff';ctx.lineWidth=2;
 ctx.beginPath();ctx.moveTo(485,475);ctx.lineTo(497,479);ctx.lineTo(501,474);ctx.lineTo(510,475);ctx.stroke();
 ctx.restore();
}
const span=Math.hypot(112,31),reach=Math.hypot(83,19);
export function drawCalibrationArm(ctx:Context,image:Art,t:number){
 const s=t%6,returning=t%12>=6;
 // Six seconds to seat a bobbin, six to remove and return it.
 const across=ease(s,1.75,3.22),grip=ease(s,1.05,1.3)-ease(s,4.05,4.29);
 const lift=ease(s,1.37,1.98)-ease(s,3.19,3.87);
 const down=ease(s,.38,1.03)-lift-ease(s,4.37,5.14);
 const partX=returning?518+44*across:562-44*across;
 const partY=-31*lift;
 const x=partX-6,y=375+31*down;
 // Set the shoulder tilt first, then solve two rigid links to keep the
 // fingers aligned with the bobbin throughout the stroke.
 const ax=x-194-2*(1-down),ay=501-Math.sqrt(104*104+9-(ax-320)**2);
 const dx=x-ax,dy=y-ay,d=Math.hypot(dx,dy);
 const angle=Math.atan2(dy,dx)-Math.acos((span*span+d*d-reach*reach)/(2*span*d));
 const bx=ax+span*Math.cos(angle),by=ay+span*Math.sin(angle);
 ctx.save();backdrop(ctx,image);
 ctx.save();ctx.translate(0,487);
 ctx.transform(1,0,(323-ax)/90,(487-ay)/90,0,0);ctx.translate(0,-487);
 cut(ctx,image,hose,257,374,53,114);ctx.restore();
 ctx.save();ctx.translate(320,501);ctx.rotate(Math.atan2(ax-320,501-ay)-Math.atan2(3,104));ctx.translate(-320,-501);
 cut(ctx,image,column,291,388,70,129);ctx.restore();
 cut(ctx,image,foot,278,480,95,45);
 ctx.save();ctx.translate(ax,ay);ctx.rotate(angle+Math.atan2(31,112));ctx.translate(-323,-397);
 cut(ctx,image,upper,290,346,155,86);ctx.restore();
 ctx.save();ctx.translate(bx,by);ctx.rotate(Math.atan2(y-by,x-bx)-Math.atan2(19,83));ctx.translate(-435,-366);
 cut(ctx,image,lower,412,344,125,61);ctx.restore();
 // The piece stays on the bench between strokes; its shadow stays on the
 // tabletop when the fingers lift it out of its seat.
 ctx.save();ctx.globalAlpha*=.74-.48*lift;ctx.fillStyle='#08080c';
 ctx.beginPath();ctx.ellipse(partX+1,486,16+4*lift,3,0,0,Math.PI*2);ctx.fill();ctx.restore();
 ctx.save();ctx.translate(partX-562,partY);cut(ctx,image,spool,547,461,31,31);ctx.restore();
 testContact(ctx,t%12);
 ctx.translate(x-518,y-385);
 for(const jaw of [left,right]){
  ctx.save();ctx.translate(524,417);ctx.rotate((jaw===left?1:-1)*(.28-(jaw===left?.306:.377)*grip));ctx.translate(-524,-417);
  cut(ctx,image,jaw,496,406,59,55);ctx.restore();
 }
 cut(ctx,image,wrist,509,368,25,60);
 ctx.restore();
}
