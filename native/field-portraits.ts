import type {SurvivorRoleId} from '../src/survivor-roles';

// Static requires keep every choice available offline in Metro builds.
export const NATIVE_PORTRAITS:Record<SurvivorRoleId,number>={
 survivor:require('../public/survival/field-motion/survivor.webp'),
 engineer:require('../public/survival/field-motion/engineer.webp'),
 hunter:require('../public/survival/field-motion/hunter.webp'),
 medic:require('../public/survival/field-motion/medic.webp'),
};
export const NATIVE_BADGES:Record<SurvivorRoleId,number>={
 survivor:require('../public/survival/field-motion/survivor-badge.webp'),
 engineer:require('../public/survival/field-motion/engineer-badge.webp'),
 hunter:require('../public/survival/field-motion/hunter-badge.webp'),
 medic:require('../public/survival/field-motion/medic-badge.webp'),
};
export const NATIVE_MAP_PORTRAITS:Record<SurvivorRoleId,number>={
 survivor:require('../public/survival/field-motion/survivor-map.webp'),
 engineer:require('../public/survival/field-motion/engineer-map.webp'),
 hunter:require('../public/survival/field-motion/hunter-map.webp'),
 medic:require('../public/survival/field-motion/medic-map.webp'),
};
