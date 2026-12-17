import {createAudioPlayer,type AudioPlayer} from 'expo-audio';
import {PatchCueTracker,type PatchCue} from '../src/patch-audio-cues';
import type {World} from '../src/survival-engine';

const sounds:Record<PatchCue,number>={
 beacon:require('../public/audio/patch/beacon.wav'),
 ledger:require('../public/audio/patch/ledger.wav'),
 brake:require('../public/audio/patch/brake.wav'),
 servo:require('../public/audio/patch/servo.wav'),
 home:require('../public/audio/patch/home.wav'),
 'wind-answer':require('../public/audio/patch/wind-answer.wav'),
 'wind-bell':require('../public/audio/patch/wind-bell.wav'),
 'wind-cart':require('../public/audio/patch/wind-cart.wav'),
 'wind-tent':require('../public/audio/patch/wind-tent.wav'),
 'wind-water':require('../public/audio/patch/wind-water.wav'),
 'wind-cup':require('../public/audio/patch/wind-cup.wav'),
 'wind-harness':require('../public/audio/patch/wind-harness.wav'),
 'yard-alarm':require('../public/audio/patch/yard-alarm.wav'),
};
export class NativePatchAudio{
 private tracker=new PatchCueTracker();
 private player?:AudioPlayer;
 // The reply is part of the bell's single recording. Crossing to the bench
 // and fastening the harness must not silence the far bell halfway through.
 private answer?:{player:AudioPlayer;run:World['progression']};
 private cue?:PatchCue;
 private epoch=0;
 enabled=false;
 update(w:World,active:boolean){
  const cue=this.tracker.update(w,active&&this.enabled);
  if(!active||!this.enabled){this.stop();return}
  if(this.answer&&(w.scene||w.phase==='over'||w.progression!==this.answer.run||cue?.cue==='yard-alarm'))this.stopAnswer();
  if(this.cue==='yard-alarm'&&!this.tracker.alarming)this.stopEffect();
  if(!cue)return;
  try{
   if(cue.cue==='wind-answer'){
    this.stopAnswer();
    const player=createAudioPlayer(sounds[cue.cue]);
    this.answer={player,run:w.progression};
    player.addListener('playbackStatusUpdate',s=>{
     if(s.didJustFinish&&player===this.answer?.player)this.stopAnswer();
    });
    player.volume=cue.volume;player.play();return;
   }
   if(!this.player||cue.cue!==this.cue){
    this.stopEffect();this.player=createAudioPlayer(sounds[cue.cue]);this.cue=cue.cue;
    this.player.volume=cue.volume;this.player.play();return;
   }
   const player=this.player,epoch=++this.epoch;
   player.volume=cue.volume;
   void player.seekTo(0).then(()=>{if(epoch===this.epoch&&this.enabled)player.play()}).catch(()=>{});
  }catch{}
 }
 private stopAnswer(){
  const player=this.answer?.player;
  this.answer=undefined;
  if(player)try{player.remove()}catch{}
 }
 stop(){this.stopAnswer();this.stopEffect()}
 private stopEffect(){if(this.player){this.epoch++;try{this.player.remove()}catch{}this.player=undefined;this.cue=undefined}}
}
