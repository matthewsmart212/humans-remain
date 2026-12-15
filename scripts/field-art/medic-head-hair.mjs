// Hair follows the silk tie round to the nape. Each lock has a root, two
// cubic controls, a tip and two return controls. Work in the Hunter frame.
import sharp from 'sharp';
import {svg} from './pack.mjs';

const ink='#210f10',dark='#53211a',mid='#9c4627',light='#dc7948',rim='#ffc078';
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const point=([x,y])=>x.toFixed(1)+','+y.toFixed(1);
const curve=(p,t)=>p.length===1?p[0]:curve(p.slice(1).map((b,i)=>mix(p[i],b,t)),t);

export async function copperHair(locks,ground=''){
 let seed=193;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const stroke=(d,fill,alpha=1,attrs='')=>'<path d="'+d+'" fill="'+fill+'" opacity="'+alpha+'" '+attrs+'/>';
 let defs='',brush=ground?stroke(ground,dark,1,'stroke="'+ink+'" stroke-width="5"'):'';
 for(const [n,[x,y,a,b,c,d,u,v,e,f,g,h,shine=1]] of locks.entries()){
  const outward=[[x,y],[a,b],[c,d],[u,v]],inward=[[x,y],[g,h],[e,f],[u,v]];
  const at=(r,t)=>point(mix(curve(outward,t),curve(inward,t),r));
  const outer='M'+point([x,y])+'C'+outward.slice(1).map(point).join(' ')+'C'+inward.slice(0,3).reverse().map(point).join(' ')+'Z';
  const band=(from,to,start,end)=>'M'+Array.from({length:12},(_,j)=>at(from,start+(end-start)*j/11))
   .concat(Array.from({length:12},(_,j)=>at(to,end-(end-start)*j/11))).join(' ')+'Z';
  const centre=.27+random()*.18;
  const [sx,sy]=mix(curve(outward,centre),curve(inward,centre),.41);
  const size=Math.max(28,Math.hypot(u-x,v-y)*.52);
  defs+='<radialGradient id="lock'+n+'" gradientUnits="userSpaceOnUse" cx="'+sx+'" cy="'+sy+'" r="'+size+'">'+
   '<stop stop-color="'+light+'"/><stop offset=".56" stop-color="'+mid+'"/><stop offset="1" stop-color="'+dark+'"/></radialGradient>';
  brush+=stroke(outer,ink,.85,'stroke="'+ink+'" stroke-width="4" transform="translate(0 2)"')+
   stroke(outer,'url(#lock'+n+')',1,'stroke="'+ink+'" stroke-width="2.6"');
  if(shine<1)brush+=stroke(outer,dark,(1-shine)*.58);
  brush+=stroke(band(.79,.995,.05,.97),ink,.21)+stroke(band(.035,.10,.07,.92),rim,.23*shine);
  // Dry-brush marks taper towards the end of a curl.
  for(let i=0;i<12;i++){
   const r=.07+random()*.85,start=.14+random()*.41,end=.62+.36*random();
   const strokePath='M'+at(r,start)+'Q'+at(r-.09,(start+end)/2)+' '+at(r,end)+'Q'+at(r+.055,(start+end)/2)+' '+at(r,start);
   brush+=stroke(strokePath,i%3?ink:rim,(i%3?1:shine)*random()*.33);
  }
  const reflection=[];
  for(let i=0;i<13;i++)reflection.push(at(.16+i*.047,centre-.106+random()*.091));
  for(let i=12;i>=0;i--)reflection.push(at(.16+i*.047,centre+.016+random()*.106));
  brush+=stroke('M'+reflection.join(' ')+'Z',rim,.48*shine)+stroke(band(.16,.19,centre-.14,centre+.13),rim,.46*shine);
 }
 const plate=svg(283,436,'<defs>'+defs+'</defs><g stroke-linecap="round" stroke-linejoin="round">'+brush+'</g>');
 const {data,info}=await sharp(plate).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 // A little soft occlusion at the seams between the painted locks.
 const shadow=Buffer.alloc(info.width*info.height);
 for(let i=0;i<shadow.length;i++)shadow[i]=Math.max(0,Math.min(255,3*(121-data[i*4])));
 const soft=await sharp(shadow,{raw:{width:info.width,height:info.height,channels:1}}).blur(4).greyscale().raw().toBuffer();
 for(let i=0;i<data.length;i+=4)if(data[i+3]&&data[i]>44){
  const scatter=(random()+random()+random()-1.5)*13;
  const shade=1-.52*soft[Math.max(0,i/4-info.width*3)]/255;
  for(let c=0;c<3;c++)data[i+c]=Math.max(0,Math.min(255,data[i+c]*shade+scatter));
 }
 return sharp(data,{raw:info}).png().toBuffer();
}
