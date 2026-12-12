import {yardRailPerspective as perspective} from './robot-yard-track';

export const terraceTrainSources:Record<string,string>={
 terraceShunter:'/survival/reclamation-robot-yard/terrace-tug.webp',
};

type Pt={x:number;y:number};
type Pose=Pt&{tx:number;ty:number};
type Mesh={positions:Pt[];uv:Pt[];indices:number[]};
type Surface=CanvasRenderingContext2D&{drawTexturedMesh?:(image:HTMLImageElement,mesh:Mesh)=>void};
type Art=Record<string,HTMLImageElement>;

// Keep verticals upright through the bend. The local axes of both vehicles
// are measured along the rails, across the gauge, and up from the rail head.
function project(p:Pose,along:number,across:number,height:number):Pt{
 return {x:p.x+p.tx*along-p.ty*across,y:p.y+perspective*(p.ty*along+p.tx*across)-height};
}
function surface(){return {positions:[],uv:[],indices:[]} as Mesh}
function face(m:Mesh,a:Pt,b:Pt,c:Pt,d:Pt,ax:number,ay:number,bx:number,by:number,cx:number,cy:number,dx:number,dy:number){
 const i=m.positions.length;
 m.positions.push(a,b,c,d);
 m.uv.push({x:ax,y:ay},{x:bx,y:by},{x:cx,y:cy},{x:dx,y:dy});
 m.indices.push(i,i+1,i+2,i,i+2,i+3);
}
function paint(ctx:Surface,image:HTMLImageElement,m:Mesh){
 if(ctx.drawTexturedMesh){ctx.drawTexturedMesh(image,m);return}
 // Canvas previews have no mesh primitive. Map each triangle from the same
 // three source pins so the clipped panels meet at the same corners.
 for(let i=0;i<m.indices.length;i+=3){
  const a=m.indices[i],b=m.indices[i+1],c=m.indices[i+2];
  const A=m.positions[a],B=m.positions[b],C=m.positions[c];
  const u=m.uv[a],v=m.uv[b],w=m.uv[c];
  const s=v.x-u.x,t=v.y-u.y,l=w.x-u.x,k=w.y-u.y,det=s*k-t*l;
  if(!det||Math.abs((B.x-A.x)*(C.y-A.y)-(B.y-A.y)*(C.x-A.x))<.001)continue;
  const xx=((B.x-A.x)*k-(C.x-A.x)*t)/det,xy=((C.x-A.x)*s-(B.x-A.x)*l)/det;
  const yx=((B.y-A.y)*k-(C.y-A.y)*t)/det,yy=((C.y-A.y)*s-(B.y-A.y)*l)/det;
  ctx.save();ctx.beginPath();ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.lineTo(C.x,C.y);ctx.closePath();ctx.clip();
  ctx.transform(xx,yx,xy,yy,A.x-xx*u.x-xy*u.y,A.y-yx*u.x-yy*u.y);ctx.drawImage(image,0,0);ctx.restore();
 }
}
function stroke(ctx:Surface,a:Pt,b:Pt,width:number,colour:string){
 ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineWidth=width;ctx.strokeStyle=colour;ctx.stroke();
}
function disc(ctx:Surface,p:Pt,r:number,colour:string){
 ctx.fillStyle=colour;ctx.beginPath();ctx.arc(p.x,p.y,r,0,2*Math.PI);ctx.fill();
}
function glow(ctx:Surface,p:Pt,r:number,colour:string,alpha:number,ry=r){
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(r,ry);ctx.globalAlpha*=alpha;
 const g=ctx.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,colour);g.addColorStop(1,colour+'00');ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
}

export function drawTerraceCoupling(ctx:Surface,wagon:Pose,engine:Pose){
 const a=project(wagon,78,0,20),b=project(engine,-46,0,20);
 ctx.save();
 // Articulated drawbar between the two end beams. Anchor both pivots
 // under the frames even when the axles straddle opposite tangents.
 stroke(ctx,project(wagon,69,9,33),a,6.5,'#282522');
 stroke(ctx,project(engine,-36,9,25),b,6.5,'#282522');
 stroke(ctx,a,b,5,'#171619');stroke(ctx,a,b,3.5,'#786c5b');stroke(ctx,a,b,1.8,'#373335');
 for(const q of [a,b]){disc(ctx,q,3.5,'#231e1a');disc(ctx,q,2.4,'#7b6a53');disc(ctx,q,1,'#3d372f')}
 ctx.restore();
}

// Wheel centres follow the two actual rails. The lower half of the painted
// wheel is unobscured by the sill, so mirror it to make a full rotating rim.
function runningGear(ctx:Surface,p:Pose,art:HTMLImageElement,engine:boolean,distance:number){
 const half=engine?29:48.5,r=engine?11.6:14.85,phase=distance/r;
 for(const s of [-half,half]){
  const a=project(p,s,-11,r),b=project(p,s,11,r);
  stroke(ctx,a,b,6,'#171617');
  for(const {x,y} of [a,b]){
   // Give the tyre thickness on the far side of the wheel face.
   if(p.ty>.04){
    ctx.save();ctx.translate(x+1.45*p.ty,y-.5*p.tx);
    ctx.fillStyle='#292628';ctx.beginPath();ctx.ellipse(0,0,r*p.tx+1.45*p.ty,r,0,0,Math.PI*2);ctx.fill();ctx.restore();
   }
   ctx.save();ctx.transform(p.tx,p.ty*perspective,0,1,x,y);
   // The edge of the tyre remains visible even head-on.
   ctx.fillStyle='#19191c';ctx.beginPath();ctx.arc(0,0,r,0,Math.PI*2);ctx.fill();
   ctx.rotate(phase);
   for(let i=0;i<2;i++){
    ctx.drawImage(art,55,154,116,57,-r,0,2*r,r);
    ctx.scale(1,-1);
   }
   ctx.restore();
  }
 }
}
// Side rods turn with the wheels. Draw them over the lower frame so their
// crankpins remain visible throughout a revolution.
function crank(ctx:Surface,p:Pose,engine:boolean,distance:number){
 const half=engine?29:48.5,r=engine?11.6:14.85,phase=distance/r;
 const dx=Math.cos(phase)*r*.50,dy=Math.sin(phase)*r*.50;
 const a=project(p,dx-half,13,r-dy),b=project(p,dx+half,13,r-dy);
 if(engine){
  stroke(ctx,a,b,3.7,'#1a1717');stroke(ctx,a,b,2.5,'#a28d70');stroke(ctx,a,b,.95,'#564333');
 }
 for(const q of [a,b]){
  disc(ctx,q,engine?2.65:1.32,'#242221');
  disc(ctx,q,engine?1.94:.89,engine?'#a28458':'#827966');
  if(engine)disc(ctx,q,.87,'#382f27');
 }
}

function wagon(ctx:Surface,art:HTMLImageElement,p:Pose){
 const m=surface(),at=(x:number,y:number,z:number)=>project(p,x,y,z);
 // The deck, end beam, sill and corner straps use independent planes. The
 // visible wheel line never narrows the wooden deck to zero at the gate.
 // Retain the slight foreshortening of the painted deck when facing east.
 const back=67+10*p.ty;
 // The steel underframe continues behind both axles. Its ends ride
 // just below each corner of the deck even when seen almost end-on.
 face(m,at(-77,13,26),at(77,13,26),at(77,13,21),at(-77,13,21),241,118,373,118,373,150,241,150);
 face(m,at(77,13,26),at(77,-13,26),at(77,-13,21),at(77,13,21),241,118,373,118,373,150,241,150);
 face(m,at(-back,-15,40),at(back,-15,40),at(78,15,40),at(-78,15,40),43,2,554,2,593,68,5,68);
 for(const side of [-1,1]){
  face(m,at((back-7)*side,-15,40),at(back*side,-15,40),at(78*side,15,40),at(71*side,15,40),60,4,40,4,2,68,27,68);
 }
 face(m,at(-78,15,40),at(78,15,40),at(78,15,26),at(-78,15,26),4,68,593,68,593,119,4,119);
 if(p.ty*30>(78-back)*p.tx)face(m,at(78,15,40),at(back,-15,40),at(back,-15,26),at(78,15,26),198,68,406,68,406,119,198,119);
 for(const x of [-21,20]){
  face(m,at(x,15,38),at(x+5,15,38),at(x+5,15,24),at(x,15,24),219,78,238,78,238,133,219,133);
 }
 for(const x of [-78,71]){
  face(m,at(x,15,40),at(x+7,15,40),at(x+7,15,19),at(x,15,19),4,66,29,66,29,146,11,146);
 }
 paint(ctx,art,m);
 // A thin lip along the deck keeps the load seated on the planks.
 stroke(ctx,at(-71,14,40),at(71,14,40),.72,'#a6aaab9e');
}
function cargo(ctx:Surface,image:HTMLImageElement,p:Pose,bars:number){
 const m=surface();
 ctx.save();
 ctx.transform(p.tx,p.ty*perspective,-p.ty,p.tx*perspective,p.x,p.y-38.2);
 ctx.fillStyle='#0c0b0b82';
 for(let i=0;i<bars;i++)ctx.fillRect(42*(i-1)-20,-6,41,14);
 ctx.restore();
 for(let i=0;i<bars;i++){
  const pos=42*(i-1),at=(x:number,y:number,z:number)=>project(p,pos+x,y,37.6+z);
  // Same top and side bevels as the bar in the hoist. At the loading stop
  // the near edge lands precisely at survey y=781 on the wagon.
  const left=at(-16,6,10.75),right=at(16,6,10.75),back=at(14.5,-6,9.55),heel=at(19,6,0);
  face(m,at(-14.5,-6,9.55),back,right,left,46,435,151,435,157,459,39,459);
  face(m,left,right,heel,at(-19,6,0),39,459,157,459,166,500,30,500);
  face(m,right,back,at(19,-6,0),heel,42,459,97,459,97,500,31,500);
 }
 paint(ctx,image,m);
}
// Three matched orthographic paintings of the driverless rail tug. All pins
// are in the original 1254² survey; only the 768² runtime atlas is loaded.
const uvScale=768/1254;
function shunter(ctx:Surface,art:HTMLImageElement,p:Pose,t:number,returning:boolean,reduced:boolean,night:number){
 const bob=reduced?0:.12*Math.sin(t*15)+.075*Math.sin(t*29);
 const at=(x:number,y:number,z:number)=>project(p,x,y,z+bob),m=surface();
 // The sill sits over the axles. A dark core under the overhanging armour
 // keeps light from leaking through panel seams at oblique angles.
 const outline=[at(-46,17,15),at(43,17,15),at(47,13,15),at(47,-17,15),
  at(47,-17,43),at(41,-17,50),at(-41,-17,50),at(-46,-12,44)];
 ctx.beginPath();ctx.moveTo(outline[0].x,outline[0].y);
 for(let i=1;i<outline.length;i++)ctx.lineTo(outline[i].x,outline[i].y);
 ctx.closePath();ctx.fillStyle='#201d20';ctx.fill();
 // Recessed underframe visible below the bumper over the wheelsets.
 face(m,at(-45,15,20),at(45,15,20),at(45,15,13),at(-45,15,13),100,458,737,458,737,523,100,523);
 face(m,at(45,15,20),at(45,-15,20),at(45,-15,12),at(45,15,12),857,481,1221,481,1221,522,857,522);
 // Cast corners have real thickness. Select the far chamfer only when its
 // outward normal faces the camera. The long side contains a second lens.
 face(m,at(-43,19,43),at(43,19,43),at(43,19,16),at(-43,19,16),37,299,795,299,795,524,37,524);
 face(m,at(47,15,43),at(47,-15,43),at(47,-15,16),at(47,15,16),857,299,1226,299,1226,524,857,524);
 face(m,at(43,19,43),at(47,15,43),at(47,15,16),at(43,19,16),756,304,800,304,800,512,756,512);
 if(p.tx>p.ty)face(m,at(-47,15,43),at(-43,19,43),at(-43,19,16),at(-47,15,16),34,316,75,316,75,517,34,517);
 else face(m,at(47,-15,43),at(43,-19,43),at(43,-19,16),at(47,-15,16),1184,310,1224,310,1224,512,1184,512);
 // Angled shoulders and upper lip. Keep the raised copper pipe aligned
 // with the main panel and the central sensor brow over the front lens.
 face(m,at(-41,16,50),at(41,16,50),at(43,19,43),at(-43,19,43),121,232,706,232,795,300,37,300);
 face(m,at(44,13,50),at(44,-13,50),at(47,-15,43),at(47,15,43),911,241,1175,241,1226,300,857,300);
 face(m,at(41,16,50),at(44,13,50),at(47,15,43),at(43,19,43),703,243,762,268,790,308,751,314);
 face(m,at(-44,13,50),at(-41,16,50),at(-43,19,43),at(-47,15,43),90,260,126,254,72,312,35,307);
 face(m,at(44,-13,50),at(41,-16,50),at(43,-19,43),at(47,-15,43),1170,249,1196,266,1226,312,1200,316);
 // Roof. The projecting panels at the back are battery covers, far enough
 // from the intake to keep the spinning blades visible from every angle.
 const top=(x:number,y:number)=>at(x,y,50);
 face(m,top(-44,-13),top(44,-13),top(44,13),top(-44,13),58,699,1190,699,1190,1046,58,1046);
 face(m,top(-41,-16),top(41,-16),top(44,-13),top(-44,-13),119,645,1126,645,1190,700,58,700);
 face(m,top(-44,13),top(44,13),top(41,16),top(-41,16),58,1045,1190,1045,1126,1101,119,1101);
 for(const [x,u] of [[-37,161],[-18,410]]){
  face(m,at(x,10,55),at(x+17,10,55),top(x+18,11),top(x-1,11),199,188,355,188,371,228,181,228);
  face(m,at(x+17,10,55),at(x+17,-10,55),top(x+18,-11),top(x+18,11),948,192,1131,192,1148,233,925,233);
  face(m,at(x,-10,55),at(x+17,-10,55),at(x+17,10,55),at(x,10,55),u,726,u+235,726,u+235,1017,u,1017);
 }
 for(const q of m.uv){q.x*=uvScale;q.y*=uvScale}
 paint(ctx,art,m);
 // The fan axis is normal to the roof plane. Its brass housing stays fixed.
 const fan=top(19.55,0);
 ctx.save();ctx.transform(p.tx,p.ty*perspective,-p.ty,p.tx*perspective,fan.x,fan.y);
 ctx.beginPath();ctx.arc(0,0,9.1,0,Math.PI*2);ctx.clip();
 if(!reduced)ctx.rotate(t*2.55);
 ctx.drawImage(art,750*uvScale,749*uvScale,250*uvScale,250*uvScale,-9.65,-9.65,19.3,19.3);
 ctx.restore();
 // Indicator light follows the azimuth of the visible sensor, with a
 // moving reflection behind the glass and steady light in reduced motion.
 const scan=reduced?0:Math.sin(t*2.25),pulse=.47+.15*scan;
 ctx.save();ctx.globalCompositeOperation='screen';
 for(const side of [true,false]){
  const width=side?p.tx:p.ty;
  if(width<.04)continue;
  const glass=side?at(29.5,19,36.2):at(47,0,34.1);
  const pos=side?at(29.5+scan*1.5,19,36.2):at(47,scan*1.6,34.1);
  glow(ctx,glass,14+6*night,'#ff4605',width*(.18+pulse*night));
  glow(ctx,pos,(side?2.9:4)*width,'#ffdd53',pulse+.26,side?3:4.5);
 }
 const tint=returning?'#ff4628':'#ffdf92';
 for(const side of [-1,1]){
  if(side<0&&p.ty<.12)continue;
  const light=at(47,side*10.7,23);
  glow(ctx,light,9+6*night,tint,(.43+.29*night)*(side<0?Math.min(1,p.ty*3):1));
  disc(ctx,light,1.15,returning?'#fd603b':'#fff7cf');
 }
 ctx.restore();
 // Cool steam escapes through the rear grille in short pressure releases.
 if(!reduced){
  for(let i=0;i<4;i++){
   const age=((t+i*.13)%3.7)/1.05;
   if(age>=1)continue;
   const a=at(-27,19,34);
   glow(ctx,{x:a.x-age*(10*p.tx+5),y:a.y-age*(17+6*p.ty)},3+age*9,'#bccde3',Math.sin(Math.PI*age)*.25);
  }
 }
}
function ground(ctx:Surface,p:Pose,engine:boolean,returning:boolean,night:number){
 ctx.save();ctx.transform(p.tx,p.ty*perspective,-p.ty,p.tx*perspective,p.x,p.y+1);
 const half=engine?29:48.5;
 const shadow=ctx.createRadialGradient(0,0,0,0,0,1);
 shadow.addColorStop(0,'#04070acb');shadow.addColorStop(.67,'#05090b95');shadow.addColorStop(1,'#080d1200');
 ctx.fillStyle=shadow;
 ctx.save();ctx.translate(4,3);ctx.scale(engine?66:104,29);
 ctx.fillRect(-1,-1,2,2);ctx.restore();
 for(const axle of [-half,half]){
  ctx.save();ctx.translate(axle,0);ctx.scale(14,19);ctx.fillRect(-1,-1,2,2);ctx.restore();
 }
 if(engine){
  ctx.globalCompositeOperation='screen';
  if(returning)glow(ctx,{x:54,y:0},28,'#ff5032',.07*night,24);
  else{
   glow(ctx,{x:87,y:0},60,'#ffb24c',.07+.20*night,38);
   if(night>0)for(const y of [-12,12])glow(ctx,{x:72,y},36,'#ffdd98',.22*night,17);
  }
 }
 ctx.restore();
}

export function drawTerraceCar(ctx:Surface,images:Art,pose:Pose,engine:boolean,bars:number,distance:number,seconds:number,returning:boolean,reduced:boolean,night=0){
 const bed=images['robot-yard:terrace-wagon'],crane=images['robot-yard:terrace-crane'],hood=images.terraceShunter;
 if(!bed||engine&&!hood)return;
 ctx.save();
 ground(ctx,pose,engine,returning,night);
 // Share one projected running gear, deck and cargo on the straights
 // and bends. Swapping in a still wagon would make wheel details jump.
 runningGear(ctx,pose,bed,engine,distance);
 if(engine)shunter(ctx,hood,pose,seconds,returning,reduced,night);
 else wagon(ctx,bed,pose);
 crank(ctx,pose,engine,distance);
 if(!engine&&bars>0&&crane)cargo(ctx,crane,pose,bars);
 ctx.restore();
}
