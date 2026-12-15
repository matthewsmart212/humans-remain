import './check-quick-selector.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {build} from 'esbuild';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{createCanvas,loadImage}=require('@napi-rs/canvas'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'quickbar-'));
try{
 await build({stdin:{contents:"export * from './src/quick-items';export * from './src/field-kit';export * from './src/backpack';export * from './src/survival-engine';export * from './src/studio-play';export * from './src/imported-art';export {chestDock} from './src/station-access';export {transferGear} from './src/player-gear';export * from './src/world-layout';export * from './src/chest-animation';export * from './src/worker-renderer';export * from './src/survivor-art';export * from './src/bonfire-food-art';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'cjs',outfile:path.join(temp,'test.cjs')});
 const m=require(path.join(temp,'test.cjs')),saved=JSON.parse(fs.readFileSync('native/assets/world-snapshot.json'));m.installImportedArt(saved.records);
 const chest=m.newPlacement('art_hq_storage_chest',1600,1600);
 const make=()=>{
  const w=m.createCampPlaySession({...m.emptyLayout(),spawn:m.chestDock(chest),items:[chest]});
  w.enemies=[];w.loot=[];
  assert(m.transferGear(w,'axe',true));assert(m.selectQuickItem(w,'axe'));
  return w;
 };
 const w=make(),controller=new m.FieldKitController();
 assert.equal(m.selectedQuickItem(w),'axe');assert(m.selectQuickItem(w,'fists'));assert.equal(w.player.equipped,null);assert.equal(controller.sample(w).selected,'fists');
 assert(!m.selectQuickItem(w,'meal'),'Empty food slot cannot equip');assert(m.selectQuickItem(w,'axe'));assert.equal(w.player.equipped,'axe');
 w.cooked=3;w.hunger=20;w.player.hp=60;
 assert.equal(controller.sample(w).action.label,'STORAGE');assert(m.selectQuickItem(w,'meal'));
 let shown=controller.sample(w).action;assert.equal(shown.label,'STORAGE','Stations remain accessible while holding food');
 w.enemies.push({id:901,x:w.player.x+120,y:w.player.y,hp:100,maxHp:100,attackAt:0,path:[],repathAt:0,flashUntil:0});
 assert.equal(controller.sample(w).action.label,'EAT','Food remains the selected action during combat');assert(controller.sample(w).combat,'Dodge remains available');
 shown=controller.sample(w).action;assert(controller.press(w,shown));assert.equal(w.cooked,2);assert.equal(w.hunger,55);assert.equal(w.player.hp,68);assert(!m.chestIsOpen(w,chest.id));assert(!controller.holdingAttack);
 assert(!controller.press(w,shown),'Held action never repeats consumption');controller.release();assert(!controller.press(w,shown),'Stale meal quantity rejected');
 w.tick+=480;assert(controller.press(w,controller.sample(w).action));controller.release();assert.equal(w.cooked,1);assert.equal(w.player.hp,76);
 w.tick+=480;assert(controller.press(w,controller.sample(w).action));controller.release();assert.equal(w.cooked,0);assert.equal(w.player.equipped,null);assert.equal(m.selectedQuickItem(w),'fists');
 w.cooked=1;w.player.hp=100;w.hunger=100;w.tick+=480;assert(m.selectQuickItem(w,'meal'));shown=controller.sample(w).action;assert(shown.disabled,'Full health and food disables Eat');assert(!controller.press(w,shown));assert.equal(w.cooked,1);
 w.player.hp=95;assert(controller.press(w,controller.sample(w).action),'Meal can heal when food is full');controller.release();assert.equal(w.player.hp,100);
 w.cooked=2;assert(m.selectQuickItem(w,'meal'));w.attackQueuedUntil=10;assert(!m.requestAttack(w));assert.equal(w.attackQueuedUntil,undefined);assert(!m.attack(w));
 assert(m.selectQuickItem(w,'axe'));assert(m.requestAttack(w));assert(!m.selectQuickItem(w,'meal'),'Switching cannot cancel an in-progress axe swing');
 w.axeSwing=undefined;w.attackUntil=0;w.player.downedUntil=2;assert(!m.selectQuickItem(w,'fists'));w.player.downedUntil=0;w.phase='over';assert(!m.selectQuickItem(w,'fists'));w.phase='day';
 const dropping=make();dropping.cooked=2;assert(m.selectQuickItem(dropping,'meal'));const drop=m.dropBackpackItem(dropping,'meal','all');assert(drop.ok,drop.message);assert.equal(dropping.cooked,0);assert.equal(dropping.player.equipped,null);
 const bag=make();assert(m.selectQuickItem(bag,'fists'));assert(m.useBackpackItem(bag,'axe'));assert.equal(m.selectedQuickItem(bag),'axe');
 const other=make();other.cooked=1;other.hunger=20;assert(!controller.press(other,shown),'Old world callback cannot consume new world inventory');assert.equal(other.cooked,1);
 // Draw the production character renderer, all directions and every carry frame.
 const redirects=JSON.parse(fs.readFileSync('server/lossless-artwork-redirects.json'));
 const imgs={};for(const [key,url]of Object.entries({...m.SURVIVOR_IMAGE_SOURCES,bonfireCooked:m.BONFIRE_FOOD_IMAGES.bonfireCooked})){let canonical=url;while(redirects[canonical])canonical=redirects[canonical];imgs[key]=await loadImage(path.resolve('public'+canonical))}
 const directions=['down','down-right','right','up-right','up','up-left','left','down-left'],canvas=createCanvas(8*150,9*160),ctx=canvas.getContext('2d');ctx.fillStyle='#ac8355';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.font='12px sans-serif';ctx.fillStyle='#fff0cf';
 const view=make();view.player.equipped='meal';view.cooked=1;view.tick=120;view.attackReady=0;
 let heldDraws=0;for(let row=0;row<9;row++)for(let col=0;col<8;col++){
  const p=view.player;p.direction=directions[col];p.moving=row>0;p.sprinting=row>4;p.runBlend=row>4?1:0;p.walkBlend=row>0?1:0;p.walkDistance=((row-1)%4)*28;p.x=col*150+75;p.y=row*160+140;
  const operations=[],record=new Proxy(ctx,{get(target,key){const value=target[key];return typeof value==='function'?(...args)=>{if(key==='drawImage')operations.push(args);return value.apply(target,args)}:value},set(target,key,value){target[key]=value;return true}});
  m.drawWorker(record,imgs,view);const food=operations.filter(args=>args[0]===imgs.bonfireCooked);assert.equal(food.length,1,'One held food draw per frame');assert(food[0].slice(1).every(Number.isFinite));heldDraws++;
  const foodIndex=operations.findIndex(args=>args[0]===imgs.bonfireCooked),bodyIndex=operations.findIndex(args=>args[0]!==imgs.bonfireCooked);assert(directions[col].startsWith('up')?foodIndex<bodyIndex:foodIndex>bodyIndex,'Held food respects character depth');
  ctx.fillStyle='#fff0cf';ctx.fillText(`${directions[col]} · ${row===0?'idle':row<5?'walk':'run'} ${row===0?'':(row-1)%4+1}`,col*150+8,row*160+17);
 }
 fs.mkdirSync('.qa/field-kit',{recursive:true});const proof='.qa/field-kit/held-meal-all-directions.png';fs.writeFileSync(proof,canvas.toBuffer('image/png'));
 const report={passed:true,quickItems:m.QUICK_ITEMS.map(i=>i.id),emptySlots:m.QUICK_EMPTY_SLOTS,heldFoodFrames:heldDraws,proof,checks:['inventory-backed selection','unowned items hidden','stations stay accessible and held food stays usable in combat','one meal per press and stale quantity rejection','last meal returns to fists','full needs do not waste food','healing at full food','no attacks while holding food','switching respects active attack and downed state','backpack actions update selection','old run callback rejected','web pointer and keyboard activation','native press and accessible selection state','food held in all eight directions and walk/run frames','front/back depth ordering'],physicalDeviceTested:false};
 if(!process.argv.includes('--no-report'))fs.writeFileSync('docs/qa/field-kit-v1/quickbar.json',JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));
}finally{fs.rmSync(temp,{recursive:true,force:true});}
