/** Authored content applied on the client, independent of the owner's D1 revision. */
export const WIND_PASS_VERSION=7;
const supported=[1,2,3,4,5,6,WIND_PASS_VERSION] as const;
export type WindPassVersion=typeof supported[number];

/** Layout imports and saved expeditions must recognise the same previous versions. */
export const validWindPassVersion=(v:unknown):v is WindPassVersion|undefined=>
 v===undefined||supported.some(version=>version===v);
