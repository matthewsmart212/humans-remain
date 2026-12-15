#!/usr/bin/env node
// Optional Playwright pass. Run qa:solo -- --snapshots DIR first.
// Each leg starts from the title in a private Chromium context. Only the
// preceding engine checkpoint is imported. Inputs and saves belong to Play.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {createServer} from 'vite';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');

const {values:{snapshots,out,world}}=parseArgs({options:{
 snapshots:{type:'string'},out:{type:'string'},world:{type:'string'},
}});
assert(snapshots,'Provide --snapshots DIR from npm run qa:solo');
if(out)mkdirSync(out);
if(world)process.env.HR_WORLD=world;
const server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
const key='safety-last-expedition-v1',errors=[];
let browser;
try{
 await server.listen();
 const url='http://127.0.0.1:'+server.httpServer.address().port+'/';
 browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH,
  args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader']});
 for(const [leg,source] of [
  ['start'],['hatch','patch/03-west-hatch'],['hall','patch/08-matched'],
  ['relay','relay/02-door'],['home','relay/04-return'],
 ]){
  console.log('Opening',leg);
  const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  page.setDefaultTimeout(90000);
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())});
  const button=name=>page.getByRole('button',{name,exact:true}).first();
  const shot=async label=>{
   if(out)await page.screenshot({path:join(out,label+'.jpg'),quality:92});
  };
  const saved=async(flag,scene='camp')=>{
   await page.waitForFunction(({key,flag,scene})=>{
    const run=JSON.parse(localStorage.getItem(key));
    if(run?.currentId!==scene)return false;
    const w=run.worlds.find(([id])=>id===scene)?.[1];
    return !!w&&(!flag||w.patchQuest?.[flag]===true);
   },{key,flag,scene});
  };
  if(source){
   const text=readFileSync(join(snapshots,source+'.json'),'utf8');
   await page.addInitScript(({key,text})=>{if(!localStorage.getItem(key))localStorage.setItem(key,text)},{key,text});
  }
  await page.goto(url,{waitUntil:'domcontentloaded'});
  const intro=button('Continue to main menu'),play=button('PLAY');
  await intro.or(play).first().waitFor();
  if(await intro.isVisible())await intro.tap();
  await play.tap();
  if(source)await button('Continue Survival').tap();
  await page.waitForFunction(()=>location.hash==='#game'&&!document.querySelector('.game-start'),null,{timeout:240000});
  await page.locator('.field-kit[data-input="touch"]').waitFor();
  const primary=page.locator('.kit-primary');
  const action=async text=>{
   await primary.filter({hasText:text}).waitFor();
   await shot(leg);
   await primary.tap();
  };
  if(leg==='start'){
   await page.getByText(/Drag on the left/).waitFor();
   await shot('spawn');
   const cdp=await page.context().newCDPSession(page);
   const finger=(type,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:190,y,id:0}]:[]});
   await finger('touchStart',144);
   try{
    await finger('touchMove',181);
    await primary.filter({hasText:/open/i}).waitFor({timeout:20000});
   }finally{await finger('touchEnd')}
   await action(/open/i);
   await page.getByText('Repair hammer',{exact:true}).first().waitFor();
   await page.getByText('Take all that fits',{exact:true}).tap();
   await button('Read the folded note').tap();
   await saved('noteRead');
   const gear=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)).worlds[0][1].gear.bag,key);
   for(const id of ['woodenAxe','woodenPickaxe','repairHammer'])assert.equal(gear[id],1,id);
  }else if(leg==='hatch'){
   await action(/climb/i);
   await saved(null,'depot-escape-shaft');
   await page.getByText(/Climb the yard ladder/i).first().waitFor();
  }else if(leg==='hall'){
   await action(/take/i);
   await saved('servoClaimed','robot-yard-restoration-hall');
  }else if(leg==='relay'){
   await page.locator('.kit-map-toggle').tap();
   await button('Exit map').waitFor();
   await page.locator('.player-map-image-note').waitFor({state:'hidden'});
   await shot('map');
   await button('Exit map').tap();
   await page.locator('.player-map-dialog').waitFor({state:'hidden'});
   await action(/inspect/i);
   await button('Mark camp chest').waitFor();
   await shot('log');
   await button('Mark camp chest').tap();
   await saved('relayLogRead');
  }else{
   await action(/loot/i);
   await button('Take Railway torch').tap();
   await saved('relayRewardClaimed');
   assert.equal(await button('Take Railway torch').count(),0);
  }
  await shot(leg+'-complete');
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS',leg);
 }
}finally{
 await browser?.close();
 await server.close();
}
