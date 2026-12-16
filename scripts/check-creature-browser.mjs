// Optional Playwright pass. This starts with a clean local profile and no gear.
// A new isolated context keeps the exercise away from ordinary browser saves.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {parseArgs} from 'node:util';
import {createServer} from 'vite';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const {values:{out,role,world}}=parseArgs({options:{
 out:{type:'string'},role:{type:'string',default:'hunter'},world:{type:'string'}
}});
assert(['survivor','hunter','medic','engineer'].includes(role));
if(out)mkdirSync(out,{recursive:true});
if(world)process.env.HR_WORLD=world;
const server=await createServer({server:{host:'127.0.0.1',port:0,hmr:false},logLevel:'error'});
const errors=[],assets=new Set();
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
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack?.slice(0,800))});page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(-460))});
 page.on('response',res=>{
  if(res.status()>=400)errors.push(res.status()+' '+res.url());
  if(res.ok())assets.add(new URL(res.url()).pathname);
 });
 page.setDefaultTimeout(90000);
 const button=name=>page.getByRole('button',{name,exact:true}).first();
 const tap=async name=>button(name).tap();
 await page.goto('http://127.0.0.1:'+server.httpServer.address().port+'/',{waitUntil:'domcontentloaded'});
 const intro=button('Continue to main menu');
 await intro.or(button('PLAY')).first().waitFor();
 if(await intro.isVisible())await intro.tap();
 await tap('CUSTOMISE');
 const choice=page.getByRole('radio',{name:new RegExp('^'+role+',','i')});
 await choice.tap();
 await shot('01-choose');await tap('Save survivor');
 await shot('02-title');await tap('PLAY');
 await page.waitForFunction(()=>location.hash==='#game'&&!document.querySelector('.game-start'),null,{timeout:240000});
 await page.locator('.field-kit[data-input="touch"]').waitFor();
 await page.getByText(/Drag on the left/).waitFor();await shot('03-spawn');
 const pause=()=>tap('Open game settings. Pauses game');
 const dev=async()=>{const d=page.locator('summary').filter({hasText:'Dev tools'}).first();if(!await d.evaluate(el=>el.parentElement.open))await d.tap()};
 await pause();await dev();await tap('Open testing sandbox');
 await button('Return to Survival').waitFor();
 await dev();
 // Use the same live spawn menu as players, then clear the crowd before the mixed pack.
 const spawn=async (name,i)=>{
   await tap('Spawn');
   if (i<6)await tap('Animals');
   if(i===6)await tap('Clear spawned');
   await tap('Select '+name);await page.locator('.game-spawn-panel .game-resume').tap();
   await page.locator('.game-spawn-panel').waitFor({state:'hidden',timeout:30000});
   await shot(String(i+4).padStart(2,'0')+'-'+name);
 };
 for(const [i,name] of ['Chicken','Rabbit','Deer','Stag','Wild boar','Wolf','All robots'].entries()){
  await spawn(name,i);if(i<6){await pause();await dev()}
 }
 await shot('11-attack');await shot('12-combat');await shot('13-hit');
 await button('Return to Survival').waitFor({timeout:60000});
 await tap('Return to Survival');await button('Open game settings. Pauses game').waitFor();
 await shot('14-back');
 assert.deepEqual(errors,[]);
 assert(assets.has('/survival/field-predators/stride.webp'),'No stride artwork reached the running game');
 console.log('PASS from title through all spawn families and back to Survival');
} catch(e){if(page){console.log(await page.locator('body').innerText().catch(()=>''));await shot('fail').catch(()=>{})}throw e}
finally{await browser?.close();await server.close()}
