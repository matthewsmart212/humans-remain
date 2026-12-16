// Render The Eighteenth Cup at build time. No oscillators or new audio engine
// run during gameplay. Both clients use these short, deterministic mono files.
import {writeFileSync} from 'node:fs';

const rate=22050,turn=Math.PI*2;
function render(name,duration,score){
 const mix=new Float64Array(Math.round(rate*duration));
 let seed=7281;
 const random=()=>((seed=seed*16807%2147483647)-1)/2147483646;
 function add(at,length,sample){
  const start=Math.round(at*rate);
  for(let i=0;i<length*rate&&start+i<mix.length;i++)mix[start+i]+=sample(i/rate);
 }
 // Felted lower notes and the slightly inharmonic rim of the enamel cup.
 function note(at,pitch,level,rim=false){
  const release=rim?3.5:2.4;
  add(at,2,t=>{
   const phase=t*turn*pitch;
   const body=Math.sin(phase)+.27*Math.sin(phase*1.005);
   const edge=Math.sin(phase*(rim?2.72:2.001))+.32*Math.sin(phase*(rim?4.41:3.003));
   return level*(1-Math.exp(-t*(rim?620:115)))*Math.exp(-release*t)*
    (body+edge*Math.exp(-6*t)*(rim?.7:.24));
  });
 }
 function rustle(at,length,level){
  let low=0;
  add(at,length,t=>{
   low=.76*low+.24*(2*random()-1);
   return Math.sin(Math.PI*t/length)**2*level*low;
  });
 }
 function latch(at,pitch){
  for(const [offset,hz] of [[0,pitch],[.061,pitch*1.54]]){
   rustle(at+offset,.038,.65);
   add(at+offset,.25,t=>.4*Math.sin(turn*hz*t)*Math.min(1,t*800)*Math.exp(-t*36));
  }
 }
 score({note,rustle,latch,add,random,mix});
 // Early reflections and a soft tail, with peak headroom for other game sounds.
 const delay=Math.round(.127*rate);
 let peak=0;
 for(let i=0;i<mix.length;i++){
  if(i>=delay)mix[i]+=.21*mix[i-delay];
  mix[i]*=Math.min(1,(mix.length-i-1)/(.32*rate));
  peak=Math.max(peak,Math.abs(mix[i]));
 }
 const bytes=Buffer.alloc(44+mix.length*2);
 bytes.write('RIFF');bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8);
 bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(1,22);
 bytes.writeUInt32LE(rate,24);bytes.writeUInt32LE(rate*2,28);bytes.writeUInt16LE(2,32);bytes.writeUInt16LE(16,34);
 bytes.write('data',36);bytes.writeUInt32LE(mix.length*2,40);
 for(let i=0;i<mix.length;i++)bytes.writeInt16LE(Math.round(15000*mix[i]/peak),44+i*2);
 writeFileSync('public/audio/patch/wind-'+name+'.wav',bytes);
}

// A page in the rain. The last note hangs a step above home.
render('cart',2.42,({rustle,note})=>{
 rustle(0,.27,.31);rustle(.15,.24,.19);
 note(.11,196,.24);note(.18,392,.29,true);
 note(.66,587.33,.25,true);note(1.22,440,.24,true);
});
// The same first two notes, then an answer in the register at the tent.
render('tent',3.12,({rustle,note})=>{
 rustle(0,.23,.17);
 note(.08,196,.24);note(.16,392,.26,true);note(.64,587.33,.23,true);
 note(.96,293.66,.22);note(1.17,493.88,.24,true);
 note(1.69,196,.25);note(1.74,392,.24,true);note(1.85,246.94,.13);
});
// Valve knocks, trapped air sputters out and the pipe runs clear.
render('water',1.94,({latch,rustle,add,random})=>{
 latch(0,156);rustle(.14,.83,.25);rustle(.41,1.51,.35);
 for(let i=0;i<85;i++){
  const at=.17+1.56*random(),hz=225+1500*random()**2;
  const level=(.035+.12*random())*Math.min(1,1.8-at);
  add(at,.14,t=>Math.sin(turn*hz*t*(1+4*t))*Math.min(1,900*t)*Math.exp(-43*t)*level);
 }
});
// Buckle fastens, followed by a brief open cadence.
render('harness',2.26,({latch,rustle,note})=>{
 rustle(0,.25,.25);latch(.15,483);
 note(.28,196,.31);note(.36,392,.25,true);note(.59,493.88,.21,true);
 note(.81,587.33,.24,true);note(1.06,392,.24);note(1.11,784,.21,true);
});
// The school bell answers the register’s final G. A rope creak leads the
// clapper by 60 ms. Pairs of slightly mistuned bronze modes beat as they
// fade, leaving the low hum audible after the brighter rim has died away.
render('bell',3.2,({add,rustle,random,mix})=>{
 rustle(0,.09,.43);
 rustle(.056,.025,2.95);
 add(.06,.16,t=>.76*Math.sin(turn*122*t)*Math.min(1,1800*t)*Math.exp(-41*t));
 // Frequency, amplitude, decay per second, and split in Hz.
 for(const [hz,level,decay,split] of [
  [195.2,.43,1.05,.62],[392,.76,1.34,.86],[466.8,.49,1.7,1.5],
  [586.1,.24,2.4,.76],[784,.84,1.95,1.04],[1041,.23,3.7,1.36],
  [1179,.35,3.25,3.16],[1336,.22,4.2,2.42],[1576,.23,4.1,4.12],
  [1981,.19,7.8,2.57],[2536,.28,9.6,3.8],[2960,.24,10.4,6.21],
  [3309,.2,13,8.91],[4129,.12,16.6,5.57],[5291,.07,25,7.12],
 ]){
  const phase=random()*turn;
  add(.06,3.14,t=>{
   const angle=turn*hz*t+phase;
   const attack=1-Math.exp(-t*(85+.66*hz));
   return level*attack*Math.exp(-decay*t)*(Math.sin(angle)+.44*Math.sin(angle+turn*split*t));
  });
 }
 // Diffuse reflections between the rock faces soften the clapper.
 for(let i=0;i<12;i++){
  const lag=Math.round((.041+random()*.57)*rate);
  const gain=.092*Math.exp(-lag/rate*3);
  for(let j=lag;j<mix.length;j++)mix[j]+=gain*mix[j-lag];
 }
 for(let i=0;i<mix.length;i++)mix[i]=Math.tanh(mix[i]*.41);
});
