// The profile paintings expose a full rolled sleeve and forearm. Register
// cross-sections of those paintings on the same sockets as Hunter. Reuse
// the original silhouette through the knuckles, including the thumb on a grip.
import sharp from 'sharp';
import {fileURLToPath} from 'node:url';

// x, y and tilt of the joint, then its limits across and along the arm.
// These are in the uncropped standing frame (the fist uses the run frame).
const joints={
 sleeve:[210,253,.34,-24,30,-12,48],
 cuff:[227,288,.34,-31,27,-12,18],
 hand:[234,320,.34,-25,29,-23,25],
 grip:[204,269,0,-24,26,-25,24]
};

// Each row is y, left and right on the source sheet, inside the inked line.
// The last swatch wraps over both the open hand and the curled fingers.
const fabric={
 survivor:{
  sleeve:[[295,1032,1047],[305,1017,1062],[318,1010,1068],[335,1006,1071],[346,1005,1070],[353,1017,1061]],
  cuff:[[355,1026,1057],[362,1014,1061],[374,1017,1062],[384,1019,1063]],
  hand:[[382,1019,1062],[396,1020,1065],[407,1022,1064],[417,1025,1060],[426,1037,1056]]
 },
 engineer:{
  sleeve:[[279,1039,1070],[292,1028,1081],[310,1027,1083],[320,1023,1087],[331,1018,1085],[343,1019,1083]],
  cuff:[[331,1020,1080],[340,1028,1075],[350,1032,1071],[361,1032,1073],[369,1032,1071]],
  hand:[[372,1038,1067],[381,1025,1079],[396,1022,1081],[418,1029,1078],[429,1044,1064]]
 },
 medic:{
  sleeve:[[385,1039,1064],[391,1028,1068],[398,1027,1069],[404,1029,1069],[413,1030,1063]],
  cuff:[[407,1031,1068],[413,1030,1068],[421,1035,1070],[427,1042,1068]],
  hand:[[415,123,158],[422,126,155],[425,129,152],[430,132,152],[436,138,151]]
 }
};
const sheets={},ink=[33,16,12],rustShirt=[.86,.48,.37];
const clamp=x=>Math.max(0,Math.min(x,1));
const mix=(a,b,t)=>a+(b-a)*t;

export async function crewArm(role,piece,source,rust=false){
 sheets[role]??=sharp(fileURLToPath(new URL('./models/'+role+'.png',import.meta.url)))
  .removeAlpha().raw().toBuffer({resolveWithObject:true});
 const {data:cloth,info:{width}}=await sheets[role];
 const {data,info}=await sharp(source).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const palm=piece==='grip'||piece==='hand';
 const rows=fabric[role][palm?'hand':piece];
 const [cx,cy,a,left,right,top,bottom]=joints[piece];
 const c=Math.cos(a),s=Math.sin(a);
 // Tap the edge of the original mask for a dark ink line inside its exact
 // alpha. Keep every overlap pixel so raised arms cannot part at the wrist.
 const stride=4*info.width;
 // The old fur trim left a narrow slit on the shoulder. Sample the outer
 // edge for ink without outlining the slit or changing the source alpha.
 const edge=Buffer.from(data);
 if(piece==='sleeve')for(let row=3;row<edge.length;row+=stride){
  let start=row,end=row+stride-4;
  while(start<end&&edge[start]!==255)start+=4;
  while(end>start&&edge[end]!==255)end-=4;
  for(let i=start;i<end;i+=4)edge[i]=255;
 }
 const neighbours=[-12,12,-3*stride,3*stride,-2*stride-8,-2*stride+8,2*stride-8,2*stride+8];
 for(let k=0;k<data.length;k+=4){
  if(!data[k+3])continue;
  const x=k/4%info.width+.5-cx,y=Math.floor(k/stride)+.5-cy;
  const u=clamp((x*c-y*s-left)/(right-left));
  const v=clamp((x*s+y*c-top)/(bottom-top));
  const distance=v*(rows.length-1),j=Math.min(Math.floor(distance),rows.length-2);
  const from=rows[j],to=rows[j+1],t=distance-j;
  const px=mix(mix(from[1],from[2],u),mix(to[1],to[2],u),t);
  const py=mix(from[0],to[0],t);
  const xi=Math.floor(px),yi=Math.floor(py),index=3*(yi*width+xi);
  let alpha=1;
  for(const offset of neighbours)alpha=Math.min(alpha,edge[k+offset+3]/255);
  // The palm's original modelling defines the thumb and the fold across
  // the fingers. Darken the printed texture there, without moving the cut.
  const depth=palm ? .09+.91*clamp((data[k]+data[k+1]-62)/354) : 1-.32*(2*u-1)**2;
  const shade=piece==='sleeve' ? depth*(.65+.35*clamp(v*3)) : depth;
  for(let ch=0;ch<3;ch++){
   const n=index+ch,m=n+width*3;
   const pigment=mix(mix(cloth[n],cloth[n+3],px-xi),mix(cloth[m],cloth[m+3],px-xi),py-yi);
   const tint=rust&&piece==='sleeve'?rustShirt[ch]:1;
   data[k+ch]=Math.round(mix(ink[ch],pigment*shade*tint,alpha));
  }
 }
 return sharp(data,{raw:info}).png().toBuffer();
}
