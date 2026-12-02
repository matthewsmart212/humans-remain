// Published-world reads repair the legacy watering-can socket alongside new sites.
// Compare the whole publication, retaining all other fields and owner edits.
export function expectedPublishedCampItems(game, publication){
 const cottage=publication.items.find(p=>p.id==='southeast-smallholding-cottage');
 if(!cottage)return publication.items;
 const oldSocket=game.yardPoint(cottage,943,428);
 const can=game.smallholdingYard(cottage).find(p=>p.id==='smallholding-watering-can');
 return publication.items.map(p=>
  p.id===can.id&&p.assetId===can.assetId&&p.x===oldSocket.x&&p.y===oldSocket.y
   ?{...p,x:can.x,y:can.y}:p);
}
