// Optional Playwright pass. This starts with a clean local profile and no gear.
// A new isolated context keeps the exercise away from ordinary browser saves.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {createServer} from 'vite';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const {values:{out,role,world,proof}}=parseArgs({options:{
 proof:{type:'string'},out:{type:'string'},role:{type:'string',default:'hunter'},world:{type:'string'}
}});
assert(['survivor','hunter','medic','engineer'].includes(role));
if(proof&&proof!=='crew')assert(['base','alternate'].includes(proof)&&['hunter','engineer'].includes(role));
const variant=proof==='alternate'&&role==='engineer'?role+'-alt-rust':role;
if(out)mkdirSync(out);
if(world)process.env.HR_WORLD=world;
const server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
const key='safety-last-expedition-v1',errors=[],assets=new Set();
let browser,page;
async function shot(name){
 console.log(role,name);
 if(out){
  await page.waitForTimeout(550);
  await page.screenshot({path:join(out,name+'.png')});
 }
}
try{
 await server.listen();
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,
  args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader']});
 page=await browser.newPage({viewport:{width:962,height:470},hasTouch:true,isMobile:true,deviceScaleFactor:1.2});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',res=>{
  if(res.status()>=400)errors.push(res.status()+' '+res.url());
  if(res.ok())assets.add(new URL(res.url()).pathname);
 });
 page.setDefaultTimeout(90000);
 const button=name=>page.getByRole('button',{name,exact:true}).first();
 const tap=async name=>button(name).tap();
 const cdp=await page.context().newCDPSession(page);
 const drag=async(dx,dy,wait)=>{
  const finger=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x,y,id:0}]:[]});
  await finger('touchStart',173,180);
  try{await finger('touchMove',173+dx,180+dy);await wait()}finally{await finger('touchEnd')}
 };
 const primary=page.locator('.kit-primary');
 const url='http://127.0.0.1:'+server.httpServer.address().port+'/';
 await page.goto(url+(proof==='crew'?'crew.html':proof?'engineer.html':''),{waitUntil:'domcontentloaded'});
 if(proof==='crew'){
  const name=role[0].toUpperCase()+role.slice(1);
  await page.locator('#loading').waitFor({state:'hidden'});
  await page.locator('#crew button[value="'+role+'"]').tap();
  await shot('00-crew');
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
  await tap('Play '+name);
  await page.waitForURL(url+'?**');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('humans-remain-survivor-profile-v1')).role),role);
 }else if(proof){
  if(variant!==role){
   await page.getByText('Dark hair',{exact:true}).tap();
   await page.getByText('Rust',{exact:true}).tap();
  }
  await page.waitForFunction(v=>{
   const sample=document.querySelector('#character');
   return sample.dataset.painted===v&&sample.complete&&sample.naturalHeight===490;
  },role==='engineer'?variant:'engineer');
  await shot('00-comparison');
  await tap(role==='hunter'?'Play Hunter':'Play Engineer');
  await page.waitForURL(url+'?**');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('humans-remain-survivor-profile-v1')).role),role);
 }
 const intro=button('Continue to main menu');
 await intro.or(button('PLAY')).first().waitFor();
 if(await intro.isVisible())await intro.tap();
 await tap('CUSTOMISE');
 const choice=page.getByRole('radio',{name:new RegExp('^'+role+',','i')});
 if(proof)assert.equal(await choice.getAttribute('aria-checked'),'true');
 // Play can reuse the fitting room's cached portrait. Check it on the
 // character card independently of the network assertions below.
 if(proof&&proof!=='crew')await choice.locator('img[src$="/'+variant+'.webp"]').evaluate(img=>img.decode());
 await choice.tap();
 await shot('01-choose');await tap('Save survivor');
 await shot('02-title');await tap('PLAY');
 await page.waitForFunction(()=>location.hash==='#game'&&!document.querySelector('.game-start'),null,{timeout:240000});
 await page.locator('.field-kit[data-input="touch"]').waitFor();
 await page.getByText(/Drag on the left/).waitFor();await shot('03-spawn');
 await drag(0,40,()=>primary.filter({hasText:/open/i}).waitFor({timeout:30000}));
 await primary.tap();
 await page.getByText('Repair hammer',{exact:true}).first().waitFor();
 await page.getByText('Take all that fits',{exact:true}).tap();
 await tap('Read the folded note');
 await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.worlds?.[0][1].patchQuest?.noteRead,key);
 await page.keyboard.press('Escape');
 await button('Read the folded note').waitFor();
 await page.locator('.station-menu-close').tap();
 await page.locator('.kit-quick-toggle').waitFor();
 await shot('04-collected');
 for(const [index,item] of ['Wood axe','Wood pick','Hammer','Fists'].entries()){
  await tap('Open item selector');
  if(!index)await shot('05-choose-tool');
  await tap(item);
  await button(item+'. Active item. Open item selector').waitFor();
  if(!index){
   // Wait for the chest to leave reach even on a slow software renderer.
   const cut=primary.filter({hasText:/cut/i});
   await drag(39,0,()=>cut.waitFor({timeout:30000}));
   await cut.tap();
   assert(!await page.getByText(/Select the wood axe/).count());
  }
  await shot('0'+(6+index)+'-'+item.replaceAll(' ','-'));
 }
 await page.locator('.kit-map-toggle').tap();
 await button('Exit map').waitFor();await page.locator('.player-map-image-note').waitFor({state:'hidden'});
 await shot('10-map');await tap('Exit map');
 const save=await page.evaluate(k=>{
  const w=JSON.parse(localStorage.getItem(k)).worlds[0][1];
  return {role:w.survivorRole,gear:w.gear.bag};
 },key);
 assert.equal(save.role,role);
 for(const item of ['repairHammer','woodenAxe','woodenPickaxe'])assert.equal(save.gear[item],1,item);
 for(const texture of ['upper','stride',variant,variant+'-badge',variant+'-map']){
  assert(assets.has('/survival/field-motion/'+texture+'.webp'),texture);
 }
 // Opening a sandbox must preserve the active character, even when a
 // continued save has a different role from the title preference.
 const pause=()=>tap('Open game settings. Pauses game');
 const badge=()=>page.locator('.kit-vitals-toggle img[src$="/'+variant+'-badge.webp"]').waitFor();
 await pause();
 const dev=page.locator('summary').filter({hasText:'Dev tools'}).first();
 if(!await dev.evaluate(el=>el.parentElement.open))await dev.tap();
 await tap('Open testing sandbox');
 await button('Return to Survival').waitFor();
 await tap('Resume game');await badge();
 await shot('11-sandbox');
 await pause();await tap('Return to Survival');
 await button('Open game settings. Pauses game').waitFor();await badge();
 await shot('12-return');
 assert.deepEqual(errors,[]);
 console.log('PASS',role,'fresh touch selection, chest gear, axe use, pick, repair hammer, stow, map, save and sandbox return');
}catch(e){
 if(page&&out)await shot('failure').catch(()=>{});
 throw e;
}finally{await browser?.close();await server.close()}
