export const storyTitle='The Eighteenth Cup';

// The loose leaf is the whole scene. Directions live in the journal.
export const windRecords={
 cart:{
  wind:'cart',title:'One short',provenance:'Stillwater School · Roll call',art:'/survival/wind-pass-v1/cart.webp',
  text:'Eighteen children left East Relay in the boats. Seventeen at the cart.',
  annotationLabel:'Pencilled below',annotation:'Kit went for water. The pump’s gone quiet.',
 },
 tent:{
  wind:'tent',title:'You first, Miss',provenance:'Lantern Fold · Night register',art:'/survival/wind-pass-v1/tent.webp',
  text:'I called until I lost my voice. Then Kit held out a chipped red cup. “You first, Miss.”',
  annotationLabel:'Stillwater School',annotation:'All eighteen safe.',
 },
} as const;
export type WindLeaf=keyof typeof windRecords;
export type WindPage=WindLeaf|'pump'|'bench';
