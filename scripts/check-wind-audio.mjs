import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {basename} from 'node:path';
import {build} from 'esbuild';

// Both adapters run against their real cue tracker, with only the speakers,
// browser network and React Native asset module replaced for headless use.
const code=await build({stdin:{resolveDir:process.cwd(),contents:`
 export * from './src/wind-bell';
 export {windPassInteraction} from './src/wind-pass-quest';
 export * from './src/patch-audio-cues';
 export * from './src/patch-audio';
 export * from './native/patch-audio';
`},bundle:true,platform:'node',format:'esm',write:false,plugins:[{name:'audio-stubs',setup(b){
 b.onResolve({filter:/^expo-audio$/},()=>({path:'expo-audio',namespace:'player'}));
 b.onLoad({filter:/.*/,namespace:'player'},()=>({contents:'export const createAudioPlayer=globalThis.createMockPlayer;'}));
 b.onLoad({filter:/\.wav$/},({path})=>({contents:'module.exports='+JSON.stringify(basename(path,'.wav'))}));
}}]});
const requests=[],web=[],native=[],loading=[];
const nativeStops=[],webStops=[];
let nativeStatus;
globalThis.createMockPlayer=id=>({
 play(){native.push(id)},async seekTo(t){assert.equal(t,0)},remove(){nativeStops.push(id)},
 addListener(event,handler){assert.equal(event,'playbackStatusUpdate');nativeStatus=handler}
});
globalThis.window={AudioContext:class{
 state='running';
 createBufferSource(){return {connect(){},disconnect(){},start(){web.push(this.buffer)},stop(){webStops.push(this.buffer);this.onended()}}}
 createGain(){return {connect(){},disconnect(){},gain:{}}}
 async decodeAudioData(id){return id}
 async close(){}
}};
globalThis.fetch=async url=>{
 const id=basename(url,'.wav');requests.push(id);
 return {arrayBuffer:()=>new Promise(resolve=>loading.push(()=>resolve(id)))};
};
const decode=async()=>{await Promise.resolve();for(const resolve of loading.splice(0))resolve();await new Promise(resolve=>setImmediate(resolve))};
const game=await import('data:text/javascript;base64,'+Buffer.from(code.outputFiles[0].text).toString('base64'));
const world=()=>({fire:{},progression:{},phase:'day',player:{hp:100},tick:0});
function use(w,site,verb){
 w.layout??={windPassVersion:1,items:['wind-spring','wind-bell','wind-bench'].map((id,i)=>({id,assetId:id,x:i*400,y:0,scale:1}))};
 const p=w.layout.items.find(p=>p.id==='wind-'+site);
 Object.assign(w.player,{x:p.x,y:p.y+45});
 const action=game.windPassInteraction(w);
 assert.equal(action?.key,p.id+':'+verb);
 assert(action.perform());
}
const sites={cart:'wind-cart',tent:'wind-tent',pump:'brake',tank:'wind-water',cup:'wind-cup',harness:'wind-harness'};
for(const cue of [...Object.values(sites),'wind-bell','wind-answer']){
 const wav=readFileSync('public/audio/patch/'+cue+'.wav');
 assert.equal(wav.toString('ascii',0,4),'RIFF');
 assert.equal(wav.toString('ascii',8,12),'WAVE');
 assert.equal(wav.readUInt32LE(40),wav.length-44);
 const seconds=wav.readUInt32LE(40)/wav.readUInt32LE(28);
 if(cue==='wind-answer'){
  assert.equal(seconds,6.5);
  const hz=wav.readUInt32LE(24);
  const rms=time=>{
   const start=Math.round(time*hz),length=Math.round(.12*hz);
   let power=0;
   for(let i=start;i<start+length;i++)power+=wav.readInt16LE(44+2*i)**2;
   return Math.sqrt(power/length);
  };
  assert(rms(.08)>2*Math.max(rms(2.9),rms(3.65)),'The call is closer than both taps');
  assert(rms(2.9)>3*rms(2.68)&&rms(3.65)>2*rms(3.48),'Both answering strikes rise above the wind and decay');
 }else assert(seconds>.5&&seconds<3.3);
 let peak=0;
 for(let i=44;i<wav.length;i+=2)peak=Math.max(peak,Math.abs(wav.readInt16LE(i)));
 assert(peak>8000&&peak<20000,cue+' has signal with headroom');
}
for(const order of [['cart','pump','tank','cup','tent','harness'],['tent','cart','pump','tank','cup','harness'],['pump','tank','harness','tent','cart']]){
 const w=world(),player=new game.PatchAudio(),phone=new game.NativePatchAudio();
 phone.enabled=true;
 const step=(active=true)=>{player.update(w,active);phone.update(w,active)};
 step();
 for(const [i,key] of order.entries()){
  if(key==='cup')use(w,'spring','FILL');
  else (w.progression.windPass??={})[key]=true;
  step(); // Touch can arrive before the first browser audio unlock.
  if(i===0){
   player.unlock();
   assert.deepEqual(requests.splice(0),[...game.PATCH_CUES]);
   assert(!game.PATCH_CUES.some(id=>id.startsWith('wind-')),'Trail cues stay cold until used');
  }
  step();await decode();step();step();
  assert.deepEqual(native.splice(0),[sites[key]]);
  assert.deepEqual(web.splice(0),[sites[key]]);
  assert.deepEqual(requests.splice(0),key==='pump'?[]:key==='cup'?[sites[key],'wind-answer']:[sites[key]]);
 }
 const resumed=structuredClone(w);
 step(false);step();player.update(resumed,true);phone.update(resumed,true);
 assert.equal(web.length+native.length,0,'Pause and restore never replay discoveries');
 player.dispose();phone.stop();
}
// Visiting the arch makes no sound. Each deliberate strike plays once, even
// without the school register. Both adapters reuse the first decoded sound.
{
 const w=world(),player=new game.PatchAudio(),phone=new game.NativePatchAudio();
 phone.enabled=true;
 const step=(active=true)=>{player.update(w,active);phone.update(w,active)};
 player.unlock();await decode();step();
 assert(!requests.splice(0).includes('wind-bell'));
 assert.equal(web.length+native.length,0);
 assert(game.ringWindBell(w));
 step();step();await decode();step();
 assert.deepEqual(requests.splice(0),['wind-bell']);
 assert.deepEqual(web.splice(0),['wind-bell']);
 assert.deepEqual(native.splice(0),['wind-bell']);
 w.tick=149;assert(!game.ringWindBell(w));step();
 assert.equal(web.length+native.length,0);
 w.tick=150;assert(game.ringWindBell(w));step();await decode();step();
 assert.deepEqual(requests.splice(0),[]);
 assert.deepEqual(web.splice(0),['wind-bell']);
 assert.deepEqual(native.splice(0),['wind-bell']);
 step(false);step();step();
 player.enabled=false;phone.enabled=false;
 w.tick=300;assert(game.ringWindBell(w));step();
 player.enabled=true;phone.enabled=true;step();await decode();step();
 assert.equal(web.length+native.length,0,'No delayed bell after pause or mute');
 player.dispose();phone.stop();
}
// When the whole route is walked, fetch the next sound during the walk.
// A primed recording is silent until its corresponding new interaction.
{
 const w=world(),player=new game.PatchAudio(),step=()=>player.update(w,true);
 w.progression.windPass={pump:true,tank:true};
 player.unlock();await decode();step();requests.length=0;
 use(w,'spring','FILL');step();await decode();step();
 assert.deepEqual(requests.splice(0),['wind-cup','wind-answer']);
 assert.deepEqual(web.splice(0),['wind-cup']);
 w.tick=300;use(w,'bell','RING');step();await decode();step();
 assert.deepEqual(requests.splice(0),['wind-harness'],'Reuse an in-flight answer request');
 assert.deepEqual(web.splice(0),['wind-answer']);
 await decode();step();
 assert.deepEqual(web,[],'Decoding the reward cannot play it early');
 w.tick+=game.LINE_SECONDS*60;use(w,'bench','FIT');step();
 assert.deepEqual(requests.splice(0),[]);
 assert.deepEqual(web.splice(0),['wind-harness']);
 player.dispose();
}
// One answered call, even if the player fits the harness during the echo.
// Neither the first touch nor the second request can displace the reply.
for(const finish of ['pause','end']){
 const w=world(),player=new game.PatchAudio(),phone=new game.NativePatchAudio();
 phone.enabled=true;
 const step=(active=true)=>{player.update(w,active);phone.update(w,active)};
 w.progression.windPass={cart:true,tent:true,pump:true,tank:true,cup:true};
 step();
 webStops.length=nativeStops.length=0;
 use(w,'bell','RING');
 step();player.unlock();step();
 w.tick=game.LINE_SECONDS*60;
 use(w,'bench','FIT');
 step();await decode();step();step();
 assert.deepEqual(requests.splice(0),[...game.PATCH_CUES,'wind-answer','wind-harness']);
 assert.deepEqual(native.splice(0),['wind-answer','wind-harness']);
 assert.deepEqual(web.splice(0),['wind-answer','wind-harness']);
 assert.equal(webStops.length+nativeStops.length,0);
 if(finish==='end'){
  nativeStatus({didJustFinish:true});
  assert.deepEqual(nativeStops,['wind-answer'],'Expo releases the long recording on completion');
 }
 step(false);step();
 assert.deepEqual(webStops,['wind-answer','wind-harness']);
 assert.deepEqual(nativeStops,['wind-answer','wind-harness']);
 const restored=structuredClone(w);
 player.update(restored,true);phone.update(restored,true);
 assert.equal(web.length+native.length,0,'The answer and harness stay silent on resume or restore');
 restored.tick=500;
 use(restored,'bell','RING');
 player.update(restored,true);phone.update(restored,true);await decode();player.update(restored,true);
 assert.deepEqual(requests.splice(0),['wind-bell']);
 assert.deepEqual(native.splice(0),['wind-bell']);
 assert.deepEqual(web.splice(0),['wind-bell']);
 player.dispose();phone.stop();
}
// An owner from before the thaw can hear the reply without refitting.
{
 const w=world(),tracker=new game.PatchCueTracker();
 w.progression.windPass={pump:true,tank:true,harness:true};
 assert(!tracker.update(w,true));
 use(w,'bell','RING');
 assert.equal(tracker.update(w,true)?.cue,'wind-answer');
 assert(!tracker.update(w,true));
 w.tick=390;
 use(w,'bell','RING');
 assert.equal(tracker.update(w,true)?.cue,'wind-bell');
}
for(const reason of ['mute','pause','travel','reload','dispose'])for(const milestone of ['cart','answered']){
 const w=world(),player=new game.PatchAudio();
 player.unlock();await decode();player.update(w,true);
 w.progression.windPass={[milestone]:true};
 if(milestone==='answered')assert(game.ringWindBell(w,true));
 player.update(w,true);
 if(reason==='mute')player.enabled=false;
 if(reason==='travel')w.scene={};
 if(reason==='reload')w.progression=structuredClone(w.progression);
 if(reason==='dispose')player.dispose();
 player.update(w,reason!=='pause');
 await decode();player.enabled=true;w.scene=undefined;player.update(w,true);
 assert.equal(web.length,0,reason+' invalidates pending playback');
 player.dispose();
}
const muted=new game.NativePatchAudio(),silent=world();
muted.update(silent,true);silent.progression.windPass={pump:true};muted.update(silent,true);
muted.enabled=true;muted.update(silent,true);assert.equal(native.length,0);

// The pump shares its latch with a pickup inside Restoration Hall. Playing
// that existing cue must not depend on Wind Pass or the outdoor queue.
const hall=world(),player=new game.PatchAudio();
hall.scene={id:'robot-yard-restoration-hall'};hall.patchQuest={};
player.unlock();await decode();player.update(hall,true);
hall.patchQuest.servoClaimed=true;player.update(hall,true);
assert.deepEqual(web,['brake']);player.dispose();
console.log('Wind Pass audio passed three discovery orders, first cup fill, school bell, two answering taps, rapid fit, first touch, no replay, mute and delayed decode cancellation.');
