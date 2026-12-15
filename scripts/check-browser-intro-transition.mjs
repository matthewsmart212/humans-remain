import assert from 'node:assert/strict';
import fs from 'node:fs';
import './check-opening-music.mjs';
import './check-opening-media-ranges.mjs';
const app=fs.readFileSync('src/GameStart.tsx','utf8');
const css=fs.readFileSync('src/game-start.css','utf8');
const html=fs.readFileSync('index.html','utf8');
const check=(yes,description)=>assert(yes,description);

check(app.includes("type EntryPhase='landing'|'transition'|'watching'|'menu'"),'browser has distinct pre-video phase');
check(app.includes("const INTRO_TITLE_TRANSITION_MS=4000;"),'film starts four seconds after tap');
check(app.includes("introStartTimer.current=setTimeout(choice==='watch'?startIntroVideo:finishToMenu,INTRO_TITLE_TRANSITION_MS);"),'clock schedules movie after title sequence');
check(app.includes("setPhase('transition');"),'watch button starts animation, not film');
check(app.indexOf("setPhase('transition');")<app.indexOf('introStartTimer.current=setTimeout'),'animation is requested before film');
check(app.includes('introStartTimer.current=null;\n  setPhase(\'watching\');'),'film enters watching phase only after delay');
check(app.includes("player.currentTime=0;\n  void player.play().catch"),'preloaded movie begins from zero when title animation is over');
check(app.includes("const bounds=introLogo.current?.getBoundingClientRect();"),'logo position is measured for exact centre');
check(app.includes('innerWidth/2-bounds.left-bounds.width/2'),'horizontal motion uses viewport centre');
check(app.includes('innerHeight/2-bounds.top-bounds.height/2'),'vertical motion uses viewport centre');
check(app.includes("if(choice==='continue')enableAudio();"),'Continue starts the soundtrack on the tap, not Watch Intro');
check(app.includes("onPlaying={()=>{setIntroHasFrame(true);setIntroNeedsGesture(false);enableAudio()}}"),'Watch Intro starts the soundtrack only after the movie begins playing');
check(!app.includes("const retryIntroPlayback=()=>{\n  startMusic.current?.(true);"),'intro playback retry does not prematurely start music');
check(app.includes("if(!audioActivated.current)enableAudio();"),'skipping an unplayed video still starts menu audio');
check(app.includes("audioActivated.current=true;startMusic.current?.(true)"),'shared player preserves audio recovery when activated');
check(app.includes("const onContinue=()=>beginEntry('continue')"),'Continue shares the full title transition');
check(app.includes("if(!introRevealStarted.current)setIntroUiPhase('revealing')"),'Continue animates the real menu into view');
check(app.includes("src={introRequested?INTRO_URL:undefined} preload={introRequested?'auto':'none'}"),'intro movie buffers only after Watch Intro is selected');
check(app.includes("else setIntroRequested(true);"),'Watch tap queues cinematic buffering during the four-second logo transition');
check(app.includes("player.src=MENU_LOOP_URL;"),'menu video loads only at Continue or cinematic handoff');
check(app.includes("preload=\"none\" loop"),'soundtrack does not load its 11 MB audio before user action');
check(app.includes("setIntroNeedsGesture(true)"),'Safari policy error does not skip the cinematic');
check(app.includes('TAP TO BEGIN THE RECLAMATION'), 'blocked video can resume with user gesture');
check(app.includes("watchPressed.current?' is-transitioning'"),'splash remains faded after the handoff, without resetting text or logo');
check(app.includes("phase==='watching'&&introHasFrame"),'intro hides the title only once video has begun');
check(app.includes("remaining<=4"),'outro menu handoff remains in place');
check(app.includes("onEnded={finishToMenu}"),'intro end still completes as normal');
check(app.includes('className="game-start-skip game-start-skip-art"')&&app.includes('/survival/intro-ui/skip.webp'),'browser uses the illustrated skip asset');
check(app.includes('onClick={onSkip}')&&css.includes('.game-start-skip-art img'),'browser illustrated skip preserves action and responsive sizing');
check(css.includes('animation:hr-intro-title-logo 4000ms both'),'logo animation lasts exactly four seconds');
check(css.includes('transition:opacity 3000ms'),'background fully blacks out in three seconds');
check(css.includes('75%{transform:translate3d(var(--intro-logo-dx'),'logo stays in centre until final second');
check(css.includes('100%{transform:translate3d(var(--intro-logo-dx'),'logo fades out at four seconds');
check(css.includes('background:#000;opacity:0;'),'solid black backdrop, no poster left behind');
check(css.includes('.game-start-welcome.is-transitioning .game-start-welcome-actions'),'menu buttons fade and slide away');
check(css.includes('hr-intro-title-logo-reduced'),'reduced-motion path has no forced movement');
check(html.includes('/src/main.tsx'),'actual browser entry mounts the updated app');
const gate=fs.readFileSync('src/AssetWorldGate.tsx','utf8');
check(gate.includes("import GameStart from './GameStart'"),'browser entry uses GameStart, not native OpeningFlow');
check(gate.includes("lazy(()=>import('./WorldEditor'))"),'full Skia world bundle is deferred until player requests it');
check(gate.includes("if(!request||ready)return;"),'published world artwork is not fetched at title screen load');
check(gate.includes("onBack={()=>open('editor')}"),'World Editor remains accessible via starting screen settings');
check(gate.includes('onPlay={open}')&&gate.includes('setRequest(mode);'),'Play triggers lazy world hydration');
check(gate.includes("if(action!=='editor')controls.current.play(action);"),'deferred Play is forwarded once the editor is mounted');
console.log('PASS: browser silent Watch transition, movie-playing audio trigger, Continue tap audio, title animation, Safari fallback and menu handoff.');

// Optional integration check with Playwright installed. Keep API traffic and
// external requests out of this test, and leave MP4 requests pending forever.
if(process.argv.includes('--chromium')){
 const {createRequire}=await import('node:module');
 const {chromium}=createRequire(import.meta.url)('playwright');
 const {createServer}=await import('vite');
 const server=await createServer({server:{host:'127.0.0.1',port:5187,hmr:false}});
 let browser;
 try{
  await server.listen();
  const origin=new URL(server.resolvedUrls.local[0]).origin;
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
  for(const watch of [false,true]){
   const page=await browser.newPage({reducedMotion:'no-preference'});
   const stalled=new Set(),blocked=[];
   await page.route('**/*',route=>{
    const {origin:host,pathname}=new URL(route.request().url());
    if(host!==origin||pathname.startsWith('/api/')){blocked.push(pathname);return route.abort()}
    if(pathname.endsWith('.mp4')){stalled.add(pathname);return}
    return route.continue();
   });
   if(!watch)await page.addInitScript(()=>document.addEventListener('animationend',e=>{
    if(e.animationName==='hr-opening-title-logo')e.stopImmediatePropagation();
   },true));
   await page.goto(origin,{waitUntil:'domcontentloaded'});
   const button=name=>page.getByRole('button',{name});
   await button(watch?/Watch intro/:/Continue to main menu/).click({timeout:12000});
   if(watch){
    await page.waitForFunction(()=>document.querySelector('.game-start-welcome')?.style.opacity==='0',null,{timeout:8000});
    assert(stalled.has('/previews/the-reclamation/intro.mp4'));
    assert(await page.locator('audio').evaluate(el=>el.paused),'Buffering cannot start music');
    await button(/Skip introduction/).click();
   }
   await page.locator('.game-start-menu-ui:not([inert])').waitFor({timeout:8000});
   assert(stalled.has('/previews/dawn-camp/start-scene.mp4'));
   assert(await page.locator('.game-start-scene').evaluate(el=>!el.error&&el.readyState===0&&el.style.opacity==='0'));
   await button('Starting screen settings').click();
   await button('Close panel').click();
   assert.deepEqual(blocked,[]);
   console.log('PASS',watch?'Skip stalled intro':'Continue after missed logo animationend','and use menu with no video frame or error');
   await page.close();
  }
 }finally{await browser?.close();await server.close()}
}
