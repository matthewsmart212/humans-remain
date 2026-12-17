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
// Thin enamel against the spout, then the rising resonance of the air
// pocket as the cup fills. Two drops fall from the rim on the way out.
render('cup',1.52,({add,rustle,random})=>{
 for(const [at,gain] of [[0,1],[.085,.44]]){
  rustle(at,.016,.7*gain);
  for(const [hz,amp,decay] of [[782,.33,13],[1410,.23,18],[2143,.18,14],[3610,.16,31]]){
   add(at,.54,t=>gain*amp*(1-Math.exp(-t*1300))*Math.exp(-t*decay)*Math.sin(turn*hz*t));
  }
 }
 let low=0,phase=0;
 add(.12,.94,t=>{
  const fill=t/.94;
  low+=.33*(2*random()-1-low);
  phase+=turn*(370+385*fill**1.7+38*low)/rate;
  return Math.min(1,t*18,(.94-t)*9)*(.16*low+.062*Math.sin(phase)*(1+2*low));
 });
 for(let i=0;i<65;i++){
  const at=i<63?.13+.81*random():i===63?1.02:1.18;
  const hz=(.8+.55*random())*(565+775*at*at),gain=i<63?.026+.078*random():.155;
  add(at,.15,t=>gain*Math.min(1,t*730)*Math.exp(-48*t)*Math.sin(turn*hz*t*(1+3.4*t)));
 }
});
// A strap pulled through a metal adjuster. A few nearly periodic teeth
// chatter under increasing load. The large pin seats with a double knock.
render('harness',3.16,({latch,rustle,note,add,random})=>{
 let grain=0,drag=0,phase=0;
 add(0,.52,t=>{
  const pull=Math.sin(Math.PI*t/.52);
  grain=.73*grain+.27*(2*random()-1);
  drag=.956*drag+.044*grain;
  phase+=turn*(146+73*pull+12*Math.sin(33*t)+102*drag)/rate;
  return pull*pull*(.41*(grain-drag)+.52*drag+.046*Math.sin(phase)+
   .027*Math.sin(2*phase+.67)*Math.sin(113*t));
 });
 for(const at of [.284,.368,.433,.479,.512]){
  rustle(at,.018,.42);
  const hz=1200+random()*340;
  add(at,.065,t=>.13*(Math.sin(turn*hz*t)+.6*Math.sin(turn*hz*t*1.82))*
   (1-Math.exp(-1800*t))*Math.exp(-80*t));
 }
 latch(.624,536);
 add(.69,.33,t=>.53*Math.sin(turn*(157-98*t)*t)*(1-Math.exp(-500*t))*Math.exp(-21*t));
 // An open D and A resolve on the school bell's G.
 note(.81,146.83,.21);note(.84,587.33,.20,true);
 note(1.16,220,.18);note(1.19,440,.22,true);
 note(1.58,196,.32);note(1.61,392,.19);note(1.65,784,.21,true);
});
// The school bell answers the register’s final G. A rope creak leads the
// clapper by 60 ms. Pairs of slightly mistuned bronze modes beat as they
// fade, leaving the low hum audible after the brighter rim has died away.
function schoolBell({add,rustle,random,mix}){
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
}

render('bell',3.2,schoolBell);

// One continuous sound keeps the gap between the call and the two answering
// taps sample-accurate, even when painting a new chunk stalls a frame.
render('answer',6.5,score=>{
 schoolBell(score);
 const {add,mix,random}=score;
 // Wind crossing the saddle. Diffuse air low in the mix, then a thinner
 // gust through the timber while the close bell dies away.
 let fast=0,slow=0;
 add(.49,5.3,t=>{
  const n=2*random()-1;
  fast+=.21*(n-fast);slow+=.043*(n-slow);
  const gust=Math.sin(Math.PI*t/5.3)**2*(.77+.20*Math.sin(2.33*t)+.13*Math.sin(6.8*t));
  return .185*gust*(fast-slow);
 });
 // Smaller bell on the opposite ridge. Both hits excite the same detuned
 // modes. The second clapper strike is a little firmer against the rim.
 const start=Math.round(2.9*rate);
 const far=new Float64Array(mix.length-start);
 for(const [offset,gain] of [[0,.92],[.75,1.06]]){
  for(const [freq,amp,decay,split] of [
   [292,.49,1.60,.9],[587.33,1,1.78,1.26],[699.6,.41,2.18,2.1],
   [878,.26,2.72,1.37],[1174,.85,2.98,2.13],[1564,.24,4.01,3.16],
   [1762,.38,5.35,4.26],[2365,.17,7.55,4.06],[2974,.13,11.6,7.4],
  ]){
   const phase=turn*random();
   const level=.134*gain*amp*(freq>1100?gain:1);
   for(let i=0,j=Math.round(offset*rate);j<far.length;i++,j++){
    const t=i/rate,a=turn*t*freq+phase;
    far[j]+=level*(1-Math.exp(-t*148))*Math.exp(-decay*t)*
     (Math.sin(a)+.35*Math.sin(a+turn*t*split));
   }
  }
 }
 // Tight initial reflections open into a darker, longer alpine tail.
 for(let i=0;i<44;i++){
  const lag=Math.round((.033+1.1*random()**2)*rate);
  const gain=.088*Math.exp(-2.55*lag/rate);
  let reflected=0;
  for(let j=lag;j<far.length;j++){
   reflected+=.275*(far[j-lag]-reflected);
   far[j]+=reflected*gain;
  }
 }
 for(let i=0;i<far.length;i++)mix[start+i]+=far[i];
});
