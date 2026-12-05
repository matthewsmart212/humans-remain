/** Survey pins of the approved factory reference. These are gameplay artwork
 * registrations, not extra world-layout placements or a baked photograph. */
export const referenceMine={
 x:633,y:304,width:146,height:276,
 slotX:705, slotMin:692, slotMax:719, slotTop:424, slotBase:572,
 wheelX:717,wheelY:384.25,wheelRadius:11.1,
};
// Move the linked furnace group east as one station. Its apron's depth and
// surrounding masonry are unchanged, leaving a longer, gentler ore span.
export const furnaceShift=41;
export const furnaceU=(x:number)=>x+furnaceShift;
export const referenceFoundry={x:furnaceU(756),y:255,width:231,height:140,fireX:furnaceU(871),fireY:368,stageDepth:406};
export const referenceChute={x:733,y:432,width:265,height:117};
export const referenceSorter=[992,564] as const;

// The mineral belt passes overhead. Only its two small painted base shoes per
// trestle are solid, never the open span or the pedestrian stair beside it.
export const oreConveyorSupportFeet=[[756,466],[788,473],[822,454],[849,442],[870,385]] as const;
