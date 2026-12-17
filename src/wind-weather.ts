import type {World} from './survival-engine';

export function onWindRidge(w:World){
 const p=w.player;
 return p.y< -8300&&p.y> -13450&&p.x< -1160&&p.x> -3950&&!!w.layout?.windPassVersion&&!w.scene;
}

// The tank is near the snow line. By Lantern Fold all precipitation falls
// as snow. Use Hunter's height for the whole view so a zoom or camera pan
// cannot change the weather. The storm clock, lighting and saves stay intact.
export function liquidRain(w:World){
 const rain=w.weather?.rain??0;
 if(!rain||!onWindRidge(w))return rain;
 const t=Math.max(0,Math.min(1,(-w.player.y-8500)/1960));
 return rain*(1-t*t*(3-2*t));
}
