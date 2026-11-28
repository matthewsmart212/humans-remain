// Bake secondary articulation into Patch's painted locomotion frames. No runtime
// scaling, blended silhouettes, or texture overlap is used by the actor painter.
// The frozen input atlas remains available for subsequent art passes.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),sharp=require('sharp');

const source='artwork-archive/patch-locomotion-v3';
const output=process.argv.find(a=>a.startsWith('--output='))?.slice(9)||'public/survival/patch-rescue-v3';
const proof=process.argv.find(a=>a.startsWith('--proof='))?.slice(8);
const metadataOutput=process.argv.find(a=>a.startsWith('--metadata='))?.slice(11)||(process.argv.some(a=>a.startsWith('--output='))?path.join(output,'metadata'):'src');
fs.mkdirSync(output,{recursive:true});if(proof)fs.mkdirSync(proof,{recursive:true});
fs.mkdirSync(metadataOutput,{recursive:true});
const sourceHashes={
 'walk-source.webp':'3d0c87aef4759e332537c3def0ae05c30f43de448ccf0232bfc478863643d80b',
 'walk-lamps-source.json':'aaf836cdbed8adcbe05ad37e6dbf9326eb53f1d6fc200662cd9cbdf9ac4d1375',
 'run-source.webp':'66f05aad7e071c365124f8894750be88b3719363a5a42143a1e4ccf1c0c013fd',
 'run-lamps-source.json':'8f3a2221907a2e67a4ee494e5e27d37905a83b39160d63bf174165e9f22700fb',
};
for(const [name,digest] of Object.entries(sourceHashes))assert.equal(createHash('sha256').update(fs.readFileSync(`${source}/${name}`)).digest('hex'),digest,`${name}: use the frozen input, never rebake an already filtered output`);
const W=156,H=168,columns=12,rows=16,phases=24,scale=.75;
const directions=['down','down-right','right','up-right','up','up-left','left','down-left'];
const side=[0,Math.SQRT1_2,1,Math.SQRT1_2,0,-Math.SQRT1_2,-1,-Math.SQRT1_2];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const rotate=(x,y,cx,cy,angle)=>{const c=Math.cos(angle),s=Math.sin(angle);return[(x-cx)*c-(y-cy)*s+cx-x,(x-cx)*s+(y-cy)*c+cy-y]};
const cubic=x=>{x=Math.abs(x);return x<=1?1.5*x*x*x-2.5*x*x+1:x<2?-.5*x*x*x+2.5*x*x-4*x+2:0};
const sample=(data,x,y)=>{
 const x0=Math.floor(x),y0=Math.floor(y),u=x-x0,v=y-y0,out=[0,0,0,0];
 for(let j=-1;j<=2;j++)for(let i=-1;i<=2;i++){
  const sx=x0+i,sy=y0+j;if(sx<0||sx>=W||sy<0||sy>=H)continue;
  const k=(sy*W+sx)*4,w=cubic(i-u)*cubic(j-v),a=data[k+3]/255;
  out[3]+=w*a;for(let c=0;c<3;c++)out[c]+=w*a*data[k+c];
 }
 if(out[3]>0)for(let c=0;c<3;c++)out[c]=Math.round(clamp(out[c]/out[3],0,255));
 out[3]=Math.round(clamp(out[3])*255);return out;
};

function articulation(mode,row,phase,feet,gain){
 const theta=phase/phases*Math.PI*2,step=theta*2,run=mode==='run';
 // Rigid shoulder/helmet rotations share the hip pivot. Deformation is confined
 // to the flexible waist and ankle joint bands, never the painted metal plates.
 // The original recovery poses already rise. Add only the weight-bearing
 // compression after impact, preserving head clearance and the high pass pose.
 const compression=(run?3.6:2.8)*Math.max(0,Math.sin(step));
 const sway=(run?1.8:1.25)*Math.sin(theta)*(1-Math.abs(side[row])*.8);
 const lean=side[row]*(run?1.5+1.6*Math.sin(step-.3):1.15*Math.sin(step-.25))*Math.PI/180;
 const roll=(1-Math.abs(side[row]))*(run?.65:.85)*Math.sin(theta)*Math.PI/180;
 const headLag=side[row]*(run?.9:.55)*Math.sin(step-.8)*Math.PI/180;
 return (x,y)=>{
  const upper=1-smooth(160,183,y),head=1-smooth(111,124,y);
  const [rx,ry]=rotate(x,y,128,166,lean+roll);
  let dx=upper*(rx+sway),dy=upper*(ry+compression);
  const [hx,hy]=rotate(x,y,129,116,headLag);
  dx+=head*hx;dy+=head*hy;
  // Foot lobes are measured independently in each source pose. Only an already
  // lifted shoe receives extra recovery; a planted sole stays at its ground.
  const split=128,blend=smooth(split-9,split+9,x);
  for(let leg=0;leg<2;leg++){
   const f=feet[leg],weight=(leg?blend:1-blend)*smooth(184,207,y);
   if(!weight||!f)continue;
   const recovery=clamp((225-f.sole)/17),lift=(run?9.8:4)*recovery;
   const angle=side[row]*(run?9:5.5)*recovery*Math.PI/180;
   const [fx,fy]=rotate(x,y,f.cx,211,angle);
   dx+=weight*(fx-side[row]*(run?3.4:1.4)*recovery);
   dy+=weight*(fy-lift);
  }
  return[dx*gain,dy*gain];
 };
}

const report={source,geometry:{cell:[W,H],columns,rows,phases},gaits:{}};
for(const mode of ['walk','run']){
 const input=fs.readFileSync(`${source}/${mode}-source.webp`),decoded=await sharp(input).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 assert.deepEqual([decoded.info.width,decoded.info.height],[W*columns,H*rows]);
 const lamps=JSON.parse(fs.readFileSync(`${source}/${mode}-lamps-source.json`)),result=Buffer.alloc(W*columns*H*rows*4),newLamps=[],soleProof=[];
 for(let row=0;row<8;row++){
  newLamps[row]=[];soleProof[row]=[];
  for(let phase=0;phase<phases;phase++){
   const left=phase%columns*W,top=(row*2+Math.floor(phase/columns))*H,cell=Buffer.alloc(W*H*4);
   for(let y=0;y<H;y++)decoded.data.copy(cell,y*W*4,((top+y)*W*columns+left)*4,((top+y)*W*columns+left+W)*4);
   const feet=[null,null];let highest=H,lowest=-1;
   for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(cell[(y*W+x)*4+3]>128){highest=Math.min(highest,y);lowest=Math.max(lowest,y)}
   for(let leg=0;leg<2;leg++){
    let sole=-1,minX=256,maxX=0;
    for(let y=130;y<H;y++)for(let x=0;x<W;x++){
     const px=24+(x+.5)/scale,py=12+(y+.5)/scale;if((px<128?0:1)!==leg||cell[(y*W+x)*4+3]<128)continue;
     sole=Math.max(sole,py);minX=Math.min(minX,px);maxX=Math.max(maxX,px);
    }
    if(sole>=0)feet[leg]={sole,cx:(minX+maxX)/2};
   }
   // A few back-facing source flight poses already use the full allowed tuck.
   // Preserve their original body/boot proportions instead of shortening them
   // further. The limit acts on joint motion, never by scaling the whole robot.
   const paintedHeight=(lowest-highest+1)/scale;
   const maxShortening=mode==='run'?13.4:6.8;
   const gain=clamp((paintedHeight-(mode==='run'?186.67:192.67))/maxShortening);
   const field=articulation(mode,row,phase,feet,gain),painted=Buffer.alloc(W*H*4);
   for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const px=24+(x+.5)/scale,py=12+(y+.5)/scale;let sx=px,sy=py;
    for(let i=0;i<4;i++){const [dx,dy]=field(sx,sy);sx=px-dx;sy=py-dy}
    const pixel=sample(cell,(sx-24)*scale-.5,(sy-12)*scale-.5);painted.set(pixel,(y*W+x)*4);
   }
   for(let y=0;y<H;y++)painted.copy(result,((top+y)*W*columns+left)*4,y*W*4,(y+1)*W*4);
   const [lx,ly]=lamps[row][phase],[dx,dy]=field(lx,ly);newLamps[row].push([+(lx+dx).toFixed(2),+(ly+dy).toFixed(2)]);
   soleProof[row].push({phase,gain:+gain.toFixed(3),sourceHeight:+paintedHeight.toFixed(2),feet:feet.map(f=>f&&{...f,sole:+f.sole.toFixed(2),cx:+f.cx.toFixed(2)})});
   if(proof&&[1,2].includes(row)&&phase%3===0){
    for(const [label,bytes] of [['before',cell],['after',painted]])await sharp(bytes,{raw:{width:W,height:H,channels:4}}).resize(W*3,H*3,{kernel:'nearest'}).png().toFile(path.join(proof,`${mode}-${directions[row]}-${String(phase).padStart(2,'0')}-${label}.png`));
   }
  }
 }
 await sharp(result,{raw:{width:W*columns,height:H*rows,channels:4}}).webp({quality:96,alphaQuality:100,effort:6}).toFile(`${output}/${mode}.webp`);
 fs.writeFileSync(`${metadataOutput}/patch-rescue-${mode}-v3.json`,JSON.stringify(newLamps)+'\n');
 report.gaits[mode]={inputSHA256:createHash('sha256').update(input).digest('hex'),outputSHA256:createHash('sha256').update(fs.readFileSync(`${output}/${mode}.webp`)).digest('hex'),soleProof};
 console.log(`Built ${mode}: 192 articulated frames`);
}
if(proof)fs.writeFileSync(path.join(proof,'motion-report.json'),JSON.stringify(report,null,2)+'\n');
