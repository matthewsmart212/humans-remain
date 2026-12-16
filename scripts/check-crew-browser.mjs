// CHROMIUM_PATH=/usr/bin/chromium node scripts/check-crew-browser.mjs
// A throwaway browser profile, using an existing local preview server.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const server=process.argv[2]??'http://127.0.0.1:3000/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
 args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader']});
const errors=[];
try{
 const page=await browser.newPage({viewport:{width:1180,height:840},hasTouch:true,isMobile:true,deviceScaleFactor:1.25});
 page.setDefaultTimeout(90000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
 await page.goto(new URL('crew.html?frames',server).href,{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>typeof window.advanceFrames==='function');
 const tap=selector=>page.locator(selector).tap();
 const step=async n=>{
  const states=await page.evaluate(n=>window.advanceFrames(n),n);
  assert.deepEqual(states.map(s=>s[0]),['hunter','survivor','engineer','medic']);
  for(const s of states.slice(1))assert.deepEqual(s.slice(1),states[0].slice(1));
  return states[0];
 };
 const saved=()=>page.evaluate(()=>Object.entries(localStorage));
 const before=await saved();
 assert.equal((await step(1))[1],'fists','The initial lineup shows all four outfits');
 for(const role of ['hunter','survivor','engineer','medic']){
  await tap('#crew button[value="'+role+'"]');
  assert.equal((await page.locator('#play span').textContent()).toLowerCase(),'play '+role);
 }
 const items=await page.locator('#gear option').evaluateAll(nodes=>nodes.map(n=>n.value));
 assert.equal(items.length,29);
 for(const item of items){
  await page.selectOption('#gear',item);
  assert.equal((await step(18))[1],item);
  await tap('#use');await step(11);await step(88);
 }
 await tap('#routine');
 await step(1110);
 assert.equal(await page.locator('#routine span').textContent(),'Show moves');
 const seen=new Set();
 for(let i=0;i<8;i++){
  await tap('#right');
  await tap('#pace button:nth-child(2)');
  const walk=await step(24);
  seen.add(walk[2]);
  await tap('#pace button:last-child');
  assert.notEqual((await step(24))[3],walk[3]);
  await tap('#pace button:first-child');
  await step(18);await tap('#dodge');await step(12);await step(85);
 }
 assert.equal(seen.size,8);
 for(const [width,height] of [[844,390],[390,844],[568,320],[320,568],[962,470],[1180,840]]){
  await page.setViewportSize({width,height});await page.waitForTimeout(400);await step(1);
  const layout=await page.evaluate(()=>{
   const c=document.querySelector('canvas'),b=document.querySelector('#crew button').getBoundingClientRect();
   return {surface:c.width/c.height,display:c.clientWidth/c.clientHeight,cell:b.width/b.height,
    extra:document.documentElement.scrollWidth-innerWidth};
  });
  assert(Math.abs(layout.display-layout.surface)<.012,JSON.stringify({width,layout}));
  assert(Math.abs(layout.cell-336/354)<.02,JSON.stringify({width,layout}));
  assert(layout.extra<=0,JSON.stringify({width,layout}));
 }
 assert.deepEqual(await saved(),before,'Rehearsal changed browser storage');
 const clips=[];
 for(const button of await page.locator('#reels button').all()){
  await button.tap();
  await page.waitForFunction(()=>{const v=document.querySelector('video');return v.currentTime>.04&&!v.paused});
  clips.push(await page.evaluate(()=>{
   const v=document.querySelector('video');v.pause();
   return [v.currentSrc.split('/').pop(),v.videoWidth,v.videoHeight,v.duration];
  }));
 }
 assert.equal(new Set(clips.map(c=>c[0])).size,4);
 for(const [name,width,height,duration] of clips)assert(width>900&&height>=350&&duration>=6,name);
 assert.deepEqual(errors,[]);
 console.log('PASS all preview roles, 29 items, demo, eight turns, six viewport sizes, untouched storage and playback',clips);
}finally{await browser.close()}
