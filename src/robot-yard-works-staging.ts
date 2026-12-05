// Static stocks belong to a work cell, not to the pedestrian or rail lanes.
// Contacts are traced around crate/base boards; the barrels and reel above
// them are visual height, not a second obstacle extending up the survey.
type Contact = [number,number][];
export type YardWorksStaging = {
 id:string;art:'packing-cases'|'store-drums'|'cable-reel'|'spares-pallet';
 left:number;top:number;width:number;height:number;depthFraction:number;body:Contact[];
};
const art = {
 'packing-cases':{aspect:393/549,depthFraction:.90,body:[[
  [.025,.728],[.18,.675],[.37,.732],[.58,.720],[.67,.685],
  [.976,.760],[.975,.910],[.852,.977],[.463,.916],[.308,.942],[.076,.899],[.022,.841],
 ]]},
 'store-drums':{aspect:461/502,depthFraction:.925,body:[[
  [.012,.825],[.175,.754],[.316,.681],[.805,.698],[.984,.763],
  [.978,.853],[.719,.971],[.599,.996],[.057,.913],
 ]]},
 'cable-reel':{aspect:343/304,depthFraction:.914,body:[[
  [.028,.801],[.258,.715],[.738,.721],[.933,.789],[.951,.876],
  [.650,.968],[.288,.938],[.054,.883],
 ]]},
 'spares-pallet':{aspect:209/332,depthFraction:.912,body:[[
  [.023,.768],[.19,.704],[.852,.681],[.962,.757],[.982,.853],
  [.938,.910],[.735,.986],[.243,.948],[.059,.849],
 ]]},
} satisfies Record<YardWorksStaging['art'],{aspect:number;depthFraction:number;body:Contact[]}>;
function stock(id:string,key:YardWorksStaging['art'],left:number,top:number,width:number):YardWorksStaging {
 const {aspect,depthFraction,body}=art[key];
 return {id,art:key,left,top,width,height:Number((width*aspect).toFixed(3)),depthFraction,body};
}
export const yardWorksStaging: YardWorksStaging[] = [
 // Shop's receiving side: consumables and spare fittings, left of the public entrance.
 stock('service-consumables','store-drums',148,650,38),
 stock('service-replacement-stock','packing-cases',182,676,44),
 // Mine support at the foot of the retaining wall: lifting cable and timber stock.
 stock('mine-lifting-cable','cable-reel',874,496,25),
 stock('mine-support-stock','packing-cases',825,515,48),
 // One small pallet beside fabrication, outside the handcart's dispatch apron.
 stock('fabrication-bearings','spares-pallet',645,707,44),
 // Eastbound export stock waits on the load apron, not on the turnout.
 stock('export-packing-stock','packing-cases',1283,705,45),
 stock('export-sealed-crates','spares-pallet',1330,710,46),
 stock('export-sealing-supplies','store-drums',1356,667,35),
];
