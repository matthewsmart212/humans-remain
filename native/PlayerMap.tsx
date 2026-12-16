import {NATIVE_MAP_PORTRAITS} from './field-portraits';
import {campRaidNotice} from '../src/camp-hud';
import React,{memo,useCallback,useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
import {AccessibilityInfo,Animated,BackHandler,Easing,Image,PixelRatio,Platform,Pressable,StyleSheet,Text,View,type GestureResponderEvent} from 'react-native';
import AnimatedUI,{useAnimatedReaction,useAnimatedStyle,useDerivedValue,useSharedValue,type SharedValue} from 'react-native-reanimated';
import {GestureDetector,GestureStateManager,useManualGesture,type ManualGesture} from 'react-native-gesture-handler';
import {scheduleOnRN,scheduleOnUI} from 'react-native-worklets';
import {nativeAtlasOpacity,nativeMapCameraView,nativeMapCoverageKey,nativeMapFollowAllowed,nativeMapPan,type NativeMapCamera} from './map-presentation';
import {NativeMapAccessiblePlayer,NativeMapCampPicture,NativeMapFireGlow,NativeMapLabel,NativeMapLandmark,NativeMapPoint,NativeMapWaypointLabel} from './MapPresentation';
import type {NativePinchRegistration} from './use-native-play-zoom';
import type {NativeFrameWorkScheduler} from './frame-work-scheduler';
import {Canvas,Circle,Group,Image as SkiaImage,LinearGradient,RadialGradient,Path,Picture,Rect,Skia,useImage,type SkImage} from '@shopify/react-native-skia';
import {WIND_MARKS,PLAYER_MAP_MAX_ZOOM,PLAYER_MAP_TERRAIN_URL,playerMapFeatures,playerMapHeading,playerMapScene,playerMapView,projectMapPoint,unprojectMapPoint,type PlayerMapFeatures,type PlayerMapImage,type PlayerMapLandmark,type PlayerMapView} from '../src/player-map';
import type {Direction,Vec,World} from '../src/survival-engine';
import type {GamePerformanceRecorder} from '../src/performance-recording';
import type {WorldBounds} from '../src/world-bounds';
import type {continuousMapCamera} from '../src/continuous-zoom';
import {MIN_PLAY_ZOOM} from '../src/play-zoom';
import {stationPalette} from '../src/station-palette';
import {BUNDLED_ART} from './bundled-art';
import {WORLD_URL} from './config';
import {createMapTiles,type MapTiles} from './map-tiles';
import type {ZoomStore} from './play-zoom';
import {PLAYER_MAP_MARKER,mapArtDisplayFactor} from '../src/player-map-art';
import {playerMapLabels} from '../src/player-map-labels';
import {PLAYER_MAP_NIGHT,playerMapNightAmount,playerMapInk} from '../src/player-map-lighting';
import {patchMapLead,samePatchMapLead} from '../src/patch-map';
import {PatchFieldJournal} from './PatchFieldJournal';
import {WindStory} from '../src/WindStory';
import {storyTitle} from '../src/wind-story-data';
import {patchJournalStage,patchLeadTitle} from '../src/patch-journal';
import {clearWaypoint,currentWaypoint,placeWaypoint,WaypointTap,WAYPOINT_PIN} from '../src/waypoint';

const headingNames:Record<Direction,string>={up:'north','up-right':'north-east',right:'east','down-right':'south-east',down:'south','down-left':'south-west',left:'west','up-left':'north-west'};
const atlasFont='FieldKitBarlow';
const compassRose='M0 -24L4 -4L24 0L4 4L0 24L-4 4L-24 0L-4 -4Z';
const landmarkSymbols:Record<PlayerMapLandmark['kind'],string>={
 ...WIND_MARKS,
 camp:'M-11 9L0 -10L11 9ZM-3 9L0 1L3 9M0 -10V-15L7 -12L0 -10',
 depot:'M-10 -8H10V8H-10ZM-10 -3H10M-10 3H10M-4 -8V-3M4 -8V-3M0 -3V3M-4 3V8M4 3V8',
 mine:'M-9 9L3 -3M-5 -10Q4 -10 10 5Q3 -3 -5 -10Z',
 vehicle:'M-11 5V-7H4L10 0V5H7M-6 5H3M4 -7V0H10M-10 7A3 3 0 1 0 -4 7A3 3 0 1 0 -10 7M2 7A3 3 0 1 0 8 7A3 3 0 1 0 2 7',
 fishing:'M-7 0Q0 -10 10 0Q0 10 -7 0ZM-7 0L-12 -6V6ZM4 -1V1',
 bunker:'M-12 9H12M-10 9V0Q-10 -9 0 -9Q10 -9 10 0V9M-4 9V0Q-4 -4 0 -4Q4 -4 4 0V9M-8 -3H-5M5 -3H8',
 headquarters:'M-12 -1L0 -11L12 -1M-9 -3V10H9V-3M-3 10V2H3V10M-7 1H-5M5 1H7',
 storage:'M-10 -4Q0 -11 10 -4V9H-10ZM-10 0H10M-2 -1H2V4H-2Z',
 well:'M-10 -4L0 -12L10 -4M-7 -4V6M7 -4V6M-9 6H9V10H-9ZM0 -4V4',
 building:'M-10 10V-7H-5V-11H-1V-7H3V-11H7V-7H10V10ZM-3 10V3H3V10',
};
type Camera={zoom:number;focus:Vec};
type Props={world:React.RefObject<World|null>;width:number;height:number;safe:{top:number;right:number;bottom:number;left:number};onClose:()=>void;diagnostics?:GamePerformanceRecorder;onReady?:(ready:boolean)=>void;active?:boolean;fullZoom?:boolean;
 /** Blends the gameplay camera into the atlas at a pinch amount. The amount
  * is read from `zoom` here, so a pinch re-renders the map alone. */
 camera?:(amount:number)=>ReturnType<typeof continuousMapCamera>|null;zoom?:ZoomStore;
 /** Called after each game frame with its start time to render tiles in the time left. */
 pump?:React.MutableRefObject<((frameStart:number)=>void)|undefined>;
 onTouchStart?:(event:GestureResponderEvent)=>void;presentation?:SharedValue<number>;pinching?:SharedValue<boolean>;pinchGesture?:ManualGesture;preparation?:NativeFrameWorkScheduler;nativePinch?:NativePinchRegistration};
/** Tile cache bounds while the atlas is open, and while it waits closed at its entry view. */
const OPEN_TILES=48,CLOSED_TILES=32;
const unsubscribed=()=>()=>{};
const clampZoom=(zoom:number)=>Math.max(1,Math.min(PLAYER_MAP_MAX_ZOOM,zoom));
const sampleWorld=(w:World)=>({world:w,layout:w.layout,scene:w.scene,x:w.player.x,y:w.player.y,direction:w.player.direction,waypoint:w.waypoint,lead:patchMapLead(w),raid:campRaidNotice(w),night:playerMapNightAmount(w),fireLit:w.camp.hearth.fuel>0});
function outdoorFollowZoom(bounds:WorldBounds,width:number,height:number){
 if(width<=0||height<=0)return 2.5;
 const fitScale=playerMapView(bounds,width,height,1).scale;
 const coverZoom=Math.max(width/bounds.width,height/bounds.height)/fitScale;
 return clampZoom(Math.max(2.5,coverZoom));
}

// Mounted during normal play so decoding does not begin at the pinch threshold.
// Keeping loaders outside the Canvas also retains images when its drawing is hidden.
function MapTextureLoader({textureKey,source,onImage,diagnostics}:{textureKey:string;source:number|string;onImage:(key:string,image:SkImage|null)=>void;diagnostics?:GamePerformanceRecorder}){
 const started=useRef(performance.now()),session=useRef(diagnostics?.session);
 const failed=useCallback(()=>{onImage(textureKey,null);diagnostics?.trace(started.current,'native-map-texture',performance.now()-started.current,{key:textureKey,ready:false},session.current)},[textureKey,onImage,diagnostics]);
 const decoded=useImage(source,failed);
 useEffect(()=>{if(decoded){onImage(textureKey,decoded);diagnostics?.trace(started.current,'native-map-texture',performance.now()-started.current,{key:textureKey,ready:true,width:decoded.width(),height:decoded.height()},session.current)}},[decoded,textureKey,onImage,diagnostics]);
 return null;
}
function measureMapBuild<T>(diagnostics:GamePerformanceRecorder|undefined,stage:string,build:()=>T):T{
 const start=diagnostics?.recording?performance.now():undefined;
 try{return build()}finally{if(start!==undefined)diagnostics!.trace(start,stage,performance.now()-start)}
}

// A finished tile only changes this Skia layer. Landmark labels and controls
// can remain mounted without reconciling on every prefetch completion.
const MapTileLayer=memo(function MapTileLayer({tiles}:{tiles:MapTiles}){
 useSyncExternalStore(tiles.subscribe,tiles.getRevision);
 const picture=tiles.presentationPicture();
 return picture?<Picture picture={picture}/>:null;
});

// One decoded atlas and one retained display list for every camp illustration.
function MapIllustrations({features,bounds,view,image}:{features:PlayerMapFeatures;bounds:WorldBounds;view:SharedValue<PlayerMapView>;image:SkImage|null|undefined}){
 const picture=useMemo(()=>{
  if(!image)return null;
  const recorder=Skia.PictureRecorder(),canvas=recorder.beginRecording(Skia.XYWHRect(bounds.left,bounds.top,bounds.width,bounds.height)),paint=Skia.Paint();
  paint.setAntiAlias(true);
  try{
   for(const item of features.illustrations.filter(a=>a.kind!=='camp')){
    const source=item.source;
    canvas.save();canvas.translate(item.x,item.y);canvas.rotate(item.rotation*180/Math.PI,0,0);canvas.scale(item.flipX?-1:1,item.flipY?-1:1);
    canvas.drawImageRect(image,Skia.XYWHRect(source.x,source.y,source.width,source.height),Skia.XYWHRect(-item.width/2,-item.height/2,item.width,item.height),paint,false);canvas.restore();
   }
   return recorder.finishRecordingAsPicture();
  }finally{paint.dispose();recorder.dispose()}
 },[image,features,bounds]);
 useEffect(()=>()=>picture?.dispose(),[picture]);
 const campPictures=useMemo(()=>image?features.illustrations.filter(a=>a.kind==='camp').map(item=>{
  const recorder=Skia.PictureRecorder(),canvas=recorder.beginRecording(Skia.XYWHRect(-item.width/2,-item.height/2,item.width,item.height)),paint=Skia.Paint();paint.setAntiAlias(true);
  try{const source=item.source;canvas.drawImageRect(image,Skia.XYWHRect(source.x,source.y,source.width,source.height),Skia.XYWHRect(-item.width/2,-item.height/2,item.width,item.height),paint,false);return{item,picture:recorder.finishRecordingAsPicture()}}finally{paint.dispose();recorder.dispose()}
 }):[],[image,features]);
 useEffect(()=>()=>{for(const camp of campPictures)camp.picture.dispose()},[campPictures]);
 return <>{picture&&<Picture picture={picture}/>}{campPictures.map(({item,picture})=><NativeMapCampPicture key={item.id} item={item} picture={picture} view={view}/>)}</>;
}

function LandmarkSymbol({kind}:{kind:PlayerMapLandmark['kind']}){return <Group><Path path={landmarkSymbols[kind]} color="#11150fe0" style="stroke" strokeWidth={4} strokeCap="round" strokeJoin="round"/><Path path={landmarkSymbols[kind]} color="#eee4c9" style="stroke" strokeWidth={1.3} strokeCap="round" strokeJoin="round"/></Group>}
function CompassRose({right=false}:{right?:boolean}){return <View pointerEvents="none" style={[s.compass,right?{right:14}:{left:14}]}><Text style={s.compassText}>N</Text><Canvas style={{width:66,height:66}}><Group transform={[{translateX:33},{translateY:33}]}><Circle r={19} color="#b4a57988" style="stroke" strokeWidth={.6}/><Path path="M-16 -16L-4 -2L-2 -4ZM16 -16L4 -2L2 -4ZM16 16L2 4L4 2ZM-16 16L-2 4L-4 2Z" color="#9c936b"/><Path path={compassRose} color="#10150fd9" style="stroke" strokeWidth={3}/><Path path={compassRose} color="#b6a675"/><Path path="M0 -24L0 0L4 -4ZM24 0L0 0L4 4ZM0 24L0 0L-4 4ZM-24 0L0 0L-4 -4Z" color="#eee4c9"/><Circle r={2} color="#e7d6a4"/></Group></Canvas><Text style={s.compassWest}>W</Text><Text style={s.compassEast}>E</Text><Text style={s.compassSouth}>S</Text></View>}
function ControlSymbol({kind}:{kind:'location'|'fit'}){return <Canvas pointerEvents="none" style={{width:17,height:17}}><Group transform={[{translateX:8.5},{translateY:8.5}]}>{kind==='location'?<><Circle r={5} color="#b9a778" style="stroke" strokeWidth={.8}/><Path path="M0 -8V-4M8 0H4M0 8V4M-8 0H-4M0 -3L2 3L0 2L-2 3Z" color="#e9dfc6" style="stroke" strokeWidth={1}/></>:<Path path="M-2 -6H-6V-2M2 -6H6V-2M6 2V6H2M-2 6H-6V2" color="#d3c5a1" style="stroke" strokeWidth={1.2}/>}</Group></Canvas>}

function touchState(event:GestureResponderEvent){
 const touches=event.nativeEvent.touches;
 if(!touches.length)return null;
 const a=touches[0],b=touches[1];
 return{count:b?2:1,x:b?(a.pageX+b.pageX)/2:a.pageX,y:b?(a.pageY+b.pageY)/2:a.pageY,distance:b?Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY):0};
}

function MapAction({kind,label,top,right,selected=false,onPress}:{kind:'place'|'clear';label:string;top:number;right:number;selected?:boolean;onPress:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected}} onPress={onPress} style={[s.close,{position:'absolute',top,right},selected&&{borderColor:stationPalette.brass,backgroundColor:stationPalette.brass}]}><Canvas pointerEvents="none" style={{width:44,height:44}}><Group transform={[{translateX:22},{translateY:22},{scale:.72}]}>{kind==='place'?<><Path path={WAYPOINT_PIN} color={selected?stationPalette.ink:stationPalette.text} style="stroke" strokeWidth={2.5}/><Path path="M4 -18H16M10 -24V-12" color={selected?stationPalette.ink:stationPalette.text} style="stroke" strokeWidth={2.5} strokeCap="round"/></>:<Path path="M-10 -10H10M-6 -10V-15H6V-10M-8 -10L-6 14H6L8 -10M-2 -4V8M3 -4V8" color={selected?stationPalette.ink:stationPalette.text} style="stroke" strokeWidth={2.5} strokeCap="round" strokeJoin="round"/>}</Group></Canvas></Pressable>;
}

function NativePlayerMap({world,width,height,safe,onClose,active=true,fullZoom=false,camera:continuousCamera,zoom,pump,onTouchStart,diagnostics,onReady,presentation,pinchGesture,pinching,preparation,nativePinch}:Props){
 // Camera presentation stays on the UI runtime; RN only receives changed tile
 // coverage, scene samples and settled actions, never one React update per pixel.
 const fallbackAmount=useSharedValue(zoom?.get()??1),amount=presentation??fallbackAmount;
 useEffect(()=>{if(!presentation)return zoom?.subscribe(()=>{fallbackAmount.value=zoom.get()})},[zoom,fallbackAmount,presentation]);
 const continuous=continuousCamera?.(Math.min(MIN_PLAY_ZOOM,zoom?.get()??1))??undefined;
 const portrait=useImage(NATIVE_MAP_PORTRAITS[world.current?.survivorRole??'survivor']);
 const [sample,setSample]=useState(()=>sampleWorld(world.current!));
 const [reading,setReading]=useState(false);
 const hasBook=active&&!sample.scene&&!!sample.world.progression?.windPass;
 const bookOpen=hasBook&&reading;
 useEffect(()=>{if(!hasBook)setReading(false)},[hasBook]);
 const [placingWaypoint,setPlacingWaypoint]=useState(false),waypointTap=useRef(new WaypointTap());
 useEffect(()=>{setPlacingWaypoint(false);waypointTap.current.cancel()},[sample.world,sample.scene]);
 const scene=useMemo(()=>playerMapScene(sample.world),[sample.world,sample.layout,sample.scene]);
 // The mirrored extension and the original atlas share one decoded texture.
 const sources=useMemo(()=>Array.from(new Set(scene.images.map(image=>image.url))),[scene]);
 const footprint=useMemo(()=>scene.footprint.map(points=>'M'+points.map(p=>p.x+' '+p.y).join('L')+'Z').join(''),[scene]);
 const features=useMemo(()=>measureMapBuild(diagnostics,'native-map-features',()=>playerMapFeatures(sample.layout,sample.scene)),[sample.layout,sample.scene]);
 const tiles=useMemo(()=>createMapTiles(Skia,features.paths,scene.bounds,diagnostics),[features,scene.bounds,diagnostics]);
 useEffect(()=>()=>tiles.dispose(),[tiles]);
 const initialZoom=sample.scene?1:2.5;
 const [localCamera,setCamera]=useState<Camera>(()=>({zoom:initialZoom,focus:continuous?.focus??{x:sample.x,y:sample.y}}));
 const camera=continuous?{zoom:continuous.zoom,focus:localCamera.focus}:localCamera;
 const cameraRef=useRef(camera);cameraRef.current=camera;
 const [size,setSize]=useState({width:Math.max(1,width),height:Math.max(1,height)});
 const outdoorMinimumZoom=outdoorFollowZoom(scene.bounds,size.width,size.height);
 const uiFocus=useSharedValue(camera.focus),uiFollowing=useSharedValue(true),cameraEpoch=useRef(0),uiEpoch=useSharedValue(0);
 const cameraConfig:NativeMapCamera={bounds:scene.bounds,width:size.width,height:size.height,entry:continuous?.entry??12,continuous:!!continuous,zoom:camera.zoom,baseFocus:continuous?.focus??camera.focus,focus:camera.focus};
 const uiCamera=useSharedValue(cameraConfig),uiScene=useSharedValue(scene.id);
 useEffect(()=>{uiCamera.value=cameraConfig;uiScene.value=scene.id},[scene.id,scene.bounds,size.width,size.height,continuous?.entry,continuous?.focus.x,continuous?.focus.y,!!continuous,camera.zoom]);
 const visibleAmount=useDerivedValue(()=>Math.min(MIN_PLAY_ZOOM,amount.value));
 // Keep the latest focus for the first visible pinch frame. Moving around
 // with a transparent map need not reproject every label or repaint its canvas.
 const initialView=playerMapView(scene.bounds,size.width,size.height,camera.zoom,camera.focus,Math.max(12,continuous?.entry??12));
 const presentationView=useSharedValue(initialView);
 useAnimatedReaction(()=>{
  if(uiCamera.value.continuous&&(visibleAmount.value>=MIN_PLAY_ZOOM||fullZoom&&!active))return null;
  return nativeMapCameraView(uiCamera.value,visibleAmount.value,uiFocus.value);
 },next=>{if(next)presentationView.value=next},[fullZoom,active]);
 const cameraTransform=useDerivedValue(()=>{const v=presentationView.value;return[{translateX:-v.x*v.scale},{translateY:-v.y*v.scale},{scale:v.scale}]});
 const mapOpacity=useAnimatedStyle(()=>({opacity:uiCamera.value.continuous?(fullZoom&&!active?0:nativeAtlasOpacity(visibleAmount.value)):1}));
 const current=useRef({scene,size,view:initialView,tiles,active});
 current.current.scene=scene;current.current.size=size;current.current.tiles=tiles;current.current.active=active;
 const coveragePending=useSharedValue(false),coverageSent=useSharedValue(''),ratio=PixelRatio.get();
 const acceptCoverage=useCallback((view:PlayerMapView,id:string)=>{if(current.current.scene.id===id)current.current.view=view;coveragePending.value=false},[coveragePending]);
 useAnimatedReaction(()=>({key:uiScene.value+'|'+nativeMapCoverageKey(presentationView.value,uiCamera.value.bounds,ratio),pending:coveragePending.value}),next=>{
  if(next.pending||next.key===coverageSent.value)return;coverageSent.value=next.key;coveragePending.value=true;scheduleOnRN(acceptCoverage,presentationView.value,uiScene.value);
 },[acceptCoverage,ratio]);
 useEffect(()=>{if(!preparation)return;return preparation.register({name:'map-tiles',peek:()=>tiles.nextWork(current.current.active?'foreground':'prefetch'),run:()=>{tiles.runWork(current.current.active?OPEN_TILES:CLOSED_TILES)}})},[tiles,preparation]);
 // Coverage is selected on RN; shared-budget preparation is drained by App.
 useEffect(()=>{
  if(!pump)return;
  let open=false,entryAt=-Infinity;
  pump.current=frameStart=>{
   const {scene,size,view,tiles,active}=current.current,ratio=PixelRatio.get();
   if(active){tiles.want(view,ratio,OPEN_TILES);if(!preparation)tiles.step(frameStart+10,false,OPEN_TILES)}
   else{
    if(open)tiles.trim(CLOSED_TILES);
    if(frameStart-entryAt>=250){
     entryAt=frameStart;const c=continuousCamera?.(MIN_PLAY_ZOOM),id=world.current?.scene?.id??'camp';
     if(c&&id===scene.id){
      tiles.want(playerMapView(scene.bounds,size.width,size.height,c.zoom,c.focus,Math.max(12,c.entry)),ratio,CLOSED_TILES);
      // Reuse the prefetch camera without rendering React while closed. A UI
      // pinch may reveal this retained map before RN can commit its open state.
      scheduleOnUI((focus:Vec,entry:number,expectedScene:string,expectedEpoch:number)=>{
       'worklet';
       if(amount.value<MIN_PLAY_ZOOM||!uiCamera.value.continuous||!nativeMapFollowAllowed(uiFollowing.value,uiScene.value,uiEpoch.value,expectedScene,expectedEpoch))return;
       uiCamera.value={...uiCamera.value,entry,baseFocus:focus};uiFocus.value=focus;
      },c.focus,c.entry,id,cameraEpoch.current);
     }
    }
    if(!preparation)tiles.step(frameStart+8,false,CLOSED_TILES);
   }
   open=active;
  };
  return()=>{pump.current=undefined};
 },[pump,continuousCamera,preparation,world]);
 const body=useRef<React.ElementRef<typeof View>>(null),origin=useRef({x:0,y:0}),gesture=useRef<ReturnType<typeof touchState>>(null),following=useRef(true);
 const [textures,setTextures]=useState<Record<string,SkImage|null>>({}),[retry,setRetry]=useState(0);
 const reportTexture=useCallback((key:string,image:SkImage|null)=>setTextures(old=>old[key]===image?old:{...old,[key]:image}),[]);
 const onClosed=useRef(onClose);onClosed.current=onClose;
 const progress=useRef(new Animated.Value(0)).current,closing=useRef(false),entering=useRef(true),reducedMotion=useRef(false);
 const requestClose=()=>{if(continuous){onClose();return}if(closing.current)return;closing.current=true;gesture.current=null;progress.stopAnimation();if(reducedMotion.current){onClosed.current();return}Animated.timing(progress,{toValue:0,duration:220,easing:Easing.in(Easing.cubic),useNativeDriver:true}).start(({finished})=>{if(finished)onClosed.current()})};
 const close=useRef(requestClose);close.current=requestClose;
 const updateCamera=(next:Camera)=>{cameraRef.current=next;uiFocus.value=next.focus;setCamera(next)};
 const normalized=(next:Camera):Camera=>{const {scene,size}=current.current,v=playerMapView(scene.bounds,size.width,size.height,next.zoom,next.focus);return{zoom:clampZoom(next.zoom),focus:{x:v.x+v.width/2,y:v.y+v.height/2}}};
 useEffect(()=>{if(continuous){entering.current=false;progress.setValue(1);return}let active=true;const ready=()=>{if(!active)return;entering.current=false;body.current?.measureInWindow((x,y)=>{origin.current={x,y}})};const enter=(reduce:boolean)=>{if(!active||closing.current)return;reducedMotion.current=reduce;if(reduce){progress.setValue(1);ready()}else Animated.timing(progress,{toValue:1,duration:420,easing:Easing.out(Easing.cubic),useNativeDriver:true}).start(({finished})=>{if(finished)ready()})};void AccessibilityInfo.isReduceMotionEnabled().then(enter,()=>enter(false));return()=>{active=false;progress.stopAnimation()}},[progress]);

 useEffect(()=>{if(!active)return;const refresh=()=>{const w=world.current;if(!w)return;const next=sampleWorld(w);setSample(old=>old.world===next.world&&old.layout===next.layout&&old.scene===next.scene&&old.x===next.x&&old.y===next.y&&old.direction===next.direction&&old.waypoint===next.waypoint&&samePatchMapLead(old.lead,next.lead)&&old.night===next.night&&old.fireLit===next.fireLit&&old.raid===next.raid?old:next)};refresh();const timer=setInterval(refresh,100);return()=>clearInterval(timer)},[world,active]);
 useEffect(()=>{const listener=BackHandler.addEventListener('hardwareBackPress',()=>{if(!active)return false;close.current();return true});return()=>listener.remove()},[active]);
 useEffect(()=>{gesture.current=null;following.current=true;uiFollowing.value=true;uiEpoch.value=++cameraEpoch.current;coverageSent.value='';updateCamera({zoom:sample.scene?1:2.5,focus:{x:sample.x,y:sample.y}})},[scene.id]);
 useEffect(()=>{if(!continuous&&following.current&&!sample.scene&&cameraRef.current.zoom<outdoorMinimumZoom)updateCamera({...cameraRef.current,zoom:outdoorMinimumZoom})},[scene.id,sample.scene,outdoorMinimumZoom]);
 useEffect(()=>{const next=continuous?.focus??{x:sample.x,y:sample.y},id=scene.id,epoch=cameraEpoch.current;scheduleOnUI((point:Vec,expectedScene:string,expectedEpoch:number)=>{'worklet';if(nativeMapFollowAllowed(uiFollowing.value,uiScene.value,uiEpoch.value,expectedScene,expectedEpoch))uiFocus.value=point},next,id,epoch)},[sample.x,sample.y]);
 useEffect(()=>{gesture.current=null;body.current?.measureInWindow((x,y)=>{origin.current={x,y}})},[width,height,size.width,size.height]);

 const panState=useSharedValue({id:-1,x:0,y:0,startX:0,startY:0,moving:false});
 const waypointMode=useSharedValue(placingWaypoint),fallbackPinching=useSharedValue(false),pinchActive=pinching??fallbackPinching;
 useEffect(()=>{waypointMode.value=placingWaypoint},[placingWaypoint,waypointMode]);
 const panBegan=useCallback((id:string,epoch:number)=>{if(current.current.scene.id!==id||cameraEpoch.current!==epoch)return;following.current=false;waypointTap.current.cancel()},[]);
 const surfaceIds=useSharedValue<string[]>([]),registerSurface=nativePinch?.registerSurface,unregisterSurface=nativePinch?.unregisterSurface;
 const mapGesture=useManualGesture({enabled:active,simultaneousWith:nativePinch?.gesture??pinchGesture,cancelsJSResponder:false,cancelsTouchesInView:false,shouldCancelWhenOutside:false,
  onTouchesDown:e=>{'worklet';for(const touch of e.changedTouches){const id=e.handlerTag+':'+touch.id;surfaceIds.value=[...surfaceIds.value,id];registerSurface?.(id,touch.absoluteX,touch.absoluteY)}const p=e.allTouches[0];if(p&&e.numberOfTouches===1)panState.value={id:p.id,x:p.x,y:p.y,startX:p.x,startY:p.y,moving:false}},
  onTouchesMove:e=>{'worklet';const p=e.allTouches[0],old=panState.value;if(!p||e.numberOfTouches!==1||pinchActive.value){panState.value={...old,id:-1,moving:false};return}if(old.id!==p.id){panState.value={id:p.id,x:p.x,y:p.y,startX:p.x,startY:p.y,moving:false};return}if(waypointMode.value&&!old.moving&&Math.hypot(p.x-old.startX,p.y-old.startY)<=12)return;
   if(!old.moving){uiFollowing.value=false;GestureStateManager.activate(e.handlerTag);scheduleOnRN(panBegan,uiScene.value,uiEpoch.value)}
   const c=uiCamera.value,v=presentationView.value,next=nativeMapPan(v,{x:old.x,y:old.y},{x:p.x,y:p.y},c.width,c.height),opacity=c.continuous?nativeAtlasOpacity(visibleAmount.value):1;
   // The displayed focus blends into the game camera during the transition.
   // Invert that blend so dragging retains the exact previous anchor.
   if(opacity>0)uiFocus.value=c.continuous?{x:c.baseFocus.x+(next.x-c.baseFocus.x)/opacity,y:c.baseFocus.y+(next.y-c.baseFocus.y)/opacity}:next;
   panState.value={...old,x:p.x,y:p.y,moving:true};
  },
  onTouchesUp:e=>{'worklet';for(const touch of e.changedTouches){const id=e.handlerTag+':'+touch.id;unregisterSurface?.(id);surfaceIds.value=surfaceIds.value.filter(value=>value!==id)}if(!e.numberOfTouches){panState.value={id:-1,x:0,y:0,startX:0,startY:0,moving:false};GestureStateManager.deactivate(e.handlerTag)}},
  onTouchesCancel:e=>{'worklet';for(const id of surfaceIds.value)unregisterSurface?.(id);surfaceIds.value=[];panState.value={id:-1,x:0,y:0,startX:0,startY:0,moving:false};GestureStateManager.deactivate(e.handlerTag)},
 });
 const move=(event:GestureResponderEvent)=>{const next=touchState(event);gesture.current=next;if(next)waypointTap.current.move(next.x,next.y,next.count)};
 const zoomBy=(factor:number)=>updateCamera(normalized({...cameraRef.current,zoom:clampZoom(cameraRef.current.zoom*factor)}));
 const findMe=()=>{const w=world.current;if(!w)return;following.current=true;uiFollowing.value=true;uiEpoch.value=++cameraEpoch.current;updateCamera({zoom:Math.max(cameraRef.current.zoom,w.scene?1:outdoorMinimumZoom),focus:{x:w.player.x,y:w.player.y}})};
 const fit=()=>{following.current=false;uiFollowing.value=false;uiEpoch.value=++cameraEpoch.current;updateCamera({zoom:1,focus:{x:scene.bounds.left+scene.bounds.width/2,y:scene.bounds.top+scene.bounds.height/2}})};
 const target=currentWaypoint(sample.world),lead=sample.lead;
 const patch=active&&patchJournalStage(sample.world);
 // Leave the north edge of the map clear on phones at Wind Pass.
 const bookAnchor=width<=640&&height>=460
  ? {bottom:Math.max(12,safe.bottom)+(patch||lead?110:0)}
  : {top:Math.max(12,safe.top)+(sample.raid&&width<=760?42:0)};
 const showLead=()=>{
  if(!lead)return;
  setPlacingWaypoint(false);
  following.current=false;uiFollowing.value=false;uiEpoch.value=++cameraEpoch.current;
  updateCamera({zoom:Math.max(cameraRef.current.zoom,outdoorMinimumZoom),focus:{x:lead.x,y:lead.y}});
 };
 const labelData=useMemo(()=>{const illustrations=new Map(features.illustrations.filter(a=>a.kind!=='palisade').map(a=>[a.id,a]));return features.landmarks.map(mark=>({...mark,illustration:illustrations.get(mark.id)}))},[features]);
 const removeDestination=()=>{if(world.current){clearWaypoint(world.current);setPlacingWaypoint(false);setSample(sampleWorld(world.current))}};
 const finishWaypoint=(event:GestureResponderEvent)=>{const t=event.nativeEvent.changedTouches[0];if(placingWaypoint&&t&&!event.nativeEvent.touches.length&&waypointTap.current.end(t.identifier,t.pageX,t.pageY)&&world.current&&placeWaypoint(world.current,unprojectMapPoint({x:t.pageX-origin.current.x,y:t.pageY-origin.current.y},presentationView.value))){setPlacingWaypoint(false);setSample(sampleWorld(world.current))}waypointTap.current.cancel();gesture.current=null};
 const artReady=!!textures['camp-art'];
 const anyError=scene.images.some(image=>textures[image.url]===null)||features.illustrations.length>0&&textures['camp-art']===null,loading=scene.images.some(image=>!textures[image.url])||features.illustrations.length>0&&!textures['camp-art'];
 useEffect(()=>{const ready=!loading&&!anyError;onReady?.(ready);diagnostics?.trace(performance.now(),'native-map-ready',0,{ready,active});return()=>onReady?.(false)},[loading,anyError,onReady]);
 const compact=height<440;
 const mapButton=(label:string,action:()=>void,kind:'location'|'fit',active=false)=><Pressable accessibilityRole="button" accessibilityLabel={label} onPress={action} style={({pressed})=>[s.control,active&&s.primary,pressed&&s.pressed]}><ControlSymbol kind={kind}/><Text style={[s.controlText,active&&s.primaryText]}>{label}</Text></Pressable>;

 return <Animated.View pointerEvents={active?'auto':'none'} style={[s.overlay,{opacity:continuous?1:progress,backgroundColor:'transparent'}]}>
  {sources.map(url=><MapTextureLoader key={url+'|'+retry} textureKey={url} source={url===PLAYER_MAP_TERRAIN_URL?require('../public/maps/world-illustrated.webp'):BUNDLED_ART[url]??(url.startsWith('/')?WORLD_URL+url:url)} onImage={reportTexture} diagnostics={diagnostics}/>)}
  {features.illustrations.length>0&&<MapTextureLoader key={'camp-art|'+retry} textureKey="camp-art" source={require('../public/maps/camp-atlas-v2.webp')} onImage={reportTexture} diagnostics={diagnostics}/>}
  <AnimatedUI.View pointerEvents={bookOpen?'none':'auto'} accessibilityElementsHidden={bookOpen} importantForAccessibility={bookOpen?'no-hide-descendants':'auto'} style={[s.panel,{borderWidth:0,borderRadius:0},mapOpacity]}>
   <View ref={body} style={s.map} onLayout={event=>{const {width,height}=event.nativeEvent.layout;gesture.current=null;setSize({width:Math.max(1,width),height:Math.max(1,height)});body.current?.measureInWindow((x,y)=>{origin.current={x,y}})}}>
    {/* Kept mounted while closed: creating the native canvas at the open threshold stalls a pinch. */}
    <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
     <Rect x={0} y={0} width={size.width} height={size.height} color="#252b19"/>
     <Group transform={cameraTransform} clip={footprint}>
      {scene.images.map(image=>{
       const decoded=textures[image.url];if(!decoded)return null;
       if(!image.crop)return <SkiaImage key={image.id} image={decoded} x={image.x} y={image.y} width={image.width} height={image.height} fit="fill"
        antiAlias={false} origin={{x:image.x+image.width/2,y:image.y+image.height/2}} transform={[{scaleX:image.flipX?-1:1},{scaleY:image.flipY?-1:1}]}/>;
       const [sx,sy,sw,sh]=image.crop,scaleX=image.width/sw,scaleY=image.height/sh;
       return <Group key={image.id} opacity={image.opacity??1} clip={{x:image.x,y:image.y,width:image.width,height:image.height}}><SkiaImage image={decoded} x={image.x-sx*scaleX} y={image.y-sy*scaleY} width={decoded.width()*scaleX} height={decoded.height()*scaleY} fit="fill"/></Group>;
      })}
      <MapTileLayer tiles={tiles}/>
      {features.illustrations.length>0&&<MapIllustrations key={'camp-art|'+retry} features={features} bounds={scene.bounds} view={presentationView} image={textures['camp-art']}/>}
     </Group>
     {sample.night>0&&<>
      <Rect x={0} y={0} width={size.width} height={size.height} color={PLAYER_MAP_NIGHT.tint} opacity={sample.night} blendMode="multiply"/>
      <Rect x={0} y={0} width={size.width} height={size.height} color={PLAYER_MAP_NIGHT.moonlight} opacity={sample.night*PLAYER_MAP_NIGHT.moonlightOpacity} blendMode="screen"/>
      {sample.fireLit&&features.illustrations.filter(item=>item.kind==='camp').map(fire=><NativeMapFireGlow key={fire.id} point={fire} view={presentationView} night={sample.night} opacity={PLAYER_MAP_NIGHT.campOpacity} radius={PLAYER_MAP_NIGHT.campRadius}/>)}
     </>}
     <Rect x={0} y={0} width={size.width} height={38}><LinearGradient start={{x:0,y:0}} end={{x:0,y:38}} colors={['#18210fe0','#18210f00']}/></Rect>
     <Rect x={0} y={size.height-38} width={size.width} height={38}><LinearGradient start={{x:0,y:size.height-38}} end={{x:0,y:size.height}} colors={['#18210f00','#18210fe0']}/></Rect>
     <Rect x={0} y={0} width={28} height={size.height}><LinearGradient start={{x:0,y:0}} end={{x:28,y:0}} colors={['#18210fc0','#18210f00']}/></Rect>
     <Rect x={size.width-28} y={0} width={28} height={size.height}><LinearGradient start={{x:size.width-28,y:0}} end={{x:size.width,y:0}} colors={['#18210f00','#18210fc0']}/></Rect>
     {sample.night>0&&<Rect x={0} y={0} width={size.width} height={size.height} opacity={sample.night}><RadialGradient c={{x:size.width/2,y:size.height/2}} r={Math.hypot(size.width,size.height)/2} colors={['#07132700','#07132700','#0713277a']} positions={[0,.36,1]}/></Rect>}
     {labelData.filter(point=>!artReady||!point.illustration).map(point=><NativeMapLandmark key={point.id} data={point} view={presentationView} width={size.width} height={size.height}><LandmarkSymbol kind={point.kind}/></NativeMapLandmark>)}
     {lead&&<NativeMapPoint point={lead} view={presentationView} width={size.width} height={size.height} clip>
      <Path path="M-12 -23H12Q16 -23 16 -19V-10Q16 -6 12 -6H5L0 0L-5 -6H-12Q-16 -6 -16 -10V-19Q-16 -23 -12 -23Z" color="#322c24"/>
      <Path path="M-12 -23H12Q16 -23 16 -19V-10Q16 -6 12 -6H5L0 0L-5 -6H-12Q-16 -6 -16 -10V-19Q-16 -23 -12 -23Z" color="#d8ab67" style="stroke" strokeWidth={1.5}/>
      {[-8,0,8].map(x=><Circle key={x} cx={x} cy={-14.5} r={2.2} color="#ffe1a0"/>)}
     </NativeMapPoint>}
     {target&&<NativeMapPoint point={target} view={presentationView} width={size.width} height={size.height} yOffset={-16}><Path path={WAYPOINT_PIN} color="#173f40"/><Path path={WAYPOINT_PIN} color="#e2bf75" style="stroke" strokeWidth={2}/><Circle cy={-6} r={4} color="#f4e6c7"/></NativeMapPoint>}
     {<NativeMapPoint point={{x:sample.x,y:sample.y}} view={presentationView} width={size.width} height={size.height} clip>
      <Group transform={[{rotate:playerMapHeading(sample.direction)*Math.PI/180}]}><Path path={PLAYER_MAP_MARKER.pointer} color="#f7e9bd"/><Path path={PLAYER_MAP_MARKER.pointer} color="#173c38" style="stroke" strokeWidth={1.5} strokeJoin="round"/></Group>
      <Circle r={PLAYER_MAP_MARKER.size/2} color="#123b3c"/>
      {portrait?<SkiaImage image={portrait} x={-PLAYER_MAP_MARKER.size/2} y={-PLAYER_MAP_MARKER.size/2} width={PLAYER_MAP_MARKER.size} height={PLAYER_MAP_MARKER.size} fit="contain"/>:<Circle r={21} color="#bb9555" style="stroke" strokeWidth={2}/>}
     </NativeMapPoint>}
    </Canvas>
    <GestureDetector gesture={mapGesture}><View collapsable={false} style={StyleSheet.absoluteFill} onTouchStart={e=>{onTouchStart?.(e);if(e.nativeEvent.touches.length>1)waypointTap.current.cancel()}} onStartShouldSetResponder={()=>!entering.current&&!closing.current} onMoveShouldSetResponder={()=>!entering.current&&!closing.current} onResponderTerminationRequest={()=>true} onResponderGrant={event=>{const t=touchState(event);gesture.current=t;if(placingWaypoint&&t)waypointTap.current.begin(event.nativeEvent.touches[0].identifier,t.x,t.y,t.count)}} onResponderMove={move} onResponderEnd={event=>{gesture.current=touchState(event)}} onResponderRelease={finishWaypoint} onResponderTerminate={()=>{gesture.current=null;waypointTap.current.cancel()}}/></GestureDetector>
    {labelData.map(data=><NativeMapLabel key={data.id} data={data} view={presentationView} width={size.width} height={size.height} style={s.landmark} textStyle={[s.landmarkText,{color:playerMapInk(sample.night),textShadowColor:`rgba(3,15,27,${Math.min(1,sample.night*3)})`,textShadowOffset:{width:0,height:1},textShadowRadius:2}]}/>)}
    {target&&<NativeMapWaypointLabel point={target} view={presentationView} style={s.waypointLabel} textStyle={s.waypointText}/>}
    <NativeMapAccessiblePlayer point={{x:sample.x,y:sample.y}} view={presentationView} width={size.width} height={size.height} label={`Your location. Facing ${headingNames[sample.direction]}.`}/>
    {anyError?<View style={s.textureNotice}><Text style={s.textureText}>Map artwork couldn’t load.</Text><Pressable accessibilityRole="button" accessibilityLabel="Retry loading map artwork" onPress={()=>{setTextures({});setRetry(value=>value+1)}} style={s.retry}><Text style={s.controlText}>Retry</Text></Pressable></View>:loading?<View pointerEvents="none" style={s.textureNotice}><Text style={s.textureText}>Loading map…</Text></View>:null}
   </View>
   <Pressable accessibilityRole="button" accessibilityLabel="Exit map" onPress={requestClose} style={({pressed})=>[s.close,{position:'absolute',top:Math.max(12,safe.top),right:Math.max(12,safe.right)},pressed&&{opacity:.8}]}><Canvas pointerEvents="none" style={{width:44,height:44}}><Path path="M14 14L30 30M30 14L14 30" color={stationPalette.text} style="stroke" strokeWidth={2} strokeCap="round"/></Canvas></Pressable>
   {lead&&<Pressable accessibilityRole="button" accessibilityLabel={`Show ${lead.label} on the map`} onPress={showLead} style={({pressed})=>[s.lead,{left:Math.max(12,safe.left),bottom:Math.max(12,safe.bottom)},pressed&&s.pressed]}>
    <ControlSymbol kind="location"/><View><Text style={s.leadTitle}>{patchLeadTitle(sample.world)}</Text><Text style={s.leadLabel}>Locate {lead.label}</Text></View>
   </Pressable>}
   {hasBook&&!placingWaypoint&&<Pressable accessibilityRole="button" accessibilityLabel={`Read ${storyTitle}, Wind Pass`}
    onPress={()=>{waypointTap.current.cancel();setReading(true)}}
    style={({pressed})=>[s.book,{left:Math.max(12,safe.left),...bookAnchor,maxWidth:width-Math.max(12,safe.left)-Math.max(12,safe.right)-60},pressed&&s.pressed]}>
    <Image source={require('../public/survival/patch-ui-v1/journal-book.png')} resizeMode="contain" style={{width:28,height:28}}/>
    {width<=700&&height<460?<Text style={s.bookTitle}>Wind Pass</Text>:
     <View style={{flexShrink:1}}><Text style={s.bookSite}>WIND PASS</Text><Text style={s.bookTitle}>{storyTitle}</Text></View>}
   </Pressable>}
   {patch&&<PatchFieldJournal world={sample.world} width={size.width} height={size.height} safe={safe}/>}
   {active&&sample.raid&&<View pointerEvents="none" style={[s.raid,{top:Math.max(12,safe.top)}]}><Text style={s.raidLabel}>{sample.raid}</Text></View>}
   <MapAction kind="place" label={placingWaypoint?'Cancel waypoint placement':'Place waypoint'} selected={placingWaypoint} top={Math.max(12,safe.top)+58} right={Math.max(12,safe.right)} onPress={()=>{waypointTap.current.cancel();setPlacingWaypoint(v=>!v)}}/>
   {sample.waypoint&&<MapAction kind="clear" label="Remove waypoint" top={Math.max(12,safe.top)+116} right={Math.max(12,safe.right)} onPress={removeDestination}/>}
   {placingWaypoint&&<View pointerEvents="none" style={[s.placementHint,{top:Math.max(12,safe.top)+62,right:Math.max(12,safe.right)+64}]}><Text style={s.placementText}>Tap a spot to set your waypoint</Text></View>}
  </AnimatedUI.View>
  {bookOpen&&<WindStory world={sample.world} mode="journal" safe={safe} onClose={()=>setReading(false)}/>}
 </Animated.View>;
}
export default memo(NativePlayerMap);

const s=StyleSheet.create({
 book:{position:'absolute',minHeight:54,paddingHorizontal:12,paddingVertical:6,gap:10,alignItems:'center',flexDirection:'row',backgroundColor:'#1b2625',borderColor:'#cf9e60',borderWidth:1,borderRadius:6},
 bookSite:{color:'#f2bf78',fontFamily:atlasFont,fontSize:14,lineHeight:17,letterSpacing:1.5},
 bookTitle:{color:'#fff0cc',fontFamily:Platform.OS==='ios'?'Georgia':'serif',fontSize:18,lineHeight:22},
 lead:{position:'absolute',minHeight:48,paddingHorizontal:12,paddingVertical:6,borderWidth:1,borderColor:'#ab8c58',borderRadius:6,flexDirection:'row',gap:10,alignItems:'center',backgroundColor:'#272a24f5'},
 leadTitle:{fontFamily:atlasFont,fontSize:11,color:'#f0c88c'},leadLabel:{fontFamily:atlasFont,fontSize:15,color:'#fff1d2'},
 waypointLabel:{position:'absolute',width:68,paddingVertical:3,borderWidth:1,borderColor:'#b99355',borderRadius:5,backgroundColor:'#123b3de8'},waypointText:{fontFamily:atlasFont,fontSize:11,color:'#f4e6c7',textAlign:'center'},placementHint:{position:'absolute',maxWidth:180,paddingVertical:9,paddingHorizontal:13,borderWidth:1,borderColor:'#bd985a',borderRadius:9,backgroundColor:'#143b3ef2'},placementText:{fontFamily:atlasFont,fontSize:13,lineHeight:16,color:'#f4e6c7'},
 overlay:{position:'absolute',top:0,right:0,bottom:0,left:0,backgroundColor:'#080b09f5',zIndex:100},panel:{flex:1,overflow:'hidden',borderRadius:3,borderWidth:1,borderColor:'#75694d',backgroundColor:'#222a18'},
 header:{minHeight:70,paddingHorizontal:20,paddingVertical:12,flexDirection:'row',alignItems:'center',gap:12,borderBottomWidth:1,borderBottomColor:'#a1936b3b',backgroundColor:'#222a18'},headerCompact:{minHeight:55,paddingVertical:7},heading:{flex:1,minWidth:0},eyebrow:{fontFamily:'FieldKitBarlow',fontSize:8,letterSpacing:2.6,color:'#a99d7a'},title:{fontFamily:atlasFont,fontSize:25,letterSpacing:1,color:'#f0e7ce',marginTop:4},titleCompact:{fontSize:21,marginTop:2},status:{alignItems:'flex-end',gap:6},statusText:{fontFamily:'FieldKitBarlow',fontSize:8,letterSpacing:1.8,color:'#c7bd9a'},paused:{fontFamily:atlasFont,fontSize:9,fontStyle:'italic',color:'#b1ad87'},close:{width:48,height:48,alignItems:'center',justifyContent:'center',borderRadius:7,borderWidth:1,borderColor:stationPalette.line,backgroundColor:stationPalette.panel,shadowColor:'#172c25',shadowOffset:{width:0,height:2},shadowOpacity:.4,shadowRadius:3,elevation:3},closeText:{fontFamily:atlasFont,fontSize:28,lineHeight:32,color:'#dfd5b8'},
 map:{flex:1,minHeight:80,overflow:'hidden',backgroundColor:'#252d19'},compass:{position:'absolute',top:17,alignItems:'center',width:76,height:83,paddingTop:8},compassText:{position:'absolute',top:0,fontFamily:atlasFont,fontSize:12,color:'#f0e5c6',textShadowColor:'#0c110b',textShadowOffset:{width:0,height:1},textShadowRadius:4},compassWest:{position:'absolute',left:0,top:36,fontFamily:atlasFont,fontSize:8,color:'#c8bb94',textShadowColor:'#0c110b',textShadowOffset:{width:0,height:1},textShadowRadius:3},compassEast:{position:'absolute',right:0,top:36,fontFamily:atlasFont,fontSize:8,color:'#c8bb94',textShadowColor:'#0c110b',textShadowOffset:{width:0,height:1},textShadowRadius:3},compassSouth:{position:'absolute',bottom:0,fontFamily:atlasFont,fontSize:8,color:'#c8bb94',textShadowColor:'#0c110b',textShadowOffset:{width:0,height:1},textShadowRadius:3},
 landmark:{position:'absolute',alignItems:'center'},landmarkText:{fontFamily:atlasFont,fontSize:13,lineHeight:15,letterSpacing:.35,textTransform:'uppercase',color:'#193d36',textAlign:'center'},you:{position:'absolute',width:64,alignItems:'center'},youText:{fontFamily:atlasFont,fontSize:9,letterSpacing:3,color:'#fff3d0',textShadowColor:'#080d06',textShadowOffset:{width:0,height:1},textShadowRadius:4,paddingVertical:2},
 zoomControls:{position:'absolute',bottom:16,overflow:'hidden',borderRadius:2,borderWidth:1,borderColor:'#94846180',backgroundColor:'#27321adc'},zoom:{width:44,height:44,alignItems:'center',justifyContent:'center'},zoomText:{fontFamily:atlasFont,fontSize:25,lineHeight:30,color:'#e5dabd'},zoomDivider:{height:1,marginHorizontal:9,backgroundColor:'#a7986a44'},disabled:{opacity:.3},
 raid:{position:'absolute',alignSelf:'center',backgroundColor:'#102c2aee',borderRadius:5,paddingVertical:6,paddingHorizontal:12,borderBottomWidth:2,borderColor:'#d89f53'},
 raidLabel:{color:'#ffdc97',fontWeight:'700',fontSize:14},
 footer:{paddingHorizontal:16,paddingVertical:10,borderTopWidth:1,borderTopColor:'#a1936b3b',gap:9,backgroundColor:'#222a18'},footerCompact:{paddingVertical:7},toolbar:{flexDirection:'row',alignItems:'center',gap:10},control:{minHeight:44,paddingHorizontal:11,paddingVertical:9,flexDirection:'row',gap:8,alignItems:'center',justifyContent:'center',borderRadius:2,borderWidth:1,borderColor:'#a89a6d35',backgroundColor:'#21301444'},controlText:{fontFamily:atlasFont,fontSize:11,letterSpacing:.7,color:'#d5ccaf'},primary:{backgroundColor:'#b19d5e0b',borderColor:'#b5a37370'},primaryText:{color:'#f0e4c4'},pressed:{opacity:.65},zoomValue:{marginLeft:'auto',fontFamily:atlasFont,fontSize:12,color:'#c4b78c',fontVariant:['tabular-nums']},footerDetails:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:10},hint:{fontFamily:'FieldKitBarlow',fontSize:8,letterSpacing:1,color:'#a4a67b'},facing:{fontFamily:atlasFont,fontSize:9,fontStyle:'italic',textTransform:'capitalize',color:'#c3b694'},textureNotice:{position:'absolute',left:16,bottom:16,paddingHorizontal:12,paddingVertical:7,borderRadius:2,borderWidth:1,borderColor:'#9f91624d',backgroundColor:'#29361beb',flexDirection:'row',alignItems:'center',gap:8,maxWidth:'76%'},textureText:{fontFamily:atlasFont,fontSize:11,color:'#dfd4b8'},retry:{minHeight:32,paddingHorizontal:6,alignItems:'center',justifyContent:'center'},
 insetFrame:{position:'absolute',top:5,right:5,bottom:5,left:5,borderWidth:1,borderColor:'#b3a27220'},corner:{position:'absolute',width:13,height:13,borderColor:'#c4b17c',opacity:.7},cornerNW:{left:5,top:5,borderLeftWidth:1,borderTopWidth:1},cornerNE:{right:5,top:5,borderRightWidth:1,borderTopWidth:1},cornerSW:{left:5,bottom:5,borderLeftWidth:1,borderBottomWidth:1},cornerSE:{right:5,bottom:5,borderRightWidth:1,borderBottomWidth:1},
});
