import assert from 'node:assert/strict';
import {build} from 'esbuild';

const {outputFiles}=await build({stdin:{
 contents:['depot-layout','depot-raid-state','patch-chat','patch-awareness','patch-audio-cues','patch-quest','patch-placement','world-layout','survival-engine','patch-art','world-assets']
  .map(m=>"export * from './src/"+m+"';").join('\n'),resolveDir:process.cwd(),
},bundle:true,platform:'node',format:'esm',write:false});
const game=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].contents).toString('base64'));
const layout=game.emptyLayout();
layout.spawn={x:1100,y:1000};
const w=game.createWorld(layout);
w.editorPreview=true;
w.progression={};
const q=game.ensurePatchQuest(w);
q.position={x:1000,y:1000};
q.suppliesDelivered=q.servoInstalled=q.recruited=true;
q.command='follow';
const scan=()=>{w.tick+=60;game.stepPatchAwareness(w);return game.patchSupportSpeech(w)};
w.enemies=[{id:1,x:1250,y:1000,hp:30}];
assert.equal(scan(),'Machine to the east.');
assert.equal(game.patchSupportSpeech({...w}),'Machine to the east.','Presentation copies share the same observation');
w.tick+=600;
assert.equal(scan(),undefined,'The same enemy does not repeat its warning');
w.enemies=[];w.thirst=10;
assert.match(scan(),/Water/);
q.command='camp';
assert.equal(scan(),undefined,'The lookout stays quiet when returning alone');
q.command='follow';w.tick+=600;w.thirst=90;w.player.hp=12;w.player.x=q.position.x+30;
assert(game.inspectPatch(w));
assert.equal(scan(),undefined,'A conversation owns its dialogue');
game.closePatchChat(w);
assert.match(scan(),/hurt/);

const cues=new game.PatchCueTracker();
assert.equal(cues.update(w,true),undefined,'Restoring camp does not replay the ending');
q.servoInstalled=q.suppliesDelivered=false;
cues.update(w,true);
q.servoInstalled=true;
assert.equal(cues.update(w,true).cue,'servo');
assert.equal(cues.update(w,true),undefined);
q.suppliesDelivered=true;
assert.equal(cues.update(w,true).cue,'home');
cues.update(w,false);
assert.equal(cues.update(w,true),undefined);
q.servoInstalled=false;
layout.items=[
 {id:game.PATCH_STATION_PLACEMENT_ID,assetId:game.PATCH_STATION_ID,x:900,y:900,scale:1},
 {id:game.PATCH_LOCKER_PLACEMENT_ID,assetId:game.PATCH_LOCKER_ID,x:600,y:900,scale:1},
];
w.tick=323;cues.update(w,true);
for(let i=0;i<6;i++){
 w.tick=324+i*54;
 assert.equal(cues.update(w,true)?.cue,i<3?'beacon':undefined);
}
w.player.x+=600;w.tick=648;
assert.equal(cues.update(w,true),undefined,'A distant distress signal is silent');

// A matching signal, an open cabinet and the actual return-trip warning each fire once.
const field=game.createWorld(game.emptyLayout()),fieldCues=new game.PatchCueTracker();
field.editorPreview=true;field.progression={};
const state=game.ensurePatchQuest(field);
Object.assign(state,{discovered:true,diagnosed:true,scannerLoaned:true});
Object.assign(field.player,game.DEPOT_POINTS.cabinetApproach);
assert.equal(fieldCues.update(field,true)?.cue,'depot-motor','Hear the running bay on approach');
state.depotCabinetScanned=true;assert.equal(fieldCues.update(field,true)?.cue,'ledger');
assert(!game.claimPatchServo(field));
field.depotRaid={bayActive:true,defeated:['yardkeeper']};
assert(game.claimPatchServo(field));
assert.equal(fieldCues.update(field,true)?.cue,'brake');assert.equal(fieldCues.update(field,true),undefined);
field.patchQuest=structuredClone(state);assert.equal(fieldCues.update(field,true),undefined);
Object.assign(field.patchQuest,{servoInstalled:true,recruited:true,command:'follow',position:{x:1000,y:1000}});
Object.assign(field.player,{x:1100,y:1000});
field.enemies=[{id:45,x:1250,y:1000,hp:30}];
game.stepPatchAwareness(field);
assert(field.patchQuest.escortWarningGiven);assert.match(game.patchSupportSpeech(field),/Machine to the east/);
const until=field.noticeUntil;
field.tick+=650;game.stepPatchAwareness(field);assert.equal(field.noticeUntil,until,'Do not replay the same alert');
console.log('Patch lookout on the escort and at camp, audio cadence, matching signal, W-6 pickup and restore behavior passed.');
