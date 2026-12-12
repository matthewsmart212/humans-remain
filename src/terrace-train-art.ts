import {drawTerraceIngot} from './terrace-press';
import {yardRailPerspective as perspective} from './robot-yard-track';

export const terraceTrainSources:Record<string,string>={
 terraceShunter:'/survival/reclamation-robot-yard/shunter.webp',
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
function glow(ctx:Surface,p:Pt,r:number,colour:string,alpha:number){
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(r,r);ctx.globalAlpha*=alpha;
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
 face(m,at(-back,-15,40),at(back,-15,40),at(78,15,40),at(-78,15,40),43,2,554,2,593,68,5,68);
 face(m,at(-78,15,40),at(78,15,40),at(78,15,26),at(-78,15,26),4,68,593,68,593,119,4,119);
 if(p.ty*30>(78-back)*p.tx)face(m,at(78,15,40),at(back,-15,40),at(back,-15,26),at(78,15,26),198,68,406,68,406,119,198,119);
 face(m,at(-38,14,26),at(38,14,26),at(38,14,19),at(-38,14,19),161,119,434,119,434,145,161,145);
 for(const x of [-78,71]){
  face(m,at(x,15,40),at(x+7,15,40),at(x+7,15,19),at(x,15,19),4,66,29,66,29,146,11,146);
 }
 paint(ctx,art,m);
}
function cargo(ctx:Surface,image:HTMLImageElement,p:Pose,bars:number){
 const m=surface();
 ctx.save();
 ctx.transform(p.tx,p.ty*perspective,-p.ty,p.tx*perspective,p.x,p.y-38.2);
 ctx.fillStyle='#0c0b0b82';
 for(let i=0;i<bars;i++)ctx.fillRect(42*(i-1)-20,-6,41,14);
 ctx.restore();
 if(Math.abs(p.ty)<.01){
  // At either transfer, use the exact cutout still in the gripping jaws.
  for(let i=0;i<bars;i++)drawTerraceIngot(ctx,image,p.x+42*(i-1),p.y-34);
  return;
 }
 for(let i=0;i<bars;i++){
  const pos=42*(i-1),at=(x:number,y:number,z:number)=>project(p,pos+x,y,37.6+z);
  // Same top and side bevels as the bar in the hoist. At the loading stop
  // the near edge lands precisely at survey y=781 on the wagon.
  const left=at(-16,6,9.8),right=at(16,6,9.8),back=at(16,-6,9.8),heel=at(19,6,0);
  face(m,at(-16,-6,9.8),back,right,left,46,435,151,435,157,459,39,459);
  face(m,left,right,heel,at(-19,6,0),39,459,157,459,166,500,30,500);
  face(m,right,back,at(19,-6,0),heel,42,459,97,459,97,500,31,500);
 }
 paint(ctx,image,m);
}

function shunter(ctx:Surface,art:HTMLImageElement,p:Pose,t:number,returning:boolean,reduced:boolean){
 // Rectify the yellow shunter's hand-painted 3/4 panels once per frame.
 // They remain a single textured draw on both Skia renderers.
 const m=surface(),at=(x:number,y:number,z:number)=>project(p,x,y,z);
 face(m,at(-46,-16,24),at(46,-16,24),at(46,16,24),at(-46,16,24),945,548,511,721,546,745,956,568);
 face(m,at(-46,16,24),at(46,16,24),at(46,16,16),at(-46,16,16),956,560,538,745,537,834,957,653);
 // Cab side, windscreen, rounded eaves, ribbed roof.
 face(m,at(-43,14,64),at(-10,14,64),at(-10,14,24),at(-43,14,24),928,151,811,198,811,589,928,542);
 face(m,at(-10,14,64),at(-10,-14,64),at(-10,-14,24),at(-10,14,24),782,146,349,118,328,443,770,474);
 face(m,at(-46,16,66),at(-7,16,66),at(-7,17,60),at(-46,17,60),905,93,763,155,794,207,946,145);
 face(m,at(-7,16,66),at(-7,-16,66),at(-9,-15,61),at(-9,15,61),760,155,368,107,359,142,774,183);
 face(m,at(-46,-16,66),at(-7,-16,66),at(-7,16,66),at(-46,16,66),730,66,646,103,754,125,856,90);
 // The front of the hood naturally hides the lower cab window on the bend.
 face(m,at(-10,12,42),at(39,12,42),at(39,12,24),at(-10,12,24),678,430,470,526,470,704,678,620);
 face(m,at(-10,10,45),at(39,10,45),at(39,12,42),at(-10,12,42),683,374,466,474,470,520,679,429);
 face(m,at(-10,-10,45),at(39,-10,45),at(39,10,45),at(-10,10,45),337,329,177,435,462,475,677,375);
 face(m,at(39,10,45),at(39,-10,45),at(39,-12,42),at(39,12,42),462,475,177,435,131,501,427,533);
 face(m,at(39,12,42),at(39,-12,42),at(39,-12,24),at(39,12,24),429,530,129,499,129,702,426,723);
 face(m,at(40,16,24),at(46,16,24),at(46,16,4),at(40,16,5),874,617,904,609,904,686,874,696);
 face(m,at(46,16,24),at(46,-16,24),at(46,-16,4),at(46,16,4),492,716,22,679,24,919,474,961);
 face(m,at(39,11,45),at(43,11,42),at(43,11,24),at(39,11,24),464,476,426,499,425,714,469,706);
 paint(ctx,art,m);
 // A small side step and roof vent use the existing shunter trim.
 stroke(ctx,at(-40,18,23),at(-12,18,23),3.4,'#271e18');
 stroke(ctx,at(-40,18,24),at(-12,18,24),1.8,'#927c66');
 const chimney=at(-27,-1,66);
 ctx.save();
 ctx.translate(chimney.x,chimney.y);
 ctx.beginPath();ctx.moveTo(-6,0);ctx.lineTo(-6,-11);ctx.lineTo(-3,-14);ctx.lineTo(3,-14);ctx.lineTo(6,-11);ctx.lineTo(6,0);ctx.closePath();ctx.clip();
 ctx.drawImage(art,600,3,99,86,-6,-14,12,14);
 ctx.restore();
 // Handrail in front of the engine controls and warm light inside the cab.
 const rail1=at(-9,14,46),rail2=at(38,14,46);
 for(const [a,b] of [[at(-9,14,24),rail1],[rail1,rail2],[rail2,at(38,14,24)]]){
  stroke(ctx,a,b,1.55,'#482c18');stroke(ctx,a,b,.85,'#cf9346');
 }
 glow(ctx,at(-26,14,51),10,'#ffc274',.31);
 for(const y of [12,-12]){
  const light=at(46,y,19);
  // The far marker is hidden by the hood at shallow viewing angles.
  if(y<0&&p.ty<.29)continue;
  ctx.save();if(y<0)ctx.globalAlpha*=Math.min(1,(p.ty-.29)*7);
  const tint=returning?'#fa553a':'#ffd885';
  disc(ctx,light,3.0,'#372314');disc(ctx,light,2.35,'#866440');
  glow(ctx,light,10,tint,.52);
  disc(ctx,light,1.55,returning?tint:'#fff4c1');ctx.restore();
 }
 if(!returning)glow(ctx,at(74,0,0),31,'#ffd391',.17);
 if(!reduced){
  for(let i=0;i<5;i++){
   const age=(t+i/5)%1;
   const drift=age*(returning?17:-17);
   const centre={x:chimney.x+drift*p.tx+Math.sin(age*6+t*1.15)*age*4,y:chimney.y+drift*p.ty*perspective-14-age*31};
   glow(ctx,centre,3+age*11,'#c9d2d0',Math.sin(Math.PI*age)*.34);
  }
 }
}

export function drawTerraceCar(ctx:Surface,images:Art,pose:Pose,engine:boolean,bars:number,distance:number,seconds:number,returning:boolean,reduced:boolean){
 const bed=images['robot-yard:terrace-wagon'],crane=images['robot-yard:terrace-crane'],hood=images.terraceShunter;
 if(!bed||engine&&!hood)return;
 ctx.save();
 ctx.save();ctx.transform(pose.tx,pose.ty*perspective,-pose.ty,pose.tx*perspective,pose.x,pose.y+1);
 ctx.scale(engine?58:94,21);
 const shadow=ctx.createRadialGradient(0,0,0,0,0,1);
 shadow.addColorStop(0,'#070810d0');shadow.addColorStop(.72,'#07081085');shadow.addColorStop(1,'#07081000');
 ctx.fillStyle=shadow;ctx.fillRect(-1,-1,2,2);ctx.restore();
 if(!engine&&Math.abs(pose.ty)<.01){
  ctx.drawImage(bed,pose.x-78,pose.y-49,157,56);
 }else{
  runningGear(ctx,pose,bed,engine,distance);
  if(engine)shunter(ctx,hood,pose,seconds,returning,reduced);
  else wagon(ctx,bed,pose);
 }
 crank(ctx,pose,engine,distance);
 if(!engine&&bars>0&&crane)cargo(ctx,crane,pose,bars);
 ctx.restore();
}
