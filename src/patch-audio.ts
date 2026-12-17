import {PATCH_CUES,PATCH_SOUND_KEY,PatchCueTracker,type PatchCue} from './patch-audio-cues';
import type {World} from './survival-engine';

type Cue={cue:PatchCue;volume:number};
type Pending=Cue&{run:World['progression'];expires:number;requested?:boolean};

export function patchSoundEnabled(){try{return localStorage.getItem(PATCH_SOUND_KEY)!=='off'}catch{return true}}
export function setPatchSoundEnabled(on:boolean){
 try{localStorage.setItem(PATCH_SOUND_KEY,on?'on':'off')}catch{}
 window.dispatchEvent(new CustomEvent(PATCH_SOUND_KEY,{detail:on}));
}

export class PatchAudio{
 private tracker=new PatchCueTracker();
 private context?:AudioContext;
 private buffers=new Map<PatchCue,AudioBuffer>();
 private loading=new Set<PatchCue>();
 private sources=new Set<AudioBufferSourceNode>();
 private alarm?:AudioBufferSourceNode;
 private pending?:Pending;
 private pendingAnswer?:Pending;
 private answer?:{source:AudioBufferSourceNode;run:World['progression']};
 enabled=patchSoundEnabled();
 private load(context:AudioContext,cue:PatchCue){
  if(this.buffers.has(cue)||this.loading.has(cue))return;
  this.loading.add(cue);
  void fetch('/audio/patch/'+cue+'.wav').then(res=>res.arrayBuffer()).then(data=>context.decodeAudioData(data))
   .then(buffer=>{if(this.context===context)this.buffers.set(cue,buffer)}).catch(()=>{})
   .finally(()=>{if(this.context===context)this.loading.delete(cue)});
 }
 unlock(){
  if(!this.enabled)return;
  try{
   if(!this.context){
    const Audio=window.AudioContext||(window as typeof window&{webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
    if(!Audio)return;
    const context=this.context=new Audio();
    for(const cue of PATCH_CUES)this.load(context,cue);
   }
   if(this.context.state==='suspended')void this.context.resume().catch(()=>{});
  }catch{}
 }
 update(w:World,active:boolean){
  const c=this.context;
  // Resuming a run in the yard can race the initial Web Audio decode.
  const ready=!(w.yardScan?.locked||w.middleScan?.locked)||!!w.scene||this.buffers.has('yard-alarm')&&c?.state==='running';
  const cue=this.tracker.update(w,active&&this.enabled&&ready);
  if(!active||!this.enabled){this.stop();return}
  if(this.alarm&&(!this.tracker.alarming||cue?.cue==='yard-alarm')){
   this.alarm.stop();this.alarm=undefined;
  }
  if(cue?.cue==='yard-alarm')this.pendingAnswer=undefined;
  if(this.answer&&(w.scene||w.phase==='over'||w.progression!==this.answer.run||cue?.cue==='yard-alarm')){
   this.answer.source.stop();this.answer=undefined;
  }
  // Let the answer finish even if a fast player reaches the bench before
  // the bell has decoded. Normal short effects still supersede each other.
  if(cue){
   if(!w.scene&&(cue.cue.startsWith('wind-')||cue.cue==='brake')){
    const pending={...cue,run:w.progression,expires:performance.now()+1800};
    if(cue.cue==='wind-answer')this.pendingAnswer=pending;
    else this.pending=pending;
   }else{this.pending=undefined;this.play(w,cue)}
  }
  if(this.pendingAnswer)this.pendingAnswer=this.waitFor(w,this.pendingAnswer);
  if(this.pending)this.pending=this.waitFor(w,this.pending);
 }
 // A first touch may interact on press but only unlock audio on release.
 // Decoding never starts playback, so pausing or leaving cancels the cue.
 private waitFor(w:World,pending:Pending){
  if(w.scene||w.phase==='over'||w.progression!==pending.run||performance.now()>pending.expires)return;
  const c=this.context;
  if(c&&!pending.requested&&pending.cue!=='brake'&&!this.buffers.has(pending.cue)){
   pending.requested=true;this.load(c,pending.cue);
  }
  if(!this.play(w,pending))return pending;
 }
 private play(w:World,cue:Cue){
  const c=this.context,buffer=this.buffers.get(cue.cue);
  if(c?.state!=='running'||!buffer)return false;
  const source=c.createBufferSource(),gain=c.createGain();
  source.buffer=buffer;gain.gain.value=cue.volume;
  source.connect(gain);gain.connect(c.destination);this.sources.add(source);
  if(cue.cue==='yard-alarm')this.alarm=source;
  if(cue.cue==='wind-answer')this.answer={source,run:w.progression};
  source.onended=()=>{
   if(this.alarm===source)this.alarm=undefined;
   if(this.answer?.source===source)this.answer=undefined;
   this.sources.delete(source);source.disconnect();gain.disconnect();
  };
  source.start();
  // Prime just the next recording during the walk to the bell and the
  // descent of the harness. No extra downloads at camp or on a restore.
  if(cue.cue==='wind-cup')this.load(c,'wind-answer');
  if(cue.cue==='wind-answer'&&!w.progression?.windPass?.harness)this.load(c,'wind-harness');
  return true;
 }
 stop(){
  this.pending=undefined;this.pendingAnswer=undefined;this.answer=undefined;
  for(const s of this.sources)s.stop();this.sources.clear();this.alarm=undefined;
 }
 dispose(){this.stop();if(this.context)void this.context.close().catch(()=>{});this.context=undefined;this.buffers.clear();this.loading.clear()}
}
