/** The approved 1150 × 647 plate mapped to the authored survey. Artwork,
 * mechanisms and proof camera use a single transform. The source PNG is
 * 1672 × 941; preview units are only the artist's coordinate convention. */
export const factoryReferenceScale=.435;
export const refU=(x:number)=>670+(x-346)*factoryReferenceScale;
export const refV=(y:number)=>577+(y-614)*factoryReferenceScale;
export const refPin=(x:number,y:number)=>[refU(x),refV(y)] as const;
export function refBounds(l:number,t:number,r:number,b:number){
 return {x:refU(l),y:refV(t),width:(r-l)*factoryReferenceScale,height:(b-t)*factoryReferenceScale};
}
export const referenceMine={
 ...refBounds(178.8,130.6,512.4,618.8),slotX:refU(341),
 slotMin:refU(301),slotMax:refU(381),slotTop:refV(229),slotBase:refV(616),dockY:refV(345),
 wheelX:refU(369),wheelY:refV(274),wheelRadius:18.5,
};
export const referenceFoundry={...refBounds(634.15,-60.51,1213.28,249.59),
 fireX:refU(954),fireY:refV(154),stageDepth:refV(237)};
// These working dies are on the lower yard beside the cooled-ingot delivery.
export const lowerPlateTool=[763,581] as const;
export const lowerActuatorTool=[807,588] as const;
// Feet approach the old floor pins, but the metal is lifted onto the painted dies.
export const lowerPlateBed=[763,573.6] as const;
export const lowerActuatorBed=[805,582.4] as const;
export const lowerPressApron={x:728,y:566,width:109,height:38};
export const lowerPickupLight={mount:refPin(705,507),floor:refPin(687,551)} as const;
export const lowerPressLights=[
 {mount:[754,562],floor:[759,589]},
 {mount:[790,570],floor:[803,598]},
] as const;
export const lowerPartStorage=[923,655] as const;
export const downhillSupportFeet=[refPin(792,544),refPin(863,488),refPin(944,410),refPin(634,568),refPin(715,575)] as const;
export const referenceCastCart=refBounds(962,196,1064,240);
export const referenceOreBins=refBounds(889.32,486.11,1048.89,605.75);
export const referenceShaftCrates=refBounds(518.6,499.86,639.65,576.18);
export const referenceSorter=[998,568] as const;
export const oreConveyorSupportFeet=[refPin(657,339),refPin(768,357),refPin(862,242),refPin(541,517)] as const;
// Finished cargo keeps one footprint through the press, inspection, cart and rail.
export const yardFinishedPlate={width:12,height:9} as const;
export const yardFinishedHousing={width:10.4,height:10.5} as const;
export const yardPlateStagingPin=[972,639] as const;
