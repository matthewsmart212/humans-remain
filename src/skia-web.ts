import {createDepotArtStream,depotImageSources,type DepotArtworkRequest} from './depot-art-stream';
import {createDepotGroundPicture} from './depot-ground-picture';
import type {DepotGroundPicture} from './depot-renderer';
import {WALKER_IMAGE_SOURCES} from './walker-sprites';
import {createTerrainArtStreams} from './terrain-art-streams';
import {RIVER_DETAIL_IMAGES} from './river-art';
// CanvasKit is bundled on our own origin; no CDN dependency during a run.
import CanvasKitInit from 'canvaskit-wasm/bin/full/canvaskit';
import {JsiSkApi} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkia';
import {JsiSkSurface} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkSurface';
import {JsiSkImage} from '@shopify/react-native-skia/lib/module/skia/web/JsiSkImage';
import type {CanvasKit,Surface} from 'canvaskit-wasm';
import {createDialogueFont,createSkiaAdapter} from './skia-adapter';
import {campLights} from './camp-lighting';
import type {World} from './survival-engine';
import type {Atlas} from './packaging-renderer';
import {EDITOR_ENTRY_IMAGES} from './editor-image-sources';
type WorldDraw=(ctx:CanvasRenderingContext2D,atlas:Atlas,imgs:Record<string,HTMLImageElement>,world:World)=>void;
import type {SkImage} from '@shopify/react-native-skia';
import {createArtworkLoader,fetchArtworkBytes,loadingDeadline,artworkFailureDetails,type ArtworkProgress,type ArtworkPriority} from './artwork-loading';
import {createArtworkBitmapWorker,decodeWebArtwork} from './web-artwork-decoder';
import {ASSET_BY_ID,sceneryLockedByDefault} from './world-assets';
import {spawnImages} from './play-spawns';
import {createWebWorldSurface} from './web-world-surface';
import {warmYardShaders} from './web-yard-shaders';
import type {TerrainView} from './outdoor-terrain';
import {CAMP_CHUNK_IMAGES} from './terrain-stream-art';
import type {GamePerformanceRecorder,PerformancePhase} from './performance-recording';
import {observeBrowserPerformance} from './browser-performance';
import {GameplayArtwork,gameplayImageSources,nearbyPlacedArtwork,PLAYER_MOVEMENT_IMAGES} from './gameplay-artwork';
type LoadOptions={sources?:Record<string,string>;streamRivers?:boolean;signal?:AbortSignal;diagnostics?:GamePerformanceRecorder;onProgress?:(stage:string,progress?:ArtworkProgress)=>void};
type WebArtwork={image:SkImage;bitmap?:ImageBitmap;published?:boolean;warmed?:boolean;direct?:boolean};

// Limit texture-only decoding to known draw-only assets. Roofs and certain
// actors need raster images for CPU silhouette sampling in rain and combat.
const sceneryUrls=new Set([...sceneryLockedByDefault].map(id=>ASSET_BY_ID.get(id)?.image));
const spriteUrls=new Set((['chicken','rabbit','doe','stag','boar','wolf','scrap-walker','skitter'] as const)
 .flatMap(kind=>Object.values(spawnImages(kind))));

// A lazy texture keeps its full decoded ImageBitmap for future uploads. On
// mobile, put streamed tiles directly on the renderer's shared WebGL context
// during their warm-up frame, then drop the browser's copy. Published aliases
// must keep their original image. The lazy path also covers unsupported GPUs.
function uploadMobileTile(kit:CanvasKit,surface:Surface,art:WebArtwork){
 if(!art.direct||!art.bitmap||art.published)return;
 let texture;
 try{texture=surface.makeImageFromTextureSource(art.bitmap,undefined,true)}catch{return}
 if(!texture)return;
 art.image.dispose();
 art.image=new JsiSkImage(kit,texture);
 art.bitmap.close();
 art.bitmap=undefined;
}

let graphics:Promise<void>|undefined;
async function loadGraphics(signal?:AbortSignal){
 if((globalThis as any).CanvasKit)return;
 // A failed download can be retried; the library's shared rejected promise could not.
 graphics??=(async()=>{
  const bytes=await fetchArtworkBytes('/skia/canvaskit.wasm'),url=URL.createObjectURL(new Blob([bytes],{type:'application/wasm'}));
  try{(globalThis as any).CanvasKit=await loadingDeadline(CanvasKitInit({locateFile:()=>url}),45000)}finally{URL.revokeObjectURL(url)}
 })().catch(e=>{graphics=undefined;throw e});
 await loadingDeadline(graphics,60000,signal,'The graphics engine could not finish loading. Please retry.');
}
export async function createWebWorld(canvas:HTMLCanvasElement,showcase:WorldDraw,extraImages:Record<string,string>={},options:LoadOptions={}){
 options.onProgress?.('Starting the graphics engine…');
 const [,fontBytes,dialogueBytes]=await Promise.all([loadGraphics(options.signal),fetchArtworkBytes('/fonts/barlow-condensed-black.ttf',options.signal),
  fetchArtworkBytes('/fonts/barlow-medium.ttf',options.signal).catch(()=>undefined)]);
 const kit=(globalThis as any).CanvasKit,skia=JsiSkApi(kit);
 options.onProgress?.('Preparing the workshop…');
 const atlas={} as Atlas;
 const fontData=skia.Data.fromBytes(fontBytes),face=skia.Typeface.MakeFreeTypeFaceFromData(fontData);fontData.dispose();if(!face)throw Error('Font unavailable');const font=skia.Font(face,30);
 const dialogueFont=dialogueBytes?createDialogueFont(skia,skia.Data.fromBytes(dialogueBytes)):undefined;
 let adapter:ReturnType<typeof createSkiaAdapter>;
 const diagnostics=options.diagnostics,keyByUrl=new Map<string,string>(),loading=new Map<string,{stage:string;since:number}>();
 const rememberSources=(sources:Record<string,string>)=>{for(const [key,url]of Object.entries(sources))if(!keyByUrl.has(url))keyByUrl.set(url,key)};
 const terrainUrls=new Set([...Object.values(RIVER_DETAIL_IMAGES),...Object.values(CAMP_CHUNK_IMAGES),...Object.values(depotImageSources)]);
 const bitmapWorker=createArtworkBitmapWorker();
 const loader=createArtworkLoader<WebArtwork>(async(url,signal)=>{
  const key=(keyByUrl.get(url)||'unmapped-artwork').slice(0,96),started=performance.now(),session=diagnostics?.session;
  loading.set(key,{stage:'download',since:started});
  if(diagnostics?.recording)diagnostics.trace(started,'download-start',0,{key},session);
  try{
  const bytes=await fetchArtworkBytes(url,signal),decodeStart=performance.now();
  if(diagnostics?.recording)diagnostics.trace(started,'download',decodeStart-started,{key,encodedBytes:bytes.byteLength},session);
  loading.set(key,{stage:'decode',since:decodeStart});
  const direct=terrainUrls.has(url),useBitmap=canvas.dataset.skiaBackend==='webgl'&&
   (direct||sceneryUrls.has(url)||spriteUrls.has(url));
  const decoded=await decodeWebArtwork<SkImage>(bytes,signal,encoded=>{
   const data=skia.Data.fromBytes(encoded);
   try{const image=skia.Image.MakeImageFromEncoded(data);if(!image)throw Error('An artwork image could not be opened. Please retry.');return image}finally{data.dispose()}
  },useBitmap?bitmap=>{
   const lazy=kit.MakeLazyImageFromTextureSource(bitmap,undefined,true);
   if(!lazy)throw Error('Image texture unavailable');
   return new JsiSkImage(kit,lazy);
  }:undefined,bitmapWorker);
  if(diagnostics?.recording)diagnostics.trace(decodeStart,'decode',performance.now()-decodeStart,{key,mode:decoded.mode,fallback:decoded.fallback||'none',width:decoded.image.width(),height:decoded.image.height()},session);
  // Don't pin all wildlife and combat sheets in GPU memory. Their lazy
  // textures can be evicted by Skia without having to decode the WebP again.
  return {...decoded,direct:direct&&!!decoded.bitmap};
  }catch(error){
   if(!signal.aborted)console.warn('[Artwork] Failed:',key,loading.get(key)?.stage||'unknown',artworkFailureDetails(error));
   if(diagnostics?.recording)diagnostics.trace(started,'artwork-failed',performance.now()-started,{key,stage:loading.get(key)?.stage||'unknown',aborted:signal.aborted,...artworkFailureDetails(error)},session);
   throw error;
  }finally{loading.delete(key)}
 },art=>{adapter?.releaseImage(art.image);try{art.image.dispose()}finally{art.bitmap?.close()}});
 // Decoded images are private until their requested preparation is complete.
 // In particular, streamed detail cannot bypass the one-texture-per-frame queue
 // simply because its download resolved before the next frame.
 const imgs:Record<string,SkImage>={};
 let depotRevision=0;
 const unusedResidentFallbacks=new Set<string>();
 const syncResidentFallbacks=()=>{
  if(Object.keys(WALKER_IMAGE_SOURCES).every(key=>imgs[key]))unusedResidentFallbacks.add('yardResidentWalker');
  else unusedResidentFallbacks.delete('yardResidentWalker');
 };
 const publishImages=(sources:Record<string,string>)=>{
  for(const key of Object.keys(sources)){
   const art=loader.images[key];if(!art)continue;
   if(imgs[key]!==art.image&&key in depotImageSources)depotRevision++;
   imgs[key]=art.image;
   art.published=true;
  }
  syncResidentFallbacks();
 };
 const loadImages:typeof loader.load=async(sources,progress,priority)=>{rememberSources(sources);await loader.load(sources,p=>{publishImages(sources);progress?.(p)},priority);publishImages(sources)};
 const cancel=()=>{loader.dispose();bitmapWorker.dispose()};options.signal?.addEventListener('abort',cancel,{once:true});if(options.signal?.aborted)cancel();
 try{await loadImages({... (options.sources??EDITOR_ENTRY_IMAGES),...extraImages},progress=>options.onProgress?.('Loading your camp artwork…',progress));adapter=createSkiaAdapter(skia,diagnostics,dialogueFont)}catch(e){cancel();options.signal?.removeEventListener('abort',cancel);dialogueFont?.dispose();font.dispose();face.dispose();throw e}
 const {SkiaContext,warmLighting,disposeLighting}=adapter;
 const drawingSurface=createWebWorldSurface(kit,canvas);
 let surface:JsiSkSurface|undefined,rawSurface:unknown;
 let disposed=false,yardShadersWarmed=false;
 const warming=new Map<string,{resolve:()=>void;reject:(error:Error)=>void}[]>(),urgentWarm=new Set<string>();
 const warmSince=new Map<string,number>(),preparationPaint=skia.Paint();
 const warmImages=async(sources:Record<string,string>,priority:ArtworkPriority='foreground')=>{
  if(disposed)throw Error('Renderer closed');
  rememberSources(sources);
  if(priority==='foreground')for(const key of Object.keys(sources))urgentWarm.add(key);
  try{
  await loader.load(sources,undefined,priority);
  await Promise.all(Object.keys(sources).map(key=>loader.images[key]?.warmed?Promise.resolve():new Promise<void>((resolve,reject)=>{if(disposed){reject(Error('Renderer closed'));return}if(!warmSince.has(key))warmSince.set(key,performance.now());warming.set(key,[...(warming.get(key)||[]),{resolve,reject}])})));
  if(disposed)throw Error('Renderer closed');
  publishImages(sources);
  }finally{for(const key of Object.keys(sources))urgentWarm.delete(key)}
 };
 const depotGround=createDepotGroundPicture(skia,(picCanvas,area,images,draw)=>{
  const picCtx=new SkiaContext(picCanvas,area.width,area.height,font,canvas.dataset.skiaBackend==='software',area.scale??1);
  (picCtx as unknown as {pixelRatio:number}).pixelRatio=Math.min(2,globalThis.devicePixelRatio||1);
  try{draw(picCtx as unknown as CanvasRenderingContext2D,images,area)}finally{picCtx.dispose()}
 });
 const releaseImages=(keys:string[])=>{for(const key of keys){if(imgs[key]&&key in depotImageSources){depotGround.clear();depotRevision++}delete imgs[key];urgentWarm.delete(key);warmSince.delete(key);for(const waiter of warming.get(key)||[])waiter.reject(Error('Map artwork released'));warming.delete(key)}syncResidentFallbacks();loader.release(keys)};
 const streamSources={...CAMP_CHUNK_IMAGES,...RIVER_DETAIL_IMAGES};
 const promote=(keys:string[])=>{for(const key of keys)urgentWarm.add(key);loader.promote(Object.fromEntries(keys.map(k=>[k,streamSources[k]])))};
 const streams=createTerrainArtStreams(warmImages,releaseImages,promote,diagnostics);
 const {camp,rivers}=streams;
 const depotArt=createDepotArtStream(warmImages,releaseImages,unusedResidentFallbacks);
 // The start screen has already loaded the placed artwork around spawn. Give
 // it the same lifetime as scenery encountered later on the walk to the yard.
 const streamPlacement=(key:string)=>drawingSurface.mobile&&key.startsWith('placed:');
 const pinned=new Set([...Object.keys(options.sources??EDITOR_ENTRY_IMAGES),...Object.keys(PLAYER_MOVEMENT_IMAGES),
  ...Object.keys(extraImages).filter(key=>!streamPlacement(key))]);
 let playing=false,mobileView:TerrainView|undefined;
 const gameplay=new GameplayArtwork(warmImages,keys=>{
  // Build takes back the visible placements and loads the rest of the layout.
  // A late Play completion must not evict artwork the editor has just loaded.
  releaseImages(playing?keys:keys.filter(key=>!streamPlacement(key)));
 },pinned,drawingSurface.mobile?1500:8000,drawingSurface.mobile?{
  maxBytes:16*1024*1024,keepMs:20000,
  bytes:key=>{
   if(!streamPlacement(key)||!sceneryUrls.has(key.slice('placed:'.length)))return;
   const image=imgs[key];
   return image?image.width()*image.height()*4:undefined;
  },
 }:undefined);
 const updateGameplay=(w:World,active:boolean,prepare=false)=>{
  if(active&&!playing&&drawingSurface.mobile)gameplay.adopt(Object.keys(imgs).filter(streamPlacement));
  playing=active;
  const sources=active?{...gameplayImageSources(w),...nearbyPlacedArtwork(w,!prepare,mobileView)}:{};
  return gameplay.update(sources,performance.now(),prepare);
 };
 const stopObserving=diagnostics?observeBrowserPerformance(diagnostics,canvas):undefined;
 return {
  loadImages,
  warmImages,
  releaseImages,
  prepareGameplay:(w:World)=>updateGameplay(w,true,true),
  async prepareTerrain(w:World){
   // Compile the clipped Hall effects once while the opaque Play screen
   // covers the canvas. Redraw the world before handing back to the browser.
   if(!yardShadersWarmed&&surface&&canvas.dataset.skiaBackend==='webgl'){
    // Prefer a browser texture with room for the source crops. Smaller
    // terrain tiles still exercise the clipped lights and moving machinery.
    let sample=imgs.fieldUpper;
    for(const art of Object.values(loader.images)){
     if(!art.warmed||!(art.bitmap||art.direct))continue;
     const size=Math.min(art.image.width(),art.image.height());
     if(size>=512)sample=art.image;
     if(size>=1024)break;
    }
    yardShadersWarmed=warmYardShaders(surface,SkiaContext,font,sample,w);
   }
   this.draw(w);
   await Promise.all([streams.settled(true),depotArt.prepareVisible()]);
  },
  updateGameplay:(w:World,active:boolean)=>{void updateGameplay(w,active).catch(()=>{/* A later update retries interrupted optional artwork. */})},
  setActive(active:boolean){drawingSurface.setActive(active);if(!active)gameplay.clear()},
  textureStats:()=>{const now=performance.now();return {graphics:{...drawingSurface.stats(),shaderFieldBytes:adapter.shaderFieldBytes()},camp:camp.stats(),rivers:rivers.stats(),artwork:{...loader.stats(),warming:warming.size,loading:[...loading].slice(0,12).map(([key,value])=>({key,stage:value.stage,ageMs:Math.round(now-value.since)})),warmQueue:[...warming.keys()].slice(0,12).map(key=>({key,priority:urgentWarm.has(key)?'foreground':'background',ageMs:Math.round(now-(warmSince.get(key)||now))}))}}},
  draw(w:World,preparing=false){if(disposed||preparing&&!warming.size)return;
   const tracing=diagnostics?.tracing;let stamp=tracing?performance.now():0;
   const mark=(phase:PerformancePhase)=>{if(tracing){const end=performance.now();diagnostics!.phase(phase,end-stamp);stamp=end}};
   const raw=drawingSurface.ensure();if(!raw)return;
   if(rawSurface!==raw){rawSurface=raw;surface=new JsiSkSurface(kit,raw);warmLighting(surface.getCanvas(),campLights(w));if(diagnostics?.recording)diagnostics.trace(performance.now(),'surface-created',0,{width:canvas.width,height:canvas.height,backend:canvas.dataset.skiaBackend||'unknown'})}
   mark('surfaceMs');
   const width=canvas.width,height=canvas.height;
   if(!surface)return;
   // Warm one texture on the real drawing surface. Flush before the world
   // covers the pixel so Skia cannot discard an occluded warm-up draw.
   let warmKey=warming.keys().next().value as string|undefined;
   for(const key of warming.keys())if(urgentWarm.has(key)){warmKey=key;break}
   if(warmKey&&loader.images[warmKey]){
    const art=loader.images[warmKey],started=diagnostics?.recording?performance.now():0;
    if(drawingSurface.mobile)uploadMobileTile(kit,raw,art);
    const im=art.image;
    surface.getCanvas().drawImageRect(im,skia.XYWHRect(0,0,im.width(),im.height()),skia.XYWHRect(0,0,1,1),preparationPaint);mark('textureDrawMs');surface.flush();mark('textureFlushMs');
    if(diagnostics?.recording)diagnostics.trace(started,'texture-warm',performance.now()-started,{key:warmKey,width:im.width(),height:im.height(),estimatedBytes:im.width()*im.height()*4,queueMs:Math.max(0,started-(warmSince.get(warmKey)||started)),priority:urgentWarm.has(warmKey)?'foreground':'background'});
   }
   // Behind the opaque Play loader, warm the same GPU surface without
   // redrawing thousands of hidden sprites once for every texture upload.
   // The explicit terrain survey and final playable frame still draw in full.
   if(!preparing){
    if(tracing)stamp=performance.now();
    const c=surface.getCanvas(),ctx=new SkiaContext(c,width,height,font,canvas.dataset.skiaBackend==='software');c.save();
    (ctx as unknown as {pixelRatio:number}).pixelRatio=Math.min(2,globalThis.devicePixelRatio||1);
    (ctx as unknown as {requestDepotArtwork:DepotArtworkRequest}).requestDepotArtwork=depotArt.request;
    (ctx as unknown as {drawDepotGroundPicture:DepotGroundPicture}).drawDepotGroundPicture=(area,images,draw)=>depotGround.draw(c,area,depotRevision,images,draw);
    (ctx as unknown as {requestCampArtwork:(v:TerrainView)=>void}).requestCampArtwork=v=>{
     if(drawingSurface.mobile)mobileView=v;
     camp.update(v,width/v.width);
    };
    if(options.streamRivers!==false)(ctx as unknown as {requestRiverArtwork:(v:TerrainView)=>void}).requestRiverArtwork=v=>rivers.update(v,width/v.width);
    (ctx as unknown as {riverTime:number}).riverTime=performance.now()/1000;
    try{showcase(ctx as unknown as CanvasRenderingContext2D,atlas,imgs as unknown as Record<string,HTMLImageElement>,w)}finally{c.restore();mark('worldDrawMs');try{surface.flush();mark('submitFlushMs')}finally{ctx.dispose();mark('cleanupMs')}}
   }
   if(warmKey){
    const art=loader.images[warmKey];
    if(art){
     // Reused ground squares share one decoded image and one GPU upload.
     art.warmed=true;
     for(const [key,waiters] of warming)if(loader.images[key]===art){for(const waiter of waiters)waiter.resolve();warming.delete(key);urgentWarm.delete(key);warmSince.delete(key)}
    }else{for(const waiter of warming.get(warmKey)||[])waiter.reject(Error('Map artwork is unavailable'));warming.delete(warmKey);warmSince.delete(warmKey)}
   }
  },
  dispose(){if(disposed)return;disposed=true;stopObserving?.();depotGround.clear();gameplay.dispose();depotArt.dispose();streams.dispose();for(const waiters of warming.values())for(const waiter of waiters)waiter.reject(Error('Renderer closed'));warming.clear();urgentWarm.clear();warmSince.clear();options.signal?.removeEventListener('abort',cancel);cancel();for(const key of Object.keys(imgs))delete imgs[key];preparationPaint.dispose();disposeLighting();dialogueFont?.dispose();font.dispose();face.dispose();drawingSurface.dispose();surface=undefined;rawSurface=undefined}
 };
}
