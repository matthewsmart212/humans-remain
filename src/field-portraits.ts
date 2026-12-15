import {engineerPortrait} from './engineer-style';
import type {SurvivorRoleId} from './survivor-roles';

/** Web and Expo use the same portrait, parchment inset and map badge. */
export const portraitUrl=(role:SurvivorRoleId='survivor',variant?:'badge'|'map')=>
 `/survival/field-motion/${role==='engineer'?engineerPortrait():role}${variant?'-'+variant:''}.webp`;
export const webPortrait=(role:SurvivorRoleId)=>({uri:portraitUrl(role)});
