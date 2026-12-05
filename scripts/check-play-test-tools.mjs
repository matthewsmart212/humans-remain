import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {build} from 'esbuild';

const require=createRequire(import.meta.url),temp=fs.mkdtempSync(path.join(os.tmpdir(),'play-test-tools-'));
try{
 await build({stdin:{contents:`export * from './src/play-test-tools';export * from './src/play-spawns';export * from './src/survival-engine';export * from './src/survival-needs';export * from './src/survival-cycle';export * from './src/studio-play';export * from './src/world-layout';export * from './src/scene-travel';export * from './src/run-save';export * from './src/brute-ai';export * from './src/brute-control';export {default as React} from 'react';export {renderToStaticMarkup} from 'react-dom/server';export {default as GamePlayMenu} from './src/GamePlayMenu';export {default as SpawnMenu} from './src/SpawnMenu';`,resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:path.join(temp,'game.cjs')});
 const m=require(path.join(temp,'game.cjs'));
 const make=(mode='sandbox')=>m.createCampPlaySession({...m.emptyLayout(),spawn:{x:1500,y:1500}},undefined,mode);
 const tick=(w,seconds,sprint=false)=>{for(let i=0;i<Math.round(seconds*60);i++)m.stepCampPlaySession(w,sprint?{x:Math.floor(i/120)%2?-1:1,y:0}:{x:0,y:0},sprint,false)};
 const flags=w=>m.readPlayTestTools(w);
 const defaults={invincible:false,unlimitedHealth:false,unlimitedStamina:false,freezeDayNight:false};
 assert.deepEqual(flags(make()),defaults,'Every new session starts with testing options off');

 const protectedPlayer=make();protectedPlayer.player.hp=42;
 m.setPlayTestTool(protectedPlayer,'invincible',true);
 assert.equal(protectedPlayer.player.hp,42,'Invincibility preserves current health');
 assert.equal(m.damagePlayer(protectedPlayer,1000),false);
 assert.equal(m.damagePlayer(protectedPlayer,1000,true),false,'Invincibility covers environmental damage');
 assert.equal(protectedPlayer.player.hp,42);assert.equal(protectedPlayer.player.downedUntil,0);
 protectedPlayer.hunger=0;protectedPlayer.thirst=0;tick(protectedPlayer,3);
 assert.equal(protectedPlayer.player.hp,42,'Starvation and dehydration cannot damage an invincible tester');
 m.setPlayTestTool(protectedPlayer,'invincible',false);
 assert.equal(m.damagePlayer(protectedPlayer,10,true),true);assert.equal(protectedPlayer.player.hp,32,'Disabling invincibility restores damage');

 const hookFixture=()=>{
  const w=make(),e={id:77,kind:'iron-brute',x:1300,y:1500,hp:100,maxHp:100,attackAt:999,path:[],repathAt:999,flashUntil:0};
  w.enemies=[e];const b=m.initBrute(e,0);b.phase='hook-out';b.angle=0;b.hook={from:{x:1490,y:1500},head:{x:1490,y:1500},travelled:190};
  return{w,e};
 };
 const vulnerableHook=hookFixture();m.stepIronBrute(vulnerableHook.w,vulnerableHook.e);assert(vulnerableHook.w.bruteGrab,'The real hook fixture catches a normal player');
 m.setPlayTestTool(vulnerableHook.w,'invincible',true);m.validateBruteGrab(vulnerableHook.w);assert.equal(vulnerableHook.w.bruteGrab,undefined,'Invincibility releases an existing brute grab');
 const safeHook=hookFixture();m.setPlayTestTool(safeHook.w,'invincible',true);m.stepIronBrute(safeHook.w,safeHook.e);
 assert.equal(safeHook.w.bruteGrab,undefined,'Invincibility prevents a new brute grab');assert.equal(safeHook.w.player.hp,100);assert.equal(safeHook.e.brute.phase,'slam-recover');

 const healthy=make();healthy.player.hp=1;
 m.setPlayTestTool(healthy,'unlimitedHealth',true);
 assert.equal(healthy.player.hp,100,'Unlimited health fills health immediately');
 assert.equal(m.damagePlayer(healthy,1000,true),false);assert.equal(healthy.player.hp,100);
 healthy.hunger=0;healthy.thirst=0;tick(healthy,3);assert.equal(healthy.player.hp,100);assert.notEqual(healthy.phase,'over');
 m.setPlayTestTool(healthy,'unlimitedHealth',false);
 assert(m.damagePlayer(healthy,5,true));assert.equal(healthy.player.hp,95,'Disabling unlimited health restores damage');
 m.setPlayTestTool(healthy,'invincible',true);m.setPlayTestTool(healthy,'unlimitedHealth',true);m.setPlayTestTool(healthy,'unlimitedHealth',false);
 assert.equal(m.damagePlayer(healthy,1000,true),false,'Health switches remain independent');

 for(const option of ['invincible','unlimitedHealth']){
  const tree=m.newPlacement('art_tree_birch',1500,1450),w=m.createCampPlaySession({...m.emptyLayout(),spawn:{x:1500,y:1500},items:[tree]});
  w.player.equipped=null;w.player.direction='up';w.player.hp=1;
  m.setPlayTestTool(w,option,true);const hp=w.player.hp;
  assert(m.requestAttack(w));assert(w.treeChops?.[tree.id],'The barehand punch reaches the real tree');
  assert.equal(w.player.hp,hp,`${option} covers barehand tree recoil`);assert.notEqual(w.phase,'over');
 }
 const unprotectedTree=m.newPlacement('art_tree_birch',1500,1450),punch=m.createCampPlaySession({...m.emptyLayout(),spawn:{x:1500,y:1500},items:[unprotectedTree]});
 punch.player.equipped=null;punch.player.direction='up';punch.player.hp=1;assert(m.requestAttack(punch));assert.equal(punch.phase,'over','Normal lethal tree recoil remains intact');

 const runner=make();runner.player.stamina=0;runner.survival={lastStaminaUse:0,healthRecoveryAt:10,exhausted:true};
 assert.equal(m.canSprint(runner),false);m.setPlayTestTool(runner,'unlimitedStamina',true);
 assert.equal(runner.player.stamina,100);assert.equal(m.canSprint(runner),true,'Enabling unlimited stamina releases exhaustion');
 assert(m.spendStamina(runner,1000,0),'Unlimited stamina permits costs above the normal pool');assert.equal(runner.player.stamina,100);
 tick(runner,30,true);assert.equal(runner.player.stamina,100);assert(runner.player.sprinting,'The actual movement loop keeps sprinting beyond normal exhaustion');
 m.setPlayTestTool(runner,'unlimitedStamina',false);assert(m.spendStamina(runner,100,runner.tick/60));assert.equal(runner.player.stamina,0);assert.equal(m.canSprint(runner),false,'Turning stamina assistance off restores normal exhaustion');

 for(const {phase,left,nightAmount,round} of [
  {phase:'day',left:10,nightAmount:.5,round:1},
  {phase:'day',left:m.STEP,nightAmount:1-m.STEP/m.DUSK_SECONDS,round:1},
  {phase:'night',left:m.STEP,nightAmount:m.STEP/m.DAWN_SECONDS,round:2},
 ]){
  const w=make();Object.assign(w,{phase,phaseLeft:left,nightAmount,round});
  m.setPlayTestTool(w,'freezeDayNight',true);
  const cycle=JSON.stringify(w.cycle),elapsed=w.tick,food=w.hunger;
  tick(w,2);
  assert.deepEqual([w.phase,w.phaseLeft,w.nightAmount,w.round],[phase,left,nightAmount,round],'Freezing preserves the current time and lighting');
  assert.equal(JSON.stringify(w.cycle),cycle,'No weather front or day boundary advances while frozen');
  assert(w.tick>elapsed&&w.hunger<food,'Movement, needs and simulation time continue while the sky is frozen');
  m.setPlayTestTool(w,'freezeDayNight',false);m.stepCampPlaySession(w,{x:0,y:0},false,false);
  if(left===m.STEP){assert.equal(w.phase,phase==='day'?'night':'day');assert.equal(w.round,phase==='night'?round+1:round)}
  else assert(w.phaseLeft<left,'Unfreezing resumes from the frozen instant');
 }

 const source=make('survival');
 for(const key of Object.keys(defaults))m.setPlayTestTool(source,key,true);
 const resources={ready:()=>true,prepare:async()=>{},pin:()=>{}},travel=new m.SceneTravel(source,resources),destination=m.createWorld(m.emptyLayout());
 travel.transfer(destination,{x:1500,y:1500,direction:'up'});
 assert.deepEqual(flags(destination),flags(source),'Testing options follow the player through scene travel');
 assert.equal(destination.playTestTools,source.playTestTools,'Scene worlds share the active session options');travel.dispose();
 const saveTravel=new m.SceneTravel(source,resources),encoded=m.encodeRun(saveTravel);
 assert(encoded&&!encoded.includes('playTestTools'),'Testing flags do not enter saved expeditions');
 assert.equal(m.runSaveValue('playTestTools',source.playTestTools),undefined,'Native compact saves omit the same testing flags');
 saveTravel.dispose();

 const menuProps={paused:true,fullscreen:false,hideButton:true,onPause(){},onResume(){},onRestart(){},onExit(){},onExpand(){},onPlayTestTool(){}};
 for(const active of [false,true]){
  const values=Object.fromEntries(Object.keys(defaults).map(key=>[key,active])),html=m.renderToStaticMarkup(m.React.createElement(m.GamePlayMenu,{...menuProps,playTestTools:values}));
  assert(html.includes('<summary>Dev tools</summary>'));
  const switches=html.match(/<button\b[^>]*role="switch"[^>]*>[\s\S]*?<\/button>/g)??[];
  assert.equal(switches.length,4);
  for(const option of m.PLAY_TEST_OPTIONS){const button=switches.find(value=>value.includes(option.label));assert(button,`${option.label} is exposed in the menu`);assert(button.includes(`aria-checked="${active}"`),'Switch accessibility state reflects the active option')}
 }
 const endedMenu=m.renderToStaticMarkup(m.React.createElement(m.GamePlayMenu,{...menuProps,playTestTools:flags(source),defeated:true}));
 assert(!endedMenu.includes('role="switch"'),'Ended runs cannot toggle testing switches');
 const spawnControls={robotsOnly:true,activeEnemies:()=>2,onSpawn:async()=>'ok',onClear(){},onHeal(){}};
 const survivalDevMenu=m.renderToStaticMarkup(m.React.createElement(m.GamePlayMenu,{...menuProps,survival:true,playTestTools:flags(source),spawns:spawnControls}));
 assert(survivalDevMenu.includes('Spawn robots'),'Dev tools exposes Spawn robots in Survival runs');
 const endedSpawnMenu=m.renderToStaticMarkup(m.React.createElement(m.GamePlayMenu,{...menuProps,survival:true,playTestTools:flags(source),spawns:spawnControls,defeated:true}));
 assert(!endedSpawnMenu.includes('Spawn robots'),'Ended runs hide Spawn robots');
 const spawnHtml=m.renderToStaticMarkup(m.React.createElement(m.SpawnMenu,{controls:spawnControls,onBack(){}}));
 for(const robot of m.ROBOT_SPAWNABLES)assert(spawnHtml.includes(robot.name),`SpawnMenu exposes ${robot.name}`);
 assert(spawnHtml.includes('All robots'),'SpawnMenu exposes All robots option');
 assert(spawnHtml.includes('Decrease spawn count')&&spawnHtml.includes('Increase spawn count'),'SpawnMenu exposes quantity stepper');
 assert(spawnHtml.includes('Active robots: 2/12'),'SpawnMenu displays active robot count');
 console.log(JSON.stringify({passed:true,checks:['default-off session options','invincibility and unlimited health cover lethal combat, needs and tree recoil','invincibility prevents and releases brute grabs','independent reversible health switches','unlimited stamina releases exhaustion and lasts through sprinting','frozen dusk, day/night boundaries and lighting with live simulation','day/night resumes at the frozen instant','scene transfer continuity','save formats omit testing flags','accessible menu switches reflect active options and hide after defeat','dev tools exposes Spawn robots with every robot type, all-robots option and quantity stepper']},null,2));
}finally{fs.rmSync(temp,{recursive:true,force:true})}
