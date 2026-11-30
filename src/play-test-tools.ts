import type {SurvivalCondition} from './survival-needs';

export type PlayTestTools={invincible:boolean;unlimitedHealth:boolean;unlimitedStamina:boolean;freezeDayNight:boolean};
export type PlayTestTool=keyof PlayTestTools;
export const PLAY_TEST_OPTIONS=[
 {key:'invincible',label:'Invincible',description:'Block all player damage and prevent Iron Brute grabs.'},
 {key:'unlimitedHealth',label:'Unlimited health',description:'Restore health to full and keep it there.'},
 {key:'unlimitedStamina',label:'Unlimited stamina',description:'Keep stamina full so you can sprint without getting tired.'},
 {key:'freezeDayNight',label:'Freeze day/night cycle',description:'Hold the current time of day while the game keeps running.'},
] as const satisfies readonly {key:PlayTestTool;label:string;description:string}[];

type TestSettings={playTestTools?:Partial<PlayTestTools>};
type TestVitals=TestSettings&{phase?:string;player:{hp:number;stamina:number;downedUntil:number;revive?:number};survival?:SurvivalCondition};
/** Testing switches belong to the current app session, never the authored world or a saved run. */
export function readPlayTestTools(w:TestSettings):PlayTestTools{
 return{invincible:false,unlimitedHealth:false,unlimitedStamina:false,freezeDayNight:false,...w.playTestTools};
}
export function playerDamageBlocked(w:TestSettings){return !!(w.playTestTools?.invincible||w.playTestTools?.unlimitedHealth)}
export function applyPlayTestVitals(w:TestVitals){
 if(w.phase==='over')return;
 if(w.playTestTools?.unlimitedHealth){
  w.player.hp=100;w.player.downedUntil=0;
  if(w.player.revive!==undefined)w.player.revive=0;
 }
 if(w.playTestTools?.unlimitedStamina){w.player.stamina=100;if(w.survival)w.survival.exhausted=false}
 if(playerDamageBlocked(w)&&w.survival)w.survival.pendingDamage=0;
}
export function setPlayTestTool(w:TestVitals,key:PlayTestTool,enabled:boolean){
 if(w.phase==='over')return;
 w.playTestTools={...readPlayTestTools(w),[key]:enabled};
 applyPlayTestVitals(w);
}
