import {closePatchChat} from '../src/patch-chat';
import {NativePatchAudio} from './patch-audio';
import {PATCH_SOUND_KEY} from '../src/patch-audio-cues';
import {loadFishingFeedbackSettings,saveFishingFeedbackSettings,type FishingFeedbackSettings} from './fishing-feedback';
import {stationPalette} from '../src/station-palette';
import NativeEntryFlow from './EntryFlow';
import CoopLobby from './CoopLobby';
import type {CoopClient} from './coop-client';
import {SURVIVOR_ROLES,type SurvivorRoleId} from '../src/survivor-roles';
import {START_PROFILE_KEY,readStartProfile} from '../src/start-profile';
import {playerMovementImagesForRole} from '../src/gameplay-artwork';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {HUNTER_IMAGE_SOURCES} from '../src/hunter-sprites';
import {NativeFrameWorkScheduler} from './frame-work-scheduler';
import {stationMenuAnimating,stationMenuRevision} from '../src/station-menu-layout';
import {normalizeAtlasZoom,settleAtlasZoom} from '../src/continuous-zoom-state';
import {FULL_PLAY_ZOOM,MIN_PLAY_ZOOM,FULL_ZOOM_SETTING_KEY} from '../src/play-zoom';
import {PLAY_TEST_OPTIONS,readPlayTestTools,setPlayTestTool,applyPlayTestVitals,type PlayTestTools,type PlayTestTool} from '../src/play-test-tools';
import {continuousMapCamera,continuousMapMinimum} from '../src/continuous-zoom';
import React,{Profiler,useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {View,Text,Pressable,ScrollView,StyleSheet,AppState,StatusBar,Alert,useWindowDimensions,AccessibilityInfo,Platform,PixelRatio,type StyleProp,type ViewStyle} from 'react-native';
import {SafeAreaProvider,useSafeAreaInsets} from 'react-native-safe-area-context';
import {Canvas,Group,Picture,Skia,type SkPicture} from '@shopify/react-native-skia';
import {useSharedValue} from 'react-native-reanimated';
import {GestureHandlerRootView,GestureDetector} from 'react-native-gesture-handler';
import * as Haptics from 'expo-haptics';
import * as Font from 'expo-font';
import {createCampPlaySession,stepCampPlaySession,type SimulationProfiler} from '../src/studio-play';
import {restoreCombatHealth} from '../src/studio-combat';
import {spawnPlayCreature,spawnImages,clearPlaySpawns,type SpawnSelection} from '../src/play-spawns';
import {STEP,clearAttackQueue,dodgePlayer,toggleAxe,type World} from '../src/survival-engine';
import {samplePlayer,presentPlayer,type PlayerSample} from '../src/player-presentation';
import {stepCampLighting,setWorldTimeOfDay} from '../src/camp-lighting';
import {CLEAR_WEATHER,setWorldWeather,stepWeather} from '../src/weather-model';
import {editorCamera} from '../src/placed-world-renderer';
import {EDITOR_IMAGE_SOURCES,editorTerrainDetail} from '../src/editor-image-sources';
import {requiredImages} from '../src/world-assets';
import {usesPaintedHomeTerrain} from '../src/terrain-art';
import {OutdoorTerrainStream} from '../src/outdoor-streaming';
import {SceneResourceCache} from '../src/scene-resources';
import {SceneTravel} from '../src/scene-travel';
import {prepareSavedCampArtwork} from '../src/run-save';
import {RUN_SAVE_KEY,type SoloStart} from '../src/solo-run';
import {NativeRunSaveStore} from './run-save-store';
import {CAMP_SCENE_ID,SCENES} from '../src/world-scenes';
import {createNativeRenderer,PLAY_VIEW} from './game-renderer';
import {gameCanvasLayout} from './game-canvas';
import {createZoomStore} from './play-zoom';
import {useNativePlayZoom} from './use-native-play-zoom';
import {NativePinchSurface} from './NativePinchSurface';
import NativeFieldKitHUD from './FieldKitHUD';
import NativePlayerMap from './PlayerMap';
import {GamePerformanceRecorder} from '../src/performance-recording';
import NativePerformancePanel,{NativePerformanceMenuOptions,NativePerformanceOverlay} from './PerformancePanel';
import NativeSpawnPanel from './SpawnPanel';
import {NativeFrameDiagnostics,nativeMapCoversWorld} from './frame-diagnostics';
import {performanceWorldContext} from '../src/performance-context';
import {NativeUiFrameProbe} from './UiFrameProbe';
import {NativeDeviceContextProbe} from './DeviceContextProbe';
import {FieldKitController} from '../src/field-kit';
import {setFishingAssist} from '../src/fishing';
import {loadGameWorld,loadPublishedGameWorld,type SavedWorld} from './game-world';

// Statically replaced by Expo's environment transform; no Node runtime required.
declare const process:{env:Partial<Record<'EXPO_PUBLIC_GAME_SOURCE_COMMIT'|'EXPO_PUBLIC_GAME_SOURCE_DIRTY'|'EXPO_PUBLIC_GAME_SOURCE_CAPTURED_AT',string>>};
type Mode='loading'|'playing'|'paused'|'bag'|'map'|'error';
type Runtime={renderer:Awaited<ReturnType<typeof createNativeRenderer>>;outdoor:OutdoorTerrainStream;resources:SceneResourceCache;travel:SceneTravel;saved:SavedWorld;reduced:boolean};
const zero=()=>({x:0,y:0});
export default function App(){
 const [lobby,setLobby]=useState<{role:SurvivorRoleId;name:string}|null>(null),[coop,setCoop]=useState<CoopClient|null>(null);
 const [entered,setEntered]=useState(false),[openingComplete,setOpeningComplete]=useState(false),[launched,setLaunched]=useState(false),[loadingProgress,setLoadingProgress]=useState<number>(),[loadError,setLoadError]=useState(''),[selectedRole,setSelectedRole]=useState<SurvivorRoleId>('survivor');
 const launchTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined),starting=useRef(false);
 useEffect(()=>()=>clearTimeout(launchTimer.current),[]);
 const [choice,setChoice]=useState<SoloStart>('fresh');
 const start=(role:SurvivorRoleId,choice:SoloStart='fresh')=>{
  if(starting.current)return;
  setSelectedRole(role);setChoice(choice);starting.current=true;setLoadError('');setLoadingProgress(.04);
  launchTimer.current=setTimeout(()=>setLaunched(true),440);
 };
 const playSolo=async(role:SurvivorRoleId)=>{
  if(starting.current)return;
  starting.current=true;setLoadError('');setLoadingProgress(.02);
  try{
   const saved=await AsyncStorage.getItem(RUN_SAVE_KEY);
   starting.current=false;setLoadingProgress(undefined);
   if(saved===null){start(role);return}
   Alert.alert('Saved Survival run','Continue where you left off on this device.',[
    {text:'Cancel',style:'cancel'},
    {text:'Continue Survival',onPress:()=>start(role,'continue')},
    {text:'New Survival run',onPress:()=>Alert.alert('Replace saved run?','Starting over will replace your saved gear, camp repairs and expedition progress on this device.',[
     {text:'Keep saved run',style:'cancel'},
     {text:'Replace and start new run',style:'destructive',onPress:()=>start(role,'replace')},
    ])},
   ]);
  }catch{
   starting.current=false;setLoadingProgress(undefined);
   setLoadError('Device storage is unavailable. Your save has been kept. Press Play to retry.');
  }
 };
 const home=()=>{coop?.dispose();setCoop(null);setLobby(null);setEntered(false);setOpeningComplete(true);setLaunched(false);setLoadingProgress(undefined);starting.current=false};
 const failed=useCallback((message:string)=>{
  coop?.dispose();setCoop(null);setLoadError(message+' Press Play to try again.');
  setLoadingProgress(undefined);setLaunched(false);starting.current=false;
 },[coop]);
 return <GestureHandlerRootView style={{flex:1}}><SafeAreaProvider>
  {launched&&<Game choice={choice} role={selectedRole} onHome={home} entryVisible={entered} onBootProgress={setLoadingProgress} onBootError={failed} coop={coop}/>}
  {!entered&&<View style={StyleSheet.absoluteFill}><NativeEntryFlow initialMenuVisible={openingComplete} onPlay={playSolo} onFriends={(role,name)=>setLobby({role,name})} loadingProgress={loadingProgress} loadError={loadError} onLoadingComplete={()=>setEntered(true)}/></View>}
  {lobby&&!entered&&<CoopLobby role={lobby.role} name={lobby.name} onBack={()=>setLobby(null)} onLaunch={session=>{setCoop(session);setLobby(null);start(session.role)}}/>}
 </SafeAreaProvider></GestureHandlerRootView>;
}

function Game({choice,role,onHome,entryVisible,onBootProgress,onBootError,coop}:{choice:SoloStart;role:SurvivorRoleId;coop:CoopClient|null;onHome:()=>void;entryVisible:boolean;onBootProgress:(progress:number)=>void;onBootError:(message:string)=>void}){
 const entryVisibleRef=useRef(entryVisible);entryVisibleRef.current=entryVisible;
 const [activeRole,setActiveRole]=useState<SurvivorRoleId>(role);
 const [coopInfo,setCoopInfo]=useState('');
 const warmedPeerRoles=useRef(new Set<SurvivorRoleId>());
 useEffect(()=>{if(!coop)return;return coop.subscribe(event=>{if(event!=='update')return;setCoopInfo(coop.status+' · '+coop.players.length+'/4 survivors');const renderer=runtime.current?.renderer;if(!renderer)return;for(const peer of coop.players){if(peer.id===coop.id||warmedPeerRoles.current.has(peer.role))continue;warmedPeerRoles.current.add(peer.role);void renderer.warmImages(playerMovementImagesForRole(peer.role),'foreground').catch(()=>warmedPeerRoles.current.delete(peer.role))}})},[coop]);
 const [creativeMode,setCreativeMode]=useState(false);
 const playTestTools=useRef<PlayTestTools>({invincible:false,unlimitedHealth:false,unlimitedStamina:false,freezeDayNight:false});
 const patchAudio=useMemo(()=>new NativePatchAudio(),[]),[patchSound,setPatchSound]=useState(true);
 const patchSoundEdited=useRef(false);
 useEffect(()=>{let live=true;void AsyncStorage.getItem(PATCH_SOUND_KEY).then(value=>{if(live&&!patchSoundEdited.current){patchAudio.enabled=value!=='off';setPatchSound(patchAudio.enabled)}}).catch(()=>{if(live&&!patchSoundEdited.current)patchAudio.enabled=true});return()=>{live=false;patchAudio.stop()}},[patchAudio]);
 const togglePatchSound=()=>{const on=!patchSound;patchSoundEdited.current=true;patchAudio.enabled=on;setPatchSound(on);if(!on)patchAudio.stop();void AsyncStorage.setItem(PATCH_SOUND_KEY,on?'on':'off').catch(()=>{})};
 const [fishingFeedbackSettings,setFishingFeedbackSettings]=useState<FishingFeedbackSettings>({sound:true,haptics:true});
 useEffect(()=>{let live=true;void loadFishingFeedbackSettings().then(value=>{if(live)setFishingFeedbackSettings(value)});return()=>{live=false}},[]);
 const toggleFishingFeedback=(key:keyof FishingFeedbackSettings)=>{const next={...fishingFeedbackSettings,[key]:!fishingFeedbackSettings[key]};setFishingFeedbackSettings(next);saveFishingFeedbackSettings(next)};
  const [fullZoom,setFullZoom]=useState(false),fullZoomEnabled=useRef(false),mapRequested=useRef(false);
  const [characterOpen,setCharacterOpen]=useState(false),[characterLoading,setCharacterLoading]=useState(false),[characterError,setCharacterError]=useState('');
 const {width,height}=useWindowDimensions(),safe=useSafeAreaInsets(),dimensions=useRef({width,height});dimensions.current={width,height};
 // Draw the world at no more than two pixels per point, as web does. The
 // Picture stays in screen points; only the Canvas drawable becomes smaller.
 const gameCanvas=useMemo(()=>{
  const layout=gameCanvasLayout(width,height,PixelRatio.get());
  return{...layout,frame:{position:'absolute',left:0,top:0,width:layout.width,height:layout.height,transformOrigin:'left top',transform:[{scaleX:layout.scaleX},{scaleY:layout.scaleY}]} satisfies ViewStyle,picture:[{scaleX:1/layout.scaleX},{scaleY:1/layout.scaleY}]};
 },[width,height]);
 const world=useRef<World|null>(null),runtime=useRef<Runtime|null>(null),input=useRef(zero()),sprint=useRef(false),swing=useRef(false),enabled=useRef(false),modeRef=useRef<Mode>('loading');
 const playView=useRef({...PLAY_VIEW});
  useEffect(()=>{let live=true;void AsyncStorage.getItem(FULL_ZOOM_SETTING_KEY).then(value=>{if(!live)return;const next=value==='1';fullZoomEnabled.current=next;playView.current.fullZoom=next;setFullZoom(next)}).catch(()=>{});return()=>{live=false}},[]);
 // A pinch moves the atlas amount every frame; only the map subscribes to it.
 const continuousZoom=useRef(1),mapVisible=useRef(false),[mapOpen,setMapOpen]=useState(false),atlasZoom=useMemo(()=>createZoomStore(1),[]);
 const mapReady=useRef(false),onMapReady=useCallback((ready:boolean)=>{mapReady.current=ready},[]),mapPump=useRef<((frameStart:number)=>void)|undefined>(undefined);
 const atlasCamera=useCallback((amount:number)=>world.current?continuousMapCamera(world.current,playView.current,dimensions.current.width,dimensions.current.height,amount):null,[]);
 const mapCamera=()=>atlasCamera(continuousZoom.current);
 const minimumZoom=()=>{
  if(fullZoomEnabled.current&&!mapRequested.current)return FULL_PLAY_ZOOM;
  const {width,height}=dimensions.current;
  return world.current?continuousMapMinimum(world.current,width,height):MIN_PLAY_ZOOM;
 };
 const applyZoom=(amount:number,present=true)=>{
   const next=normalizeAtlasZoom(amount,minimumZoom());
   if(mapRequested.current&&next>=MIN_PLAY_ZOOM)mapRequested.current=false;
   const open=next<MIN_PLAY_ZOOM&&(!fullZoomEnabled.current||mapRequested.current);
   continuousZoom.current=next;playView.current.zoom=Math.max(fullZoomEnabled.current?FULL_PLAY_ZOOM:MIN_PLAY_ZOOM,next);
   if(open!==mapVisible.current){clear(true);if(world.current)world.current.stationPanel=undefined;mapVisible.current=open;setMapOpen(open);gamePerformance.trace(performance.now(),open?'native-map-open':'native-map-close',0,{atlasZoom:next,ready:mapReady.current})}
   atlasZoom.set(next,present);
  };
  const animateZoom=(requested:number,duration=260)=>pinch.animateTo(fullZoomEnabled.current&&!mapRequested.current?normalizeAtlasZoom(requested,FULL_PLAY_ZOOM):settleAtlasZoom(requested),duration);
  const settleZoom=(interrupted:boolean)=>{gamePerformance.trace(performance.now(),'native-pinch-end',0,{atlasZoom:continuousZoom.current,interrupted});if(fullZoomEnabled.current&&!mapRequested.current)return;const target=settleAtlasZoom(continuousZoom.current);if(target===continuousZoom.current)return;if(interrupted){pinch.stopAnimation();applyZoom(target)}else animateZoom(target,150)};
  const closeMap=useCallback(()=>animateZoom(MIN_PLAY_ZOOM),[]);
  const fieldKit=useMemo(()=>new FieldKitController(),[]);
 const saveBlocked=useRef(false),saveRunRef=useRef(()=>{}),[saveNotice,setSaveNotice]=useState('');
 const store=useMemo(()=>new NativeRunSaveStore(AsyncStorage),[]);
 const bootChoice=useRef(choice),saveReady=useRef(false),saveSequence=useRef(0);
 const saveRun=async(replaceUnreadable=false)=>{
  const r=runtime.current;
  if(coop||!r||!saveReady.current||saveBlocked.current)return true;
  const request=++saveSequence.current;
  try{
   const start=performance.now(),prepared=store.prepare(r.travel);
   if(!prepared)return false;
   const writing=performance.now();
   gamePerformance.trace(start,'native-save-encode',writing-start,{characters:prepared.text.length,serializedLayouts:prepared.serializedLayouts});
   await store.save(prepared,replaceUnreadable);
   gamePerformance.trace(writing,'native-save-write',performance.now()-writing,{failed:!!store.error});
   if(runtime.current===r&&saveSequence.current===request)setSaveNotice(store.error);
   return !store.error;
  }catch{
   if(runtime.current===r&&saveSequence.current===request)setSaveNotice('Progress could not be saved on this device.');
   return false;
  }
 };
 const leaveGame=async()=>{
  clear();
  if(await saveRun())onHome();
  else Alert.alert('Latest progress could not be saved','Stay in this run to retry, or leave with the last successful save.',[
   {text:'Stay',style:'cancel'},{text:'Leave anyway',style:'destructive',onPress:onHome},
  ]);
 };
 saveRunRef.current=saveRun;
 const gamePerformance=useMemo(()=>new GamePerformanceRecorder(),[]);
 const preparation=useMemo(()=>new NativeFrameWorkScheduler(gamePerformance),[gamePerformance]);
 useEffect(()=>()=>preparation.dispose(),[preparation]);
 const profileSimulation=useMemo<SimulationProfiler>(()=>(phase,ms)=>gamePerformance.system(phase,ms),[gamePerformance]);
 const frameDiagnostics=useMemo(()=>new NativeFrameDiagnostics(gamePerformance),[gamePerformance]);
 const [performanceOpen,setPerformanceOpen]=useState(false);
 const [spawnOpen,setSpawnOpen]=useState(false);
 const [pauseSection,setPauseSection]=useState<'settings'|'tools'|null>(null);
 const profileRender:React.ProfilerOnRenderCallback=(id,phase,actualDuration,_baseDuration,startTime)=>{if(gamePerformance.recording&&actualDuration>=4)gamePerformance.trace(startTime,'native-react-commit',actualDuration,{id,phase,atlasZoom:continuousZoom.current,mapVisible:mapVisible.current})};
 const startRecording=()=>{if(world.current?.phase==='over'||saveBlocked.current)return;gamePerformance.start(performance.now(),{platform:Platform.OS,osVersion:Platform.Version,developmentBuild:__DEV__,sourceAtMetroStart:{commit:process.env.EXPO_PUBLIC_GAME_SOURCE_COMMIT??'unavailable',trackedChanges:process.env.EXPO_PUBLIC_GAME_SOURCE_DIRTY??'unknown',capturedAt:process.env.EXPO_PUBLIC_GAME_SOURCE_CAPTURED_AT??'unavailable',scope:'Metro startup snapshot; restart Metro after pulling or editing code before a comparison run.'},jsEngine:typeof (globalThis as {HermesInternal?:unknown}).HermesInternal==='object'?'Hermes':'unknown',reactNativeVersion:Platform.constants.reactNativeVersion,renderer:'native-skia-picture',pixelRatio:PixelRatio.get(),renderPixelRatio:Math.min(2,PixelRatio.get()),canvasPixelRatio:gameCanvasLayout(dimensions.current.width,dimensions.current.height,PixelRatio.get()).density,viewport:dimensions.current,worldUpdatedAt:runtime.current?.saved.layout.updatedAt,worldRevision:runtime.current?.saved.revision,overlayEnabled:gamePerformance.overlay,nativeDiagnosticsRevision:'ios-native-smoothness-v2',nativeSaveFormat:'split-layouts-v2',sharedPreparationBudget:true,reactProfilerAvailable:__DEV__,uiCadenceAvailable:true});clear();change('playing')};
 const pinch=useNativePlayZoom({enabled:()=>enabled.current&&!runtime.current?.travel?.busy,getZoom:()=>continuousZoom.current,minimumZoom,onGestureEnd:settleZoom,setZoom:zoom=>applyZoom(zoom,false),onPinchStart:()=>{gamePerformance.trace(performance.now(),'native-pinch-start',0,{atlasZoom:continuousZoom.current});input.current=zero()}},atlasZoom);
 const [mode,setMode]=useState<Mode>('loading'),[boot,setBoot]=useState(0),[status,setStatus]=useState('Opening game…'),[error,setError]=useState(''),[,refresh]=useState(0),[sprinting,setSprinting]=useState(false);
 useEffect(()=>{if(mode!=='paused')setPauseSection(null)},[mode]);
 const empty=useMemo(()=>{const r=Skia.PictureRecorder();r.beginRecording();const p=r.finishRecordingAsPicture();r.dispose();return p},[]),picture=useSharedValue<SkPicture>(empty);
 const clear=(preserveZoom=false)=>{if(world.current)closePatchChat(world.current);input.current=zero();sprint.current=false;swing.current=false;fieldKit.cancel();if(!preserveZoom)pinch.cancel();setSprinting(false);if(world.current)clearAttackQueue(world.current)};
 const change=(next:Mode)=>{frameDiagnostics.reset();if(next!=='playing'){pinch.stopAnimation();mapVisible.current=false;continuousZoom.current=playView.current.zoom;mapRequested.current=false;setMapOpen(false);atlasZoom.set(continuousZoom.current)}gamePerformance.setActivity(next==='playing'?'playing':next==='bag'?'bag':next==='paused'||next==='map'?'paused':next==='error'?'error':'menu',performance.now());if(next==='error')gamePerformance.stop(performance.now(),'Runtime error');modeRef.current=next;enabled.current=next==='playing';if(next!=='paused'){setPerformanceOpen(false);setSpawnOpen(false)}setMode(next)};
 const openMap=()=>{gamePerformance.trace(performance.now(),'native-map-button');if(!enabled.current||runtime.current?.travel.busy||!world.current||world.current.phase==='over')return;const c=mapCamera();if(c){mapRequested.current=true;animateZoom(MIN_PLAY_ZOOM*Math.min(2.5,c.entry*.5)/c.entry)}};
 const pause=()=>{if(modeRef.current==='playing'||modeRef.current==='bag'||modeRef.current==='map'){clear();change('paused');saveRun()}};
 const bindTravel=(r:Runtime,next:World)=>{
  if(!coop){next.playTestTools={...playTestTools.current};applyPlayTestVitals(next)}
  r.travel?.dispose();world.current=next;if(next.cycle){if(next.weather)next.weather.reducedMotion=r.reduced}else{setWorldTimeOfDay(next,'day',true);setWorldWeather(next,CLEAR_WEATHER,r.reduced)}
  r.travel=new SceneTravel(next,r.resources,w=>{world.current=w;clear();refresh(n=>n+1)},setStatus);
 };
 const restoreSurvival=async(r:Runtime)=>{
  saveBlocked.current=false;setSaveNotice('');
  if(!coop&&bootChoice.current!=='replace'){
   try{
    const snapshot=await store.load();
    if(snapshot){
     const camp=snapshot.worlds.find(([id])=>id===CAMP_SCENE_ID)![1];
     await prepareSavedCampArtwork(snapshot,r.renderer.warmImages);
     if(runtime.current!==r)return;
     bindTravel(r,camp);await r.travel.restore(snapshot);
     if(runtime.current!==r)return;
     const active=r.travel.current;
     active.playTestTools={...playTestTools.current};
     active.survivorRole??=role;setActiveRole(active.survivorRole);setCreativeMode(!!active.creativeMode);
     if(active.survivorRole!==role)await r.renderer.warmImages(playerMovementImagesForRole(active.survivorRole));
     return;
    }
    if(bootChoice.current==='continue')throw Error('Saved run is missing.');
   }catch{
    if(runtime.current!==r)return;
    saveBlocked.current=true;
    setSaveNotice('Your save has been kept. Return to the starting screen to retry, or confirm a new run to replace it.');
   }
  }
  const session=createCampPlaySession(r.saved.layout,undefined,'survival');
  session.survivorRole=role;
  bindTravel(r,session);
 };
 const restart=()=>{const r=runtime.current;if(!r)return;gamePerformance.stop(performance.now(),'New Survival run');try{clear();continuousZoom.current=1;mapVisible.current=false;mapRequested.current=false;setMapOpen(false);atlasZoom.set(1);playView.current.zoom=1;const session=createCampPlaySession(r.saved.layout,undefined,'survival');session.creativeMode=creativeMode;session.survivorRole=activeRole;bindTravel(r,session);saveBlocked.current=false;setSaveNotice('');change('playing');saveRun(true)}catch(e){setError(String(e));change('error')}};
 const toggleFullZoom=()=>{if(modeRef.current!=='paused')return;const next=!fullZoomEnabled.current;fullZoomEnabled.current=next;playView.current.fullZoom=next;if(!next){mapRequested.current=false;playView.current.zoom=Math.max(MIN_PLAY_ZOOM,playView.current.zoom);continuousZoom.current=playView.current.zoom;atlasZoom.set(continuousZoom.current)}setFullZoom(next);void AsyncStorage.setItem(FULL_ZOOM_SETTING_KEY,next?'1':'0').catch(()=>{})};
 const toggleFishingAssist=(key:'autoHook'|'toggleReel')=>{const w=world.current;if(modeRef.current!=='paused'||!w?.fishing?.claimed||w.phase==='over'||saveBlocked.current)return;setFishingAssist(w,{[key]:!w.fishing[key]});saveRunRef.current();refresh(n=>n+1)};
  const toggleCreative=()=>{const w=world.current;if(coop||modeRef.current!=='paused'||!w?.progression||w.phase==='over')return;const next=!w.creativeMode;w.creativeMode=next;setCreativeMode(next);fieldKit.cancel();refresh(n=>n+1)};
 const togglePlayTestTool=(key:PlayTestTool)=>{const w=world.current;if(coop||modeRef.current!=='paused'||!w||w.phase==='over')return;setPlayTestTool(w,key,!readPlayTestTools(w)[key]);playTestTools.current=readPlayTestTools(w);fieldKit.cancel();refresh(n=>n+1)};
 const spawnRobots=async(kind:SpawnSelection,count:number)=>{
  const r=runtime.current,w=world.current;
  if(coop||!r||!w||modeRef.current!=='paused'||w.phase==='over')return 'Start or restart Play before spawning.';
  if(r.travel.busy)return 'Wait until you arrive before spawning robots.';
  // Paused native frames do not drain background warm jobs. Temporarily use
  // the standalone image preparation queue to avoid deadlocking the menu.
  r.renderer.setFrameManaged(false);
  try{
   await r.renderer.warmImages(spawnImages(kind),'foreground');
   if(world.current!==w||runtime.current!==r||modeRef.current!=='paused'||r.travel.busy)return 'Spawn cancelled because the session changed.';
   const size=dimensions.current,c=editorCamera(size.width,size.height,w,playView.current,1);
   const result=spawnPlayCreature(w,kind,count,{x:c.x,y:c.y,width:size.width/c.scale,height:size.height/c.scale});
   if(result.spawned){setSpawnOpen(false);clear();change('playing');refresh(n=>n+1)}
   return result.message;
  }finally{r.renderer.setFrameManaged(true)}
 };
  const changeCharacter=async(next:SurvivorRoleId)=>{
  const r=runtime.current,w=world.current;
  if(coop||!r||!w||modeRef.current!=='paused'||w.phase==='over'||characterLoading||next===activeRole)return;
  setCharacterLoading(true);setCharacterError('');
  // Paused native frames do not drain background warm jobs. Temporarily use
  // the standalone image preparation queue to avoid deadlocking the menu.
  r.renderer.setFrameManaged(false);
  try{
   await r.renderer.warmImages(playerMovementImagesForRole(next),'foreground');
   if(world.current!==w||runtime.current!==r)throw Error('The game changed while loading character artwork.');
   w.survivorRole=next;setActiveRole(next);refresh(n=>n+1);
   try{
    const saved=readStartProfile(await AsyncStorage.getItem(START_PROFILE_KEY));
    await AsyncStorage.setItem(START_PROFILE_KEY,JSON.stringify({...saved,role:next}));
   }catch{setCharacterError('Character changed in this run, but the next-run preference could not be saved.')}
  }catch(error){setCharacterError(error instanceof Error?error.message:'Character artwork could not load. Retry.')}
  finally{r.renderer.setFrameManaged(true);setCharacterLoading(false)}
 };
 const newRun=()=>Alert.alert('Start a new Survival run?',coop?'Your current run will end.':'This replaces your saved gear, camp repairs and expedition progress on this device.',[{text:'Keep current run',style:'cancel'},{text:'Start new run',style:'destructive',onPress:restart}]);
 useEffect(()=>{clear()},[width,height]);
 useEffect(()=>{
  let live=true,appActive=AppState.currentState==='active',raf=0,last=0,acc=0,lastTerrain=0,previous:PlayerSample|undefined,activeWorld:World|null=null;
  let lastTravelBusy=false;saveReady.current=false;
  let drawnRevision=-1,drawnMenuRevision=-1,drawnSize='',drawnWorld:World|null=null;
  let renderer:Runtime['renderer']|undefined,local:Runtime|undefined;
  playView.current.zoom=1;pinch.cancel();change('loading');setError('');setStatus('Opening game…');
  const stop=()=>{if(local){local.travel?.dispose();local.outdoor.dispose();local.resources.dispose();local.renderer.dispose();local=undefined}else renderer?.dispose();renderer=undefined;runtime.current=null};
  const frame=(now:number)=>{
   raf=0;if(!live||!appActive||!local||!world.current)return;
   const frameStart=performance.now();
   try{
    const r=local,w=world.current,playing=modeRef.current==='playing'&&entryVisibleRef.current,tracked=gamePerformance.beginFrame(now,playing?'playing':modeRef.current==='bag'?'bag':'paused'),updateStarted=tracked?performance.now():0,frameIntervalMs=last&&now>last?Math.min(1000/60,now-last):1000/60,dt=playing&&last?Math.min(.1,(now-last)/1000):0;last=now;let simulationSteps=0;
    if(activeWorld!==w){activeWorld=w;acc=0;previous=undefined;lastTerrain=0}
    stepCampLighting(w,dt);stepWeather(w,dt);acc+=dt;if(!playing)acc=0;
    const peers=coop?.remotePoses();
    while(acc>=STEP){const current:World=world.current!;previous=samplePlayer(current);simulationSteps++;
     if(!r.travel.busy)stepCampPlaySession(current,input.current,sprint.current,swing.current,gamePerformance.tracing?profileSimulation:undefined,peers);
     if(current.repairCheckpoint){current.repairCheckpoint=false;saveRunRef.current()}
     if(current.phase==='over'){clear();change('paused');saveRun();acc=0;break}
     r.travel.tick(STEP,true);acc-=STEP;
     if(world.current!==current){previous=undefined;acc=0;break}
    }
    if(world.current)patchAudio.update(world.current,playing&&!r.travel.busy&&!mapVisible.current);
    if(playing&&world.current)coop?.sendPose(world.current,Date.now());
    // The HUD disables movement during travel. Refresh it on both edges,
    // including when the arrival fade finishes on the same world.
    if(lastTravelBusy!==r.travel.busy){if(lastTravelBusy)saveRunRef.current();lastTravelBusy=r.travel.busy;refresh(n=>n+1)}
    pinch.syncConfig();
    const simulationEnded=tracked?performance.now():0;
    const current=world.current!,worldCovered=mapVisible.current&&nativeMapCoversWorld(continuousZoom.current,mapReady.current);
    if(!worldCovered&&now-lastTerrain>=200){const size=dimensions.current,c=editorCamera(size.width,size.height,current,playView.current,1);r.outdoor.update({x:c.x,y:c.y,width:size.width/c.scale,height:size.height/c.scale},current.player,!current.scene&&usesPaintedHomeTerrain(current.layout?.terrainImage));current.outdoorReady=r.outdoor.ready;lastTerrain=now}
    const size=dimensions.current,sizeKey=`${size.width}:${size.height}`;
    const drawStarted=tracked?performance.now():0;
    let worldDrawn=false,publishMs=0;
    if(!worldCovered&&(playing||drawnMenuRevision!==stationMenuRevision(current)||stationMenuAnimating(current,now/1000)||drawnWorld!==current||drawnRevision!==r.renderer.revision||drawnSize!==sizeKey)){worldDrawn=true;const nextPicture=r.renderer.draw(presentPlayer(current,previous,playing?acc/STEP:1),size.width,size.height,r.travel.opacity,peers);const publishStarted=tracked?performance.now():0;picture.value=nextPicture;if(tracked)publishMs=performance.now()-publishStarted;drawnRevision=r.renderer.revision;drawnSize=sizeKey;drawnWorld=current;drawnMenuRevision=stationMenuRevision(current)}
    const renderMs=tracked?performance.now()-drawStarted:0,updateMs=tracked?drawStarted-updateStarted:0,diagnosticsStarted=gamePerformance.tracing?performance.now():0;
    if(gamePerformance.tracing){
     gamePerformance.system('simulationMs',simulationEnded-updateStarted);gamePerformance.system('terrainMs',drawStarted-simulationEnded);
     const camera=editorCamera(size.width,size.height,current,playView.current,1);
     gamePerformance.frameContext({playerX:current.player.x,playerY:current.player.y,cameraX:camera.x,cameraY:camera.y,zoom:playView.current.zoom,atlasZoom:continuousZoom.current,enemyCount:current.enemies.length,mapVisible:mapVisible.current,mapReady:mapReady.current,worldDrawn,pinching:pinch.blocksMovement(),moving:current.player.moving,sprinting:current.player.sprinting});
    }
    if(gamePerformance.sampleDue(now)){const sampleStarted=performance.now();gamePerformance.sample(now,{...performanceWorldContext(current,playView.current.zoom,r.renderer.textureStats(),size.width,size.height),presentation:{atlasZoom:continuousZoom.current,mapVisible:mapVisible.current,mapReady:mapReady.current,mapOpacity:mapCamera()?.opacity??0,pinching:pinch.blocksMovement(),worldDrawn}});gamePerformance.trace(sampleStarted,'context-sample',performance.now()-sampleStarted)}
    const diagnosticsMs=gamePerformance.tracing?performance.now()-diagnosticsStarted:0;
    if(gamePerformance.tracing)gamePerformance.system('diagnosticsMs',diagnosticsMs);
    const mapWorkStarted=gamePerformance.tracing?performance.now():0;
    if(playing){mapPump.current?.(frameStart);preparation.drain(frameStart,frameIntervalMs)}
    const mapPrefetchMs=gamePerformance.tracing?performance.now()-mapWorkStarted:0;
    if(gamePerformance.tracing)gamePerformance.system('mapPrefetchMs',mapPrefetchMs);
    if(tracked&&playing)frameDiagnostics.frame(now,updateMs,renderMs,{atlasZoom:continuousZoom.current,mapVisible:mapVisible.current,mapReady:mapReady.current,worldDrawn,pinching:pinch.blocksMovement(),simulationMs:simulationEnded-updateStarted,terrainMs:drawStarted-simulationEnded,publishMs,mapPrefetchMs,diagnosticsMs});
    if(tracked)gamePerformance.endFrame(updateMs,renderMs,simulationSteps);
    raf=requestAnimationFrame(frame);
   }catch(e){clear();setError(e instanceof Error?e.message:String(e));change('error')}
  };
  void (async()=>{
   const stage=async<T,>(name:string,run:()=>T|Promise<T>)=>{try{return await run()}catch(e){const error=e instanceof Error?e:Error(String(e));error.message=`${name}: ${error.message}`;throw error}};
   try{
     await stage('Load interface font',()=>Font.loadAsync({FieldKitBarlow:require('../public/fonts/barlow-condensed-black.ttf')}));
     const reduced=await stage('Read accessibility settings',()=>AccessibilityInfo.isReduceMotionEnabled());
     let saved=await stage('Open published game world',loadPublishedGameWorld);
     if(!live)return;
     onBootProgress(.2);setStatus('Preparing game…');
     renderer=await stage('Open renderer',()=>createNativeRenderer(playView.current,gamePerformance,preparation));if(!live){renderer.dispose();return}
     // Complete placed animations, chopping, stumps and movement before Play.
     // Detailed terrain uses bounded native lookahead and a startup buffer.
     const warmWorldArtwork=()=>renderer!.warmImages({...EDITOR_IMAGE_SOURCES,...playerMovementImagesForRole(role),...Object.assign({},...(coop?.players||[]).filter(peer=>peer.id!==coop?.id).map(peer=>playerMovementImagesForRole(peer.role))),...editorTerrainDetail(saved.layout.terrainImage),...requiredImages(saved.layout.items.map(p=>p.assetId),saved.layout.terrainImage)});
     try{await stage('Warm artwork',warmWorldArtwork)}
     catch(error){
      if(saved.source==='Game world')throw error;
      // A published layout must not make the entire app unplayable if one
      // remote image is missing. Fall back to the bundled, verified release.
      console.warn('Published world artwork unavailable; loading bundled world',error);
      saved=loadGameWorld();
      await stage('Warm bundled artwork',warmWorldArtwork);
     }
     if(!live){renderer?.dispose();return}
     onBootProgress(.65);
     const resources=await stage('Open scenes',()=>new SceneResourceCache(SCENES,renderer!.warmImages,renderer!.releaseImages)),outdoor=new OutdoorTerrainStream(renderer.warmImages,renderer.releaseImages,setStatus);
     if(!live){resources.dispose();outdoor.dispose();renderer?.dispose();return}
     local={renderer,resources,outdoor,saved,reduced,travel:undefined as unknown as SceneTravel};runtime.current=local;await stage('Open Survival',()=>restoreSurvival(local!));
     if(!live){stop();return}
     onBootProgress(.82);
     const w=world.current!,size=dimensions.current,c=editorCamera(size.width,size.height,w,playView.current,1);
     await stage('Settle terrain',async()=>{outdoor.update({x:c.x,y:c.y,width:size.width/c.scale,height:size.height/c.scale},w.player,!w.scene&&usesPaintedHomeTerrain(w.layout?.terrainImage));await outdoor.settled();if(outdoor.error)throw Error('The path ahead could not load.');w.outdoorReady=outdoor.ready});
     if(!live){stop();return}
     onBootProgress(.92);
     await stage('Prepare nearby detail',()=>renderer!.prepareTerrain(w,size.width,size.height));
     if(!live){stop();return}
     // Present a complete first frame before removing the loading screen.
     picture.value=await stage('Draw game',()=>renderer!.draw(w,size.width,size.height,local!.travel.opacity,coop?.remotePoses()));
     renderer!.setFrameManaged(true);
     setStatus('');change(!appActive||saveBlocked.current||w.phase==='over'?'paused':'playing');
     // A failed or interrupted boot never overwrites the previous checkpoint.
     saveReady.current=true;
     if(!coop&&!saveBlocked.current){
      if(bootChoice.current!=='continue')void saveRun(bootChoice.current==='replace');
      bootChoice.current='continue';
     }
     onBootProgress(1);
     if(appActive)raf=requestAnimationFrame(frame);
   }catch(e){stop();throw e}
  })().catch(e=>{if(!live)return;console.error('Unable to open game',e);setError(e instanceof Error?e.message:String(e));change('error');onBootError(e instanceof Error?e.message:String(e))});
  const subscription=AppState.addEventListener('change',state=>{appActive=state==='active';coop?.setForeground(appActive);last=0;acc=0;if(!appActive){patchAudio.stop();pause();gamePerformance.setActivity('background',performance.now());cancelAnimationFrame(raf);raf=0}else if(local&&!raf){gamePerformance.setActivity('paused',performance.now());raf=requestAnimationFrame(frame)}});
  const memoryWarning=AppState.addEventListener('memoryWarning',()=>{gamePerformance.trace(performance.now(),'native-memory-warning',0,{atlasZoom:continuousZoom.current,mapVisible:mapVisible.current});});
  const accessibility=AccessibilityInfo.addEventListener('reduceMotionChanged',reduced=>{if(local)local.reduced=reduced;if(world.current?.weather)world.current.weather.reducedMotion=reduced});
  const timer=coop?undefined:setInterval(()=>{if(modeRef.current==='playing')saveRunRef.current()},15000);
  return()=>{live=false;saveReady.current=false;clearInterval(timer);cancelAnimationFrame(raf);subscription.remove();memoryWarning.remove();accessibility.remove();picture.value=empty;stop()};
 },[boot]);
 const active=mode==='playing',w=world.current;
 const act=(fn:(world:World)=>unknown)=>{if(!enabled.current||runtime.current?.travel.busy||!world.current)return;fn(world.current);refresh(n=>n+1)};
 const wide=width>600;
 const disclosure = (id:'settings'|'tools', label:string) => {
  const expanded = pauseSection === id;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{expanded}}
   onPress={()=>setPauseSection(expanded?null:id)} style={s.pauseDisclosure}>
   <Text style={s.buttonText}>{label}</Text><Text accessible={false} style={s.disclosureMark}>{expanded?'−':'+'}</Text>
  </Pressable>;
 };
 const button=(label:string,onPress:()=>void,disabled=false,style?:StyleProp<ViewStyle>,primary=false)=><Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[s.button,primary&&s.primaryButton,disabled&&s.disabled,style]}><Text style={[s.buttonText,primary&&s.primaryText]}>{label}</Text></Pressable>;
 return <GestureDetector gesture={pinch.gesture}><View style={s.root} collapsable={false}><StatusBar hidden/>{gameCanvas.reduced
   ?<View pointerEvents="none" collapsable={false} style={gameCanvas.frame}><Canvas pointerEvents="none" style={StyleSheet.absoluteFill}><Group transform={gameCanvas.picture}><Picture picture={picture}/></Group></Canvas></View>
   :<Canvas pointerEvents="none" style={StyleSheet.absoluteFill}><Picture picture={picture}/></Canvas>}
  <NativeUiFrameProbe recorder={gamePerformance} active={active}/>
  <NativeDeviceContextProbe recorder={gamePerformance} active={active}/>
  <NativePinchSurface registration={pinch.registration}><View collapsable={false} style={StyleSheet.absoluteFill} onTouchStart={pinch.start}/></NativePinchSurface>
  {w&&(active||mode==='bag')&&<Profiler id="native-hud" onRender={profileRender}><NativeFieldKitHUD nativePinch={pinch.registration} world={world} controller={fieldKit} input={input} mapOpen={mapOpen} enabled={active&&!mapOpen&&!runtime.current?.travel.busy} width={width} height={height} safe={safe} sprinting={sprinting} bagOpen={mode==='bag'}
   onPause={pause} onCheckpoint={()=>saveRunRef.current()} onBag={open=>{clear();change(open?'bag':'playing')}}
   onMap={openMap} onMovementTouchStart={pinch.start} isPinching={()=>mapVisible.current||pinch.blocksMovement()}
   onLock={()=>{void Haptics.selectionAsync().catch(()=>{})}}
   onHeld={held=>{swing.current=held;if(held)void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(()=>{})}}
   onSprint={()=>{if(enabled.current){sprint.current=!sprint.current;setSprinting(sprint.current)}}}
   onDodge={()=>act(v=>dodgePlayer(v,input.current))}
   onTool={()=>{if(world.current&&(modeRef.current==='playing'||modeRef.current==='bag')&&!runtime.current?.travel.busy)toggleAxe(world.current)}}/></Profiler>}
  {w&&active&&!mapOpen&&!!(status||saveNotice)&&<Pressable style={[s.notice,{top:safe.top+110}]} onPress={()=>{if(status){runtime.current?.outdoor.retry();runtime.current?.travel.retry()}else saveRun()}}><Text style={s.small}>{status||saveNotice}</Text></Pressable>}
  {w&&active&&<Profiler id="native-map" onRender={profileRender}><NativePlayerMap nativePinch={pinch.registration} presentation={pinch.amount} pinchGesture={pinch.gesture} pinching={pinch.uiPinching} preparation={preparation} diagnostics={gamePerformance} onReady={onMapReady} active={mapOpen} fullZoom={fullZoom} world={world} width={width} height={height} safe={safe} camera={atlasCamera} zoom={atlasZoom} pump={mapPump} onTouchStart={pinch.start} onClose={closeMap}/></Profiler>}
  {coop&&w&&active&&<View pointerEvents="none" style={{position:'absolute',right:safe.right+12,bottom:safe.bottom+12,backgroundColor:'#071d1ddc',borderRadius:7,paddingHorizontal:9,paddingVertical:5}}><Text style={{color:'#ffe1a5',fontSize:11}}>CO-OP · {coopInfo}</Text></View>}
  {w&&active&&<NativePerformanceOverlay recorder={gamePerformance} top={mapOpen?safe.top+8:safe.top+116} left={mapOpen?safe.left+8:safe.left+16}/>}
   {!active&&mode!=='bag'&&mode!=='map'&&<View style={[s.overlay,{paddingTop:safe.top+20,paddingBottom:safe.bottom+20,paddingLeft:safe.left+20,paddingRight:safe.right+20}]}>{mode==='paused'&&performanceOpen?<NativePerformancePanel recorder={gamePerformance} onStart={startRecording} onBack={()=>setPerformanceOpen(false)} defeated={w?.phase==='over'||saveBlocked.current} wide={wide}/>:mode==='paused'&&spawnOpen&&w&&w.phase!=='over'&&!coop?<ScrollView style={[s.dialog,wide&&s.dialogWide]} contentContainerStyle={s.dialogContent}><NativeSpawnPanel robotsOnly activeEnemies={w.enemies.filter(e=>e.hp>0).length} onSpawn={spawnRobots} onClear={()=>{if(world.current){clearPlaySpawns(world.current);refresh(n=>n+1)}}} onHeal={()=>{if(world.current){restoreCombatHealth(world.current);refresh(n=>n+1)}}} onBack={()=>setSpawnOpen(false)}/></ScrollView>:<ScrollView style={[s.dialog,wide&&s.dialogWide]} contentContainerStyle={s.dialogContent}>
    <Text style={s.title}>{mode==='paused'&&characterOpen?'Change character':mode==='paused'?(w?.phase==='over'?'Run ended':'Game paused'):mode==='error'?'Unable to open game':'Humans Remain'}</Text>
    {(characterOpen||mode==='loading'||mode==='error'||w?.phase==='over')&&<Text style={s.description}>{mode==='paused'&&characterOpen?'Switch characters without resetting your position, gear, or run.':mode==='loading'?status:mode==='error'?error:w?.phase==='over'?(w.cause||'Your health reached zero.'):''}</Text>}
    {mode==='paused'&&!characterOpen&&!!saveNotice&&<Text style={s.description}>{saveNotice}</Text>}
    {mode==='paused'&&characterOpen?<View style={s.menu}>
     <View style={s.characterGrid}>{SURVIVOR_ROLES.map(choice=><Pressable accessibilityRole="button" accessibilityState={{selected:activeRole===choice.id,disabled:characterLoading}} key={choice.id} disabled={characterLoading} onPress={()=>void changeCharacter(choice.id)} style={[s.characterChoice,activeRole===choice.id&&s.characterSelected]}>
      <Text style={s.characterGlyph}>{choice.glyph}</Text><View style={{flex:1}}><Text style={s.buttonText}>{choice.label}{activeRole===choice.id?'  ✓':''}</Text><Text style={s.small}>{choice.subtitle}</Text></View>
     </Pressable>)}</View>
     {characterLoading&&<Text style={s.description}>Loading character artwork…</Text>}
     {!!characterError&&<Text accessibilityRole="alert" style={s.description}>{characterError}</Text>}
     <Text style={s.description}>Medic uses Survivor artwork.</Text>
     {button('Back to settings',()=>setCharacterOpen(false),characterLoading)}
    </View>:mode==='paused'&&<View style={[s.menu,wide&&s.menuWide]}>
     {w?.phase!=='over'&&!saveBlocked.current&&button('Resume',()=>{clear();change('playing');saveRun()},false,s.sectionWidth,true)}
     {w?.phase!=='over'&&!saveBlocked.current&&disclosure('settings','Game settings')}
     {pauseSection==='settings'&&<>
     {!coop&&w?.phase!=='over'&&button('Change character · '+(SURVIVOR_ROLES.find(option=>option.id===activeRole)?.label??'Survivor'),()=>{setCharacterError('');setCharacterOpen(true)},false,wide&&s.menuItem)}
     {w?.phase!=='over'&&<Pressable accessibilityRole="switch" accessibilityLabel="Full Zoom" accessibilityState={{checked:fullZoom}} onPress={toggleFullZoom} style={[s.button,wide&&s.menuItem]}><Text style={s.buttonText}>Full Zoom · {fullZoom?'ON':'OFF'}</Text></Pressable>}
      {fullZoom&&w?.phase!=='over'&&<Text style={s.description}>Pinch out further without opening the map. The map button still works.</Text>}
      <Pressable accessibilityRole="switch" accessibilityLabel="Patch &amp; yard sounds" accessibilityState={{checked:patchSound}} onPress={togglePatchSound} style={[s.button,wide&&s.menuItem]}><Text style={s.buttonText}>Patch &amp; yard sounds · {patchSound?'ON':'OFF'}</Text></Pressable>
     {w?.fishing?.claimed&&w.phase!=='over'&&<>
      <Text style={s.section}>FISHING</Text>
      {([{key:'sound',label:'Fishing sounds'},{key:'haptics',label:'Fishing vibration'}] as const).map(option=><Pressable key={option.key} accessibilityRole="switch" accessibilityLabel={option.label} accessibilityState={{checked:fishingFeedbackSettings[option.key]}} onPress={()=>toggleFishingFeedback(option.key)} style={[s.button,wide&&s.menuItem]}><Text style={s.buttonText}>{option.label} · {fishingFeedbackSettings[option.key]?'ON':'OFF'}</Text></Pressable>)}
      {([{key:'autoHook',label:'Auto hook',detail:'Hook bites for me'},{key:'toggleReel',label:'Tap to reel',detail:'Tap again to ease off'}] as const).map(option=><Pressable key={option.key} accessibilityRole="switch" accessibilityLabel={option.label} accessibilityHint={option.detail} accessibilityState={{checked:!!w.fishing?.[option.key],disabled:saveBlocked.current}} disabled={saveBlocked.current} onPress={()=>toggleFishingAssist(option.key)} style={[s.button,wide&&s.menuItem,saveBlocked.current&&s.disabled]}><Text style={s.buttonText}>{option.label} · {w.fishing?.[option.key]?'ON':'OFF'}</Text><Text style={s.small}>{option.detail}</Text></Pressable>)}
     </>}
     </>}
     {!saveBlocked.current&&disclosure('tools','Dev tools')}
     {pauseSection==='tools'&&<>
      {!coop&&w&&w.phase!=='over'&&button('Spawn robots',()=>setSpawnOpen(true),false,wide&&s.menuItem)}
      {!coop&&w?.phase!=='over'&&button('Creative Mode · '+(creativeMode?'ON':'OFF'),toggleCreative,false,wide&&s.menuItem)}
      {!coop&&creativeMode&&<Text style={s.description}>Unlimited building supplies · Instant repairs and upgrades. Off restores original quantities.</Text>}
      {!coop&&w&&w.phase!=='over'&&<>
       <Text style={s.description}>Testing options stay active for this play session, including new runs. They reset when you return to the starting screen.</Text>
       {PLAY_TEST_OPTIONS.map(option=><Pressable key={option.key} accessibilityRole="switch" accessibilityLabel={option.label} accessibilityHint={option.description} accessibilityState={{checked:readPlayTestTools(w)[option.key]}} onPress={()=>togglePlayTestTool(option.key)} style={[s.button,wide&&s.menuItem]}><Text style={s.buttonText}>{option.label} · {readPlayTestTools(w)[option.key]?'ON':'OFF'}</Text><Text style={s.small}>{option.description}</Text></Pressable>)}
      </>}
     <NativePerformanceMenuOptions recorder={gamePerformance} onOpen={()=>setPerformanceOpen(true)} style={wide&&s.menuItem}/>
     </>}
     {button('New Survival run',newRun,false,wide&&s.menuItem,w?.phase==='over')}
     {button('Starting screen',()=>void leaveGame(),false,wide&&s.menuItem)}
    </View>}
    {mode==='error'&&<>{button('Retry',()=>setBoot(n=>n+1))}{button('Starting screen',onHome)}</>}
   </ScrollView>}</View>}
 </View></GestureDetector>;
}
const s=StyleSheet.create({
 pauseDisclosure:{width:'100%',minHeight:46,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:14,backgroundColor:stationPalette.surface,borderWidth:1,borderColor:stationPalette.line,borderRadius:7},
 disclosureMark:{color:stationPalette.brass,fontSize:20},sectionWidth:{width:'100%'},
 primaryButton:{backgroundColor:stationPalette.brass,borderColor:stationPalette.brass},primaryText:{color:stationPalette.ink},
 root:{flex:1,backgroundColor:'#100e0c'},hud:{position:'absolute',flexDirection:'row',alignItems:'center',gap:8},stats:{flex:1,backgroundColor:'#102d30e8',borderRadius:10,padding:9},text:{color:'#ffe9c1',fontSize:15,fontWeight:'800'},small:{color:'#e8d9b8',fontSize:12,lineHeight:17},controls:{position:'absolute',flexDirection:'row',alignItems:'flex-end',justifyContent:'space-between'},leftControls:{gap:8,alignItems:'center'},joystick:{width:108,height:108,borderRadius:60,borderWidth:2,borderColor:'#d8c69988',backgroundColor:'#102d3066',alignItems:'center',justifyContent:'center'},thumb:{width:46,height:46,borderRadius:24,backgroundColor:'#e7d6a9aa',borderWidth:2,borderColor:'#f5e3bd'},actions:{alignItems:'flex-end',gap:8,maxWidth:240},row:{flexDirection:'row',gap:8},button:{minHeight:44,paddingHorizontal:13,paddingVertical:10,borderRadius:10,borderWidth:1,borderColor:stationPalette.line,backgroundColor:stationPalette.surface,justifyContent:'center',alignItems:'center'},buttonText:{fontSize:14,fontWeight:'800',color:stationPalette.text},disabled:{opacity:.4},attack:{width:104,height:76,borderRadius:30,borderWidth:2,borderColor:'#e9bc77',backgroundColor:'#9c5428e8',alignItems:'center',justifyContent:'center'},notice:{position:'absolute',alignSelf:'center',top:'28%',maxWidth:'86%',backgroundColor:'#102d30ed',borderRadius:9,padding:10},overlay:{position:'absolute',top:0,bottom:0,left:0,right:0,justifyContent:'center',alignItems:'center',padding:24,backgroundColor:'#100e0cbb'},dialog:{width:'100%',maxWidth:420,maxHeight:'100%',flexGrow:0,borderRadius:16,borderWidth:1,borderColor:stationPalette.line,borderTopColor:stationPalette.brass,backgroundColor:stationPalette.panel},dialogWide:{maxWidth:720},dialogContent:{padding:24,gap:12},menu:{gap:12},menuWide:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:12},menuItem:{width:'48.5%'},characterGrid:{flexDirection:'row',flexWrap:'wrap',gap:10,justifyContent:'space-between'},characterChoice:{width:'48%',minHeight:70,flexDirection:'row',alignItems:'center',gap:8,padding:10,borderRadius:10,borderWidth:1,borderColor:stationPalette.line,backgroundColor:stationPalette.surface},characterSelected:{borderColor:stationPalette.brass,backgroundColor:stationPalette.surface},characterGlyph:{fontSize:24,color:'#f5c77e'},section:{width:'100%',fontSize:11,letterSpacing:2,color:'#b5bd9f',textAlign:'center',marginTop:4},title:{fontSize:30,fontWeight:'900',color:stationPalette.text},description:{fontSize:15,lineHeight:22,color:stationPalette.muted}});
