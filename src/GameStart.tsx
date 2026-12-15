import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {stationCSSColors} from './station-css-colors';
import StartingScreen from './StartingScreen';
import {WEB_START_SCREEN_ART} from './start-screen-art';
import {browserHasRun,type SoloStart} from './solo-run';
import {START_PROFILE_KEY,readStartProfile,type StartProfile} from './start-profile';
import './game-start.css';
import {createOpeningMusic} from './opening-music';
import openingMedia from './opening-media-paths.json';

// Only the first entry on a page visit presents the Reclamation splash.
// Returning from a game goes to the already-familiar starting menu, as on iOS.
let hasVisitedMenuThisPage=false;
type EntryPhase='landing'|'transition'|'watching'|'menu';
const INTRO_TITLE_TRANSITION_MS=4000;
type IntroUiPhase='hidden'|'revealing'|'shown';
const {intro:INTRO_URL,soundtrack:SOUNDTRACK_URL,menuLoop:MENU_LOOP_URL}=openingMedia;
const MENU_POSTER_URL='/previews/dawn-camp/start-scene-poster.jpg';
const LOGO_URL='/survival/starting-screen-ui-v2/humans-remain-logo.png';

function StartPanelDialog({title,onClose,children}:{title:string;onClose:()=>void;children:React.ReactNode}){
 const dialog=useRef<HTMLDialogElement>(null);
 useLayoutEffect(()=>{
  const el=dialog.current;
  if(!el)return;
  el.showModal();
  return()=>el.close();
 },[]);
 return <dialog ref={dialog} className="start-panel-dialog" style={stationCSSColors} aria-label={title}
  onCancel={e=>{e.preventDefault();onClose()}}>{children}</dialog>;
}

export default function GameStart({onPlay,onBack,busy,notice,playDisabled,loadingProgress,onLoadingComplete,gameMounted=false,preview=false}:{
 onPlay:(choice:SoloStart)=>void;preview?:boolean;onBack:()=>void;busy:boolean;notice?:string;playDisabled?:boolean;loadingProgress?:number;
 onLoadingComplete:()=>void;gameMounted?:boolean;
}){
 const [size,setSize]=useState(()=>({width:innerWidth,height:innerHeight}));
 const [profile,setProfile]=useState(()=>{try{return readStartProfile(localStorage.getItem(START_PROFILE_KEY))}catch{return readStartProfile(null)}});
 const [reduced,setReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);
 const [saveNotice,setSaveNotice]=useState('');
 const [visualsReady,setVisualsReady]=useState(false);
 const [phase,setPhase]=useState<EntryPhase>(()=>hasVisitedMenuThisPage?'menu':'landing');
 // One opening reveal per page visit, not every return from gameplay.
 const [openingStage,setOpeningStage]=useState<'pending'|'playing'|'done'>(()=>hasVisitedMenuThisPage?'done':'pending');
 const [introUiPhase,setIntroUiPhase]=useState<IntroUiPhase>(()=>hasVisitedMenuThisPage?'shown':'hidden');
 const [introHasFrame,setIntroHasFrame]=useState(false),[waitingOnIntro,setWaitingOnIntro]=useState(false);
 // Defer decoding the 25 MB cinematic until Watch Intro is selected.
 // The four-second title transition gives Safari time to buffer its first frame.
 const [introRequested,setIntroRequested]=useState(false);
 const [skipVisible,setSkipVisible]=useState(true);
 const skipHideAt=useRef(5),skipLocked=useRef(false);
 const [handoffRequested,setHandoffRequested]=useState(false);
 const [menuFrameReady,setMenuFrameReady]=useState(false);
 const [menuFailed,setMenuFailed]=useState(false);
 const introVideo=useRef<HTMLVideoElement>(null);
 const introLogo=useRef<HTMLImageElement>(null);
 const introStartTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
 const watchPressed=useRef(false);
 const [logoTravel,setLogoTravel]=useState({x:0,y:0});
 const [introNeedsGesture,setIntroNeedsGesture]=useState(false);
 const menuVideo=useRef<HTMLVideoElement>(null);
 const soundtrack=useRef<HTMLAudioElement>(null);
 const startMusic=useRef<null|((retry?:boolean)=>void)>(null);
 const [soundNeedsTap,setSoundNeedsTap]=useState(false);
 const muteRef=useRef(profile.muted),motionRef=useRef(profile.motion),reducedRef=useRef(reduced);
 muteRef.current=profile.muted;motionRef.current=profile.motion;reducedRef.current=reduced;
 const audioActivated=useRef(hasVisitedMenuThisPage);
 const introRevealStarted=useRef(false),menuPlayRequested=useRef(false),finished=useRef(false);

 useEffect(()=>{
  let active=true;
  const sources=[MENU_POSTER_URL,LOGO_URL,'/survival/expedition-menu-v2/approved-cards.webp',
   '/survival/starting-screen-ui-v2/survivor-profile.png','/survival/starting-screen-ui-v2/settings.png',
   '/survival/expedition-menu-v2/panels/play.png',
   '/survival/expedition-menu-v2/panels/customise.png',
   '/survival/expedition-menu-v2/panels/upgrades.png',
   '/survival/expedition-menu-v2/panels/friends.png'];
  const loads=sources.map(src=>new Promise<void>(resolve=>{
   const img=new window.Image();
   img.onload=()=>resolve();img.onerror=()=>resolve();img.src=src;
   if(img.complete)resolve();
  }));
  void Promise.race([Promise.all(loads),new Promise(resolve=>setTimeout(resolve,4500))])
   .then(()=>{if(active)setVisualsReady(true)});
  return()=>{active=false};
 },[]);
 useEffect(()=>{
  const resize=()=>setSize({width:innerWidth,height:innerHeight});
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  const motion=()=>setReduced(media.matches);
  addEventListener('resize',resize);media.addEventListener('change',motion);
  return()=>{removeEventListener('resize',resize);media.removeEventListener('change',motion)};
 },[]);

 // Measure the real logo once artwork is ready, then run the four-second
 // reverse animation from that exact center displacement. While pending the
 // page shows only black, never a flash of the unanimated title or buttons.
 useLayoutEffect(()=>{
  if(!visualsReady||phase!=='landing'||openingStage!=='pending')return;
  const bounds=introLogo.current?.getBoundingClientRect();
  if(!bounds||bounds.width===0||bounds.height===0)return;
  setLogoTravel({x:innerWidth/2-bounds.left-bounds.width/2,y:innerHeight/2-bounds.top-bounds.height/2});
  setOpeningStage(reduced?'done':'playing');
 },[visualsReady,phase,openingStage,reduced]);

 // A hidden tab, missing image dimensions or a cancelled CSS animation
 // can lose the logo's animationend event. Keep the normal four-second reveal.
 useEffect(()=>{
  if(!visualsReady||phase!=='landing'||openingStage==='done')return;
  const timer=setTimeout(()=>setOpeningStage('done'),reduced?0:INTRO_TITLE_TRANSITION_MS+250);
  return()=>clearTimeout(timer);
 },[visualsReady,phase,openingStage,reduced]);

 // Install the streaming player before either entry button can receive a tap.
 useLayoutEffect(()=>{
  const audio=soundtrack.current;
  if(!audio)return;
  const session=(navigator as Navigator & {audioSession?:{type:string}}).audioSession;
  const music=createOpeningMusic(audio,setSoundNeedsTap,session);
  const start=(retry=false)=>{
   if(!audioActivated.current||document.hidden||muteRef.current){
    music.pause();
    setSoundNeedsTap(false);
    return;
   }
   music.start(retry);
  };
  const sync=()=>start();
  startMusic.current=start;
  document.addEventListener('visibilitychange',sync);
  start();
  return()=>{
   startMusic.current=null;
   document.removeEventListener('visibilitychange',sync);
   music.dispose();
  };
 },[]);

 const enableAudio=()=>{audioActivated.current=true;startMusic.current?.(true)};
 useEffect(()=>()=>{if(introStartTimer.current!==null)clearTimeout(introStartTimer.current)},[]);
 const save=(next:StartProfile)=>{
  muteRef.current=next.muted;
  setProfile(next);
  startMusic.current?.(!next.muted);
  try{localStorage.setItem(START_PROFILE_KEY,JSON.stringify(next));setSaveNotice('')}
  catch{setSaveNotice('Your name and preferences could not be saved on this device.')}
 };
 const playMenuVideo=()=>{
  if(menuPlayRequested.current)return;
  menuPlayRequested.current=true;
  if(reducedRef.current||!motionRef.current){setMenuFrameReady(true);return}
  const player=menuVideo.current;
  if(!player){setMenuFailed(true);return}
  // Never preload the 8 MB menu video behind the welcome splash. Request it
  // only when the player presses Continue or the film reaches its outro.
  if(!player.getAttribute('src')){
   player.src=MENU_LOOP_URL;
   player.load();
  }
  void player.play().catch(()=>setMenuFailed(true));
 };
 const finishToMenu=()=>{
  if(finished.current)return;
  finished.current=true;
  setHandoffRequested(true);
  playMenuVideo();
 };
 const startIntroVideo=()=>{
  introStartTimer.current=null;
  setPhase('watching');
  const player=introVideo.current;
  if(!player){finishToMenu();return}
  // Intro narration must not begin until the full four-second title animation
  // finishes. Preloading starts when Watch Intro is pressed.
  player.currentTime=0;
  void player.play().catch(()=>{
   // Safari may require a fresh gesture to play narrated video after a timer.
   // Other transient playback rejections must not silently skip the film.
   // Keep the black title screen and offer an explicit one-tap retry.
   if(!finished.current)setIntroNeedsGesture(true);
  });
 };
 const retryIntroPlayback=()=>{
  // The playing event starts the soundtrack only after the video resumes.
  const player=introVideo.current;
  if(!player)return;
  void player.play().then(()=>setIntroNeedsGesture(false)).catch(()=>finishToMenu());
 };
 const beginEntry=(choice:'watch'|'continue')=>{
  if(phase!=='landing'||openingStage!=='done'||watchPressed.current)return;
  watchPressed.current=true;
  // Continue starts music on the tap. Watch Intro's four-second title
  // transition is silent; only the movie's playing event enables music.
  if(choice==='continue')enableAudio();
  else setIntroRequested(true);
  introRevealStarted.current=false;
  setIntroUiPhase('hidden');
  const bounds=introLogo.current?.getBoundingClientRect();
  if(bounds)setLogoTravel({x:innerWidth/2-bounds.left-bounds.width/2,y:innerHeight/2-bounds.top-bounds.height/2});
  setPhase('transition');
  if(choice==='continue')playMenuVideo();
  introStartTimer.current=setTimeout(choice==='watch'?startIntroVideo:finishToMenu,INTRO_TITLE_TRANSITION_MS);
 };
 const onWatch=()=>beginEntry('watch');
 const onContinue=()=>beginEntry('continue');
 const onSkip=()=>{
  introVideo.current?.pause();
  finishToMenu();
 };
 const onIntroSurfaceTap=()=>{
  const video=introVideo.current;
  if(phase!=='watching'||!video||!introHasFrame||finished.current||skipLocked.current)return;
  if(Number.isFinite(video.duration)&&video.duration>0&&video.duration-video.currentTime<=5)return;
  skipHideAt.current=video.currentTime+5;
  setSkipVisible(true);
 };
 const onIntroTime=()=>{
  const video=introVideo.current;
  if(!video||finished.current)return;
  const hasDuration=Number.isFinite(video.duration)&&video.duration>0;
  const remaining=hasDuration?video.duration-video.currentTime:Infinity;
  // Playback-clock timing continues correctly across pauses or buffering.
  if(hasDuration&&remaining<=5){
   skipLocked.current=true;
   setSkipVisible(false);
  }else if(video.currentTime>=skipHideAt.current){
   setSkipVisible(false);
  }
  if(!hasDuration)return;
  if(!introRevealStarted.current&&remaining<=4&&video.duration>4){
   introRevealStarted.current=true;
   setIntroUiPhase('revealing');
  }
  // The user's closing footage matches the beginning of the menu loop.
  if(remaining<=.5)playMenuVideo();
 };

 // Keep Skip on the poster when the film buffers before its first frame.
 // The film can still start, and only its playing event starts the music.
 useEffect(()=>{
  if(phase!=='watching'||introHasFrame)return;
  const timer=setTimeout(()=>setWaitingOnIntro(true),1000);
  return()=>clearTimeout(timer);
 },[phase,introHasFrame]);
 // A pending play() may deliver neither a frame nor an error. After the
 // full title transition, let the already loaded camp poster carry the menu.
 useEffect(()=>{
  if(!handoffRequested||menuFrameReady||menuFailed)return;
  const timer=setTimeout(()=>setMenuFailed(true),800);
  return()=>clearTimeout(timer);
 },[handoffRequested,menuFrameReady,menuFailed]);
 useEffect(()=>{
  if(!handoffRequested||(!menuFrameReady&&!menuFailed))return;
  setHandoffRequested(false);
  hasVisitedMenuThisPage=true;
  // Continue/Skip use the same staggered menu entrance as the film outro.
  // Preserve the finished outro when it has already revealed the controls.
  if(!introRevealStarted.current)setIntroUiPhase('revealing');
  else setIntroUiPhase('shown');
  setPhase('menu');
  // Skipping a film that never played still gives the menu its soundtrack.
  if(!audioActivated.current)enableAudio();
  introVideo.current?.pause();
  // Drop the inactive movie from the DOM after the handoff so iPhone Safari
  // can reclaim its decoder and memory while the menu loop is playing.
  setIntroRequested(false);
 },[handoffRequested,menuFrameReady,menuFailed]);
 // Returning from the game should resume the menu loop rather than show
 // another splash screen, but never autoplay the intro on initial load.
 useEffect(()=>{
  if(phase!=='menu'||!profile.motion||reduced)return;
  const video=menuVideo.current;
  if(!video)return;
  if(!video.getAttribute('src'))playMenuVideo();
  else if(video.paused)void video.play().catch(()=>setMenuFailed(true));
 },[phase,profile.motion,reduced]);
 useEffect(()=>{
  const sync=()=>{
   if(document.hidden){introVideo.current?.pause();menuVideo.current?.pause();return}
   if(phase==='menu'&&!reduced&&profile.motion)void menuVideo.current?.play().catch(()=>{});
   if(phase==='watching'&&!finished.current&&!introNeedsGesture)void introVideo.current?.play().catch(()=>{});
  };
  document.addEventListener('visibilitychange',sync);
  return()=>document.removeEventListener('visibilitychange',sync);
 },[phase,reduced,profile.motion,introNeedsGesture]);
 useEffect(()=>{
  const editor=document.querySelector('main.world-editor');
  editor?.setAttribute('inert','');
  return()=>editor?.removeAttribute('inert');
 },[gameMounted]);

 const canSkip=!introHasFrame||skipVisible;
 const portrait={uri:profile.role==='hunter'?'/survival/hunter-v1/portrait.png':profile.role==='engineer'?'/survival/engineer-v2/portrait.webp':'/survival/starting-screen-ui-v2/survivor-profile.png'};
 return createPortal(<div className="game-start" onKeyDown={e=>e.stopPropagation()}
  style={{opacity:phase==='landing'||phase==='transition'||visualsReady?1:0,transition:'opacity 180ms ease-out',...(loadingProgress===1?{backgroundColor:'transparent',backgroundImage:'none'}:{})}}>
  <div className="game-start-media" aria-hidden="true">
   <audio ref={soundtrack} src={SOUNDTRACK_URL} preload="none" loop/>
   <video ref={menuVideo} className="game-start-scene"
    style={{opacity:menuFrameReady?1:0}}
    poster={MENU_POSTER_URL} loop muted playsInline preload="none"
    onPlaying={()=>setMenuFrameReady(true)}
    onError={()=>setMenuFailed(true)}/>
   <video ref={introVideo} className="game-start-intro-scene"
    style={{opacity:phase==='watching'&&introHasFrame?1:0}}
    src={introRequested?INTRO_URL:undefined} preload={introRequested?'auto':'none'} playsInline
    onPlaying={()=>{setIntroHasFrame(true);setIntroNeedsGesture(false);enableAudio()}}
    onTimeUpdate={onIntroTime}
    onEnded={finishToMenu}
    onError={()=>{if(phase==='watching')finishToMenu()}}/>
  </div>
  <div className="game-start-menu-ui" inert={phase!=='menu'||busy||loadingProgress!==undefined}
   style={{pointerEvents:phase==='menu'?'auto':'none'}}>
   <StartingScreen {...size} renderPanel={(title,close,children)=><StartPanelDialog title={title} onClose={close}>{children}</StartPanelDialog>}
    profile={profile} onProfile={save} hasSavedRun={preview?undefined:browserHasRun} onPlay={onPlay} onBack={onBack}
    busy={busy} loadingProgress={loadingProgress}
    reducedMotion={reduced||!profile.motion} onLoadingComplete={onLoadingComplete}
    playDisabled={playDisabled} notice={notice||saveNotice||(preview?'Editor preview · Your solo save stays unchanged.':'')}
    artwork={WEB_START_SCREEN_ART} portrait={portrait}
    introUiPhase={introUiPhase} transparentBackground
    background={null} shade={<div className="game-start-shade"/>}/>
  </div>
  <div className={'game-start-welcome'+(watchPressed.current?' is-transitioning':'')+(openingStage!=='done'?' is-opening':'')+(openingStage==='playing'?' is-opening-active':'')} style={{opacity:phase==='landing'||phase==='transition'||(phase==='watching'&&!introHasFrame&&!waitingOnIntro)?1:0,pointerEvents:phase==='landing'?'auto':'none',...({'--intro-logo-dx':logoTravel.x+'px','--intro-logo-dy':logoTravel.y+'px'} as React.CSSProperties)}}>
    <div className="game-start-welcome-content">
     <img ref={introLogo} src={LOGO_URL} className="game-start-welcome-logo" alt="Humans Remain"
      onAnimationEnd={event=>{if(event.animationName==='hr-opening-title-logo')setOpeningStage('done')}}/>
     <div className="game-start-overline">THE RECLAMATION</div>
     <div className="game-start-welcome-divider"/>
     <div className="game-start-welcome-actions">
      <button type="button" onClick={onWatch} disabled={phase!=='landing'||openingStage!=='done'} className="game-start-welcome-button primary" aria-label="Watch intro: the story so far, 60 seconds">
       <img src="/previews/the-reclamation/buttons/watch-intro.png" alt="" draggable={false}/>
      </button>
      <button type="button" onClick={onContinue} disabled={phase!=='landing'||openingStage!=='done'} className="game-start-welcome-button secondary" aria-label="Continue to main menu">
       <img src="/previews/the-reclamation/buttons/continue.png" alt="" draggable={false}/>
      </button>
     </div>
    </div>
    <p className="game-start-welcome-footer">SURVIVE THE DAY. DEFEND THE NIGHT.</p>
   </div>
  {soundNeedsTap&&!profile.muted&&(phase==='menu'||(phase==='watching'&&introHasFrame))&&
   <button className="game-start-skip game-start-sound-retry" type="button" onClick={()=>startMusic.current?.(true)}>RETRY SOUND</button>}
  {phase==='watching'&&introNeedsGesture&&<button className="game-start-intro-retry" type="button" onClick={retryIntroPlayback}>TAP TO BEGIN THE RECLAMATION ▶</button>}
  {phase==='watching'&&introHasFrame&&!introNeedsGesture&&<div className="game-start-intro-tap-area" onClick={onIntroSurfaceTap} aria-hidden="true"/>}
  {phase==='watching'&&<button className="game-start-skip game-start-skip-art" type="button" onClick={onSkip}
   style={{opacity:canSkip?1:0,pointerEvents:canSkip?'auto':'none'}}
   disabled={!canSkip} aria-label="Skip introduction and open the main menu"><img src="/survival/intro-ui/skip.webp" alt="" aria-hidden="true"/></button>}
 </div>,document.body);
}
