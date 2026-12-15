/** Preview-only fittings. No changes to progression, save files or inventory. */
export type EngineerStyle={head?:'bun';palette?:'rust'};

function preview():EngineerStyle{
 if(typeof location==='undefined')return {};
 const query=new URLSearchParams(location.search);
 if(query.get('proof')!=='engineer')return {};
 return {
  head:query.get('head')==='bun'?'bun':undefined,
  palette:query.get('palette')==='rust'?'rust':undefined
 };
}
export const engineerPreview=preview();
export const engineerPortrait=(style:EngineerStyle=engineerPreview)=>
 'engineer'+(style.head==='bun'?'-alt':'')+(style.palette==='rust'?'-rust':'');
