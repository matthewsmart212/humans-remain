// Offline inspection only. The existing game renderer owns collision, assets,
// light, weather and drawing order; the recipe owns repeatable camera inputs.
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const keys = (x, allowed) => x && typeof x === 'object' && !Array.isArray(x) &&
  Object.keys(x).every(k => allowed.includes(k));
const point = p => Array.isArray(p) && p.length === 2 && p.every(n => Number.isFinite(n) && Math.abs(n) <= 1e6);
const seconds = t => Number.isFinite(t) && t >= 0 && t <= 3600;
const id = s => typeof s === 'string' && /^[a-z0-9][a-z0-9-]{0,69}$/.test(s);
const SHA = v => createHash('sha256').update(v).digest('hex');
const isDim = n => Number.isInteger(n) && n >= 128 && n <= 1920;
const drawKeys = a => a === undefined || (Array.isArray(a) && a.length <= 40 && a.every(k => typeof k === 'string' && k.length > 0));

export function loadCaptureRecipe(file) {
  const bytes = readFileSync(file);
  const recipe = JSON.parse(bytes);
  assert(keys(recipe,['version','id','coordinates','views','motion']) && recipe.version === 1 && id(recipe.id) &&
    ['world','yard-survey'].includes(recipe.coordinates),'Expected a version 1 capture recipe');
  assert(Array.isArray(recipe.views) && recipe.views.length > 0 && recipe.views.length <= 40 &&
    (recipe.motion === undefined || Array.isArray(recipe.motion) && recipe.motion.length <= 8),'Expected 1–40 views and at most 8 motion sequences');
  const seen = new Set();
  for (const [list,motion] of [[recipe.views,false],[recipe.motion ?? [],true]]) for (const s of list) {
    assert(keys(s,['id','focus','feet','patch','light','weather','zoom','size','at','show','hide','collision','editor','duration','fps']) &&
      id(s.id) && !seen.has(s.id),'Each shot needs a unique, filename-safe id');
    seen.add(s.id);
    assert(point(s.focus) && point(s.feet) && (s.patch === undefined || point(s.patch)) && ['day','night'].includes(s.light) &&
      (s.weather===undefined || ['clear','rain'].includes(s.weather)) &&
      Number.isFinite(s.zoom) && s.zoom >= (s.editor ? .025 : .35) && s.zoom <= (s.editor ? 3 : 1) && Array.isArray(s.size) && s.size.length === 2 &&
      s.size.every(isDim) && seconds(s.at) && drawKeys(s.show) && drawKeys(s.hide) &&
      [s.editor,s.collision].every(f => f === undefined || typeof f === 'boolean'),s.id+': invalid shot settings');
    assert(motion ? Number.isFinite(s.duration) && s.duration > 0 && s.duration <= 12 &&
      Number.isInteger(s.fps) && s.fps >= 2 && s.fps <= 20 && s.at+s.duration <= 3600 :
      s.duration === undefined && s.fps === undefined,s.id+': invalid motion timing');
    assert(!s.patch || !s.editor,s.id+': Patch scale probe requires Play rendering');
    assert(!s.collision || s.editor,s.id+': collision overlays require editor rendering');
  }
  return {...recipe,sha256:SHA(bytes)};
}

export function captureEnvironment({recipe,game,world,snapshot,saved,sources,capture,output,stillsOnly,commit,sourceIsDirty}) {
  const resolvedPoint = ([x,y]) => recipe.coordinates === 'yard-survey' ? game.yardPoint(x,y) : {x,y};
  const snapshotSha = SHA(readFileSync(snapshot));
  const report = {recipe:recipe.id,recipeSha:recipe.sha256,commit,sourceIsDirty,snapshotSha,layoutRevision:saved.revision??null,
    layoutUpdatedAt:saved.updatedAt??saved.layout.updatedAt??null,renderer:'shared Skia via CanvasKit (host)',coordinates:recipe.coordinates,frames:[]};
  Object.assign(sources,game.depotImageSources,game.playerMovementImagesForRole('hunter'));
  world.survivorRole='hunter';
  const initialGates=world.gateMotions;
  for(const [shots,isMotion] of [[recipe.views,false],[stillsOnly?[]:recipe.motion??[],true]]) for(const shot of shots) {
    // Each camera starts from the same yard, including when shots run out of order.
    world.tick=0;
    world.terraceSeconds=0;
    world.gateMotions=structuredClone(initialGates);
    const feet=resolvedPoint(shot.feet);
    const focus=resolvedPoint(shot.focus);
    game.setWorldTimeOfDay(world,shot.light,true);
    const rain=shot.weather==='rain';
    game.setWorldWeather(world,rain?{...game.CLEAR_WEATHER,rain:true,heavyRain:true}:game.CLEAR_WEATHER);
    if(rain)Object.assign(world.weather,{rain:.72,heavy:.45,time:15,rainTravel:7});
    assert(!game.worldBlocked(world,feet.x,feet.y,19),shot.id+': Hunter footing is blocked');
    Object.assign(world.player,feet,{direction:'down',moving:false,sprinting:false});
    const patch=game.ensurePatchQuest(world);
    if(patch){
      // An in-memory recruited idle pose for scale, never a quest or layout edit.
      Object.assign(patch,{servoInstalled:!!shot.patch,recruited:!!shot.patch,moving:false});
      if(shot.patch){
        const feet=resolvedPoint(shot.patch);
        assert(!game.worldBlocked(world,feet.x,feet.y,15),shot.id+': Patch footing is blocked');
        patch.position=feet;
      }
    }
    assert(!shot.patch || patch,shot.id+': no Patch state available');
    Object.assign(sources,game.patchGameplayImages(world));
    const count=isMotion?Math.ceil(shot.duration*shot.fps):1;
    const allDraws=new Set(),freight=[];
    for(let i=0;i<count;i++){
      // The press and wagon have a separate clock that can pause for a blocked track.
      const target=Math.round((shot.at+(isMotion?i/shot.fps:0))/game.STEP);
      while(world.tick<target){
        game.stepDepotAccess(world,game.STEP);
        world.tick++;
      }
      const {t,bars}=game.terraceCycle(world);
      freight.push({seconds:t,bars,railGate:game.depotAccessAmount(world,'depot-rail')});
      const name=isMotion?shot.id+'-'+String(i).padStart(3,'0'):shot.id;
      const draws=capture(name,...shot.size,focus,shot.zoom,{playing:!shot.editor,collision:shot.collision??false});
      for(const key of draws)allDraws.add(key);
      for(const key of shot.hide??[])assert(!draws.has(key),name+': should not draw '+key);
    }
    for(const key of [...shot.show??[],...shot.patch?['patchRobot']:[]]){
      assert(allDraws.has(key),shot.id+': expected the renderer to draw '+key);
    }
    report.frames.push({id:shot.id,kind:isMotion?'motion':'still',count,camera:focus,hunter:feet,
      patch:shot.patch?resolvedPoint(shot.patch):null,light:shot.light,weather:shot.weather??'clear',zoom:shot.zoom,size:shot.size,start:shot.at,
      mode:shot.editor?'editor':'play',collision:shot.collision??false,fps:isMotion?shot.fps:null,freight,imageKeys:[...allDraws].sort()});
  }
  writeFileSync(join(output,'capture-report.json'),JSON.stringify(report,null,2)+'\n');
}
