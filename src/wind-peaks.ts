import type {Placement} from './world-layout';
import {windAssets} from './wind-art';

// These outcrops retain their original placement keys, feet and colliders.
// Wind-exposed horns alternate with grassy benches below the snow line.
// The names refer to original sockets, before widening the pass.
const shelves:Record<string,string>={
 '3160-5655':'fell','3190-6630':'fell','1915-7210':'fell','3300-8390':'fell',
 '3510-7050':'buttress','1395-7920':'buttress','1482-9480':'buttress',
 '3680-10730':'buttress','3440-11708':'buttress','3590-12570':'buttress',
 '3440-9640':'crown','1507-11140':'crown','3420-11880':'crown','2060-12928':'crown',
};
export function windFaceFor(p:Placement){
 const face=shelves[p.id.slice('wind-ridge-'.length)];
 return face?'wind-'+face:p.assetId;
}

export function windCrag(id:string){
 return id==='wind-fell'||id==='wind-buttress'||id==='wind-crown'||
        id==='wind-tooth'||id==='wind-rampart'||id==='wind-scarp';
}

// Top of opaque stone at tenths of each painting, measured in percent.
// The off-centre peaks need different sight lines on their two shoulders.
const skylines:Record<string,number[]>={
 'wind-tooth':[36,18,7,3,0,1,10,17,12,18,42],
 'wind-fell':[46,14,3,1,2,5,8,11,18,19,33],
 'wind-crown':[71,33,24,16,13,8,5,2,3,9,26],
 'wind-scarp':[88,36,18,5,0,11,10,11,11,24,64],
 'wind-buttress':[85,40,29,23,18,15,6,4,3,1,13],
 'wind-rampart':[61,50,39,28,24,11,9,3,2,0,5],
};
export function windSkyline(p:Placement,u:number){
 const heights=skylines[p.assetId];
 const x=Math.max(0,Math.min(10,(p.flipX?1-u:u)*10)),i=Math.min(9,Math.floor(x));
 return (heights[i]+(heights[i+1]-heights[i])*(x-i))*.01;
}

// The toes of these paintings are curved. Following each contact line
// leaves the big blocks solid while the loose stones sink into the fan.
const toes:Record<string,number[]>={
 'wind-tooth':[96,97,99,99,100,99,99,98,96,93,89],
 'wind-fell':[87,94,97,97,98,99,98,95,93,89,79],
 'wind-scarp':[92,97,98,99,99,100,99,99,97,94,84],
 'wind-rampart':[99,99,97,99,99,100,98,98,95,84,83],
 'wind-buttress':[89,95,98,98,99,98,96,95,95,91,83],
 'wind-crown':[92,94,97,98,98,98,99,97,95,93,86],
 'spur':[87,94,96,99,99,98,97,96,93,90,81],
 'massif':[96,99,100,98,99,97,96,95,92,90,78],
};
type Box={x:number;y:number;width:number;height:number};
type Brush=CanvasRenderingContext2D&{drawTexturedMesh?:(im:HTMLImageElement,m:ReturnType<typeof faceMesh>)=>void};
const smooth=(n:number)=>n<=0?0:n>=1?1:n*n*(3-2*n);
type Band=0|1|2;
const climate=(y:number):Band=>y> -7510?0:y> -9450?1:2;
const crops:Record<string,readonly number[]>={
 spur:[0,0,456,684],massif:[0,0,520,780],wall:[0,0,224,648],
 fan:[0,0,416,160],drift:[416,0,416,160],
};
function faceMesh(id:string,band:Band){
 const [x,y,w,h]=crops[id]??windAssets.find(a=>a.id===id)!.crop;
 const edge=toes[id],positions=[],uv=[],colors=[],indices=[];
 const far=id==='massif'||id==='spur';
 // Concentrate the vertices along the rubble line. The upper stone
 // keeps its inked silhouette, even against the pale summit sky.
 const rows=edge?[0,.36,.62,.75,.8,.84,.87,.9,.925,.95,.975,1]:
  [0,.08,.17,.3,.45,.6,.73,.82,.9,.96,1];
 for(const v of rows)for(let i=0;i<=20;i++){
  const u=i/20,side=Math.min(u,1-u);
  let light,alpha;
  if(edge){
   const d=(edge[i>>1]+edge[(i+1)>>1])*.005-v;
   const foot=smooth((d+.008*Math.sin(i*2))/(far?.158:.061));
   const flank=1-smooth((v-.64)/.22)*(1-smooth(side*(far?11:23)));
   light=1-.21*smooth((.19-d)/.19);
   alpha=foot*flank;
  }else if(id==='wall'){
   // Fade the hanging side into the gorge. Staggered tiles overlap at
   // the top and bottom under the solid lip of the walkable terrain.
   light=1-.27*smooth((u-.34)/.58);
   alpha=smooth(v*7)*smooth((1-v)*7)*(1-.55*smooth((u-.54)/.46));
  }else{
   light=.91+.09*smooth((v-.4)*3);
   alpha=smooth(side*6)*smooth(v*4)*smooth((1-v)*3.9);
  }
  const warm=band===0?smooth((v+.2)/.8):0;
  const cold=band===2?.68+.32*v:0;
  positions.push({x:u,y:v});uv.push({x:x+w*u,y:y+h*v});
  colors.push(new Float32Array([light*(1-.09*cold),light*(1-.028*warm-.025*cold),
   light*(1-.135*warm),alpha]));
  if(v&&i){
   const k=positions.length-1;
   indices.push(k-22,k-21,k,k-22,k,k-1);
  }
 }
 return {positions,uv,colors,indices,immutable:true};
}
const meshes:Record<string,ReturnType<typeof faceMesh>>={};
// Normalized meshes are shared across mirrors, scales and camera frames.
// Keep a single draw per face, including the ledge panels and rubble.
export function drawWindStone(ctx:Brush,im:HTMLImageElement,id:string,height:number,x:number,y:number,w:number,h:number){
 if(!ctx.drawTexturedMesh){
  const part=crops[id];
  if(part)ctx.drawImage(im,part[0],part[1],part[2],part[3],x,y,w,h);
  else ctx.drawImage(im,x,y,w,h);
  return;
 }
 const band=climate(height),key=id+band;
 ctx.save();ctx.translate(x,y);ctx.scale(w,h);
 ctx.drawTexturedMesh(im,meshes[key]??=faceMesh(id,band));
 ctx.restore();
}

// Upwind and downwind patches of powder on the painted ledges. Use the
// opposite patch on mirrored faces to keep the gust blowing east.
const lips:Record<string,[number,number,number,number]>={
 'wind-scarp':[.561,.206,.725,.133],
 'wind-rampart':[.551,.233,.802,.043],
 'wind-buttress':[.512,.205,.838,.083],
 'wind-crown':[.536,.123,.689,.054],
};
function crestDust(ctx:Brush,p:Placement,b:Box,t:number){
 const lip=lips[p.assetId];
 if(!lip||p.y> -8350||p.y< -12900||p.rotation||p.flipY)return;
 // One wind front moves up the pass, lifting powder in short pulses.
 const phase=t*.95-p.x*.002+p.y*.0013;
 const gust=smooth((Math.sin(phase)+.18)*.89);
 if(gust<.02)return;
 const i=p.flipX?2:0;
 ctx.save();ctx.translate(b.x+b.width*lip[i],b.y+b.height*lip[i+1]);
 ctx.scale((p.flipX?-1:1)*b.width/490,b.height/680);
 ctx.globalAlpha*=gust;
 ctx.beginPath();
 for(let j=0;j<28;j++){
  const f=(t*(.58+.08*Math.sin(7*j))+j*.618)%1;
  const arc=f*(1-f)*4;
  const x=f*(144+40*Math.sin(j))+11*Math.sin(19*j);
  const y=4+7*Math.sin(j*9)+arc*(14*Math.cos(3*j)-25)-f*13;
  ctx.moveTo(x,y);ctx.lineTo(x+arc*(3+j%7),y+arc*(3*f-2));
 }
 ctx.lineWidth=1.8;ctx.strokeStyle='#e1f4ffbb';ctx.stroke();
 ctx.restore();
}
export function drawWindCrag(ctx:Brush,im:HTMLImageElement,p:Placement,b:Box,time=0){
 if(!p.id.startsWith('wind-ridge-')){
  ctx.drawImage(im,b.x,b.y,b.width,b.height);
  return;
 }
 drawWindStone(ctx,im,p.assetId,p.y,b.x,b.y,b.width,b.height);
 if(time)crestDust(ctx,p,b,time);
}
