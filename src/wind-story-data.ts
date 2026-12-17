export const storyTitle='The Eighteenth Cup';

// The loose leaf is the whole scene. Directions live in the journal.
export const windRecords={
 cart:{
  wind:'cart',title:'One short',provenance:'Stillwater School · Roll call',art:'/survival/wind-pass-v1/cart.webp',
  text:'Eighteen children off the boats at East Relay. Seventeen here. Kit ran back into the snow.',
  annotationLabel:'On the back',annotation:'She took her red cup. Said she heard Dad’s bell.',
 },
 tent:{
  wind:'tent',title:'Two for home',provenance:'Lantern Fold · Night register',art:'/survival/wind-pass-v1/tent.webp',
  text:'Kit thawed the bell with hot spring water. Her dad sent his harness down the wire. All eighteen safe.',
  annotationLabel:'All eighteen safe',annotation:'One ring for help. Two from the far side for home.',
 },
} as const;
export type WindLeaf=keyof typeof windRecords;
export type WindPage=WindLeaf|'pump'|'answer'|'bench';

// A quiet coda on the downhill walk. The original roll call stays in the
// journal. No extra errand, HUD notification or save flag is necessary.
export const closingRoll={
 ...windRecords.cart,title:'Eighteen home',provenance:'Stillwater School · In my hand',
 text:'I found a pencil in the cart. Crossed out the seventeen. Wrote Kit’s name below the others.',
 annotation:'Eighteen home. I heard her ring twice.',
};
