import {PATCH_CUES,PATCH_SOUND_KEY,PatchCueTracker,type PatchCue} from './patch-audio-cues';
import type {World} from './survival-engine';

export function patchSoundEnabled(){try{return localStorage.getItem(PATCH_SOUND_KEY)!=='off'}catch{return true}}
export function setPatchSoundEnabled(on:boolean){
 try{localStorage.setItem(PATCH_SOUND_KEY,on?'on':'off')}catch{}
 window.dispatchEvent(new CustomEvent(PATCH_SOUND_KEY,{detail:on}));
}

export class PatchAudio{
 private tracker=new PatchCueTracker();
 private context?:AudioContext;
 private buffers=new Map<PatchCue,AudioBuffer>();
 private sources=new Set<AudioBufferSourceNode>();
 private alarm?:AudioBufferSourceNode;
 private pending?:{cue:PatchCue;volume:number;run:World['progression'];expires:number;requested?:boolean};
 enabled=patchSoundEnabled();
 private load(context:AudioContext,cue:PatchCue){
  void fetch('/audio/patch/'+cue+'.wav').then(res=>res.arrayBuffer()).then(data=>context.decodeAudioData(data))
   .then(buffer=>{if(this.context===context)this.buffers.set(cue,buffer)}).catch(()=>{});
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
  let cue=this.tracker.update(w,active&&this.enabled&&ready);
  if(!active||!this.enabled){this.stop();return}
  if(this.alarm&&(!this.tracker.alarming||cue?.cue==='yard-alarm')){
   this.alarm.stop();this.alarm=undefined;
  }
  // A first touch may interact on press but only unlock audio on release.
  // Keep one short-lived cue while its recording loads. Decoding itself never
  // starts playback, so muting, pausing or leaving the scene cancels it.
  if(cue)this.pending=!w.scene&&(cue.cue.startsWith('wind-')||cue.cue==='brake')
   ?{...cue,run:w.progression,expires:performance.now()+1800}:undefined;
  const pending=this.pending;
  if(pending){
   if(w.scene||w.phase==='over'||w.progression!==pending.run||performance.now()>pending.expires){this.pending=undefined;return}
   if(c&&!pending.requested&&pending.cue!=='brake'&&!this.buffers.has(pending.cue)){
    pending.requested=true;this.load(c,pending.cue);
   }
   cue=pending;
  }
  const buffer=cue&&this.buffers.get(cue.cue);
  if(c?.state!=='running'||!cue||!buffer)return;
  this.pending=undefined;
  const source=c.createBufferSource(),gain=c.createGain();
  source.buffer=buffer;gain.gain.value=cue.volume;
  source.connect(gain);gain.connect(c.destination);this.sources.add(source);
  if(cue.cue==='yard-alarm')this.alarm=source;
  source.onended=()=>{if(this.alarm===source)this.alarm=undefined;this.sources.delete(source);source.disconnect();gain.disconnect()};source.start();
 }
 stop(){this.pending=undefined;for(const s of this.sources)s.stop();this.sources.clear();this.alarm=undefined}
 dispose(){this.stop();if(this.context)void this.context.close().catch(()=>{});this.context=undefined;this.buffers.clear()}
}
