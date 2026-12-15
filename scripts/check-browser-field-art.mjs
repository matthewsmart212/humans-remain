// Optional Playwright check. A failed actor download must leave Play usable,
// preserve the selected role and keep the save slot untouched until entry.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)('playwright');
const server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
let browser;
try{
 await server.listen();
 const url='http://127.0.0.1:'+server.httpServer.address().port+'/';
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--disable-dev-shm-usage','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:844,height:390},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
 const button=name=>page.getByRole('button',{name,exact:true}).first();
 const key='safety-last-expedition-v1',errors=[];
 let attempts=0;
 page.setDefaultTimeout(90000);
 page.on('pageerror',error=>errors.push(error.message));
 await page.route(url+'survival/field-motion/upper.webp',request=>{
  attempts++;
  return attempts===1?request.fulfill({status:404,body:'Missing actor sheet'}):request.continue();
 });
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await button('Continue to main menu').tap();
 await button('CUSTOMISE').tap();
 await page.getByRole('radio',{name:/^Medic/}).tap();
 await button('Save survivor').tap();
 await button('PLAY').tap();
 await page.getByText(/Press Play to retry/).waitFor();
 assert.equal(attempts,1);
 assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),null);
 assert.equal(await page.locator('.field-kit').count(),0);
 await button('PLAY').tap();
 await page.waitForFunction(()=>location.hash==='#game'&&!document.querySelector('.game-start'),null,{timeout:240000});
 await page.locator('.kit-vitals-toggle img[src$="/medic-badge.webp"]').waitFor();
 const saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
 assert.equal(saved.worlds.find(([scene])=>scene===saved.currentId)[1].survivorRole,'medic');
 assert.equal(attempts,2);
 assert.deepEqual(errors,[]);
 console.log('Passed missing field sheet, touch retry from title, Medic HUD and first checkpoint.');
}finally{await browser?.close();await server.close()}
