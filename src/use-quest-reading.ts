import {useLayoutEffect} from 'react';
import {beginQuestReading} from './quest-reading';
import type {World} from './survival-engine';

/** Pause the local simulation for the lifetime of a deliberate reading view. */
export function useQuestReading(world:World,visible=true){
 useLayoutEffect(()=>visible?beginQuestReading(world):undefined,[world,visible]);
}
