import {campLootChest} from './loot-chest';
import {patchRouteSite} from './patch-placement';
import type {World} from './survival-engine';

/** Existing rescue hardware supplies the W-6. Older layouts can use the original camp cache. */
export function patchDriveSite(w:World){
 const hauler=patchRouteSite(w.layout,'hauler');
 if(hauler)return {...hauler.approach,label:'Logging road cable-hauler',kind:'hauler' as const};
 const chest=campLootChest(w);
 return chest?{x:chest.x,y:chest.y+78,label:'Camp chest',kind:'chest' as const}:undefined;
}
