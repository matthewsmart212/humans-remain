import {ATLAS_FULL_ZOOM} from './continuous-zoom-state';
import {playerMapView} from './player-map';
import {editorCamera,editorCameraFraming,type EditorView} from './placed-world-renderer';
import {worldBounds} from './world-bounds';
import {MIN_PLAY_ZOOM} from './play-zoom';
import type {World} from './survival-engine';

function entryZoom(world:World,width:number,height:number,gameScale:number){
 const fit=playerMapView(worldBounds(world),width,height).scale;
 return Math.max(2,gameScale/fit);
}

/** The pinch limit depends on scale alone. Reading it during gameplay must
 * not construct the atlas art list or update the station-menu camera. */
export function continuousMapMinimum(world:World,width:number,height:number){
 const {scale}=editorCameraFraming(width,height,world,MIN_PLAY_ZOOM,true);
 return MIN_PLAY_ZOOM/entryZoom(world,width,height,scale);
}

/** One scale space for gameplay and atlas; crossing .7 never resets a gesture. */
export function continuousMapCamera(world:World,view:EditorView,width:number,height:number,amount:number){
 const game=editorCamera(width,height,world,{...view,zoom:MIN_PLAY_ZOOM,follow:true,playing:true},1,undefined,false);
 const entry=entryZoom(world,width,height,game.scale),zoom=Math.max(1,entry*amount/MIN_PLAY_ZOOM);
 const t=Math.max(0,Math.min(1,(MIN_PLAY_ZOOM-amount)/(MIN_PLAY_ZOOM-ATLAS_FULL_ZOOM))),opacity=t*t*(3-2*t);
 return {entry,zoom,opacity,minimum:MIN_PLAY_ZOOM/entry,focus:{x:game.x+width/game.scale/2,y:game.y+height/game.scale/2}};
}
