import {railworksWalkRoot} from './railworks-terrain';
import records from './railworks-foliage.json';
import {yardPoint,yardSource,yardUnit} from './depot-space';
import {MAX_LAYOUT_ITEMS} from './layout-limits';
import type {Placement,WorldLayout} from './world-layout';

export const WALK_FOLIAGE_IMAGE=railworksWalkRoot+'woodland.webp';
export const SURVEY_FOLIAGE_IMAGE='/survival/reclamation-depot-v11/survey-foliage.webp';
// Keep the harvest IDs of the former approximations at the same trunks.
const oldRoots:Record<string,[number,number]>={
 '69-896':[62,911],'148-979':[147,986],'1072-998':[1068,999],
 '1264-916':[1250,918],'76-136':[43,152],'1386-59':[1388,71],
};
export const surveyPlants=records.map(({tree,left,top,root:[u,v],crop,notch,stump,damageRect})=>{
 const pin=u+'-'+v,old=oldRoots[pin];
 const id=old?'reclamation-approach-plant-'+yardSource(...old).map(Math.round).join('-'):'reclamation-survey-plant-'+pin;
 const assetId='railworks-survey-'+(tree?'birch-':'fronds-')+pin;
 const anchor=[(u-left)*4,(v-top)*4],width=crop[2]*yardUnit/4,height=crop[3]*yardUnit/4;
 return {id,assetId,tree,crop,anchor,width,height,notch,stump,damageRect,...yardPoint(u,v)};
});
export const surveyPlantByAsset=new Map(surveyPlants.map(p=>[p.assetId,p]));
export const surveyAtlasSize=[
 2304,
 Math.max(...surveyPlants.flatMap(p=>[p.crop,p.notch?.crop,p.stump?.crop].map(c=>c?c[1]+c[3]:0)))+2,
];
// Each painting has its own palette entry, ground contact and saved transform.
export function missingSurveyPlants(layout:WorldLayout):Placement[]{
 const existing=new Set(layout.items.map(p=>p.id));
 return surveyPlants.filter(p=>!existing.has(p.id)).map(({id,assetId,tree,x,y})=>({
  id,assetId,x,y,scale:1,solid:tree,role:'prop',roof:'auto',
 }));
}
export function placeSurveyFoliage(layout:WorldLayout):WorldLayout{
 if(layout.railworksFoliageVersion||layout.railworksVersion!==4||!layout.items.some(p=>p.id.startsWith('world-plant-v1-factory-ridge-')))return layout;
 const additions=missingSurveyPlants(layout);
 if(layout.items.length+additions.length>MAX_LAYOUT_ITEMS)return layout;
 return {...layout,railworksFoliageVersion:1,items:[...layout.items,...additions]};
}
